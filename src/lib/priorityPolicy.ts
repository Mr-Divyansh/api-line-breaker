/**
 * Hospital-approved Smart Priority Queue Management policies.
 * Priority is ALWAYS determined by hospital rules and authorized healthcare staff —
 * never by automated medical triage or AI diagnosis.
 */

export type PriorityCategory =
  | 'standard'
  | 'senior'
  | 'pregnant'
  | 'accessibility'
  | 'followup_urgent'
  | 'emergency';

export type LegacyPriority = 'Standard' | 'Emergency';
export type PriorityStaffRole = 'Patient' | 'Receptionist' | 'Doctor' | 'Admin';

export interface PriorityCategoryDefinition {
  id: PriorityCategory;
  label: string;
  shortLabel: string;
  description: string;
  rank: number;
  requiresDoctorOrAdmin: boolean;
  requiresNote: boolean;
}

export interface PriorityPolicySettings {
  enabled_categories: PriorityCategory[];
  allow_reception_non_clinical_priority: boolean;
  max_wait_alert_mins: number;
}

export const PRIORITY_CATEGORIES: readonly PriorityCategoryDefinition[] = [
  {
    id: 'standard',
    label: 'Standard OPD',
    shortLabel: 'Standard',
    description: 'Default FIFO queue order for routine outpatient visits.',
    rank: 0,
    requiresDoctorOrAdmin: false,
    requiresNote: false,
  },
  {
    id: 'senior',
    label: 'Senior Citizen (60+)',
    shortLabel: 'Senior',
    description: 'Hospital-approved assistance priority for senior patients verified by staff.',
    rank: 1,
    requiresDoctorOrAdmin: false,
    requiresNote: true,
  },
  {
    id: 'pregnant',
    label: 'Pregnant Patient',
    shortLabel: 'Maternal',
    description: 'Priority seating & queue handling verified by reception or clinical staff.',
    rank: 1,
    requiresDoctorOrAdmin: false,
    requiresNote: true,
  },
  {
    id: 'accessibility',
    label: 'Disability / Mobility Support',
    shortLabel: 'Accessibility',
    description: 'Priority handling for patients requiring wheelchair or mobility assistance.',
    rank: 1,
    requiresDoctorOrAdmin: false,
    requiresNote: true,
  },
  {
    id: 'followup_urgent',
    label: 'Urgent Follow-Up (Doctor Approved)',
    shortLabel: 'Urgent F/U',
    description: 'Clinical priority authorized solely by a doctor or hospital admin.',
    rank: 2,
    requiresDoctorOrAdmin: true,
    requiresNote: true,
  },
  {
    id: 'emergency',
    label: 'Emergency Escalation',
    shortLabel: 'Emergency',
    description: 'Immediate top-of-queue clinical escalation authorized by doctor or admin.',
    rank: 3,
    requiresDoctorOrAdmin: true,
    requiresNote: true,
  },
] as const;

export const DEFAULT_PRIORITY_POLICY: PriorityPolicySettings = {
  enabled_categories: [
    'standard',
    'senior',
    'pregnant',
    'accessibility',
    'followup_urgent',
    'emergency',
  ],
  allow_reception_non_clinical_priority: true,
  max_wait_alert_mins: 40,
};

const CATEGORY_MAP = new Map<PriorityCategory, PriorityCategoryDefinition>(
  PRIORITY_CATEGORIES.map((c) => [c.id, c]),
);

export function isValidPriorityCategory(value: unknown): value is PriorityCategory {
  return typeof value === 'string' && CATEGORY_MAP.has(value as PriorityCategory);
}

export function getPriorityCategoryDef(category?: PriorityCategory | null): PriorityCategoryDefinition {
  if (category && CATEGORY_MAP.has(category)) {
    return CATEGORY_MAP.get(category)!;
  }
  return CATEGORY_MAP.get('standard')!;
}

/**
 * Resolves effective category while preserving full backward compatibility with legacy
 * tokens that only carry `priority: 'Standard' | 'Emergency'`.
 */
export function resolveEffectivePriorityCategory(token: {
  priority?: LegacyPriority;
  priority_category?: PriorityCategory | null;
}): PriorityCategory {
  if (token.priority_category && isValidPriorityCategory(token.priority_category)) {
    return token.priority_category;
  }
  return token.priority === 'Emergency' ? 'emergency' : 'standard';
}

export function categoryToLegacyPriority(category: PriorityCategory): LegacyPriority {
  return category === 'emergency' ? 'Emergency' : 'Standard';
}

export function getPriorityRank(
  token: { priority?: LegacyPriority; priority_category?: PriorityCategory | null },
  policy?: Partial<PriorityPolicySettings>,
): number {
  const cat = resolveEffectivePriorityCategory(token);
  if (cat === 'standard') return 0;
  const enabled = policy?.enabled_categories ?? DEFAULT_PRIORITY_POLICY.enabled_categories;
  if (!enabled.includes(cat)) return 0;
  return getPriorityCategoryDef(cat).rank;
}

/**
 * Checks whether the acting role is allowed by hospital policy to assign a category.
 */
export function canRoleAssignPriorityCategory(
  role: PriorityStaffRole,
  category: PriorityCategory,
  policy?: Partial<PriorityPolicySettings>,
): { ok: true } | { ok: false; message: string } {
  if (role === 'Patient') {
    return {
      ok: false,
      message: 'Patients cannot self-assign priority. Authorized staff will verify eligibility at the desk.',
    };
  }
  const def = getPriorityCategoryDef(category);
  const enabled = policy?.enabled_categories ?? DEFAULT_PRIORITY_POLICY.enabled_categories;
  if (category !== 'standard' && !enabled.includes(category)) {
    return {
      ok: false,
      message: `Priority category "${def.label}" is currently disabled in hospital settings.`,
    };
  }
  if (def.requiresDoctorOrAdmin && role !== 'Doctor' && role !== 'Admin') {
    return {
      ok: false,
      message: `"${def.label}" can only be authorized by a Doctor or Hospital Admin.`,
    };
  }
  if (
    role === 'Receptionist' &&
    category !== 'standard' &&
    policy?.allow_reception_non_clinical_priority === false
  ) {
    return {
      ok: false,
      message: 'Reception priority assignment is currently disabled by Hospital Admin policy.',
    };
  }
  return { ok: true };
}

/**
 * Deterministic priority + FIFO waiting-queue comparator.
 * Higher enabled policy rank goes first; ties break by issued_at (strict FIFO), then token_number.
 */
export function comparePriorityQueueTokens<
  T extends {
    priority: LegacyPriority;
    priority_category?: PriorityCategory | null;
    issued_at: string;
    token_number: string;
  },
>(a: T, b: T, policy?: Partial<PriorityPolicySettings>): number {
  const rankA = getPriorityRank(a, policy);
  const rankB = getPriorityRank(b, policy);
  if (rankA !== rankB) return rankB - rankA;

  const diff = new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime();
  if (diff !== 0) return diff;
  return a.token_number.localeCompare(b.token_number);
}

/**
 * Flags a Standard waiting token when it has waited past the admin aging threshold
 * so staff can prevent starvation of routine patients.
 */
export function isWaitAgingAlert(
  token: {
    queue_status: string;
    priority?: LegacyPriority;
    priority_category?: PriorityCategory | null;
    issued_at: string;
  },
  policy?: Partial<PriorityPolicySettings>,
  nowMs = Date.now(),
): boolean {
  if (token.queue_status !== 'Waiting') return false;
  if (resolveEffectivePriorityCategory(token) !== 'standard') return false;
  const thresholdMins = policy?.max_wait_alert_mins ?? DEFAULT_PRIORITY_POLICY.max_wait_alert_mins;
  const issuedMs = new Date(token.issued_at).getTime();
  if (!Number.isFinite(issuedMs)) return false;
  return (nowMs - issuedMs) / 60_000 >= thresholdMins;
}
