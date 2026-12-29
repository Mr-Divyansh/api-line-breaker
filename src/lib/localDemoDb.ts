import {
  createDemoSeedSnapshot,
  DEMO_DB_SCHEMA_VERSION,
  DEMO_HOSPITAL,
  type DemoAccountRecord,
  type DemoAppointmentRecord,
  type DemoAuditLogRecord,
  type DemoDatabaseSnapshot,
  type DemoDepartmentRecord,
  type DemoHistoryRecord,
  type DemoLocationRecord,
  type DemoMessageRecord,
  type DemoPatientRecord,
  type DemoSettingsRecord,
  type DemoTokenRecord,
} from './demoSeed';
import {
  computeDoctorWorkloads,
  DEFAULT_PRIORITY_RULES,
  detectPeakHours,
  estimateSmartWaitTime,
  findBestReplacementDoctor,
  resolvePriorityCategory,
  sortTokensSmartPriority,
  type DoctorWorkloadRow,
  type PeakHourAnalysisResult,
  type PriorityCategory,
  type PriorityRulesConfig,
} from './queueIntelligence';
import type {
  AccessRole,
  AdminOverviewStats,
  AppointmentRecord,
  AppointmentStatus,
  AuthUser,
  AvailabilityStatus,
  DailyFlowPoint,
  DemoNotification,
  Department,
  DepartmentAnalyticsRow,
  DisplayDepartmentCard,
  DoctorInfo,
  HourlyFlowPoint,
  LocationCategory,
  PatientDetail,
  PatientRecord,
  QueueMessage,
  QueueSettings,
  QueueStatusHistoryEntry,
  QueueToken,
  StaffMember,
  TokenStatus,
  UserRole,
} from '../types';

export const DEMO_DB_NAME = 'api_line_breaker_demo_v1';
export const DEMO_SESSION_KEY = 'alb_demo_session_v1';
export const DEMO_SYNC_CHANNEL = 'alb_demo_db_sync';

const STORE_NAMES = [
  'meta',
  'accounts',
  'departments',
  'patients',
  'tokens',
  'appointments',
  'status_history',
  'messages',
  'notifications',
  'audit_logs',
  'locations',
] as const;

type StoreName = (typeof STORE_NAMES)[number];

export interface DemoSessionPointer {
  accountId: string;
  email: string;
  role: UserRole;
  name: string;
}

export class DemoDbError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const ALLOWED_TRANSITIONS: Record<TokenStatus, TokenStatus[]> = {
  Waiting: ['Called', 'Skipped', 'Cancelled'],
  Called: ['In Consultation', 'Waiting', 'Skipped', 'No Show', 'Cancelled'],
  'In Consultation': ['Completed', 'Cancelled'],
  Skipped: ['Waiting', 'Called', 'Cancelled', 'No Show'],
  'No Show': ['Waiting', 'Called', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

const ACTIVE_STATUSES: ReadonlySet<TokenStatus> = new Set([
  'Waiting',
  'Called',
  'In Consultation',
]);

const EXTENDABLE_STATUSES: ReadonlySet<TokenStatus> = new Set([
  'Called',
  'Skipped',
  'No Show',
]);

function sortWaiting(
  list: DemoTokenRecord[],
  rules: PriorityRulesConfig = DEFAULT_PRIORITY_RULES,
  nowMs = Date.now(),
): DemoTokenRecord[] {
  return sortTokensSmartPriority(list, rules, nowMs);
}

function randomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function randomTrackingToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return `local_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return `local_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}

// =====================================================================
// TAB-SCOPED SESSION POINTER (sessionStorage isolates each browser tab)
// - Tab A (Patient) and Tab B (Doctor) maintain independent identities.
// - Refreshing a tab preserves its own sessionStorage pointer.
// - Logout in Tab A NEVER logs out Tab B and NEVER deletes IndexedDB data.
// - Shared queue data & messages stay synchronized via IndexedDB + BroadcastChannel.
// =====================================================================
export interface DemoTabSessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getTabSessionStorage(): DemoTabSessionStorage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function clearLegacySharedDemoSession(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

export function readDemoSessionPointer(
  storageOverride?: DemoTabSessionStorage | null,
): DemoSessionPointer | null {
  try {
    const storage = storageOverride === undefined ? getTabSessionStorage() : storageOverride;
    if (!storage) return null;
    const raw = storage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSessionPointer>;
    if (!parsed || typeof parsed.accountId !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    return {
      accountId: parsed.accountId,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      role: parsed.role as UserRole,
      name: typeof parsed.name === 'string' ? parsed.name : '',
    };
  } catch {
    return null;
  }
}

export function writeDemoSessionPointer(
  pointer: DemoSessionPointer | null,
  storageOverride?: DemoTabSessionStorage | null,
): void {
  try {
    // Always drop any legacy cross-tab localStorage pointer so tabs never collide
    clearLegacySharedDemoSession();
    const storage = storageOverride === undefined ? getTabSessionStorage() : storageOverride;
    if (!storage) return;
    if (!pointer) {
      storage.removeItem(DEMO_SESSION_KEY);
    } else {
      storage.setItem(DEMO_SESSION_KEY, JSON.stringify(pointer));
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

// =====================================================================
// PURE ENGINE — shared by both browser IndexedDB and Node unit tests
// =====================================================================
export class LocalDemoEngine {
  private snap: DemoDatabaseSnapshot;

  constructor(initial?: DemoDatabaseSnapshot) {
    this.snap = initial ? structuredClone(initial) : createDemoSeedSnapshot();
  }

  getSnapshot(): DemoDatabaseSnapshot {
    return this.snap;
  }

  replaceSnapshot(next: DemoDatabaseSnapshot): void {
    this.snap = structuredClone(next);
  }

  reset(nowMs = Date.now()): DemoDatabaseSnapshot {
    this.snap = createDemoSeedSnapshot(nowMs);
    return this.snap;
  }

  private getDept(id: string | null | undefined): DemoDepartmentRecord | undefined {
    if (!id) return undefined;
    return this.snap.departments.find((d) => d.id === id);
  }

  private getAccount(id: string | null | undefined): DemoAccountRecord | undefined {
    if (!id) return undefined;
    return this.snap.accounts.find((a) => a.id === id);
  }

  private getPatient(id: string | null | undefined): DemoPatientRecord | undefined {
    if (!id) return undefined;
    return this.snap.patients.find((p) => p.id === id);
  }

  private recordAudit(actor: AuthUser, action: string, entityType: string, entityId: string): void {
    const entry: DemoAuditLogRecord = {
      id: randomId('aud'),
      actor_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      created_at: new Date().toISOString(),
    };
    this.snap.audit_logs.unshift(entry);
    if (this.snap.audit_logs.length > 250) {
      this.snap.audit_logs.length = 250;
    }
  }

  private pushNotification(notif: Omit<DemoNotification, 'id' | 'created_at' | 'is_read'>): void {
    this.snap.notifications.unshift({
      ...notif,
      id: randomId('notif'),
      is_read: false,
      created_at: new Date().toISOString(),
    });
    if (this.snap.notifications.length > 200) {
      this.snap.notifications.length = 200;
    }
  }

  toAuthUser(acc: DemoAccountRecord): AuthUser {
    const dept = this.getDept(acc.department_id);
    return {
      id: acc.id,
      name: acc.name,
      email: acc.email,
      role: acc.role,
      access_role: acc.access_role,
      designation: acc.designation,
      specialization: acc.specialization ?? null,
      schedule_summary: acc.schedule_summary ?? null,
      availability_status: acc.availability_status ?? 'Available',
      phone: acc.phone ?? null,
      room_label: acc.room_label ?? null,
      department_id: acc.department_id,
      department_name: dept?.name ?? null,
      is_active: acc.is_active,
      is_demo: acc.is_demo,
    };
  }

  getAccountById(id: string): DemoAccountRecord | undefined {
    return this.snap.accounts.find((a) => a.id === id && a.is_active);
  }

  getAccountByEmail(email: string): DemoAccountRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return this.snap.accounts.find((a) => a.email.toLowerCase() === normalized && a.is_active);
  }

  listDemoAccountsByRole(role?: UserRole): DemoAccountRecord[] {
    return this.snap.accounts.filter((a) => a.is_active && (!role || a.role === role));
  }

  resolvePatientIdForUser(user: AuthUser): string | null {
    const acc = this.getAccount(user.id);
    if (acc?.patient_id) return acc.patient_id;
    const pat = this.snap.patients.find((p) => p.account_id === user.id);
    return pat?.id ?? null;
  }

  // Ensures a patient account can be resolved or created seamlessly during self-service testing
  ensurePatientAccountForToken(token: DemoTokenRecord): DemoAccountRecord | null {
    const patient = this.getPatient(token.patient_id);
    if (!patient) return null;
    if (patient.account_id) {
      return this.getAccount(patient.account_id) ?? null;
    }
    return null;
  }

  applyGraceSweep(nowMs = Date.now()): boolean {
    if (!this.snap.settings.auto_no_show_enabled) return false;
    let changed = false;
    const affectedDepts = new Set<string>();
    const nowIso = new Date(nowMs).toISOString();

    for (const token of this.snap.tokens) {
      if (token.queue_status !== 'Called' || !token.grace_expires_at) continue;
      const expMs = new Date(token.grace_expires_at).getTime();
      if (Number.isNaN(expMs) || nowMs < expMs) continue;

      const prev = token.queue_status;
      const reason =
        token.extension_minutes > 0
          ? `Extended waiting allowance (+${token.extension_minutes}m) expired without arrival`
          : 'Did not arrive within the configured grace period';
      token.queue_status = 'No Show';
      token.grace_expires_at = null;
      token.completed_at = nowIso;
      token.status_reason = reason;
      affectedDepts.add(token.department_id);
      changed = true;

      this.snap.status_history.push({
        id: randomId('hist'),
        token_id: token.id,
        previous_status: prev,
        new_status: 'No Show',
        changed_by_name: 'System (Grace Timer)',
        note: reason,
        changed_at: nowIso,
      });
      this.pushNotification({
        recipient_role: 'Patient',
        recipient_id: token.patient_id,
        department_id: token.department_id,
        token_id: token.id,
        token_number: token.token_number,
        title: `Token ${token.token_number} marked No Show`,
        body: reason,
        kind: 'status',
      });
    }

    if (this.snap.settings.auto_advance_enabled && affectedDepts.size > 0) {
      const nextGraceIso = new Date(
        nowMs + this.snap.settings.grace_period_seconds * 1000,
      ).toISOString();
      for (const deptId of affectedDepts) {
        const hasCalled = this.snap.tokens.some(
          (t) => t.department_id === deptId && t.queue_status === 'Called',
        );
        if (hasCalled) continue;
        const waiting = sortWaiting(
          this.snap.tokens.filter((t) => t.department_id === deptId && t.queue_status === 'Waiting'),
          this.getPriorityRules(),
          nowMs,
        );
        const next = waiting[0];
        if (!next) continue;
        next.queue_status = 'Called';
        next.called_at = nowIso;
        next.grace_expires_at = nextGraceIso;
        next.extension_minutes = 0;
        next.extension_reason = null;
        next.extended_by_name = null;
        next.status_reason = 'Automatically called after previous token expired';
        changed = true;

        this.snap.status_history.push({
          id: randomId('hist'),
          token_id: next.id,
          previous_status: 'Waiting',
          new_status: 'Called',
          changed_by_name: 'System (Grace Timer)',
          note: next.status_reason,
          changed_at: nowIso,
        });
      }
    }

    return changed;
  }

  formatToken(
    token: DemoTokenRecord,
    includeStaffDetails: boolean,
    includePrivateMeta = false,
  ): QueueToken {
    const dept = this.getDept(token.department_id);
    const patient = this.getPatient(token.patient_id);
    const doc = this.getAccount(token.doctor_id);
    const deptTokens = this.snap.tokens.filter((t) => t.department_id === token.department_id);
    const waitingSorted = sortWaiting(
      deptTokens.filter((t) => t.queue_status === 'Waiting'),
      this.getPriorityRules(),
    );
    const inConsult = deptTokens.find((t) => t.queue_status === 'In Consultation');
    const called = deptTokens.find((t) => t.queue_status === 'Called');
    const serving = inConsult ?? called ?? null;
    const avgConsultMins = dept?.avg_consultation_mins ?? 10;

    let queue_position: number | undefined;
    let patients_ahead: number | undefined;
    let estimated_wait_mins: number | undefined;
    let is_approximate_wait: boolean | undefined;
    let wait_confidence: 'high' | 'moderate' | 'insufficient_history' | undefined;
    let wait_explanation: string | undefined;

    if (token.queue_status === 'Waiting') {
      const idx = waitingSorted.findIndex((t) => t.id === token.id);
      const ahead = idx >= 0 ? idx + (inConsult ? 1 : 0) + (called ? 1 : 0) : 0;
      patients_ahead = ahead;
      queue_position = idx >= 0 ? idx + 1 : undefined;
      const completedDurations = deptTokens
        .filter((t) => t.queue_status === 'Completed' && t.consultation_started_at && t.completed_at)
        .map(
          (t) =>
            (new Date(t.completed_at!).getTime() - new Date(t.consultation_started_at!).getTime()) /
            60_000,
        );
      const availableDoctors = this.snap.accounts.filter(
        (a) =>
          a.role === 'Doctor' &&
          a.department_id === token.department_id &&
          a.is_active &&
          (a.availability_status === 'Available' || a.availability_status === 'In Clinic' || !a.availability_status),
      ).length;
      const elapsed =
        inConsult?.consultation_started_at
          ? Math.max(0, (Date.now() - new Date(inConsult.consultation_started_at).getTime()) / 60_000)
          : 0;
      const estimate = estimateSmartWaitTime({
        patientsAhead: ahead,
        defaultConsultMins: avgConsultMins,
        completedConsultDurationsMins: completedDurations,
        availableDoctors,
        inConsultationElapsedMins: elapsed,
        hasCalledWaiting: Boolean(called),
      });
      estimated_wait_mins = estimate.estimated_wait_mins;
      is_approximate_wait = estimate.is_approximate;
      wait_confidence = estimate.confidence;
      wait_explanation = estimate.explanation;
    } else if (token.queue_status === 'Called' || token.queue_status === 'In Consultation') {
      patients_ahead = 0;
      queue_position = 0;
      estimated_wait_mins = 0;
      is_approximate_wait = true;
      wait_confidence = 'high';
      wait_explanation = 'Your turn is active now.';
    }

    const tokenMsgs = this.snap.messages
      .filter((m) => m.token_id === token.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const latestMsg = tokenMsgs[tokenMsgs.length - 1] ?? null;

    return {
      id: token.id,
      hospital_id: token.hospital_id,
      department_id: token.department_id,
      department_name: dept?.name ?? 'OPD Department',
      department_code: dept?.code ?? 'T',
      floor_room: dept?.floor_room ?? 'OPD Wing',
      location_code: dept?.location_code ?? 'REC-01',
      room_label: doc?.room_label ?? null,
      doctor_id: token.doctor_id,
      doctor_name: doc?.name ?? null,
      ...(includeStaffDetails
        ? {
            patient_id: token.patient_id,
            patient_reference: patient?.patient_reference ?? 'PT-0000',
            patient_name: patient?.full_name ?? 'Walk-in Patient',
            patient_age: patient?.age,
            visit_reason: patient?.visit_reason,
            priority_note: token.priority_note,
            extended_by_name: token.extended_by_name,
          }
        : includePrivateMeta
          ? {
              patient_id: token.patient_id,
              patient_reference: patient?.patient_reference ?? 'PT-0000',
            }
          : {}),
      token_number: token.token_number,
      queue_status: token.queue_status,
      priority: token.priority,
      priority_category: resolvePriorityCategory(token),
      status_reason: includeStaffDetails || includePrivateMeta ? (token.status_reason ?? null) : null,
      issued_at: token.issued_at,
      called_at: token.called_at,
      grace_expires_at: token.grace_expires_at,
      extension_minutes: token.extension_minutes,
      extension_reason: includeStaffDetails || includePrivateMeta ? token.extension_reason : null,
      extended_by_name: includeStaffDetails ? token.extended_by_name : null,
      consultation_started_at: token.consultation_started_at,
      completed_at: token.completed_at,
      queue_position,
      patients_ahead,
      estimated_wait_mins,
      is_approximate_wait,
      wait_confidence,
      wait_explanation,
      currently_serving: serving?.token_number ?? null,
      total_active_in_dept: deptTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      waiting_count_in_dept: waitingSorted.length,
      avg_consultation_mins: avgConsultMins,
      queue_updated_at: new Date().toISOString(),
      ...(includeStaffDetails || includePrivateMeta
        ? {
            message_count: tokenMsgs.length,
            unread_for_doctor_count: tokenMsgs.filter(
              (m) => m.sender_role === 'Patient' && !m.read_by_doctor,
            ).length,
            unread_for_patient_count: tokenMsgs.filter(
              (m) => m.sender_role !== 'Patient' && !m.read_by_patient,
            ).length,
            latest_message_sender_role: latestMsg?.sender_role ?? null,
            latest_message_preview: latestMsg?.body ?? null,
            latest_message_at: latestMsg?.created_at ?? null,
          }
        : {}),
      is_demo_data: token.is_demo,
      is_demo: token.is_demo,
      registration_source: token.registration_source,
    };
  }

  formatMessage(m: DemoMessageRecord): QueueMessage {
    return {
      ...m,
      delivery_status: 'saved_in_app',
    };
  }

  getSettings(): QueueSettings {
    const s = this.snap.settings;
    return {
      grace_period_seconds: s.grace_period_seconds,
      default_extension_minutes: s.default_extension_minutes,
      auto_no_show_enabled: s.auto_no_show_enabled,
      auto_advance_enabled: s.auto_advance_enabled,
      auto_demo_arrivals_enabled: s.auto_demo_arrivals_enabled,
      demo_arrival_interval_seconds: s.demo_arrival_interval_seconds,
      demo_max_waiting_per_dept: s.demo_max_waiting_per_dept ?? 5,
      demo_max_total_tokens: s.demo_max_total_tokens ?? 45,
      demo_batch_size: s.demo_batch_size ?? 3,
      demo_mode: true,
      hospital_name: s.hospital_name,
      hospital_address: s.hospital_address,
      hospital_contact: s.hospital_contact,
      token_prefix_mode: s.token_prefix_mode,
      allow_walk_in_self_service: s.allow_walk_in_self_service,
    };
  }

  listDepartments(includeInactive = false): Department[] {
    return this.snap.departments
      .filter((d) => includeInactive || d.is_active)
      .map((d) => {
        const dTokens = this.snap.tokens.filter((t) => t.department_id === d.id);
        const waiting = sortWaiting(
          dTokens.filter((t) => t.queue_status === 'Waiting'),
          this.getPriorityRules(),
        );
        const serving =
          dTokens.find((t) => t.queue_status === 'In Consultation') ??
          dTokens.find((t) => t.queue_status === 'Called') ??
          null;
        return {
          ...d,
          waiting_count: waiting.length,
          active_count: dTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
          completed_today: dTokens.filter((t) => t.queue_status === 'Completed').length,
          no_show_today: dTokens.filter((t) => t.queue_status === 'No Show').length,
          doctor_count: this.snap.accounts.filter(
            (a) => a.role === 'Doctor' && a.department_id === d.id && a.is_active,
          ).length,
          currently_serving: serving?.token_number ?? null,
          next_token: waiting[0]?.token_number ?? null,
          estimated_wait_mins: waiting.length * d.avg_consultation_mins,
        };
      });
  }

  getDisplayBoard(): DisplayDepartmentCard[] {
    this.applyGraceSweep();
    return this.snap.departments
      .filter((d) => d.is_active)
      .map((d) => {
        const dTokens = this.snap.tokens.filter((t) => t.department_id === d.id);
        const inConsult = dTokens.find((t) => t.queue_status === 'In Consultation') ?? null;
        const called = dTokens.filter((t) => t.queue_status === 'Called');
        const waiting = sortWaiting(
          dTokens.filter((t) => t.queue_status === 'Waiting'),
          this.getPriorityRules(),
        );
        const serving = inConsult ?? called[0] ?? null;
        return {
          department_id: d.id,
          department_name: d.name,
          department_code: d.code,
          floor_room: d.floor_room,
          currently_serving: serving
            ? {
                token_number: serving.token_number,
                queue_status: serving.queue_status,
                priority: serving.priority,
              }
            : null,
          next_token: waiting[0]
            ? { token_number: waiting[0].token_number, priority: waiting[0].priority }
            : null,
          called_tokens: called.map((t) => ({ token_number: t.token_number, priority: t.priority })),
          upcoming_tokens: waiting.slice(0, 6).map((t) => ({
            token_number: t.token_number,
            priority: t.priority,
          })),
          waiting_count: waiting.length,
          estimated_wait_mins: waiting.length * d.avg_consultation_mins,
        };
      });
  }

  // Register a token (walk-in self-service or reception desk)
  registerToken(params: {
    full_name: string;
    age: number;
    phone: string;
    department_id: string;
    visit_reason?: string;
    priority?: 'Standard' | 'Emergency';
    priority_category?: PriorityCategory;
    priority_note?: string;
    registration_source: 'Self-Service' | 'Reception';
    doctor_id?: string | null;
    account_id?: string | null;
    patient_reference?: string;
  }): { token: QueueToken; tracking_token: string; patient_reference: string; patient_id: string } {
    this.applyGraceSweep();
    const dept = this.getDept(params.department_id);
    if (!dept || !dept.is_active) {
      throw new DemoDbError(404, 'DEPARTMENT_NOT_FOUND', 'Selected department is not active.');
    }

    const nowIso = new Date().toISOString();
    const existingPatient = params.account_id
      ? this.snap.patients.find((p) => p.account_id === params.account_id)
      : undefined;

    let patient = existingPatient;
    if (!patient) {
      const refNum = 2100 + this.snap.patients.length + 1;
      const requestedRef = params.patient_reference?.trim();
      const patientRef =
        requestedRef && !this.snap.patients.some((p) => p.patient_reference === requestedRef)
          ? requestedRef
          : `PT-${refNum}`;
      patient = {
        id: randomId('pat'),
        patient_reference: patientRef,
        full_name: params.full_name.trim(),
        age: Math.max(0, Math.min(120, Math.round(params.age))),
        phone: params.phone.trim(),
        visit_reason: params.visit_reason?.trim() || 'OPD consultation',
        account_id: params.account_id ?? null,
        is_demo: true,
        created_at: nowIso,
      };
      this.snap.patients.push(patient);
    }

    const seq = (dept.last_token_seq || 0) + 1;
    dept.last_token_seq = seq;
    const tokenNumber =
      this.snap.settings.token_prefix_mode === 'Sequential'
        ? `OPD-${String(seq).padStart(3, '0')}`
        : `${dept.code}-${String(seq).padStart(3, '0')}`;

    const assignedDocId =
      params.doctor_id !== undefined
        ? params.doctor_id
        : (this.snap.accounts.find(
            (a) => a.role === 'Doctor' && a.department_id === dept.id && a.is_active,
          )?.id ?? null);

    const newToken: DemoTokenRecord = {
      id: randomId('tok'),
      hospital_id: DEMO_HOSPITAL.id,
      department_id: dept.id,
      doctor_id: assignedDocId,
      patient_id: patient.id,
      token_number: tokenNumber,
      tracking_token: randomTrackingToken(),
      queue_status: 'Waiting',
      // Security: Self-Service patients may NEVER assign themselves Emergency/Priority status
      priority:
        params.registration_source !== 'Self-Service' && params.priority === 'Emergency'
          ? 'Emergency'
          : 'Standard',
      priority_category:
        params.registration_source !== 'Self-Service'
          ? params.priority === 'Emergency'
            ? 'Emergency'
            : (params.priority_category ?? 'Standard')
          : 'Standard',
      priority_note:
        params.registration_source !== 'Self-Service'
          ? params.priority_note?.trim() || undefined
          : undefined,
      status_reason: null,
      issued_at: nowIso,
      called_at: null,
      grace_expires_at: null,
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: params.registration_source,
      is_demo: true,
    };
    this.snap.tokens.push(newToken);
    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: newToken.id,
      previous_status: null,
      new_status: 'Waiting',
      changed_by_name:
        params.registration_source === 'Reception' ? 'Reception Desk' : 'Self-Service Registration',
      changed_at: nowIso,
    });
    this.pushNotification({
      recipient_role: 'Patient',
      recipient_id: patient.id,
      department_id: dept.id,
      token_id: newToken.id,
      token_number: newToken.token_number,
      title: `Token ${newToken.token_number} Issued`,
      body: `You are queued for ${dept.name} (${dept.floor_room}).`,
      kind: 'status',
    });

    return {
      token: this.formatToken(newToken, false, true),
      tracking_token: newToken.tracking_token,
      patient_reference: patient.patient_reference,
      patient_id: patient.id,
    };
  }

  getPublicDemoSlips() {
    return this.snap.tokens
      .filter((t) => ACTIVE_STATUSES.has(t.queue_status))
      .slice(0, 6)
      .map((t) => {
        const dept = this.getDept(t.department_id);
        return {
          token_number: t.token_number,
          department_name: dept?.name ?? 'OPD Department',
          queue_status: t.queue_status,
          tracking_token: t.tracking_token,
        };
      });
  }

  trackByCredential(trackingToken: string): {
    token: QueueToken;
    history: QueueStatusHistoryEntry[];
    messages: QueueMessage[];
    grace_settings: QueueSettings;
  } {
    this.applyGraceSweep();
    const token = this.snap.tokens.find((t) => t.tracking_token === trackingToken);
    if (!token) {
      throw new DemoDbError(404, 'INVALID_TRACKING_TOKEN', 'Tracking link not found or expired.');
    }
    const history = this.snap.status_history
      .filter((h) => h.token_id === token.id)
      .sort((a, b) => new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime());
    const messages = this.snap.messages
      .filter((m) => m.token_id === token.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((m) => this.formatMessage(m));
    return {
      token: this.formatToken(token, false, true),
      history,
      messages,
      grace_settings: this.getSettings(),
    };
  }

  lookupPublicStatus(tokenNumber: string): { token: QueueToken; privacy_mode: string } {
    this.applyGraceSweep();
    const key = tokenNumber.trim().toUpperCase();
    const matches = this.snap.tokens
      .filter((t) => t.token_number.toUpperCase() === key)
      .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());
    const token = matches.find((t) => ACTIVE_STATUSES.has(t.queue_status)) ?? matches[0];
    if (!token) {
      throw new DemoDbError(404, 'TOKEN_NOT_FOUND', `No active token found matching "${key}".`);
    }
    return {
      token: this.formatToken(token, false, false),
      privacy_mode: 'public-status-only',
    };
  }

  postPatientMessageByTracking(trackingToken: string, body: string): QueueMessage {
    const token = this.snap.tokens.find((t) => t.tracking_token === trackingToken);
    if (!token) {
      throw new DemoDbError(404, 'INVALID_TRACKING_TOKEN', 'Tracking link not found.');
    }
    const patient = this.getPatient(token.patient_id);
    const senderName = `Patient (${token.token_number})`;
    return this.createMessageRecord(token, 'Patient', patient?.account_id ?? null, senderName, body);
  }

  private createMessageRecord(
    token: DemoTokenRecord,
    senderRole: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin',
    senderId: string | null,
    senderName: string,
    rawBody: string,
  ): QueueMessage {
    const body = rawBody.trim();
    if (!body || body.length > 280) {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Message must be between 1 and 280 characters.');
    }
    if (
      senderRole === 'Patient' &&
      !ACTIVE_STATUSES.has(token.queue_status) &&
      token.queue_status !== 'Skipped' &&
      token.queue_status !== 'No Show'
    ) {
      throw new DemoDbError(409, 'TOKEN_CLOSED', 'Messaging is closed for completed or cancelled tokens.');
    }

    const nowIso = new Date().toISOString();
    const msg: DemoMessageRecord = {
      id: randomId('msg'),
      token_id: token.id,
      patient_id: token.patient_id,
      doctor_id: token.doctor_id,
      department_id: token.department_id,
      sender_id: senderId,
      sender_role: senderRole,
      sender_name: senderName,
      body,
      simulated: true,
      read_by_doctor: senderRole !== 'Patient',
      read_by_patient: senderRole === 'Patient',
      created_at: nowIso,
    };
    this.snap.messages.push(msg);

    if (senderRole === 'Patient') {
      const targetDocId =
        token.doctor_id ??
        this.snap.accounts.find(
          (a) => a.role === 'Doctor' && a.department_id === token.department_id && a.is_active,
        )?.id ??
        null;
      this.pushNotification({
        recipient_role: 'Doctor',
        recipient_id: targetDocId,
        department_id: token.department_id,
        token_id: token.id,
        token_number: token.token_number,
        title: `New message from ${senderName}`,
        body,
        kind: 'message',
      });
    } else {
      this.pushNotification({
        recipient_role: 'Patient',
        recipient_id: token.patient_id,
        department_id: token.department_id,
        token_id: token.id,
        token_number: token.token_number,
        title: `Reply from ${senderName} (${token.token_number})`,
        body,
        kind: 'message',
      });
    }

    return this.formatMessage(msg);
  }

  // =====================================================================
  // PATIENT PORTAL (STRICT ACCOUNT-LEVEL VISIBILITY)
  // =====================================================================
  getPatientPortalData(user: AuthUser): {
    patient: PatientRecord;
    tokens: (QueueToken & { tracking_token: string })[];
    appointments: AppointmentRecord[];
    notifications: DemoNotification[];
    messages_by_token: Record<string, QueueMessage[]>;
  } {
    if (user.role !== 'Patient') {
      throw new DemoDbError(403, 'FORBIDDEN', 'Patient portal requires a patient account.');
    }
    this.applyGraceSweep();
    const patientId = this.resolvePatientIdForUser(user);
    const patient = this.getPatient(patientId);
    if (!patient) {
      throw new DemoDbError(404, 'PATIENT_NOT_FOUND', 'No patient record linked to this account.');
    }

    const ownTokens = this.snap.tokens
      .filter((t) => t.patient_id === patient.id)
      .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());

    const messages_by_token: Record<string, QueueMessage[]> = {};
    for (const tok of ownTokens) {
      messages_by_token[tok.id] = this.snap.messages
        .filter((m) => m.token_id === tok.id)
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map((m) => this.formatMessage(m));
    }

    const ownAppointments = this.snap.appointments
      .filter((a) => a.patient_id === patient.id)
      .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
      .map((a) => this.formatAppointment(a));

    const ownNotifications = this.snap.notifications
      .filter((n) => n.recipient_role === 'Patient' && n.recipient_id === patient.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return {
      patient: { ...patient },
      tokens: ownTokens.map((t) => ({
        ...this.formatToken(t, false, true),
        tracking_token: t.tracking_token,
      })),
      appointments: ownAppointments,
      notifications: ownNotifications,
      messages_by_token,
    };
  }

  sendPatientPortalMessage(user: AuthUser, tokenId: string, body: string): QueueMessage {
    if (user.role !== 'Patient') {
      throw new DemoDbError(403, 'FORBIDDEN', 'Only patients can send patient messages.');
    }
    const patientId = this.resolvePatientIdForUser(user);
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (token.patient_id !== patientId) {
      throw new DemoDbError(403, 'FORBIDDEN', 'You can only message your own assigned doctor.');
    }
    return this.createMessageRecord(
      token,
      'Patient',
      user.id,
      `${user.name} (${token.token_number})`,
      body,
    );
  }

  markPatientMessagesRead(user: AuthUser, tokenId: string): void {
    const patientId = this.resolvePatientIdForUser(user);
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token || token.patient_id !== patientId) return;
    for (const m of this.snap.messages) {
      if (m.token_id === token.id && m.sender_role !== 'Patient') {
        m.read_by_patient = true;
      }
    }
    for (const n of this.snap.notifications) {
      if (n.recipient_role === 'Patient' && n.recipient_id === patientId && n.token_id === token.id) {
        n.is_read = true;
      }
    }
  }

  // =====================================================================
  // STAFF / DOCTOR QUEUE MANAGEMENT (STRICT ROLE & DEPARTMENT SCOPING)
  // =====================================================================
  private assertStaffRole(user: AuthUser, allowed: UserRole[]): void {
    if (!allowed.includes(user.role)) {
      throw new DemoDbError(403, 'FORBIDDEN', `Role "${user.role}" cannot perform this action.`);
    }
  }

  getStaffQueues(user: AuthUser, deptFilterId?: string | null) {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    this.applyGraceSweep();
    const scopedDeptId =
      user.role === 'Doctor'
        ? user.department_id
        : deptFilterId && deptFilterId.trim()
          ? deptFilterId.trim()
          : null;

    const filtered = scopedDeptId
      ? this.snap.tokens.filter((t) => t.department_id === scopedDeptId)
      : this.snap.tokens;

    const in_consultation = filtered
      .filter((t) => t.queue_status === 'In Consultation')
      .sort(
        (a, b) =>
          new Date(b.consultation_started_at ?? b.called_at ?? b.issued_at).getTime() -
          new Date(a.consultation_started_at ?? a.called_at ?? a.issued_at).getTime(),
      )
      .map((t) => this.formatToken(t, true));

    const called = filtered
      .filter((t) => t.queue_status === 'Called')
      .sort(
        (a, b) =>
          new Date(a.called_at ?? a.issued_at).getTime() -
          new Date(b.called_at ?? b.issued_at).getTime(),
      )
      .map((t) => this.formatToken(t, true));

    const waiting = sortWaiting(
      filtered.filter((t) => t.queue_status === 'Waiting'),
      this.getPriorityRules(),
    ).map((t) => this.formatToken(t, true));

    const completed = filtered
      .filter(
        (t) =>
          t.queue_status === 'Completed' ||
          t.queue_status === 'Skipped' ||
          t.queue_status === 'No Show' ||
          t.queue_status === 'Cancelled',
      )
      .sort(
        (a, b) =>
          new Date(b.completed_at ?? b.issued_at).getTime() -
          new Date(a.completed_at ?? a.issued_at).getTime(),
      )
      .map((t) => this.formatToken(t, true));

    const dept = scopedDeptId ? this.getDept(scopedDeptId) : null;
    return {
      department: dept ? this.listDepartments(true).find((d) => d.id === dept.id) ?? null : null,
      in_consultation,
      called,
      waiting,
      completed,
      grace_settings: this.getSettings(),
    };
  }

  getTokenMessagesForStaff(user: AuthUser, tokenIdOrNumber: string): QueueMessage[] {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const key = tokenIdOrNumber.trim();
    const token = this.snap.tokens.find(
      (t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase(),
    );
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only access messages for their assigned department.',
      );
    }

    // Mark patient messages as read when doctor opens the conversation
    if (user.role === 'Doctor' || user.role === 'Admin') {
      for (const m of this.snap.messages) {
        if (m.token_id === token.id && m.sender_role === 'Patient') {
          m.read_by_doctor = true;
        }
      }
      for (const n of this.snap.notifications) {
        if (n.recipient_role === 'Doctor' && n.token_id === token.id) {
          n.is_read = true;
        }
      }
    }

    return this.snap.messages
      .filter((m) => m.token_id === token.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((m) => this.formatMessage(m));
  }

  postTokenMessageForStaff(user: AuthUser, tokenIdOrNumber: string, body: string): QueueMessage {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const key = tokenIdOrNumber.trim();
    const token = this.snap.tokens.find(
      (t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase(),
    );
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only message patients in their assigned department.',
      );
    }
    const senderRole = user.role === 'Patient' ? 'Receptionist' : user.role;
    const saved = this.createMessageRecord(token, senderRole, user.id, user.name, body);
    this.recordAudit(user, `Sent in-app message for token ${token.token_number}`, 'QueueMessage', saved.id);
    return saved;
  }

  callNext(user: AuthUser, departmentId: string): QueueToken {
    this.assertStaffRole(user, ['Doctor', 'Admin']);
    this.applyGraceSweep();
    const dept = this.getDept(departmentId);
    if (!dept) throw new DemoDbError(404, 'NOT_FOUND', 'Department not found.');
    if (user.role === 'Doctor' && user.department_id !== dept.id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'You can only call patients in your assigned department.',
      );
    }
    const waiting = sortWaiting(
      this.snap.tokens.filter((t) => t.department_id === dept.id && t.queue_status === 'Waiting'),
      this.getPriorityRules(),
    );
    if (waiting.length === 0) {
      throw new DemoDbError(409, 'QUEUE_EMPTY', `No waiting tokens in ${dept.name}.`);
    }
    const nextToken = waiting[0];
    const nowIso = new Date().toISOString();
    nextToken.queue_status = 'Called';
    if (user.role === 'Doctor' && !nextToken.doctor_id) {
      nextToken.doctor_id = user.id;
    }
    nextToken.called_at = nowIso;
    nextToken.grace_expires_at = new Date(
      Date.now() + this.snap.settings.grace_period_seconds * 1000,
    ).toISOString();
    nextToken.extension_minutes = 0;
    nextToken.extension_reason = null;
    nextToken.extended_by_name = null;
    nextToken.consultation_started_at = null;
    nextToken.completed_at = null;
    nextToken.status_reason = `Called to ${dept.floor_room}`;

    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: nextToken.id,
      previous_status: 'Waiting',
      new_status: 'Called',
      changed_by_name: `${user.name} (${user.role})`,
      note: nextToken.status_reason,
      changed_at: nowIso,
    });
    this.createMessageRecord(
      nextToken,
      user.role === 'Admin' ? 'Admin' : 'Doctor',
      user.id,
      user.name,
      `Your token ${nextToken.token_number} has been called to ${dept.floor_room}. Are you available?`,
    );
    this.recordAudit(user, `Called next token ${nextToken.token_number} in ${dept.name}`, 'QueueToken', nextToken.id);
    return this.formatToken(nextToken, true);
  }

  updateTokenStatus(
    user: AuthUser,
    tokenId: string,
    payload: {
      queue_status?: TokenStatus;
      priority?: 'Standard' | 'Emergency';
      priority_category?: PriorityCategory;
      priority_note?: string;
      note?: string;
    },
  ): QueueToken {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    this.applyGraceSweep();
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only update tokens in their assigned department.',
      );
    }

    const prevStatus = token.queue_status;
    const nowIso = new Date().toISOString();

    if (payload.queue_status && payload.queue_status === token.queue_status) {
      throw new DemoDbError(
        409,
        payload.queue_status === 'Cancelled' ? 'ALREADY_CANCELLED' : 'INVALID_STATE_TRANSITION',
        `Token ${token.token_number} is already marked "${token.queue_status}".`,
      );
    }

    if (payload.queue_status && payload.queue_status !== token.queue_status) {
      const allowed = ALLOWED_TRANSITIONS[prevStatus] ?? [];
      if (!allowed.includes(payload.queue_status)) {
        const hint =
          allowed.length > 0
            ? ` Allowed next states: ${allowed.join(', ')}.`
            : ' This is a terminal state.';
        throw new DemoDbError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot move token from "${prevStatus}" to "${payload.queue_status}".${hint}`,
        );
      }

      if (payload.queue_status === 'In Consultation') {
        const conflict = this.snap.tokens.find(
          (t) =>
            t.id !== token.id &&
            t.queue_status === 'In Consultation' &&
            (t.department_id === token.department_id ||
              (user.role === 'Doctor' && t.doctor_id === user.id)),
        );
        if (conflict) {
          throw new DemoDbError(
            409,
            'ACTIVE_CONSULTATION_EXISTS',
            `Token ${conflict.token_number} is already in consultation. Complete or cancel it before starting ${token.token_number}.`,
          );
        }
      }
    }

    if (
      (payload.priority && payload.priority !== token.priority) ||
      (payload.priority_category && payload.priority_category !== resolvePriorityCategory(token))
    ) {
      if (!ACTIVE_STATUSES.has(token.queue_status)) {
        throw new DemoDbError(
          409,
          'TOKEN_CLOSED',
          'Priority can only be changed on active tokens.',
        );
      }
      const wantsEmergency =
        payload.priority === 'Emergency' || payload.priority_category === 'Emergency';
      if (wantsEmergency && user.role !== 'Doctor' && user.role !== 'Admin') {
        throw new DemoDbError(
          403,
          'EMERGENCY_AUTH_REQUIRED',
          'Only doctors or administrators can assign emergency priority.',
        );
      }
      if (wantsEmergency) {
        token.priority = 'Emergency';
        token.priority_category = 'Emergency';
        token.priority_note = payload.priority_note?.trim() || undefined;
      } else {
        token.priority = 'Standard';
        token.priority_category = payload.priority_category ?? 'Standard';
        token.priority_note =
          token.priority_category !== 'Standard'
            ? payload.priority_note?.trim() || undefined
            : undefined;
      }
      this.recordAudit(
        user,
        `Set token ${token.token_number} priority to ${token.priority_category}`,
        'QueueToken',
        token.id,
      );
    }

    if (payload.queue_status && payload.queue_status !== token.queue_status) {
      const nextStatus = payload.queue_status;
      token.queue_status = nextStatus;
      const cleanNote = payload.note?.trim();
      token.status_reason = cleanNote || (nextStatus === 'Cancelled' ? `Cancelled by ${user.role}` : nextStatus === 'Called' ? `Called by ${user.role}` : 'Consultation started');

      if (nextStatus === 'Called') {
        token.called_at = nowIso;
        token.grace_expires_at = new Date(
          Date.now() + this.snap.settings.grace_period_seconds * 1000,
        ).toISOString();
        token.extension_minutes = 0;
        token.extension_reason = null;
        token.extended_by_name = null;
        token.consultation_started_at = null;
        token.completed_at = null;
        this.createMessageRecord(
          token,
          user.role === 'Patient' ? 'Receptionist' : user.role,
          user.id,
          user.name,
          `Your token ${token.token_number} has been called. Please proceed within ${Math.round((this.snap.settings.grace_period_seconds / 60) * 10) / 10} minute(s).`,
        );
      } else if (nextStatus === 'In Consultation') {
        if (!token.called_at) token.called_at = nowIso;
        if (user.role === 'Doctor') token.doctor_id = user.id;
        token.grace_expires_at = null;
        token.consultation_started_at = nowIso;
        token.completed_at = null;
        if (!cleanNote) token.status_reason = 'Consultation started';
      } else if (
        nextStatus === 'Completed' ||
        nextStatus === 'Cancelled' ||
        nextStatus === 'No Show' ||
        nextStatus === 'Skipped'
      ) {
        token.grace_expires_at = null;
        token.completed_at = nowIso;
      } else if (nextStatus === 'Waiting') {
        token.grace_expires_at = null;
        token.completed_at = null;
      }

      this.snap.status_history.push({
        id: randomId('hist'),
        token_id: token.id,
        previous_status: prevStatus,
        new_status: nextStatus,
        changed_by_name: `${user.name} (${user.role})`,
        note: cleanNote || token.status_reason || undefined,
        changed_at: nowIso,
      });
      this.pushNotification({
        recipient_role: 'Patient',
        recipient_id: token.patient_id,
        department_id: token.department_id,
        token_id: token.id,
        token_number: token.token_number,
        title: `Token ${token.token_number}: ${nextStatus}`,
        body: cleanNote || token.status_reason || `Your token status changed to ${nextStatus}.`,
        kind: 'status',
      });
      this.recordAudit(
        user,
        `Updated token ${token.token_number} from ${prevStatus} to ${nextStatus}`,
        'QueueToken',
        token.id,
      );
    }

    return this.formatToken(token, true);
  }

  extendToken(user: AuthUser, tokenId: string, minutes: number, reason: string): QueueToken {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    this.applyGraceSweep();
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only extend tokens in their assigned department.',
      );
    }
    if (!EXTENDABLE_STATUSES.has(token.queue_status)) {
      throw new DemoDbError(
        409,
        'INVALID_EXTEND_STATUS',
        `Cannot extend wait for token in "${token.queue_status}" status.`,
      );
    }
    const mins = Math.max(1, Math.min(30, Math.round(minutes)));
    const prevStatus = token.queue_status;
    const baseMs =
      prevStatus === 'Called' && token.grace_expires_at
        ? Math.max(Date.now(), new Date(token.grace_expires_at).getTime())
        : Date.now();
    const nowIso = new Date().toISOString();
    token.queue_status = 'Called';
    token.called_at = token.called_at ?? nowIso;
    token.grace_expires_at = new Date(baseMs + mins * 60_000).toISOString();
    token.extension_minutes = (token.extension_minutes || 0) + mins;
    token.extension_reason = reason.trim();
    token.extended_by_name = user.name;
    token.completed_at = null;
    token.status_reason = `Extended +${mins}m (${reason.trim()})`;

    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: token.id,
      previous_status: prevStatus,
      new_status: 'Called',
      changed_by_name: `${user.name} (${user.role})`,
      note: token.status_reason,
      changed_at: nowIso,
    });
    this.createMessageRecord(
      token,
      user.role === 'Patient' ? 'Receptionist' : user.role,
      user.id,
      user.name,
      `Your waiting allowance for token ${token.token_number} was extended by +${mins} minute(s): ${reason.trim()}.`,
    );
    this.recordAudit(user, `Extended token ${token.token_number} by +${mins}m`, 'QueueToken', token.id);
    return this.formatToken(token, true);
  }

  requeueToken(user: AuthUser, tokenId: string, reason = 'Returned to waiting queue'): QueueToken {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    this.applyGraceSweep();
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only re-queue tokens in their assigned department.',
      );
    }
    if (token.queue_status !== 'Skipped' && token.queue_status !== 'No Show') {
      throw new DemoDbError(
        409,
        'INVALID_REQUEUE_STATUS',
        'Only Skipped or No Show tokens can be returned to the Waiting queue.',
      );
    }
    const prevStatus = token.queue_status;
    const nowIso = new Date().toISOString();
    token.queue_status = 'Waiting';
    token.called_at = null;
    token.grace_expires_at = null;
    token.extension_minutes = 0;
    token.extension_reason = null;
    token.extended_by_name = null;
    token.consultation_started_at = null;
    token.completed_at = null;
    token.status_reason = reason;

    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: token.id,
      previous_status: prevStatus,
      new_status: 'Waiting',
      changed_by_name: `${user.name} (${user.role})`,
      note: reason,
      changed_at: nowIso,
    });
    this.createMessageRecord(
      token,
      user.role === 'Patient' ? 'Receptionist' : user.role,
      user.id,
      user.name,
      `Your token ${token.token_number} has been placed back in the Waiting queue (${reason}).`,
    );
    this.recordAudit(user, `Re-queued token ${token.token_number} to Waiting`, 'QueueToken', token.id);
    return this.formatToken(token, true);
  }

  // =====================================================================
  // APPOINTMENTS & PATIENTS
  // =====================================================================
  formatAppointment(a: DemoAppointmentRecord): AppointmentRecord {
    const pat = this.getPatient(a.patient_id);
    const dept = this.getDept(a.department_id);
    const doc = this.getAccount(a.doctor_id);
    const tok = a.linked_token_id ? this.snap.tokens.find((t) => t.id === a.linked_token_id) : undefined;
    return {
      ...a,
      patient_reference: pat?.patient_reference ?? 'PT-0000',
      patient_name: pat?.full_name ?? 'Patient',
      department_name: dept?.name ?? 'OPD Department',
      doctor_name: doc?.name ?? null,
      linked_token_number: tok?.token_number ?? null,
    };
  }

  listAppointments(user: AuthUser, status?: string | null): AppointmentRecord[] {
    if (user.role === 'Patient') {
      const patientId = this.resolvePatientIdForUser(user);
      return this.snap.appointments
        .filter((a) => a.patient_id === patientId && (!status || a.status === status))
        .map((a) => this.formatAppointment(a));
    }
    if (user.role === 'Doctor') {
      return this.snap.appointments
        .filter(
          (a) =>
            (a.department_id === user.department_id || a.doctor_id === user.id) &&
            (!status || a.status === status),
        )
        .map((a) => this.formatAppointment(a));
    }
    return this.snap.appointments
      .filter((a) => !status || a.status === status)
      .map((a) => this.formatAppointment(a));
  }

  createAppointment(
    user: AuthUser,
    input: {
      patient_name: string;
      patient_phone?: string;
      age: number;
      department_id: string;
      doctor_id?: string | null;
      scheduled_at: string;
      reason: string;
    },
  ): AppointmentRecord {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    if (user.role === 'Doctor' && user.department_id !== input.department_id) {
      throw new DemoDbError(
        403,
        'DEPARTMENT_FORBIDDEN',
        'Doctors can only schedule appointments in their assigned department.',
      );
    }
    const nowIso = new Date().toISOString();
    const patient: DemoPatientRecord = {
      id: randomId('pat'),
      patient_reference: `PT-${2100 + this.snap.patients.length + 1}`,
      full_name: input.patient_name.trim(),
      age: Number(input.age) || 30,
      phone: input.patient_phone?.trim() || '555-0199',
      visit_reason: input.reason.trim(),
      is_demo: true,
      created_at: nowIso,
    };
    this.snap.patients.push(patient);
    const apt: DemoAppointmentRecord = {
      id: randomId('apt'),
      hospital_id: DEMO_HOSPITAL.id,
      patient_id: patient.id,
      department_id: input.department_id,
      doctor_id: input.doctor_id || null,
      scheduled_at: input.scheduled_at,
      status: 'Scheduled',
      reason: input.reason.trim(),
      is_demo: true,
      created_at: nowIso,
      updated_at: nowIso,
    };
    this.snap.appointments.unshift(apt);
    this.recordAudit(user, `Scheduled appointment for ${patient.full_name}`, 'Appointment', apt.id);
    return this.formatAppointment(apt);
  }

  updateAppointment(
    user: AuthUser,
    id: string,
    payload: { status: AppointmentStatus; check_in_token?: boolean },
  ): AppointmentRecord & { issued_token?: QueueToken } {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const apt = this.snap.appointments.find((a) => a.id === id);
    if (!apt) throw new DemoDbError(404, 'NOT_FOUND', 'Appointment not found.');
    if (user.role === 'Doctor' && user.department_id !== apt.department_id) {
      throw new DemoDbError(403, 'DEPARTMENT_FORBIDDEN', 'Out of department scope.');
    }
    apt.status = payload.status;
    apt.updated_at = new Date().toISOString();
    let issued_token: QueueToken | undefined;
    if (payload.check_in_token && !apt.linked_token_id) {
      const pat = this.getPatient(apt.patient_id);
      const dept = this.getDept(apt.department_id);
      if (pat && dept) {
        const seq = (dept.last_token_seq || 0) + 1;
        dept.last_token_seq = seq;
        const tok: DemoTokenRecord = {
          id: randomId('tok'),
          hospital_id: DEMO_HOSPITAL.id,
          department_id: dept.id,
          doctor_id: apt.doctor_id,
          patient_id: pat.id,
          token_number: `${dept.code}-${String(seq).padStart(3, '0')}`,
          tracking_token: randomTrackingToken(),
          queue_status: 'Waiting',
          priority: 'Standard',
          issued_at: new Date().toISOString(),
          called_at: null,
          grace_expires_at: null,
          extension_minutes: 0,
          extension_reason: null,
          extended_by_name: null,
          consultation_started_at: null,
          completed_at: null,
          registration_source: 'Reception',
          is_demo: true,
        };
        this.snap.tokens.push(tok);
        apt.linked_token_id = tok.id;
        issued_token = this.formatToken(tok, true);
      }
    }
    this.recordAudit(user, `Updated appointment ${apt.id} to ${apt.status}`, 'Appointment', apt.id);
    return { ...this.formatAppointment(apt), ...(issued_token ? { issued_token } : {}) };
  }

  listPatients(user: AuthUser, query?: string): PatientRecord[] {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const q = query?.trim().toLowerCase() ?? '';
    return this.snap.patients
      .map((p) => {
        const pTokens = this.snap.tokens
          .filter((t) => t.patient_id === p.id)
          .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());
        const latest = pTokens[0];
        const dept = latest ? this.getDept(latest.department_id) : undefined;
        return {
          ...p,
          latest_token_number: latest?.token_number ?? null,
          latest_status: latest?.queue_status ?? null,
          latest_department_name: dept?.name ?? null,
          latest_department_id: latest?.department_id ?? null,
          total_tokens: pTokens.length,
        };
      })
      .filter((p) => {
        if (user.role === 'Doctor' && p.latest_department_id !== user.department_id) return false;
        if (!q) return true;
        return `${p.full_name} ${p.patient_reference} ${p.phone} ${p.latest_token_number ?? ''}`
          .toLowerCase()
          .includes(q);
      });
  }

  getPatientDetail(user: AuthUser, id: string): PatientDetail {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const pat = this.getPatient(id);
    if (!pat) throw new DemoDbError(404, 'NOT_FOUND', 'Patient not found.');
    const pTokens = this.snap.tokens
      .filter((t) => t.patient_id === pat.id)
      .map((t) => this.formatToken(t, true));
    const pApts = this.snap.appointments
      .filter((a) => a.patient_id === pat.id)
      .map((a) => this.formatAppointment(a));
    return { patient: { ...pat }, tokens: pTokens, appointments: pApts };
  }

  updatePatient(
    user: AuthUser,
    id: string,
    payload: { full_name?: string; age?: number; phone?: string; visit_reason?: string },
  ): PatientRecord {
    this.assertStaffRole(user, ['Receptionist', 'Admin']);
    const pat = this.getPatient(id);
    if (!pat) throw new DemoDbError(404, 'NOT_FOUND', 'Patient not found.');
    if (payload.full_name) pat.full_name = payload.full_name.trim();
    if (typeof payload.age === 'number') pat.age = payload.age;
    if (payload.phone) pat.phone = payload.phone.trim();
    if (payload.visit_reason !== undefined) pat.visit_reason = payload.visit_reason.trim();
    this.recordAudit(user, `Updated patient ${pat.full_name}`, 'Patient', pat.id);
    return { ...pat };
  }

  // =====================================================================
  // ADMIN, DOCTORS, STAFF, SETTINGS & ANALYTICS
  // =====================================================================
  getAdminOverview(user: AuthUser): AdminOverviewStats {
    this.assertStaffRole(user, ['Admin']);
    this.applyGraceSweep();
    const docs = this.snap.accounts.filter((a) => a.role === 'Doctor');
    const staff = this.snap.accounts.filter((a) => a.role !== 'Patient');
    const toks = this.snap.tokens;
    return {
      storage: {
        mode: 'demo-memory',
        persistent: true,
        provider: 'Browser IndexedDB (Local Demo DB)',
        connected: true,
        message:
          'All demo accounts, appointments, queue tokens, messages, and notifications persist locally in IndexedDB across refreshes, logouts, and browser restarts.',
      },
      hospital: {
        id: DEMO_HOSPITAL.id,
        name: this.snap.settings.hospital_name,
        address: this.snap.settings.hospital_address,
        contact: this.snap.settings.hospital_contact,
      },
      total_patients: this.snap.patients.length,
      demo_patients: this.snap.patients.filter((p) => p.is_demo).length,
      real_patients: this.snap.patients.filter((p) => !p.is_demo).length,
      total_departments: this.snap.departments.length,
      active_departments: this.snap.departments.filter((d) => d.is_active).length,
      total_doctors: docs.length,
      available_doctors: docs.filter(
        (d) => d.is_active && d.availability_status !== 'Off Duty',
      ).length,
      total_staff: staff.length,
      active_staff: staff.filter((s) => s.is_active).length,
      total_tokens: toks.length,
      active_tokens: toks.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      waiting_tokens: toks.filter((t) => t.queue_status === 'Waiting').length,
      called_tokens: toks.filter((t) => t.queue_status === 'Called').length,
      in_consultation_tokens: toks.filter((t) => t.queue_status === 'In Consultation').length,
      completed_tokens: toks.filter((t) => t.queue_status === 'Completed').length,
      skipped_tokens: toks.filter((t) => t.queue_status === 'Skipped').length,
      no_show_tokens: toks.filter((t) => t.queue_status === 'No Show').length,
      appointments_pending: this.snap.appointments.filter((a) => a.status === 'Scheduled').length,
      avg_wait_mins: 11,
      realtime_clients: 1,
      recent_audits: this.snap.audit_logs.slice(0, 10),
    };
  }

  getDepartmentAnalytics(user: AuthUser): DepartmentAnalyticsRow[] {
    this.assertStaffRole(user, ['Admin']);
    return this.snap.departments.map((d) => {
      const toks = this.snap.tokens.filter((t) => t.department_id === d.id);
      const waiting = toks.filter((t) => t.queue_status === 'Waiting').length;
      const noShow = toks.filter((t) => t.queue_status === 'No Show').length;
      const cancelled = toks.filter((t) => t.queue_status === 'Cancelled').length;
      return {
        department_id: d.id,
        department_name: d.name,
        department_code: d.code,
        total_registered: toks.length,
        active_tokens: toks.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
        waiting_tokens: waiting,
        completed_consultations: toks.filter((t) => t.queue_status === 'Completed').length,
        no_show_tokens: noShow,
        cancelled_or_no_show: noShow + cancelled,
        avg_wait_mins: waiting * d.avg_consultation_mins,
        avg_consultation_mins: d.avg_consultation_mins,
      };
    });
  }

  getPatientFlowAnalytics(user: AuthUser): { hourly: HourlyFlowPoint[]; daily: DailyFlowPoint[] } {
    this.assertStaffRole(user, ['Admin']);
    const total = this.snap.tokens.length;
    const comp = this.snap.tokens.filter((t) => t.queue_status === 'Completed').length;
    return {
      hourly: [
        { hour: '09:00', registrations: Math.max(3, Math.round(total * 0.2)), completed: Math.max(1, Math.round(comp * 0.2)), avg_wait_mins: 8 },
        { hour: '10:00', registrations: Math.max(5, Math.round(total * 0.3)), completed: Math.max(2, Math.round(comp * 0.3)), avg_wait_mins: 11 },
        { hour: '11:00', registrations: Math.max(4, Math.round(total * 0.25)), completed: Math.max(2, Math.round(comp * 0.25)), avg_wait_mins: 14 },
        { hour: '12:00', registrations: Math.max(2, Math.round(total * 0.25)), completed: Math.max(1, Math.round(comp * 0.25)), avg_wait_mins: 10 },
      ],
      daily: [
        { day: 'Mon', registrations: 42, completed: 38, avg_wait_mins: 12 },
        { day: 'Tue', registrations: 51, completed: 47, avg_wait_mins: 14 },
        { day: 'Wed', registrations: 39, completed: 36, avg_wait_mins: 10 },
        { day: 'Today', registrations: total, completed: comp, avg_wait_mins: 11 },
      ],
    };
  }

  listPublicDoctors(departmentId?: string | null): DoctorInfo[] {
    return this.snap.accounts
      .filter((a) => a.role === 'Doctor' && a.is_active)
      .filter((a) => !departmentId || a.department_id === departmentId)
      .map((d) => {
        const dept = this.getDept(d.department_id);
        return {
          id: d.id,
          name: d.name,
          email: '',
          designation: d.designation,
          specialization: d.specialization ?? null,
          schedule_summary: d.schedule_summary ?? null,
          availability_status: d.availability_status ?? 'Available',
          phone: null,
          department_id: d.department_id || 'dept-gm',
          department_name: dept?.name ?? 'OPD Department',
          room_label: d.room_label || 'OPD Room',
          is_active: d.is_active,
          is_demo: d.is_demo,
        };
      });
  }

  createWalkInPatient(
    user: AuthUser,
    params: { full_name: string; age: number; phone: string; visit_reason?: string },
  ): PatientRecord {
    this.assertStaffRole(user, ['Admin', 'Receptionist', 'Doctor']);
    const name = params.full_name.trim();
    const phone = params.phone.trim();
    if (name.length < 2) {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Please enter a valid patient name.');
    }
    if (phone.length < 5) {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Please enter a valid phone number.');
    }
    const existing = this.snap.patients.find(
      (p) =>
        p.phone.replace(/\D/g, '') === phone.replace(/\D/g, '') &&
        p.full_name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      existing.age = Math.max(0, Math.min(120, Math.round(params.age || existing.age)));
      if (params.visit_reason?.trim()) existing.visit_reason = params.visit_reason.trim();
      return { ...existing };
    }
    const refNum = 2100 + this.snap.patients.length + 1;
    const patient: DemoPatientRecord = {
      id: randomId('pat'),
      patient_reference: `PT-${refNum}`,
      full_name: name,
      age: Math.max(0, Math.min(120, Math.round(params.age || 30))),
      phone,
      visit_reason: params.visit_reason?.trim() || 'Walk-in OPD consultation',
      account_id: null,
      is_demo: true,
      created_at: new Date().toISOString(),
    };
    this.snap.patients.push(patient);
    return { ...patient };
  }

  issueTokenForPatient(
    user: AuthUser,
    params: {
      patient_id: string;
      department_id: string;
      doctor_id?: string | null;
      priority?: 'Standard' | 'Emergency';
      priority_category?: PriorityCategory;
      priority_note?: string;
    },
  ): QueueToken & { tracking_token: string; tracking_path: string } {
    this.assertStaffRole(user, ['Admin', 'Receptionist', 'Doctor']);
    this.applyGraceSweep();
    const patient = this.getPatient(params.patient_id);
    if (!patient) {
      throw new DemoDbError(404, 'PATIENT_NOT_FOUND', 'Patient record not found.');
    }
    const dept = this.getDept(params.department_id);
    if (!dept || !dept.is_active) {
      throw new DemoDbError(404, 'DEPARTMENT_NOT_FOUND', 'Selected department is not active.');
    }

    const dup = this.snap.tokens.find(
      (t) =>
        t.patient_id === patient.id &&
        t.department_id === dept.id &&
        ACTIVE_STATUSES.has(t.queue_status),
    );
    if (dup) {
      throw new DemoDbError(
        409,
        'DUPLICATE_ACTIVE_TOKEN',
        `${patient.full_name} already has active token ${dup.token_number} in ${dept.name}.`,
      );
    }

    const nowIso = new Date().toISOString();
    const seq = (dept.last_token_seq || 0) + 1;
    dept.last_token_seq = seq;
    const tokenNumber =
      this.snap.settings.token_prefix_mode === 'Sequential'
        ? `OPD-${String(seq).padStart(3, '0')}`
        : `${dept.code}-${String(seq).padStart(3, '0')}`;

    const assignedDocId =
      params.doctor_id !== undefined
        ? params.doctor_id
        : (this.snap.accounts.find(
            (a) => a.role === 'Doctor' && a.department_id === dept.id && a.is_active,
          )?.id ?? null);

    const wantsEmergency =
      params.priority === 'Emergency' || params.priority_category === 'Emergency';
    if (wantsEmergency && user.role !== 'Doctor' && user.role !== 'Admin') {
      throw new DemoDbError(
        403,
        'EMERGENCY_AUTH_REQUIRED',
        'Only doctors or administrators can assign emergency priority.',
      );
    }
    const resolvedCategory: PriorityCategory = wantsEmergency
      ? 'Emergency'
      : (params.priority_category ?? 'Standard');

    const newToken: DemoTokenRecord = {
      id: randomId('tok'),
      hospital_id: DEMO_HOSPITAL.id,
      department_id: dept.id,
      doctor_id: assignedDocId,
      patient_id: patient.id,
      token_number: tokenNumber,
      tracking_token: randomTrackingToken(),
      queue_status: 'Waiting',
      priority: wantsEmergency ? 'Emergency' : 'Standard',
      priority_category: resolvedCategory,
      priority_note: params.priority_note?.trim() || undefined,
      status_reason: null,
      issued_at: nowIso,
      called_at: null,
      grace_expires_at: null,
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: 'Reception',
      is_demo: true,
    };
    this.snap.tokens.push(newToken);
    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: newToken.id,
      previous_status: null,
      new_status: 'Waiting',
      changed_by_name: user.name,
      changed_at: nowIso,
    });
    this.snap.audit_logs.unshift({
      id: randomId('aud'),
      actor_id: user.id,
      actor_name: user.name,
      actor_role: user.role,
      action: `Issued walk-in token ${tokenNumber} for ${patient.patient_reference} in ${dept.name}`,
      entity_type: 'QueueToken',
      entity_id: newToken.id,
      created_at: nowIso,
    });
    return {
      ...this.formatToken(newToken, true, true),
      tracking_token: newToken.tracking_token,
      tracking_path: `/track/${encodeURIComponent(newToken.tracking_token)}`,
    };
  }

  listDoctors(user: AuthUser): DoctorInfo[] {
    this.assertStaffRole(user, ['Admin', 'Receptionist', 'Doctor']);
    return this.snap.accounts
      .filter((a) => a.role === 'Doctor')
      .map((d) => {
        const dept = this.getDept(d.department_id);
        return {
          id: d.id,
          name: d.name,
          email: d.email,
          designation: d.designation,
          specialization: d.specialization ?? null,
          schedule_summary: d.schedule_summary ?? null,
          availability_status: d.availability_status ?? 'Available',
          phone: d.phone ?? null,
          department_id: d.department_id || 'dept-gm',
          department_name: dept?.name ?? 'OPD Department',
          room_label: d.room_label || 'OPD Room',
          is_active: d.is_active,
          is_demo: d.is_demo,
          active_count: this.snap.tokens.filter(
            (t) => t.doctor_id === d.id && ACTIVE_STATUSES.has(t.queue_status),
          ).length,
          appointments_count: this.snap.appointments.filter((a) => a.doctor_id === d.id).length,
        };
      });
  }

  listStaff(user: AuthUser): StaffMember[] {
    this.assertStaffRole(user, ['Admin']);
    return this.snap.accounts
      .filter((a) => a.role !== 'Patient')
      .map((s) => ({
        id: s.id,
        user_id: s.id,
        name: s.name,
        email: s.email,
        role: s.role,
        access_role: s.access_role,
        designation: s.designation,
        specialization: s.specialization ?? null,
        schedule_summary: s.schedule_summary ?? null,
        availability_status: s.availability_status ?? 'Available',
        phone: s.phone ?? null,
        room_label: s.room_label ?? null,
        department_id: s.department_id,
        department_name: this.getDept(s.department_id)?.name ?? null,
        is_active: s.is_active,
        is_demo: s.is_demo,
        created_at: s.created_at,
      }));
  }

  updateMyAvailability(user: AuthUser, status: AvailabilityStatus): void {
    const acc = this.getAccount(user.id);
    if (!acc) return;
    acc.availability_status = status;
    this.recordAudit(user, `Changed availability to ${status}`, 'Staff', acc.id);
  }

  updateSettings(user: AuthUser, patch: Partial<DemoSettingsRecord>): QueueSettings {
    this.assertStaffRole(user, ['Doctor', 'Admin']);
    const adminOnlyKeys: (keyof DemoSettingsRecord)[] = [
      'default_extension_minutes',
      'auto_no_show_enabled',
      'auto_advance_enabled',
      'hospital_name',
      'hospital_address',
      'hospital_contact',
      'token_prefix_mode',
      'allow_walk_in_self_service',
    ];
    if (user.role !== 'Admin') {
      const attemptedAdminKey = adminOnlyKeys.find((k) => patch[k] !== undefined);
      if (attemptedAdminKey) {
        throw new DemoDbError(
          403,
          'FORBIDDEN',
          `Only Admin users can modify "${attemptedAdminKey}".`,
        );
      }
    }

    const s = this.snap.settings;
    if (typeof patch.grace_period_seconds === 'number') {
      s.grace_period_seconds = Math.max(10, Math.min(1800, Math.round(patch.grace_period_seconds)));
    }
    if (typeof patch.auto_demo_arrivals_enabled === 'boolean') {
      s.auto_demo_arrivals_enabled = patch.auto_demo_arrivals_enabled;
    }
    if (typeof patch.demo_arrival_interval_seconds === 'number') {
      if (!Number.isFinite(patch.demo_arrival_interval_seconds)) {
        throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid demo arrival interval.');
      }
      s.demo_arrival_interval_seconds = Math.max(15, Math.min(300, Math.round(patch.demo_arrival_interval_seconds)));
    }
    if (typeof patch.demo_max_waiting_per_dept === 'number') {
      if (!Number.isFinite(patch.demo_max_waiting_per_dept)) {
        throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid demo waiting cap per department.');
      }
      s.demo_max_waiting_per_dept = Math.max(1, Math.min(30, Math.round(patch.demo_max_waiting_per_dept)));
    }
    if (typeof patch.demo_max_total_tokens === 'number') {
      if (!Number.isFinite(patch.demo_max_total_tokens)) {
        throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid demo total token cap.');
      }
      s.demo_max_total_tokens = Math.max(5, Math.min(200, Math.round(patch.demo_max_total_tokens)));
    }
    if (typeof patch.demo_batch_size === 'number') {
      if (!Number.isFinite(patch.demo_batch_size)) {
        throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid demo batch size.');
      }
      s.demo_batch_size = Math.max(1, Math.min(10, Math.round(patch.demo_batch_size)));
    }

    if (user.role === 'Admin') {
      if (typeof patch.default_extension_minutes === 'number') s.default_extension_minutes = patch.default_extension_minutes;
      if (typeof patch.auto_no_show_enabled === 'boolean') s.auto_no_show_enabled = patch.auto_no_show_enabled;
      if (typeof patch.auto_advance_enabled === 'boolean') s.auto_advance_enabled = patch.auto_advance_enabled;
      if (typeof patch.hospital_name === 'string') s.hospital_name = patch.hospital_name;
      if (typeof patch.hospital_address === 'string') s.hospital_address = patch.hospital_address;
      if (typeof patch.hospital_contact === 'string') s.hospital_contact = patch.hospital_contact;
      if (patch.token_prefix_mode === 'Department Code' || patch.token_prefix_mode === 'Sequential') {
        s.token_prefix_mode = patch.token_prefix_mode;
      }
      if (typeof patch.allow_walk_in_self_service === 'boolean') {
        s.allow_walk_in_self_service = patch.allow_walk_in_self_service;
      }
    }
    this.recordAudit(user, 'Updated queue settings', 'Settings', 'queue-settings');
    return this.getSettings();
  }

  addDepartment(
    user: AuthUser,
    input: { name: string; code: string; floor_room: string; description: string; avg_consultation_mins: number },
  ): Department {
    this.assertStaffRole(user, ['Admin']);
    const dept: DemoDepartmentRecord = {
      id: randomId('dept'),
      hospital_id: DEMO_HOSPITAL.id,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      floor_room: input.floor_room.trim(),
      location_code: 'REC-01',
      description: input.description.trim(),
      avg_consultation_mins: Number(input.avg_consultation_mins) || 10,
      is_active: true,
      is_demo: true,
      last_token_seq: 0,
    };
    this.snap.departments.push(dept);
    this.recordAudit(user, `Created department ${dept.name}`, 'Department', dept.id);
    return { ...dept };
  }

  updateDepartment(user: AuthUser, id: string, patch: Partial<DemoDepartmentRecord>): Department {
    this.assertStaffRole(user, ['Admin']);
    const dept = this.getDept(id);
    if (!dept) throw new DemoDbError(404, 'NOT_FOUND', 'Department not found.');
    if (patch.name) dept.name = patch.name.trim();
    if (patch.floor_room) dept.floor_room = patch.floor_room.trim();
    if (typeof patch.avg_consultation_mins === 'number') dept.avg_consultation_mins = patch.avg_consultation_mins;
    if (typeof patch.is_active === 'boolean') dept.is_active = patch.is_active;
    this.recordAudit(user, `Updated department ${dept.name}`, 'Department', dept.id);
    return { ...dept };
  }

  addStaffAccount(
    user: AuthUser,
    input: {
      name: string;
      email: string;
      role: UserRole;
      access_role?: AccessRole;
      designation: string;
      specialization?: string;
      schedule_summary?: string;
      room_label?: string;
      department_id: string | null;
    },
  ): AuthUser {
    this.assertStaffRole(user, ['Admin']);
    const email = input.email.trim().toLowerCase();
    if (this.snap.accounts.some((a) => a.email.toLowerCase() === email)) {
      throw new DemoDbError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }
    const acc: DemoAccountRecord = {
      id: randomId('usr'),
      name: input.name.trim(),
      email,
      role: input.role,
      access_role: input.access_role ?? (input.role === 'Doctor' ? 'Doctor' : input.role === 'Admin' ? 'Hospital Admin' : 'Receptionist'),
      designation: input.designation.trim(),
      specialization: input.specialization ?? null,
      schedule_summary: input.schedule_summary ?? 'Mon–Sat · 09:00–17:00',
      availability_status: 'Available',
      room_label: input.room_label ?? null,
      department_id: input.role === 'Doctor' ? input.department_id : null,
      is_active: true,
      is_demo: true,
      created_at: new Date().toISOString(),
    };
    this.snap.accounts.push(acc);
    this.recordAudit(user, `Added ${acc.role} account ${acc.name}`, 'Staff', acc.id);
    return this.toAuthUser(acc);
  }

  updateStaffAccount(
    user: AuthUser,
    id: string,
    patch: { availability_status?: AvailabilityStatus; is_active?: boolean },
  ): void {
    this.assertStaffRole(user, ['Admin']);
    const acc = this.getAccount(id) ?? this.snap.accounts.find((a) => a.id === id);
    if (!acc) throw new DemoDbError(404, 'NOT_FOUND', 'Staff account not found.');
    if (patch.availability_status) acc.availability_status = patch.availability_status;
    if (typeof patch.is_active === 'boolean') acc.is_active = patch.is_active;
    this.recordAudit(user, `Updated staff ${acc.name}`, 'Staff', acc.id);
  }

  addLocation(
    user: AuthUser,
    input: { code: string; name: string; category: LocationCategory; floor_number: number; description: string },
  ): DemoLocationRecord {
    this.assertStaffRole(user, ['Admin']);
    const labels = ['Ground Floor', 'First Floor', 'Second Floor'];
    const loc: DemoLocationRecord = {
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category,
      floor_number: input.floor_number,
      floor_label: labels[input.floor_number] ?? `Floor ${input.floor_number}`,
      x: 500,
      y: 260,
      description: input.description.trim(),
      is_accessible: true,
    };
    this.snap.locations.push(loc);
    this.recordAudit(user, `Added facility ${loc.name}`, 'Location', loc.code);
    return loc;
  }

  listNotifications(user: AuthUser): DemoNotification[] {
    if (user.role === 'Patient') {
      const patientId = this.resolvePatientIdForUser(user);
      return this.snap.notifications.filter(
        (n) => n.recipient_role === 'Patient' && n.recipient_id === patientId,
      );
    }
    if (user.role === 'Doctor') {
      return this.snap.notifications.filter(
        (n) =>
          n.recipient_role === 'Doctor' &&
          (n.recipient_id === user.id || n.department_id === user.department_id),
      );
    }
    return this.snap.notifications;
  }

  markNotificationRead(user: AuthUser, notificationId: string): boolean {
    const allowed = this.listNotifications(user);
    const target = allowed.find((n) => n.id === notificationId);
    if (!target) return false;
    target.is_read = true;
    target.read_at = new Date().toISOString();
    return true;
  }

  markAllNotificationsRead(user: AuthUser): number {
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const n of this.listNotifications(user)) {
      if (!n.is_read) {
        n.is_read = true;
        n.read_at = nowIso;
        count += 1;
      }
    }
    return count;
  }

  getPriorityRules(): PriorityRulesConfig {
    if (!this.snap.priority_rules) {
      return {
        ...DEFAULT_PRIORITY_RULES,
        weights: { ...DEFAULT_PRIORITY_RULES.weights },
      };
    }
    return {
      ...DEFAULT_PRIORITY_RULES,
      ...this.snap.priority_rules,
      weights: {
        ...DEFAULT_PRIORITY_RULES.weights,
        ...this.snap.priority_rules.weights,
      },
    };
  }

  updatePriorityRules(
    user: AuthUser,
    patch: Partial<{
      fairness_wait_threshold_mins: number;
      fairness_boost_per_min: number;
      fairness_max_boost: number;
      weights: Partial<Record<PriorityCategory, number>>;
    }>,
  ): PriorityRulesConfig {
    this.assertStaffRole(user, ['Admin']);
    const current = this.getPriorityRules();
    if (patch.fairness_wait_threshold_mins !== undefined) {
      current.fairness_wait_threshold_mins = Math.max(5, Math.min(360, Math.round(patch.fairness_wait_threshold_mins)));
    }
    if (patch.fairness_boost_per_min !== undefined) {
      current.fairness_boost_per_min = Math.max(0, Math.min(20, patch.fairness_boost_per_min));
    }
    if (patch.fairness_max_boost !== undefined) {
      current.fairness_max_boost = Math.max(0, Math.min(500, Math.round(patch.fairness_max_boost)));
    }
    if (patch.weights) {
      for (const [key, val] of Object.entries(patch.weights)) {
        if (typeof val === 'number' && Number.isFinite(val) && key in DEFAULT_PRIORITY_RULES.weights) {
          const cat = key as PriorityCategory;
          const minBound = cat === 'Emergency' ? 50 : 0;
          const maxBound = cat === 'Emergency' ? 500 : cat === 'Standard' ? 100 : 400;
          current.weights[cat] = Math.max(minBound, Math.min(maxBound, Math.round(val)));
        }
      }
    }
    this.snap.priority_rules = current;
    this.recordAudit(user, 'Updated configurable priority queue rules', 'Settings', 'priority-rules');
    return current;
  }

  getDoctorWorkloads(user: AuthUser): DoctorWorkloadRow[] {
    this.assertStaffRole(user, ['Admin', 'Receptionist', 'Doctor']);
    const doctors = this.snap.accounts.filter((a) => a.role === 'Doctor');
    return computeDoctorWorkloads({
      doctors,
      departments: this.snap.departments,
      tokens: this.snap.tokens,
    });
  }

  getPeakHourAnalysis(user: AuthUser): PeakHourAnalysisResult {
    this.assertStaffRole(user, ['Admin', 'Receptionist', 'Doctor']);
    const scopedDepts =
      user.role === 'Doctor' && user.department_id
        ? this.snap.departments.filter((d) => d.id === user.department_id)
        : this.snap.departments;
    const deptIds = new Set(scopedDepts.map((d) => d.id));
    const scopedTokens = this.snap.tokens.filter((t) => deptIds.has(t.department_id));
    return detectPeakHours({
      tokens: scopedTokens,
      departments: scopedDepts,
    });
  }

  reassignToken(
    user: AuthUser,
    tokenId: string,
    targetDoctorId: string | null,
    reason = 'Doctor workload reassignment',
  ): QueueToken {
    this.assertStaffRole(user, ['Doctor', 'Receptionist', 'Admin']);
    const token = this.snap.tokens.find((t) => t.id === tokenId);
    if (!token) throw new DemoDbError(404, 'TOKEN_NOT_FOUND', 'Token not found.');
    if (!ACTIVE_STATUSES.has(token.queue_status)) {
      throw new DemoDbError(409, 'TOKEN_CLOSED', 'Only active tokens can be reassigned.');
    }
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      throw new DemoDbError(403, 'DEPARTMENT_FORBIDDEN', 'Cannot reassign tokens outside your department.');
    }
    const doctors = this.snap.accounts.filter((a) => a.role === 'Doctor');
    const chosen = targetDoctorId
      ? doctors.find((d) => d.id === targetDoctorId && d.is_active)
      : findBestReplacementDoctor({
          departmentId: token.department_id,
          excludeDoctorId: token.doctor_id,
          doctors,
          tokens: this.snap.tokens,
        });
    if (!chosen) {
      throw new DemoDbError(
        409,
        'NO_AVAILABLE_DOCTOR',
        'No available active doctor found in the same department.',
      );
    }
    // Strict invariant: NEVER move a patient across unrelated departments
    if (chosen.department_id !== token.department_id) {
      throw new DemoDbError(
        409,
        'CROSS_DEPARTMENT_FORBIDDEN',
        'Automatic or manual doctor reassignment must stay within the same department.',
      );
    }
    const prevDoc = this.getAccount(token.doctor_id);
    if (token.doctor_id === chosen.id) {
      throw new DemoDbError(409, 'DUPLICATE_ASSIGNMENT', 'Token is already assigned to this doctor.');
    }
    token.doctor_id = chosen.id;
    const nowIso = new Date().toISOString();
    const note = `${reason.trim()} (${prevDoc?.name ?? 'Unassigned'} → ${chosen.name})`;
    this.snap.status_history.push({
      id: randomId('hist'),
      token_id: token.id,
      previous_status: token.queue_status,
      new_status: token.queue_status,
      changed_by_name: `${user.name} (${user.role})`,
      note,
      changed_at: nowIso,
    });
    this.pushNotification({
      recipient_role: 'Patient',
      recipient_id: token.patient_id,
      department_id: token.department_id,
      token_id: token.id,
      token_number: token.token_number,
      title: `Token ${token.token_number} reassigned`,
      body: `You will now be seen by ${chosen.name} in the same department.`,
      kind: 'reassignment',
    });
    this.recordAudit(user, `Reassigned token ${token.token_number} to ${chosen.name}`, 'QueueToken', token.id);
    return this.formatToken(token, true);
  }

  reassignUnavailableDoctorTokens(
    user: AuthUser,
    doctorId: string,
    reason = 'Assigned doctor unavailable',
  ): { reassigned_count: number; skipped_count: number; token_numbers: string[] } {
    this.assertStaffRole(user, ['Admin', 'Receptionist']);
    const doc = this.getAccount(doctorId);
    if (!doc || doc.role !== 'Doctor' || !doc.department_id) {
      throw new DemoDbError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found.');
    }
    const candidates = this.snap.tokens.filter(
      (t) =>
        t.doctor_id === doc.id &&
        t.department_id === doc.department_id &&
        (t.queue_status === 'Waiting' || t.queue_status === 'Called'),
    );
    let reassigned_count = 0;
    let skipped_count = 0;
    const token_numbers: string[] = [];
    for (const tok of candidates) {
      try {
        this.reassignToken(user, tok.id, null, reason);
        reassigned_count += 1;
        token_numbers.push(tok.token_number);
      } catch {
        skipped_count += 1;
      }
    }
    return { reassigned_count, skipped_count, token_numbers };
  }
}

// =====================================================================
// BROWSER INDEXEDDB PERSISTENCE LAYER
// =====================================================================
let idbPromise: Promise<IDBDatabase | null> | null = null;
let sharedEngine: LocalDemoEngine | null = null;
let loadPromise: Promise<LocalDemoEngine> | null = null;
const changeListeners = new Set<(reason: string) => void>();
let syncChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(DEMO_SYNC_CHANNEL);
    syncChannel.onmessage = (ev) => {
      const reason = typeof ev.data?.reason === 'string' ? ev.data.reason : 'sync';
      // Reload fresh snapshot from IndexedDB when another tab mutated data
      void reloadFromIndexedDb().then(() => {
        for (const fn of changeListeners) fn(reason);
      });
    };
  }
  return syncChannel;
}

export function subscribeDemoDbChanges(cb: (reason: string) => void): () => void {
  getBroadcastChannel();
  changeListeners.add(cb);
  return () => {
    changeListeners.delete(cb);
  };
}

function notifyChange(reason: string): void {
  for (const fn of changeListeners) fn(reason);
  try {
    getBroadcastChannel()?.postMessage({ reason, at: Date.now() });
  } catch {
    // ignore channel errors
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DEMO_DB_NAME, DEMO_DB_SCHEMA_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const keyMap: Record<StoreName, string> = {
          meta: 'key',
          accounts: 'id',
          departments: 'id',
          patients: 'id',
          tokens: 'id',
          appointments: 'id',
          status_history: 'id',
          messages: 'id',
          notifications: 'id',
          audit_logs: 'id',
          locations: 'code',
        };
        for (const store of STORE_NAMES) {
          if (!db.objectStoreNames.contains(store)) {
            db.createObjectStore(store, { keyPath: keyMap[store] });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function idbReadAll<T>(db: IDBDatabase, store: StoreName): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function persistSnapshotToIdb(db: IDBDatabase, snap: DemoDatabaseSnapshot): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORE_NAMES], 'readwrite');
    const writeStore = (name: StoreName, rows: unknown[]) => {
      const os = tx.objectStore(name);
      os.clear();
      for (const row of rows) {
        os.put(row);
      }
    };
    writeStore('meta', [snap.settings]);
    writeStore('accounts', snap.accounts);
    writeStore('departments', snap.departments);
    writeStore('patients', snap.patients);
    writeStore('tokens', snap.tokens);
    writeStore('appointments', snap.appointments);
    writeStore('status_history', snap.status_history);
    writeStore('messages', snap.messages);
    writeStore('notifications', snap.notifications);
    writeStore('audit_logs', snap.audit_logs);
    writeStore('locations', snap.locations);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function readSnapshotFromIdb(db: IDBDatabase): Promise<DemoDatabaseSnapshot | null> {
  const [
    meta,
    accounts,
    departments,
    patients,
    tokens,
    appointments,
    status_history,
    messages,
    notifications,
    audit_logs,
    locations,
  ] = await Promise.all([
    idbReadAll<DemoSettingsRecord>(db, 'meta'),
    idbReadAll<DemoAccountRecord>(db, 'accounts'),
    idbReadAll<DemoDepartmentRecord>(db, 'departments'),
    idbReadAll<DemoPatientRecord>(db, 'patients'),
    idbReadAll<DemoTokenRecord>(db, 'tokens'),
    idbReadAll<DemoAppointmentRecord>(db, 'appointments'),
    idbReadAll<DemoHistoryRecord>(db, 'status_history'),
    idbReadAll<DemoMessageRecord>(db, 'messages'),
    idbReadAll<DemoNotification>(db, 'notifications'),
    idbReadAll<DemoAuditLogRecord>(db, 'audit_logs'),
    idbReadAll<DemoLocationRecord>(db, 'locations'),
  ]);

  const settings = meta[0];
  if (!settings || settings.schema_version !== DEMO_DB_SCHEMA_VERSION || departments.length === 0) {
    return null;
  }

  return {
    settings,
    accounts,
    departments,
    patients,
    tokens,
    appointments,
    status_history,
    messages,
    notifications,
    audit_logs,
    locations,
  };
}

async function reloadFromIndexedDb(): Promise<LocalDemoEngine> {
  const db = await openDatabase();
  if (db) {
    const existing = await readSnapshotFromIdb(db).catch(() => null);
    if (existing) {
      if (!sharedEngine) sharedEngine = new LocalDemoEngine(existing);
      else sharedEngine.replaceSnapshot(existing);
      return sharedEngine;
    }
  }
  if (!sharedEngine) {
    sharedEngine = new LocalDemoEngine(createDemoSeedSnapshot());
  }
  return sharedEngine;
}

export async function getLocalDemoEngine(): Promise<LocalDemoEngine> {
  if (sharedEngine) return sharedEngine;
  if (!loadPromise) {
    loadPromise = (async () => {
      const db = await openDatabase();
      if (db) {
        const existing = await readSnapshotFromIdb(db).catch(() => null);
        if (existing) {
          sharedEngine = new LocalDemoEngine(existing);
          return sharedEngine;
        }
        const seed = createDemoSeedSnapshot();
        await persistSnapshotToIdb(db, seed).catch(() => undefined);
        sharedEngine = new LocalDemoEngine(seed);
        return sharedEngine;
      }
      sharedEngine = new LocalDemoEngine(createDemoSeedSnapshot());
      return sharedEngine;
    })();
  }
  return loadPromise;
}

export async function commitLocalDemoMutation<T>(
  reason: string,
  mutator: (engine: LocalDemoEngine) => T,
): Promise<T> {
  const engine = await getLocalDemoEngine();
  const result = mutator(engine);
  const db = await openDatabase();
  if (db) {
    await persistSnapshotToIdb(db, engine.getSnapshot());
  }
  notifyChange(reason);
  return result;
}

export async function resetDemoDatabase(): Promise<void> {
  const engine = await getLocalDemoEngine();
  const fresh = engine.reset();
  const pointer = readDemoSessionPointer();
  if (pointer && !engine.getAccountById(pointer.accountId)) {
    writeDemoSessionPointer(null);
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('alb_patient_slips_v1');
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  const db = await openDatabase();
  if (db) {
    await persistSnapshotToIdb(db, fresh);
  }
  notifyChange('reset');
}

export async function getCurrentDemoUser(
  storageOverride?: DemoTabSessionStorage | null,
): Promise<AuthUser | null> {
  const pointer = readDemoSessionPointer(storageOverride);
  if (!pointer) return null;
  const engine = await getLocalDemoEngine();
  const acc = engine.getAccountById(pointer.accountId);
  if (!acc) {
    writeDemoSessionPointer(null, storageOverride);
    return null;
  }
  return engine.toAuthUser(acc);
}

export async function loginDemoAccount(
  email: string,
  storageOverride?: DemoTabSessionStorage | null,
): Promise<AuthUser> {
  const engine = await getLocalDemoEngine();
  const acc = engine.getAccountByEmail(email);
  if (!acc) {
    throw new DemoDbError(401, 'INVALID_CREDENTIALS', 'Demo account not found or inactive.');
  }
  const user = engine.toAuthUser(acc);
  writeDemoSessionPointer(
    {
      accountId: acc.id,
      email: acc.email,
      role: acc.role,
      name: acc.name,
    },
    storageOverride,
  );
  return user;
}

export async function getSavedSlipsFromIdb(): Promise<
  { token_number: string; department_name: string; tracking_token: string; issued_at: string }[]
> {
  const engine = await getLocalDemoEngine();
  const snap = engine.getSnapshot();
  return snap.tokens
    .slice()
    .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime())
    .slice(0, 6)
    .map((t) => ({
      token_number: t.token_number,
      department_name: snap.departments.find((d) => d.id === t.department_id)?.name ?? 'OPD Department',
      tracking_token: t.tracking_token,
      issued_at: t.issued_at,
    }));
}
