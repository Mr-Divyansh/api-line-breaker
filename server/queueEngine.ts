import type { StoredToken, TokenStatus } from './store.ts';
import {
  DEFAULT_PRIORITY_RULES,
  sortTokensSmartPriority,
  type PriorityRulesConfig,
} from '../src/lib/queueIntelligence.ts';

// =====================================================================
// STRICT QUEUE STATE MACHINE
// =====================================================================
export const ALLOWED_TRANSITIONS: Record<TokenStatus, TokenStatus[]> = {
  Waiting: ['Called', 'Skipped', 'Cancelled'],
  Called: ['In Consultation', 'Waiting', 'Skipped', 'No Show', 'Cancelled'],
  'In Consultation': ['Completed', 'Cancelled'],
  Skipped: ['Waiting', 'Called', 'Cancelled', 'No Show'],
  'No Show': ['Waiting', 'Called', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export const EXTENDABLE_STATUSES: ReadonlySet<TokenStatus> = new Set([
  'Called',
  'Skipped',
  'No Show',
]);

export const ACTIVE_STATUSES: ReadonlySet<TokenStatus> = new Set([
  'Waiting',
  'Called',
  'In Consultation',
]);

export function canTransition(from: TokenStatus, to: TokenStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canExtendStatus(status: TokenStatus): boolean {
  return EXTENDABLE_STATUSES.has(status);
}

export function validateStatusTransition(
  from: TokenStatus,
  to: TokenStatus,
): { ok: true } | { ok: false; message: string } {
  if (from === to) {
    return { ok: false, message: `Token is already marked "${to}".` };
  }
  if (!canTransition(from, to)) {
    const allowed = ALLOWED_TRANSITIONS[from];
    const hint = allowed.length > 0 ? ` Allowed next states: ${allowed.join(', ')}.` : ' This is a terminal state.';
    return {
      ok: false,
      message: `Cannot move token from "${from}" to "${to}".${hint}`,
    };
  }
  return { ok: true };
}

export function sortWaitingTokens<
  T extends Pick<StoredToken, 'priority' | 'priority_category' | 'issued_at' | 'token_number'>,
>(list: T[], rules: PriorityRulesConfig = DEFAULT_PRIORITY_RULES, nowMs = Date.now()): T[] {
  return sortTokensSmartPriority(list, rules, nowMs);
}

/**
 * Ensures only one active "In Consultation" token exists in a department at a time
 * (and prevents a doctor from starting two concurrent consultations).
 */
export function findActiveConsultationConflict<
  T extends Pick<StoredToken, 'id' | 'department_id' | 'doctor_id' | 'queue_status' | 'token_number'>,
>(tokens: T[], candidate: Pick<StoredToken, 'id' | 'department_id'>, doctorId?: string | null): T | null {
  return (
    tokens.find(
      (t) =>
        t.id !== candidate.id &&
        t.queue_status === 'In Consultation' &&
        (t.department_id === candidate.department_id || (Boolean(doctorId) && t.doctor_id === doctorId)),
    ) ?? null
  );
}

/**
 * Prevents duplicate active queue entries (Waiting, Called, or In Consultation) for the same
 * patient within the same department when issuing, re-queuing, or re-calling a token.
 */
export function findDuplicateActiveTokenForPatient<
  T extends Pick<StoredToken, 'id' | 'patient_id' | 'department_id' | 'queue_status' | 'token_number'>,
>(tokens: T[], candidate: Pick<StoredToken, 'id' | 'patient_id' | 'department_id'>): T | null {
  return (
    tokens.find(
      (t) =>
        t.id !== candidate.id &&
        t.patient_id === candidate.patient_id &&
        t.department_id === candidate.department_id &&
        ACTIVE_STATUSES.has(t.queue_status),
    ) ?? null
  );
}

// =====================================================================
// CONCURRENCY MUTEX (serializes critical queue mutations in-process)
// =====================================================================
export class AsyncMutex {
  private chain: Promise<void> = Promise.resolve();

  async run<T>(fn: () => T | Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.chain;
    this.chain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export interface SweepTransitionResult {
  expiredTokens: { token: StoredToken; previousStatus: TokenStatus; reason: string }[];
  autoCalledTokens: { token: StoredToken; departmentId: string; previousStatus: TokenStatus }[];
}

export function evaluateGraceExpiryAndProgression(params: {
  tokens: StoredToken[];
  gracePeriodSeconds: number;
  autoNoShowEnabled: boolean;
  autoAdvanceEnabled: boolean;
  priorityRules?: PriorityRulesConfig;
  nowMs?: number;
}): SweepTransitionResult {
  const { tokens, gracePeriodSeconds, autoNoShowEnabled, autoAdvanceEnabled, priorityRules } = params;
  const nowMs = params.nowMs ?? Date.now();
  const expiredTokens: SweepTransitionResult['expiredTokens'] = [];
  const autoCalledTokens: SweepTransitionResult['autoCalledTokens'] = [];

  if (!autoNoShowEnabled) {
    return { expiredTokens, autoCalledTokens };
  }

  const affectedDepartments = new Set<string>();

  for (const token of tokens) {
    if (token.queue_status !== 'Called' || !token.grace_expires_at) continue;
    const expiresMs = new Date(token.grace_expires_at).getTime();
    if (Number.isNaN(expiresMs) || nowMs < expiresMs) continue;

    const previousStatus = token.queue_status;
    const reason =
      token.extension_minutes > 0
        ? `Extended waiting allowance (+${token.extension_minutes}m) expired without arrival`
        : 'Did not arrive within the configured grace period';
    const nowIso = new Date(nowMs).toISOString();

    token.queue_status = 'No Show';
    token.grace_expires_at = null;
    token.completed_at = nowIso;
    token.status_reason = reason;
    affectedDepartments.add(token.department_id);
    expiredTokens.push({ token, previousStatus, reason });
  }

  // Safe automatic queue progression: only advance departments that lost their Called token
  // and currently have NO active Called token waiting (never duplicate calls).
  if (autoAdvanceEnabled && affectedDepartments.size > 0) {
    const nowIso = new Date(nowMs).toISOString();
    const nextGraceIso = new Date(nowMs + gracePeriodSeconds * 1000).toISOString();

    for (const deptId of affectedDepartments) {
      const hasCalled = tokens.some(
        (t) => t.department_id === deptId && t.queue_status === 'Called',
      );
      if (hasCalled) continue;

      const waiting = sortWaitingTokens(
        tokens.filter((t) => t.department_id === deptId && t.queue_status === 'Waiting'),
        priorityRules,
        nowMs,
      );
      const nextToken = waiting[0];
      if (!nextToken) continue;

      const previousStatus = nextToken.queue_status;
      nextToken.queue_status = 'Called';
      nextToken.called_at = nowIso;
      nextToken.grace_expires_at = nextGraceIso;
      nextToken.extension_minutes = 0;
      nextToken.extension_reason = null;
      nextToken.extended_by_name = null;
      nextToken.status_reason = 'Automatically called after previous token expired';

      autoCalledTokens.push({
        token: nextToken,
        departmentId: deptId,
        previousStatus,
      });
    }
  }

  return { expiredTokens, autoCalledTokens };
}
