import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { getPgPool, withTransaction } from './db.ts';
import type {
  AccessRole,
  AppointmentStatus,
  AvailabilityStatus,
  StoredAppointment,
  StoredAppointmentReminder,
  StoredAuditLog,
  StoredDepartment,
  StoredHistoryEntry,
  StoredMessage,
  StoredNotification,
  StoredNotificationPreferences,
  StoredPatient,
  StoredReassignment,
  StoredToken,
  StoredUser,
  TokenStatus,
  UserRole,
} from './store.ts';
import type { StoredPushSubscription } from './pushService.ts';

export interface QueryablePool {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
  connect: () => Promise<PoolClient>;
}

export interface PgResult<T = void> {
  ok: boolean;
  data?: T;
  code?: string;
  error?: string;
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

function logSyncError(op: string, err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  console.warn(`[PG Sync] Failed ${op}: ${message}`);
  return message;
}

function getPool(override?: QueryablePool | null): QueryablePool | null {
  return (override ?? getPgPool()) as QueryablePool | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

// =====================================================================
// SERVER-SIDE SESSIONS (staff_sessions — stores SHA-256 token hash only)
// =====================================================================
export async function pgCreateSession(
  rawToken: string,
  userId: string,
  expiresAtMs: number,
  poolOverride?: QueryablePool | null,
): Promise<PgResult> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const tokenHash = hashSessionToken(rawToken);
    await pool.query(
      `INSERT INTO staff_sessions (token_hash, user_id, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token_hash) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           expires_at = EXCLUDED.expires_at`,
      [tokenHash, userId, new Date(expiresAtMs).toISOString()],
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('session insert', err) };
  }
}

export async function pgGetSession(
  rawToken: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{ user_id: string; expires_at: number } | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const tokenHash = hashSessionToken(rawToken);
    const res = await pool.query(
      `SELECT user_id, expires_at
       FROM staff_sessions
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash],
    );
    const row = res.rows[0];
    if (!row) return { ok: true, data: null };
    const expiresAtMs = new Date(String(row.expires_at)).getTime();
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      await pool.query(`DELETE FROM staff_sessions WHERE token_hash = $1`, [tokenHash]);
      return { ok: true, data: null };
    }
    return { ok: true, data: { user_id: String(row.user_id), expires_at: expiresAtMs } };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('session lookup', err) };
  }
}

export async function pgDeleteSession(
  rawToken: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    await pool.query(`DELETE FROM staff_sessions WHERE token_hash = $1`, [hashSessionToken(rawToken)]);
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('session delete', err) };
  }
}

export async function pgDeleteExpiredSessions(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<number>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(`DELETE FROM staff_sessions WHERE expires_at <= now()`);
    return { ok: true, data: Number(res.rowCount ?? 0) };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('expired session cleanup', err) };
  }
}

// =====================================================================
// TRANSACTIONAL TOKEN ISSUANCE (duplicate-safe, counter-locked)
// =====================================================================
export async function pgIssueTokenTransactional(
  params: {
    hospitalId: string;
    departmentId: string;
    patientId: string;
    doctorId: string | null;
    trackingTokenHash: string;
    priority?: 'Standard' | 'Emergency';
    priorityCategory?: 'Standard' | 'Priority' | 'Senior Citizen' | 'Maternity' | 'Pediatric' | 'Emergency';
    priorityWeight?: number;
    priorityNote?: string | null;
    registrationSource?: 'Self-Service' | 'Reception';
    isDemo?: boolean;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{ id: string; token_number: string; queue_status: string; issued_at: string }>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const row = await withTransaction(async (client) => {
      // 1. Prevent duplicate active token for the same patient + department on the same day
      const dup = await client.query(
        `SELECT token_number
         FROM queue_tokens
         WHERE hospital_id = $1::uuid
           AND department_id = $2::uuid
           AND patient_id = $3::uuid
           AND service_date = current_date
           AND queue_status IN ('Waiting', 'Called', 'In Consultation')
         LIMIT 1`,
        [params.hospitalId, params.departmentId, params.patientId],
      );
      if (dup.rows.length > 0) {
        const err = new Error(
          `Patient already has active token ${String(dup.rows[0].token_number)} in this department.`,
        ) as Error & { code?: string };
        err.code = 'DUPLICATE_ACTIVE_TOKEN';
        throw err;
      }

      // 2. Lock active department row and fetch prefix code
      const deptRes = await client.query(
        `SELECT code FROM departments WHERE id = $1::uuid AND is_active = true FOR UPDATE`,
        [params.departmentId],
      );
      const deptCode = deptRes.rows[0]?.code;
      if (!deptCode) {
        const err = new Error('Department not active or not found.') as Error & { code?: string };
        err.code = 'DEPARTMENT_NOT_FOUND';
        throw err;
      }

      // 3. Atomic counter increment scoped to hospital + department + service_date
      const ctr = await client.query(
        `INSERT INTO queue_counters (hospital_id, department_id, service_date, last_number)
         VALUES ($1::uuid, $2::uuid, current_date, 1)
         ON CONFLICT (hospital_id, department_id, service_date)
         DO UPDATE SET last_number = queue_counters.last_number + 1
         RETURNING last_number`,
        [params.hospitalId, params.departmentId],
      );
      const seq = Number(ctr.rows[0].last_number);
      const tokenNumber = `${String(deptCode)}-${String(seq).padStart(3, '0')}`;

      const resolvedCategory =
        params.priority === 'Emergency'
          ? 'Emergency'
          : (params.priorityCategory ?? 'Standard');
      const ins = await client.query(
        `INSERT INTO queue_tokens (
           hospital_id, department_id, doctor_id, patient_id, service_date,
           token_number, tracking_token_hash, queue_status, priority, priority_category,
           priority_weight, priority_note, registration_source, is_demo
         )
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, current_date, $5, $6, 'Waiting', $7, $8, $9, $10, $11, $12)
         RETURNING id, token_number, queue_status, issued_at`,
        [
          params.hospitalId,
          params.departmentId,
          params.doctorId,
          params.patientId,
          tokenNumber,
          params.trackingTokenHash,
          params.priority ?? 'Standard',
          resolvedCategory,
          params.priorityWeight ?? 0,
          params.priorityNote ?? null,
          params.registrationSource ?? 'Self-Service',
          Boolean(params.isDemo),
        ],
      );
      const created = ins.rows[0];

      // 5. Append initial status event in the same transaction
      await client.query(
        `INSERT INTO queue_events (token_id, previous_status, new_status, changed_by_label, note)
         VALUES ($1::uuid, NULL, 'Waiting', $2, $3)`,
        [
          created.id,
          params.registrationSource === 'Reception' ? 'Reception Desk' : 'Self-Service Registration',
          `Issued token ${tokenNumber}`,
        ],
      );

      return {
        id: String(created.id),
        token_number: String(created.token_number),
        queue_status: String(created.queue_status),
        issued_at: String(created.issued_at),
      };
    }, pool as Parameters<typeof withTransaction>[1]);

    return { ok: true, data: row };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'DUPLICATE_ACTIVE_TOKEN' || code === 'DEPARTMENT_NOT_FOUND') {
      return { ok: false, code, error: err instanceof Error ? err.message : code };
    }
    if (code === '23505') {
      return { ok: false, code: 'DUPLICATE_TOKEN', error: 'A conflicting token already exists. Please retry.' };
    }
    return { ok: false, code: 'DB_ERROR', error: logSyncError('transactional token issue', err) };
  }
}

// =====================================================================
// NON-PII PUBLIC & PRIVATE TRACKING READS
// =====================================================================
export async function pgLookupTokenByTrackingHash(
  trackingTokenHash: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<Record<string, unknown> | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    // Strictly omit patient full_name, age, phone, visit_reason, and priority_note
    const res = await pool.query(
      `SELECT qt.id, qt.hospital_id, qt.department_id, qt.doctor_id, qt.token_number,
              qt.queue_status, qt.priority, qt.priority_category, qt.status_reason, qt.issued_at, qt.called_at,
              qt.grace_expires_at, qt.extension_minutes, qt.extension_reason,
              qt.consultation_started_at, qt.completed_at, qt.registration_source, qt.is_demo,
              d.name AS department_name, d.code AS department_code, d.floor_room, d.location_code,
              p.patient_reference
       FROM queue_tokens qt
       JOIN departments d ON d.id = qt.department_id
       JOIN patients p ON p.id = qt.patient_id
       WHERE qt.tracking_token_hash = $1
       LIMIT 1`,
      [trackingTokenHash],
    );
    return { ok: true, data: res.rows[0] ?? null };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('tracking hash lookup', err) };
  }
}

export async function pgLookupPublicTokenStatus(
  tokenNumber: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<Record<string, unknown> | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    // Minimal board-only fields: no patient_reference, no phone, no name, no notes
    const res = await pool.query(
      `SELECT qt.department_id, qt.token_number, qt.queue_status, qt.priority, qt.priority_category,
              qt.issued_at, qt.called_at, qt.grace_expires_at, qt.completed_at,
              d.name AS department_name, d.code AS department_code, d.floor_room, d.location_code
       FROM queue_tokens qt
       JOIN departments d ON d.id = qt.department_id
       WHERE UPPER(qt.token_number) = UPPER($1)
         AND qt.service_date = current_date
       ORDER BY qt.issued_at DESC
       LIMIT 1`,
      [tokenNumber.trim()],
    );
    return { ok: true, data: res.rows[0] ?? null };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('public status lookup', err) };
  }
}

// =====================================================================
// QUEUE SETTINGS & ADMIN AGGREGATES
// =====================================================================
export async function pgPersistQueueSettings(
  hospitalId: string,
  settings: {
    grace_period_seconds: number;
    default_extension_minutes: number;
    auto_no_show_enabled: boolean;
    auto_advance_enabled: boolean;
    auto_demo_arrivals_enabled?: boolean;
    demo_arrival_interval_seconds?: number;
    demo_max_waiting_per_dept?: number;
    demo_max_total_tokens?: number;
    demo_batch_size?: number;
    hospital_name?: string;
    hospital_address?: string;
    hospital_contact?: string;
    token_prefix_mode?: string;
    allow_walk_in_self_service?: boolean;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(hospitalId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Hospital ID must be a valid UUID.' };
  }
  const prefixMode =
    settings.token_prefix_mode?.trim().toLowerCase() === 'sequential'
      ? 'Sequential'
      : 'Department Code';
  try {
    await pool.query(
      `INSERT INTO queue_settings (
         hospital_id, grace_period_seconds, default_extension_minutes,
         auto_no_show_enabled, auto_advance_enabled,
         auto_demo_arrivals_enabled, demo_arrival_interval_seconds,
         demo_max_waiting_per_dept, demo_max_total_tokens, demo_batch_size,
         hospital_name, hospital_address, hospital_contact,
         token_prefix_mode, allow_walk_in_self_service, updated_at
       )
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now())
       ON CONFLICT (hospital_id) DO UPDATE
       SET grace_period_seconds = EXCLUDED.grace_period_seconds,
           default_extension_minutes = EXCLUDED.default_extension_minutes,
           auto_no_show_enabled = EXCLUDED.auto_no_show_enabled,
           auto_advance_enabled = EXCLUDED.auto_advance_enabled,
           auto_demo_arrivals_enabled = COALESCE(EXCLUDED.auto_demo_arrivals_enabled, queue_settings.auto_demo_arrivals_enabled),
           demo_arrival_interval_seconds = COALESCE(EXCLUDED.demo_arrival_interval_seconds, queue_settings.demo_arrival_interval_seconds),
           demo_max_waiting_per_dept = COALESCE(EXCLUDED.demo_max_waiting_per_dept, queue_settings.demo_max_waiting_per_dept),
           demo_max_total_tokens = COALESCE(EXCLUDED.demo_max_total_tokens, queue_settings.demo_max_total_tokens),
           demo_batch_size = COALESCE(EXCLUDED.demo_batch_size, queue_settings.demo_batch_size),
           hospital_name = COALESCE(EXCLUDED.hospital_name, queue_settings.hospital_name),
           hospital_address = COALESCE(EXCLUDED.hospital_address, queue_settings.hospital_address),
           hospital_contact = COALESCE(EXCLUDED.hospital_contact, queue_settings.hospital_contact),
           token_prefix_mode = COALESCE(EXCLUDED.token_prefix_mode, queue_settings.token_prefix_mode),
           allow_walk_in_self_service = COALESCE(EXCLUDED.allow_walk_in_self_service, queue_settings.allow_walk_in_self_service),
           updated_at = now()`,
      [
        hospitalId,
        settings.grace_period_seconds,
        settings.default_extension_minutes,
        settings.auto_no_show_enabled,
        settings.auto_advance_enabled,
        settings.auto_demo_arrivals_enabled ?? true,
        settings.demo_arrival_interval_seconds ?? 45,
        settings.demo_max_waiting_per_dept ?? 5,
        settings.demo_max_total_tokens ?? 45,
        settings.demo_batch_size ?? 3,
        settings.hospital_name ?? null,
        settings.hospital_address ?? null,
        settings.hospital_contact ?? null,
        prefixMode,
        settings.allow_walk_in_self_service ?? true,
      ],
    );
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === '42703') {
      try {
        await pool.query(
          `INSERT INTO queue_settings (
             hospital_id, grace_period_seconds, default_extension_minutes,
             auto_no_show_enabled, auto_advance_enabled,
             hospital_name, hospital_address, hospital_contact,
             token_prefix_mode, allow_walk_in_self_service, updated_at
           )
           VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
           ON CONFLICT (hospital_id) DO UPDATE
           SET grace_period_seconds = EXCLUDED.grace_period_seconds,
               default_extension_minutes = EXCLUDED.default_extension_minutes,
               auto_no_show_enabled = EXCLUDED.auto_no_show_enabled,
               auto_advance_enabled = EXCLUDED.auto_advance_enabled,
               hospital_name = COALESCE(EXCLUDED.hospital_name, queue_settings.hospital_name),
               hospital_address = COALESCE(EXCLUDED.hospital_address, queue_settings.hospital_address),
               hospital_contact = COALESCE(EXCLUDED.hospital_contact, queue_settings.hospital_contact),
               token_prefix_mode = COALESCE(EXCLUDED.token_prefix_mode, queue_settings.token_prefix_mode),
               allow_walk_in_self_service = COALESCE(EXCLUDED.allow_walk_in_self_service, queue_settings.allow_walk_in_self_service),
               updated_at = now()`,
          [
            hospitalId,
            settings.grace_period_seconds,
            settings.default_extension_minutes,
            settings.auto_no_show_enabled,
            settings.auto_advance_enabled,
            settings.hospital_name ?? null,
            settings.hospital_address ?? null,
            settings.hospital_contact ?? null,
            prefixMode,
            settings.allow_walk_in_self_service ?? true,
          ],
        );
        return { ok: true };
      } catch (fallbackErr) {
        return { ok: false, code: 'DB_ERROR', error: logSyncError('queue settings upsert', fallbackErr) };
      }
    }
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue settings upsert', err) };
  }
}

export async function pgLoadQueueSettings(
  hospitalId: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<Record<string, unknown> | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(hospitalId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Hospital ID must be a valid UUID.' };
  }
  try {
    const res = await pool.query(
      `SELECT grace_period_seconds, default_extension_minutes, auto_no_show_enabled,
              auto_advance_enabled, auto_demo_arrivals_enabled, demo_arrival_interval_seconds,
              demo_max_waiting_per_dept, demo_max_total_tokens, demo_batch_size,
              hospital_name, hospital_address, hospital_contact,
              token_prefix_mode, allow_walk_in_self_service
       FROM queue_settings
       WHERE hospital_id = $1::uuid
       LIMIT 1`,
      [hospitalId],
    );
    return { ok: true, data: res.rows[0] ?? null };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === '42703') {
      try {
        const res = await pool.query(
          `SELECT grace_period_seconds, default_extension_minutes, auto_no_show_enabled,
                  auto_advance_enabled, hospital_name, hospital_address, hospital_contact,
                  token_prefix_mode, allow_walk_in_self_service
           FROM queue_settings
           WHERE hospital_id = $1::uuid
           LIMIT 1`,
          [hospitalId],
        );
        return { ok: true, data: res.rows[0] ?? null };
      } catch (fallbackErr) {
        return { ok: false, code: 'DB_ERROR', error: logSyncError('queue settings read', fallbackErr) };
      }
    }
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue settings read', err) };
  }
}

export async function pgGetAdminOverviewCounts(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{
  total_patients: number;
  active_departments: number;
  total_departments: number;
  active_staff: number;
  total_staff: number;
  active_tokens: number;
  completed_tokens: number;
}>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM patients) AS total_patients,
         (SELECT COUNT(*)::int FROM departments WHERE is_active = true) AS active_departments,
         (SELECT COUNT(*)::int FROM departments) AS total_departments,
         (SELECT COUNT(*)::int FROM staff_profiles WHERE is_active = true) AS active_staff,
         (SELECT COUNT(*)::int FROM staff_profiles) AS total_staff,
         (SELECT COUNT(*)::int FROM queue_tokens WHERE queue_status IN ('Waiting', 'Called', 'In Consultation')) AS active_tokens,
         (SELECT COUNT(*)::int FROM queue_tokens WHERE queue_status = 'Completed') AS completed_tokens`,
    );
    const row = res.rows[0] ?? {};
    return {
      ok: true,
      data: {
        total_patients: Number(row.total_patients ?? 0),
        active_departments: Number(row.active_departments ?? 0),
        total_departments: Number(row.total_departments ?? 0),
        active_staff: Number(row.active_staff ?? 0),
        total_staff: Number(row.total_staff ?? 0),
        active_tokens: Number(row.active_tokens ?? 0),
        completed_tokens: Number(row.completed_tokens ?? 0),
      },
    };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('admin overview counts', err) };
  }
}

// =====================================================================
// EVENTS, MESSAGES & MIRROR PERSISTENCE (backward compatible signatures)
// =====================================================================
export async function pgPersistQueueEvent(
  event: {
    tokenId: string;
    previousStatus: string | null;
    newStatus: string;
    changedByLabel: string;
    note?: string | null;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    await pool.query(
      `INSERT INTO queue_events (token_id, previous_status, new_status, changed_by_label, note)
       VALUES ($1::uuid, $2, $3, $4, $5)`,
      [event.tokenId, event.previousStatus, event.newStatus, event.changedByLabel, event.note ?? null],
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue event insert', err) };
  }
}

export async function pgPersistQueueMessage(
  msg: {
    id?: string;
    tokenId: string;
    senderId?: string | null;
    clientMessageId?: string | null;
    senderRole: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
    senderName: string;
    body: string;
    simulated?: boolean;
    readByDoctor?: boolean;
    readByPatient?: boolean;
    createdAt?: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{ id: string; deduplicated: boolean }>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(msg.tokenId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Token ID must be a valid UUID for PostgreSQL persistence.' };
  }
  try {
    const hasUuidId = Boolean(msg.id && isUuid(msg.id));
    const clientMsgId = msg.clientMessageId?.trim() || null;
    const readByDoctor = msg.readByDoctor ?? msg.senderRole !== 'Patient';
    const readByPatient = msg.readByPatient ?? msg.senderRole === 'Patient';
    const createdAt = msg.createdAt ?? new Date().toISOString();

    const res = await pool.query(
      `INSERT INTO queue_messages (
         ${hasUuidId ? 'id, ' : ''}token_id, sender_id, client_message_id, sender_role,
         sender_name, body, simulated, read_by_doctor, read_by_patient, created_at
       )
       VALUES (
         ${hasUuidId ? '$10::uuid, ' : ''}$1::uuid, $2, $3, $4,
         $5, $6, $7, $8, $9, ${hasUuidId ? '$11' : '$10'}
       )
       ON CONFLICT (token_id, client_message_id) WHERE client_message_id IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [
        msg.tokenId,
        msg.senderId ?? null,
        clientMsgId,
        msg.senderRole,
        msg.senderName,
        msg.body,
        Boolean(msg.simulated),
        readByDoctor,
        readByPatient,
        ...(hasUuidId ? [msg.id, createdAt] : [createdAt]),
      ],
    );

    if ((res.rowCount ?? 0) === 0 && clientMsgId) {
      const existing = await pool.query(
        `SELECT id FROM queue_messages WHERE token_id = $1::uuid AND client_message_id = $2 LIMIT 1`,
        [msg.tokenId, clientMsgId],
      );
      return {
        ok: true,
        data: {
          id: existing.rows[0]?.id ? String(existing.rows[0].id) : (msg.id ?? ''),
          deduplicated: true,
        },
      };
    }

    return {
      ok: true,
      data: {
        id: res.rows[0]?.id ? String(res.rows[0].id) : (msg.id ?? ''),
        deduplicated: false,
      },
    };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue message insert', err) };
  }
}

export async function pgPersistPatient(
  patient: StoredPatient,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    const email = patient.email ? patient.email.trim().toLowerCase() : null;
    const userId = patient.user_id ? patient.user_id.trim() : null;
    if (isUuid(patient.id)) {
      await pool.query(
        `INSERT INTO patients (id, patient_reference, user_id, email, full_name, age, phone, visit_reason, is_demo, created_at)
         VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (patient_reference) DO UPDATE
         SET user_id = COALESCE(EXCLUDED.user_id, patients.user_id),
             email = COALESCE(EXCLUDED.email, patients.email),
             full_name = EXCLUDED.full_name,
             age = EXCLUDED.age,
             phone = EXCLUDED.phone,
             visit_reason = EXCLUDED.visit_reason`,
        [
          patient.id,
          patient.patient_reference,
          userId,
          email,
          patient.full_name,
          patient.age,
          patient.phone,
          patient.visit_reason ?? null,
          Boolean(patient.is_demo),
          patient.created_at,
        ],
      );
      return true;
    }
    await pool.query(
      `INSERT INTO patients (patient_reference, user_id, email, full_name, age, phone, visit_reason, is_demo, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (patient_reference) DO UPDATE
       SET user_id = COALESCE(EXCLUDED.user_id, patients.user_id),
           email = COALESCE(EXCLUDED.email, patients.email),
           full_name = EXCLUDED.full_name,
           age = EXCLUDED.age,
           phone = EXCLUDED.phone,
           visit_reason = EXCLUDED.visit_reason`,
      [
        patient.patient_reference,
        userId,
        email,
        patient.full_name,
        patient.age,
        patient.phone,
        patient.visit_reason ?? null,
        Boolean(patient.is_demo),
        patient.created_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('patient upsert', err);
    return false;
  }
}

export async function pgPersistTokenStatus(
  token: StoredToken & { priority_weight?: number },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    const resolvedCategory =
      token.priority === 'Emergency' ? 'Emergency' : (token.priority_category ?? 'Standard');
    const hasWeight = typeof token.priority_weight === 'number' && Number.isFinite(token.priority_weight);
    const res = await pool.query(
      `UPDATE queue_tokens
       SET queue_status = $1,
           priority = $2,
           priority_category = $3,
           priority_weight = COALESCE($4, priority_weight),
           priority_note = $5,
           status_reason = $6,
           called_at = $7,
           grace_expires_at = $8,
           extension_minutes = $9,
           extension_reason = $10,
           consultation_started_at = $11,
           completed_at = $12
       WHERE tracking_token_hash = $13`,
      [
        token.queue_status,
        token.priority,
        resolvedCategory,
        hasWeight ? Math.round(token.priority_weight!) : null,
        token.priority_note ?? null,
        token.status_reason ?? null,
        token.called_at,
        token.grace_expires_at,
        token.extension_minutes,
        token.extension_reason,
        token.consultation_started_at,
        token.completed_at,
        token.tracking_token_hash,
      ],
    );
    return (res.rowCount ?? 0) > 0;
  } catch (err) {
    logSyncError('token status update', err);
    return false;
  }
}

export async function pgPersistAudit(
  log: StoredAuditLog,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        log.actor_id,
        log.actor_name,
        log.actor_role,
        log.action,
        log.entity_type,
        log.entity_id,
        log.created_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('audit log insert', err);
    return false;
  }
}

export async function pgPersistQueueTokenInsert(
  token: StoredToken & { priority_weight?: number },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  if (!isUuid(token.hospital_id) || !isUuid(token.department_id) || !isUuid(token.patient_id)) {
    return false;
  }
  try {
    const resolvedCategory =
      token.priority === 'Emergency' ? 'Emergency' : (token.priority_category ?? 'Standard');
    const doctorId = token.doctor_id && isUuid(token.doctor_id) ? token.doctor_id : null;
    const hasTokenUuid = isUuid(token.id);
    await pool.query(
      `INSERT INTO queue_tokens (
         ${hasTokenUuid ? 'id, ' : ''}hospital_id, department_id, doctor_id, patient_id, patient_user_id,
         initial_message, service_date, token_number, tracking_token_hash, queue_status, priority,
         priority_category, priority_weight, priority_note, status_reason, issued_at, called_at,
         grace_expires_at, extension_minutes, extension_reason, consultation_started_at,
         completed_at, registration_source, is_demo
       )
       VALUES (
         ${hasTokenUuid ? '$24::uuid, ' : ''}$1::uuid, $2::uuid, $3::uuid, $4::uuid, $5,
         $6, current_date, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16,
         $17, $18, $19, $20,
         $21, $22, $23
       )
       ON CONFLICT (tracking_token_hash) DO UPDATE
       SET queue_status = EXCLUDED.queue_status,
           doctor_id = EXCLUDED.doctor_id,
           patient_user_id = COALESCE(EXCLUDED.patient_user_id, queue_tokens.patient_user_id),
           initial_message = COALESCE(EXCLUDED.initial_message, queue_tokens.initial_message),
           priority = EXCLUDED.priority,
           priority_category = EXCLUDED.priority_category,
           priority_weight = EXCLUDED.priority_weight,
           priority_note = EXCLUDED.priority_note,
           status_reason = EXCLUDED.status_reason,
           called_at = EXCLUDED.called_at,
           grace_expires_at = EXCLUDED.grace_expires_at,
           extension_minutes = EXCLUDED.extension_minutes,
           extension_reason = EXCLUDED.extension_reason,
           consultation_started_at = EXCLUDED.consultation_started_at,
           completed_at = EXCLUDED.completed_at`,
      [
        token.hospital_id,
        token.department_id,
        doctorId,
        token.patient_id,
        token.patient_user_id ?? null,
        token.initial_message ?? null,
        token.token_number,
        token.tracking_token_hash,
        token.queue_status,
        token.priority,
        resolvedCategory,
        typeof token.priority_weight === 'number' && Number.isFinite(token.priority_weight)
          ? Math.round(token.priority_weight)
          : 0,
        token.priority_note ?? null,
        token.status_reason ?? null,
        token.issued_at,
        token.called_at,
        token.grace_expires_at,
        token.extension_minutes,
        token.extension_reason,
        token.consultation_started_at,
        token.completed_at,
        token.registration_source,
        Boolean(token.is_demo),
        ...(hasTokenUuid ? [token.id] : []),
      ],
    );
    return true;
  } catch (err) {
    logSyncError('token upsert', err);
    return false;
  }
}

export async function pgPersistDepartment(
  dept: StoredDepartment,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    if (isUuid(dept.hospital_id)) {
      const hasDeptUuid = isUuid(dept.id);
      await pool.query(
        `INSERT INTO departments (
           ${hasDeptUuid ? 'id, ' : ''}hospital_id, name, code, floor_room, location_code, description,
           avg_consultation_mins, is_active, is_demo
         )
         VALUES (${hasDeptUuid ? '$10::uuid, ' : ''}$1::uuid, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (hospital_id, code) DO UPDATE
         SET name = EXCLUDED.name,
             floor_room = EXCLUDED.floor_room,
             location_code = EXCLUDED.location_code,
             description = EXCLUDED.description,
             avg_consultation_mins = EXCLUDED.avg_consultation_mins,
             is_active = EXCLUDED.is_active`,
        [
          dept.hospital_id,
          dept.name,
          dept.code,
          dept.floor_room,
          dept.location_code || null,
          dept.description,
          dept.avg_consultation_mins,
          dept.is_active,
          Boolean(dept.is_demo),
          ...(hasDeptUuid ? [dept.id] : []),
        ],
      );
      return true;
    }
    await pool.query(
      `UPDATE departments
       SET name = $1,
           floor_room = $2,
           description = $3,
           avg_consultation_mins = $4,
           is_active = $5
       WHERE code = $6`,
      [
        dept.name,
        dept.floor_room,
        dept.description,
        dept.avg_consultation_mins,
        dept.is_active,
        dept.code,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('department upsert', err);
    return false;
  }
}

export async function pgPersistStaffUser(
  user: StoredUser,
  hospitalId: string,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  if (!isUuid(user.id) || !isUuid(hospitalId)) {
    logSyncError('staff upsert', 'Skipped non-UUID identifier');
    return false;
  }
  try {
    const deptId = user.department_id && isUuid(user.department_id) ? user.department_id : null;
    await pool.query(
      `INSERT INTO staff_profiles (
         id, hospital_id, name, email, role, access_role, designation,
         specialization, schedule_summary, room_label, phone,
         availability_status, department_id, password_salt, password_hash,
         is_active, is_demo, created_at
       )
       VALUES (
         $1::uuid, $2::uuid, $3, $4, $5, $6, $7,
         $8, $9, $10, $11,
         $12, $13::uuid, $14, $15,
         $16, $17, $18
       )
       ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           role = EXCLUDED.role,
           access_role = EXCLUDED.access_role,
           designation = EXCLUDED.designation,
           specialization = EXCLUDED.specialization,
           schedule_summary = EXCLUDED.schedule_summary,
           room_label = EXCLUDED.room_label,
           phone = EXCLUDED.phone,
           availability_status = EXCLUDED.availability_status,
           department_id = EXCLUDED.department_id,
           password_salt = COALESCE(EXCLUDED.password_salt, staff_profiles.password_salt),
           password_hash = COALESCE(EXCLUDED.password_hash, staff_profiles.password_hash),
           is_active = EXCLUDED.is_active`,
      [
        user.id,
        hospitalId,
        user.name,
        user.email.toLowerCase(),
        user.role,
        user.access_role ?? user.role,
        user.designation,
        user.specialization ?? null,
        user.schedule_summary ?? null,
        user.room_label ?? null,
        user.phone ?? null,
        user.availability_status ?? 'Available',
        deptId,
        user.password_salt || null,
        user.password_hash || null,
        user.is_active,
        Boolean(user.is_demo),
        user.created_at,
      ],
    );
    if (user.role === 'Doctor' && deptId) {
      await pool.query(
        `INSERT INTO doctors (
           id, staff_profile_id, department_id, room_label, specialization,
           schedule_summary, availability_status, is_available, is_demo
         )
         VALUES ($1::uuid, $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (staff_profile_id) DO UPDATE
         SET department_id = EXCLUDED.department_id,
             room_label = EXCLUDED.room_label,
             specialization = EXCLUDED.specialization,
             schedule_summary = EXCLUDED.schedule_summary,
             availability_status = EXCLUDED.availability_status,
             is_available = EXCLUDED.is_available`,
        [
          user.id,
          deptId,
          user.room_label ?? null,
          user.specialization ?? null,
          user.schedule_summary ?? null,
          user.availability_status ?? 'Available',
          user.is_active && (user.availability_status ?? 'Available') !== 'Off Duty',
          Boolean(user.is_demo),
        ],
      );
    }
    return true;
  } catch (err) {
    logSyncError('staff upsert', err);
    return false;
  }
}

export async function pgPersistStaffAvailability(
  user: StoredUser,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `UPDATE staff_profiles
       SET is_active = $1,
           designation = $2,
           availability_status = $3,
           room_label = $4,
           schedule_summary = $5,
           specialization = $6,
           access_role = $7
       WHERE email = $8`,
      [
        user.is_active,
        user.designation,
        user.availability_status ?? 'Available',
        user.room_label ?? null,
        user.schedule_summary ?? null,
        user.specialization ?? null,
        user.access_role ?? user.role,
        user.email,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('staff update', err);
    return false;
  }
}

export async function pgPersistAppointmentStatus(
  appt: StoredAppointment,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    if (
      isUuid(appt.hospital_id) &&
      isUuid(appt.patient_id) &&
      isUuid(appt.department_id)
    ) {
      const doctorId = appt.doctor_id && isUuid(appt.doctor_id) ? appt.doctor_id : null;
      const linkedTokenId = appt.linked_token_id && isUuid(appt.linked_token_id) ? appt.linked_token_id : null;
      await pool.query(
        `INSERT INTO appointments (
           id, hospital_id, patient_id, department_id, doctor_id,
           scheduled_at, status, reason, notes, linked_token_id,
           is_demo, created_at, updated_at
         )
         VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9, $10::uuid, $11, $12, $13)
         ON CONFLICT (id) DO UPDATE
         SET scheduled_at = EXCLUDED.scheduled_at,
             status = EXCLUDED.status,
             notes = EXCLUDED.notes,
             linked_token_id = COALESCE(EXCLUDED.linked_token_id, appointments.linked_token_id),
             updated_at = EXCLUDED.updated_at`,
        [
          appt.id,
          appt.hospital_id,
          appt.patient_id,
          appt.department_id,
          doctorId,
          appt.scheduled_at,
          appt.status,
          appt.reason ?? null,
          appt.notes ?? null,
          linkedTokenId,
          Boolean(appt.is_demo),
          appt.created_at,
          appt.updated_at,
        ],
      );
      return true;
    }
    await pool.query(
      `UPDATE appointments
       SET status = $1,
           notes = $2,
           updated_at = $3
       WHERE id = $4`,
      [appt.status, appt.notes ?? null, appt.updated_at, appt.id],
    );
    return true;
  } catch (err) {
    logSyncError('appointment upsert', err);
    return false;
  }
}

export const pgPersistAppointment = pgPersistAppointmentStatus;

// =====================================================================
// NOTIFICATIONS, PREFERENCES, PUSH SUBSCRIPTIONS & REMINDERS
// =====================================================================
export async function pgPersistNotification(
  notif: {
    id: string;
    recipient_role: string;
    recipient_id: string | null;
    department_id?: string | null;
    token_id?: string | null;
    token_number?: string | null;
    title: string;
    body: string;
    kind: string;
    delivery_status: string;
    is_read: boolean;
    read_at?: string | null;
    created_at: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO notifications (
         id, recipient_role, recipient_id, department_id, token_id, token_number,
         title, body, kind, delivery_status, is_read, read_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE
       SET is_read = EXCLUDED.is_read,
           read_at = EXCLUDED.read_at,
           delivery_status = EXCLUDED.delivery_status`,
      [
        notif.id,
        notif.recipient_role,
        notif.recipient_id,
        notif.department_id ?? null,
        notif.token_id ?? null,
        notif.token_number ?? null,
        notif.title,
        notif.body,
        notif.kind,
        notif.delivery_status,
        notif.is_read,
        notif.read_at ?? null,
        notif.created_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('notification upsert', err);
    return false;
  }
}

export async function pgPersistNotificationPreferences(
  prefs: {
    user_id: string;
    user_role: string;
    enabled: boolean;
    queue_updates: boolean;
    messages: boolean;
    appointments: boolean;
    reassignments: boolean;
    browser_push_enabled: boolean;
    updated_at: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO notification_preferences (
         user_id, user_role, enabled, queue_updates, messages,
         appointments, reassignments, browser_push_enabled, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id) DO UPDATE
       SET enabled = EXCLUDED.enabled,
           queue_updates = EXCLUDED.queue_updates,
           messages = EXCLUDED.messages,
           appointments = EXCLUDED.appointments,
           reassignments = EXCLUDED.reassignments,
           browser_push_enabled = EXCLUDED.browser_push_enabled,
           updated_at = EXCLUDED.updated_at`,
      [
        prefs.user_id,
        prefs.user_role,
        prefs.enabled,
        prefs.queue_updates,
        prefs.messages,
        prefs.appointments,
        prefs.reassignments,
        prefs.browser_push_enabled,
        prefs.updated_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('notification preferences upsert', err);
    return false;
  }
}

export async function pgPersistAppointmentReminder(
  rem: {
    id: string;
    appointment_id: string;
    reminder_window: string;
    scheduled_for: string;
    delivery_status: string;
    channel: string;
    error_message?: string | null;
    sent_at?: string | null;
    created_at: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO appointment_reminders (
         id, appointment_id, reminder_window, scheduled_for,
         delivery_status, channel, error_message, sent_at, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (appointment_id, reminder_window) DO UPDATE
       SET delivery_status = EXCLUDED.delivery_status,
           error_message = EXCLUDED.error_message,
           sent_at = EXCLUDED.sent_at`,
      [
        rem.id,
        rem.appointment_id,
        rem.reminder_window,
        rem.scheduled_for,
        rem.delivery_status,
        rem.channel,
        rem.error_message ?? null,
        rem.sent_at ?? null,
        rem.created_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('appointment reminder upsert', err);
    return false;
  }
}

export async function pgPersistReassignment(
  rec: {
    id: string;
    token_id: string;
    department_id: string;
    from_doctor_id: string | null;
    to_doctor_id: string | null;
    reason: string;
    reassigned_by_id: string;
    reassigned_by_name: string;
    created_at: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  if (
    !isUuid(rec.token_id) ||
    !isUuid(rec.department_id) ||
    (rec.from_doctor_id !== null && !isUuid(rec.from_doctor_id)) ||
    (rec.to_doctor_id !== null && !isUuid(rec.to_doctor_id))
  ) {
    logSyncError('queue reassignment insert', 'Skipped non-UUID demo identifier');
    return false;
  }
  try {
    await pool.query(
      `INSERT INTO queue_reassignments (
         id, token_id, department_id, from_doctor_id, to_doctor_id,
         reason, reassigned_by_id, reassigned_by_name, created_at
       )
       VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9)`,
      [
        rec.id,
        rec.token_id,
        rec.department_id,
        rec.from_doctor_id,
        rec.to_doctor_id,
        rec.reason,
        rec.reassigned_by_id,
        rec.reassigned_by_name,
        rec.created_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('queue reassignment insert', err);
    return false;
  }
}

/**
 * Atomically reassigns an active queue token to another doctor in the SAME department:
 * locks the token row, verifies active status and same-department target doctor,
 * updates queue_tokens.doctor_id, records queue_reassignments, and appends queue_events.
 */
export async function pgReassignTokenTransactional(
  params: {
    reassignmentId: string;
    tokenId: string;
    targetDoctorId: string;
    reason: string;
    actorId: string;
    actorName: string;
    createdAt?: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{ token_id: string; department_id: string; from_doctor_id: string | null; to_doctor_id: string }>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(params.tokenId) || !isUuid(params.targetDoctorId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Token and doctor IDs must be valid UUIDs for PostgreSQL persistence.' };
  }
  try {
    const out = await withTransaction(async (client) => {
      const tokRes = await client.query(
        `SELECT id, department_id, doctor_id, queue_status, token_number
         FROM queue_tokens
         WHERE id = $1::uuid
         FOR UPDATE`,
        [params.tokenId],
      );
      const tok = tokRes.rows[0];
      if (!tok) {
        const err = new Error('Token not found.') as Error & { code?: string };
        err.code = 'TOKEN_NOT_FOUND';
        throw err;
      }
      const status = String(tok.queue_status);
      if (status !== 'Waiting' && status !== 'Called' && status !== 'In Consultation') {
        const err = new Error('Only active tokens can be reassigned.') as Error & { code?: string };
        err.code = 'TOKEN_CLOSED';
        throw err;
      }
      const deptId = String(tok.department_id);
      const fromDocId = tok.doctor_id ? String(tok.doctor_id) : null;
      if (fromDocId === params.targetDoctorId) {
        const err = new Error('Token is already assigned to this doctor.') as Error & { code?: string };
        err.code = 'DUPLICATE_ASSIGNMENT';
        throw err;
      }

      const docRes = await client.query(
        `SELECT id, department_id, is_available FROM doctors WHERE id = $1::uuid LIMIT 1`,
        [params.targetDoctorId],
      );
      const doc = docRes.rows[0];
      if (!doc || String(doc.department_id) !== deptId) {
        const err = new Error('Target doctor must belong to the same department.') as Error & { code?: string };
        err.code = 'CROSS_DEPARTMENT_FORBIDDEN';
        throw err;
      }
      if (doc.is_available === false) {
        const err = new Error('Target doctor is currently unavailable.') as Error & { code?: string };
        err.code = 'DOCTOR_UNAVAILABLE';
        throw err;
      }

      await client.query(
        `UPDATE queue_tokens SET doctor_id = $1::uuid WHERE id = $2::uuid`,
        [params.targetDoctorId, params.tokenId],
      );

      const createdAt = params.createdAt ?? new Date().toISOString();
      await client.query(
        `INSERT INTO queue_reassignments (
           id, token_id, department_id, from_doctor_id, to_doctor_id,
           reason, reassigned_by_id, reassigned_by_name, created_at
         )
         VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9)`,
        [
          params.reassignmentId,
          params.tokenId,
          deptId,
          fromDocId,
          params.targetDoctorId,
          params.reason,
          params.actorId,
          params.actorName,
          createdAt,
        ],
      );

      await client.query(
        `INSERT INTO queue_events (token_id, previous_status, new_status, changed_by_label, note)
         VALUES ($1::uuid, $2, $2, $3, $4)`,
        [params.tokenId, status, params.actorName, `Reassigned doctor: ${params.reason}`],
      );

      return {
        token_id: params.tokenId,
        department_id: deptId,
        from_doctor_id: fromDocId,
        to_doctor_id: params.targetDoctorId,
      };
    }, pool as Parameters<typeof withTransaction>[1]);

    return { ok: true, data: out };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (
      code === 'TOKEN_NOT_FOUND' ||
      code === 'TOKEN_CLOSED' ||
      code === 'DUPLICATE_ASSIGNMENT' ||
      code === 'CROSS_DEPARTMENT_FORBIDDEN' ||
      code === 'DOCTOR_UNAVAILABLE'
    ) {
      return { ok: false, code, error: err instanceof Error ? err.message : code };
    }
    return { ok: false, code: 'DB_ERROR', error: logSyncError('transactional token reassignment', err) };
  }
}

export async function pgPersistPushSubscription(
  sub: {
    id: string;
    user_id: string;
    user_role: string;
    endpoint_hash: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    status: 'active' | 'expired';
    failure_count: number;
    last_error: string | null;
    created_at: string;
    updated_at: string;
  },
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO push_subscriptions (
         id, user_id, user_role, endpoint_hash, endpoint, p256dh, auth,
         status, failure_count, last_error, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (endpoint_hash) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           user_role = EXCLUDED.user_role,
           endpoint = EXCLUDED.endpoint,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           status = EXCLUDED.status,
           failure_count = EXCLUDED.failure_count,
           last_error = EXCLUDED.last_error,
           updated_at = EXCLUDED.updated_at`,
      [
        sub.id,
        sub.user_id,
        sub.user_role,
        sub.endpoint_hash,
        sub.endpoint,
        sub.p256dh,
        sub.auth,
        sub.status,
        sub.failure_count,
        sub.last_error,
        sub.created_at,
        sub.updated_at,
      ],
    );
    return true;
  } catch (err) {
    logSyncError('push subscription upsert', err);
    return false;
  }
}

export async function pgMarkMessagesRead(
  tokenId: string,
  readerRole: 'Patient' | 'Doctor' | 'Admin',
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    const col = readerRole === 'Patient' ? 'read_by_patient' : 'read_by_doctor';
    const senderCond = readerRole === 'Patient' ? `sender_role <> 'Patient'` : `sender_role = 'Patient'`;
    await pool.query(
      `UPDATE queue_messages
       SET ${col} = true, read_at = COALESCE(read_at, now())
       WHERE token_id = $1::uuid AND ${senderCond}`,
      [tokenId],
    );
    return true;
  } catch (err) {
    logSyncError('messages mark read', err);
    return false;
  }
}

export async function pgDeletePushSubscription(
  userId: string,
  endpointHash: string,
  poolOverride?: QueryablePool | null,
): Promise<boolean> {
  const pool = getPool(poolOverride);
  if (!pool) return false;
  try {
    const res = await pool.query(
      `DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint_hash = $2`,
      [userId, endpointHash],
    );
    return (res.rowCount ?? 0) > 0;
  } catch (err) {
    logSyncError('push subscription delete', err);
    return false;
  }
}

export async function pgPersistPriorityRules(
  hospitalId: string,
  rules: {
    weights: Record<string, number>;
    fairness_wait_threshold_mins: number;
    fairness_boost_per_min: number;
    fairness_max_boost: number;
  },
  poolOverride?: QueryablePool | null,
): Promise<PgResult> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(hospitalId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Hospital ID must be a valid UUID.' };
  }
  try {
    await pool.query(
      `INSERT INTO priority_rules (
         hospital_id, weights, fairness_wait_threshold_mins,
         fairness_boost_per_min, fairness_max_boost, updated_at
       )
       VALUES ($1::uuid, $2::jsonb, $3, $4, $5, now())
       ON CONFLICT (hospital_id) DO UPDATE
       SET weights = EXCLUDED.weights,
           fairness_wait_threshold_mins = EXCLUDED.fairness_wait_threshold_mins,
           fairness_boost_per_min = EXCLUDED.fairness_boost_per_min,
           fairness_max_boost = EXCLUDED.fairness_max_boost,
           updated_at = now()`,
      [
        hospitalId,
        JSON.stringify(rules.weights),
        rules.fairness_wait_threshold_mins,
        rules.fairness_boost_per_min,
        rules.fairness_max_boost,
      ],
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('priority rules upsert', err) };
  }
}

export async function pgLoadPriorityRules(
  hospitalId: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<Record<string, unknown> | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  if (!isUuid(hospitalId)) {
    return { ok: false, code: 'INVALID_UUID', error: 'Hospital ID must be a valid UUID.' };
  }
  try {
    const res = await pool.query(
      `SELECT weights, fairness_wait_threshold_mins, fairness_boost_per_min, fairness_max_boost
       FROM priority_rules
       WHERE hospital_id = $1::uuid
       LIMIT 1`,
      [hospitalId],
    );
    return { ok: true, data: res.rows[0] ?? null };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('priority rules read', err) };
  }
}

// =====================================================================
// FULL RESTART HYDRATION LOADERS (restore persisted state on startup)
// =====================================================================
function isoOrNow(val: unknown): string {
  if (!val) return new Date().toISOString();
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function isoOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function pgResolveActiveHospital(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<{ id: string; name: string; address: string; contact: string } | null>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, name, address, contact
       FROM hospitals
       WHERE is_active = true
       ORDER BY created_at ASC
       LIMIT 1`,
    );
    const row = res.rows[0];
    if (!row) return { ok: true, data: null };
    return {
      ok: true,
      data: {
        id: String(row.id),
        name: String(row.name ?? ''),
        address: String(row.address ?? ''),
        contact: String(row.contact ?? ''),
      },
    };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('active hospital lookup', err) };
  }
}

export async function pgLoadDepartments(
  hospitalId?: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredDepartment[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res =
      hospitalId && isUuid(hospitalId)
        ? await pool.query(
            `SELECT id, hospital_id, name, code, floor_room, location_code, description,
                    avg_consultation_mins, is_active, is_demo
             FROM departments
             WHERE hospital_id = $1::uuid
             ORDER BY code ASC`,
            [hospitalId],
          )
        : await pool.query(
            `SELECT id, hospital_id, name, code, floor_room, location_code, description,
                    avg_consultation_mins, is_active, is_demo
             FROM departments
             ORDER BY code ASC`,
          );
    const items: StoredDepartment[] = res.rows.map((r) => ({
      id: String(r.id),
      hospital_id: String(r.hospital_id),
      name: String(r.name),
      code: String(r.code),
      floor_room: String(r.floor_room ?? ''),
      location_code: String(r.location_code ?? ''),
      description: String(r.description ?? ''),
      avg_consultation_mins: Number(r.avg_consultation_mins ?? 8),
      is_active: Boolean(r.is_active),
      is_demo: Boolean(r.is_demo),
      last_token_seq: 0,
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('departments load', err) };
  }
}

export async function pgLoadStaffUsers(
  hospitalId?: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredUser[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res =
      hospitalId && isUuid(hospitalId)
        ? await pool.query(
            `SELECT id, name, email, role, access_role, designation, specialization,
                    schedule_summary, availability_status, phone, department_id,
                    room_label, password_salt, password_hash, is_active, is_demo, created_at
             FROM staff_profiles
             WHERE hospital_id = $1::uuid
             ORDER BY created_at ASC`,
            [hospitalId],
          )
        : await pool.query(
            `SELECT id, name, email, role, access_role, designation, specialization,
                    schedule_summary, availability_status, phone, department_id,
                    room_label, password_salt, password_hash, is_active, is_demo, created_at
             FROM staff_profiles
             ORDER BY created_at ASC`,
          );
    const items: StoredUser[] = res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      email: String(r.email).toLowerCase(),
      password_salt: String(r.password_salt ?? ''),
      password_hash: String(r.password_hash ?? ''),
      role: String(r.role) as UserRole,
      access_role: (r.access_role ? String(r.access_role) : String(r.role)) as AccessRole,
      designation: String(r.designation ?? ''),
      specialization: r.specialization ? String(r.specialization) : undefined,
      schedule_summary: r.schedule_summary ? String(r.schedule_summary) : undefined,
      availability_status: (r.availability_status ? String(r.availability_status) : 'Available') as AvailabilityStatus,
      phone: r.phone ? String(r.phone) : undefined,
      department_id: r.department_id ? String(r.department_id) : null,
      room_label: r.room_label ? String(r.room_label) : undefined,
      is_active: Boolean(r.is_active),
      is_demo: Boolean(r.is_demo),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('staff users load', err) };
  }
}

export async function pgLoadPatients(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredPatient[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, patient_reference, user_id, email, full_name, age, phone, visit_reason, is_demo, created_at
       FROM patients
       ORDER BY created_at DESC`,
    );
    const items: StoredPatient[] = res.rows.map((r) => ({
      id: String(r.id),
      patient_reference: String(r.patient_reference),
      user_id: r.user_id ? String(r.user_id) : null,
      email: r.email ? String(r.email).toLowerCase() : null,
      full_name: String(r.full_name),
      age: Number(r.age ?? 0),
      phone: String(r.phone ?? ''),
      visit_reason: r.visit_reason ? String(r.visit_reason) : undefined,
      is_demo: Boolean(r.is_demo),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('patients load', err) };
  }
}

export async function pgLoadQueueTokens(
  hospitalId?: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredToken[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res =
      hospitalId && isUuid(hospitalId)
        ? await pool.query(
            `SELECT id, hospital_id, department_id, doctor_id, patient_id, patient_user_id,
                    initial_message, token_number, tracking_token_hash, queue_status, priority,
                    priority_category, priority_note, status_reason, issued_at, called_at,
                    grace_expires_at, extension_minutes, extension_reason, consultation_started_at,
                    completed_at, registration_source, is_demo
             FROM queue_tokens
             WHERE hospital_id = $1::uuid
             ORDER BY issued_at DESC`,
            [hospitalId],
          )
        : await pool.query(
            `SELECT id, hospital_id, department_id, doctor_id, patient_id, patient_user_id,
                    initial_message, token_number, tracking_token_hash, queue_status, priority,
                    priority_category, priority_note, status_reason, issued_at, called_at,
                    grace_expires_at, extension_minutes, extension_reason, consultation_started_at,
                    completed_at, registration_source, is_demo
             FROM queue_tokens
             ORDER BY issued_at DESC`,
          );
    const items: StoredToken[] = res.rows.map((r) => ({
      id: String(r.id),
      hospital_id: String(r.hospital_id),
      department_id: String(r.department_id),
      doctor_id: r.doctor_id ? String(r.doctor_id) : null,
      patient_id: String(r.patient_id),
      patient_user_id: r.patient_user_id ? String(r.patient_user_id) : null,
      initial_message: r.initial_message ? String(r.initial_message) : null,
      token_number: String(r.token_number),
      tracking_token_hash: String(r.tracking_token_hash),
      queue_status: String(r.queue_status) as TokenStatus,
      priority: String(r.priority) === 'Emergency' ? 'Emergency' : 'Standard',
      priority_category: (r.priority_category ? String(r.priority_category) : 'Standard') as StoredToken['priority_category'],
      priority_note: r.priority_note ? String(r.priority_note) : undefined,
      status_reason: r.status_reason ? String(r.status_reason) : null,
      issued_at: isoOrNow(r.issued_at),
      called_at: isoOrNull(r.called_at),
      grace_expires_at: isoOrNull(r.grace_expires_at),
      extension_minutes: Number(r.extension_minutes ?? 0),
      extension_reason: r.extension_reason ? String(r.extension_reason) : null,
      extended_by_name: null,
      consultation_started_at: isoOrNull(r.consultation_started_at),
      completed_at: isoOrNull(r.completed_at),
      registration_source: String(r.registration_source) === 'Reception' ? 'Reception' : 'Self-Service',
      is_demo: Boolean(r.is_demo),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue tokens load', err) };
  }
}

export async function pgLoadAppointments(
  hospitalId?: string,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredAppointment[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res =
      hospitalId && isUuid(hospitalId)
        ? await pool.query(
            `SELECT id, hospital_id, patient_id, department_id, doctor_id, scheduled_at,
                    status, reason, notes, linked_token_id, is_demo, created_at, updated_at
             FROM appointments
             WHERE hospital_id = $1::uuid
             ORDER BY scheduled_at DESC`,
            [hospitalId],
          )
        : await pool.query(
            `SELECT id, hospital_id, patient_id, department_id, doctor_id, scheduled_at,
                    status, reason, notes, linked_token_id, is_demo, created_at, updated_at
             FROM appointments
             ORDER BY scheduled_at DESC`,
          );
    const items: StoredAppointment[] = res.rows.map((r) => ({
      id: String(r.id),
      hospital_id: String(r.hospital_id),
      patient_id: String(r.patient_id),
      department_id: String(r.department_id),
      doctor_id: r.doctor_id ? String(r.doctor_id) : null,
      scheduled_at: isoOrNow(r.scheduled_at),
      status: String(r.status) as AppointmentStatus,
      reason: r.reason ? String(r.reason) : undefined,
      notes: r.notes ? String(r.notes) : undefined,
      linked_token_id: r.linked_token_id ? String(r.linked_token_id) : null,
      is_demo: Boolean(r.is_demo),
      created_at: isoOrNow(r.created_at),
      updated_at: isoOrNow(r.updated_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('appointments load', err) };
  }
}

export async function pgLoadNotifications(
  limit = 500,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredNotification[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, recipient_role, recipient_id, department_id, token_id, token_number,
              title, body, kind, delivery_status, is_read, read_at, created_at
       FROM notifications
       ORDER BY created_at DESC
       LIMIT $1`,
      [Math.max(1, Math.min(2000, limit))],
    );
    const items: StoredNotification[] = res.rows.map((r) => ({
      id: String(r.id),
      recipient_role: String(r.recipient_role) as UserRole,
      recipient_id: r.recipient_id ? String(r.recipient_id) : null,
      department_id: r.department_id ? String(r.department_id) : null,
      token_id: r.token_id ? String(r.token_id) : null,
      token_number: r.token_number ? String(r.token_number) : null,
      title: String(r.title),
      body: String(r.body),
      kind: String(r.kind) as StoredNotification['kind'],
      delivery_status: String(r.delivery_status) as StoredNotification['delivery_status'],
      is_read: Boolean(r.is_read),
      read_at: isoOrNull(r.read_at),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('notifications load', err) };
  }
}

export async function pgLoadNotificationPreferences(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredNotificationPreferences[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT user_id, user_role, enabled, queue_updates, messages,
              appointments, reassignments, browser_push_enabled, updated_at
       FROM notification_preferences`,
    );
    const items: StoredNotificationPreferences[] = res.rows.map((r) => ({
      user_id: String(r.user_id),
      user_role: String(r.user_role) as UserRole,
      enabled: Boolean(r.enabled),
      queue_updates: Boolean(r.queue_updates),
      messages: Boolean(r.messages),
      appointments: Boolean(r.appointments),
      reassignments: Boolean(r.reassignments),
      browser_push_enabled: Boolean(r.browser_push_enabled),
      updated_at: isoOrNow(r.updated_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('notification preferences load', err) };
  }
}

export async function pgLoadPushSubscriptions(
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredPushSubscription[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, user_id, user_role, endpoint_hash, endpoint, p256dh, auth,
              status, failure_count, last_error, created_at, updated_at
       FROM push_subscriptions`,
    );
    const items: StoredPushSubscription[] = res.rows.map((r) => ({
      id: String(r.id),
      user_id: String(r.user_id),
      user_role: String(r.user_role) as UserRole,
      endpoint_hash: String(r.endpoint_hash),
      endpoint: String(r.endpoint),
      keys: {
        p256dh: String(r.p256dh),
        auth: String(r.auth),
      },
      status: String(r.status) === 'expired' ? 'expired' : 'active',
      failure_count: Number(r.failure_count ?? 0),
      last_error: r.last_error ? String(r.last_error) : null,
      created_at: isoOrNow(r.created_at),
      updated_at: isoOrNow(r.updated_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('push subscriptions load', err) };
  }
}

export async function pgLoadAppointmentReminders(
  limit = 500,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredAppointmentReminder[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, appointment_id, reminder_window, scheduled_for,
              delivery_status, channel, error_message, sent_at, created_at
       FROM appointment_reminders
       ORDER BY created_at DESC
       LIMIT $1`,
      [Math.max(1, Math.min(2000, limit))],
    );
    const items: StoredAppointmentReminder[] = res.rows.map((r) => ({
      id: String(r.id),
      appointment_id: String(r.appointment_id),
      reminder_window: String(r.reminder_window) as StoredAppointmentReminder['reminder_window'],
      scheduled_for: isoOrNow(r.scheduled_for),
      delivery_status: String(r.delivery_status) as StoredAppointmentReminder['delivery_status'],
      channel: String(r.channel) === 'web_push' ? 'web_push' : 'in_app',
      error_message: r.error_message ? String(r.error_message) : null,
      sent_at: isoOrNull(r.sent_at),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('appointment reminders load', err) };
  }
}

export async function pgLoadAuditLogs(
  limit = 200,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredAuditLog[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, actor_id, actor_name, actor_role, action, entity_type, entity_id, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [Math.max(1, Math.min(1000, limit))],
    );
    const items: StoredAuditLog[] = res.rows.map((r) => ({
      id: String(r.id),
      actor_id: String(r.actor_id),
      actor_name: String(r.actor_name),
      actor_role: String(r.actor_role) as UserRole,
      action: String(r.action),
      entity_type: String(r.entity_type),
      entity_id: String(r.entity_id),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('audit logs load', err) };
  }
}

export async function pgLoadReassignments(
  limit = 200,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredReassignment[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, token_id, department_id, from_doctor_id, to_doctor_id,
              reason, reassigned_by_id, reassigned_by_name, created_at
       FROM queue_reassignments
       ORDER BY created_at DESC
       LIMIT $1`,
      [Math.max(1, Math.min(1000, limit))],
    );
    const items: StoredReassignment[] = res.rows.map((r) => ({
      id: String(r.id),
      token_id: String(r.token_id),
      department_id: String(r.department_id),
      from_doctor_id: r.from_doctor_id ? String(r.from_doctor_id) : null,
      to_doctor_id: r.to_doctor_id ? String(r.to_doctor_id) : null,
      reason: String(r.reason),
      reassigned_by_id: String(r.reassigned_by_id),
      reassigned_by_name: String(r.reassigned_by_name),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('reassignments load', err) };
  }
}

export async function pgLoadQueueMessages(
  limit = 1000,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredMessage[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, token_id, sender_id, client_message_id, sender_role, sender_name,
              body, simulated, read_by_doctor, read_by_patient, read_at, created_at
       FROM (
         SELECT id, token_id, sender_id, client_message_id, sender_role, sender_name,
                body, simulated, read_by_doctor, read_by_patient, read_at, created_at
         FROM queue_messages
         ORDER BY created_at DESC
         LIMIT $1
       ) recent
       ORDER BY created_at ASC`,
      [Math.max(1, Math.min(5000, limit))],
    );
    const items: StoredMessage[] = res.rows.map((r) => ({
      id: String(r.id),
      token_id: String(r.token_id),
      sender_id: r.sender_id ? String(r.sender_id) : null,
      client_message_id: r.client_message_id ? String(r.client_message_id) : null,
      sender_role: String(r.sender_role) as StoredMessage['sender_role'],
      sender_name: String(r.sender_name),
      body: String(r.body),
      simulated: Boolean(r.simulated),
      read_by_doctor: Boolean(r.read_by_doctor),
      read_by_patient: Boolean(r.read_by_patient),
      read_at: isoOrNull(r.read_at),
      created_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue messages load', err) };
  }
}

export async function pgLoadQueueEvents(
  limit = 1000,
  poolOverride?: QueryablePool | null,
): Promise<PgResult<StoredHistoryEntry[]>> {
  const pool = getPool(poolOverride);
  if (!pool) return { ok: false, code: 'NO_POOL', error: 'PostgreSQL pool is not connected.' };
  try {
    const res = await pool.query(
      `SELECT id, token_id, previous_status, new_status, changed_by_label, note, created_at
       FROM (
         SELECT id, token_id, previous_status, new_status, changed_by_label, note, created_at
         FROM queue_events
         ORDER BY created_at DESC
         LIMIT $1
       ) recent
       ORDER BY created_at ASC`,
      [Math.max(1, Math.min(5000, limit))],
    );
    const items: StoredHistoryEntry[] = res.rows.map((r) => ({
      id: String(r.id),
      token_id: String(r.token_id),
      previous_status: r.previous_status ? (String(r.previous_status) as TokenStatus) : null,
      new_status: String(r.new_status) as TokenStatus,
      changed_by_name: String(r.changed_by_label ?? 'System'),
      note: r.note ? String(r.note) : undefined,
      changed_at: isoOrNow(r.created_at),
    }));
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, code: 'DB_ERROR', error: logSyncError('queue events load', err) };
  }
}
