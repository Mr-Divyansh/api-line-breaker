import { getPgPool } from './db.ts';
import type {
  StoredAppointment,
  StoredAuditLog,
  StoredDepartment,
  StoredPatient,
  StoredToken,
  StoredUser,
} from './store.ts';

/**
 * Optional parameterized PostgreSQL persistence layer.
 * When DATABASE_URL is connected, operational writes mirror into PostgreSQL using
 * safe parameterized queries without crashing demo-memory fallback flows.
 * Note: For full production schema bootstrapping, apply supabase/migrations/001..003.
 */
function logSyncError(op: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  console.warn(`[PG Sync] Skipped ${op}: ${message}`);
}

export async function pgPersistPatient(patient: StoredPatient): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO patients (patient_reference, full_name, age, phone, visit_reason, is_demo, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (patient_reference) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           age = EXCLUDED.age,
           phone = EXCLUDED.phone,
           visit_reason = EXCLUDED.visit_reason`,
      [
        patient.patient_reference,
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

export async function pgPersistTokenStatus(token: StoredToken): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  try {
    await pool.query(
      `UPDATE queue_tokens
       SET queue_status = $1,
           priority = $2,
           priority_note = $3,
           status_reason = $4,
           called_at = $5,
           grace_expires_at = $6,
           extension_minutes = $7,
           extension_reason = $8,
           consultation_started_at = $9,
           completed_at = $10
       WHERE tracking_token_hash = $11`,
      [
        token.queue_status,
        token.priority,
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
    return true;
  } catch (err) {
    logSyncError('token status update', err);
    return false;
  }
}

export async function pgPersistAudit(log: StoredAuditLog): Promise<boolean> {
  const pool = getPgPool();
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

export async function pgPersistDepartment(dept: StoredDepartment): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  try {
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
    logSyncError('department update', err);
    return false;
  }
}

export async function pgPersistStaffAvailability(user: StoredUser): Promise<boolean> {
  const pool = getPgPool();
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

export async function pgPersistAppointmentStatus(appt: StoredAppointment): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  try {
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
    logSyncError('appointment update', err);
    return false;
  }
}
