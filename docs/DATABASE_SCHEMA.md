# Database Schema

## Migrations

Authoritative PostgreSQL / Supabase migrations live in `/supabase/migrations/` and must be applied in exact numerical order:

1. `001_initial_schema.sql` — Core tables (`hospitals`, `queue_settings`, `departments`, `staff_profiles`, `doctors`, `patients`, `patient_registrations`, `queue_counters`, `queue_tokens`, `queue_events`, `queue_messages`, `hospital_floors`, `hospital_locations`, `navigation_edges`, `audit_logs`), indexes, and `issue_next_token(...)` RPC with `FOR UPDATE` locking.
2. `002_rls_policies.sql` — Row Level Security policies restricting `staff_profiles`, `queue_tokens`, `queue_settings`, and `audit_logs` while allowing public read-only catalog access.
3. `003_complete_operations.sql` — Non-destructive operational extensions: `appointments`, `staff_sessions`, extended `queue_settings` fields (including `token_prefix_mode`), `is_demo` flags, standalone staff password hash/salt columns, and query indexes.
4. `004_smart_queue_and_notifications.sql` — Smart queue priority categories/weights, `queue_messages` read receipts, `priority_rules`, `notifications`, `notification_preferences`, `push_subscriptions`, `appointment_reminders` (unique `(appointment_id, reminder_window)`), `queue_reassignments`, and RLS policies.
5. `005_appointments_noshow_and_constraints.sql` — Aligns `appointments.status` check constraint with `'No Show'` and adds indexes for staff email lookup, push subscription status, and token service dates.

## Supabase vs. Standalone PostgreSQL Compatibility

- The migrations currently target **Supabase PostgreSQL**: `001_initial_schema.sql` defines `staff_profiles.id uuid primary key references auth.users(id)`, and `002_rls_policies.sql` / `004_smart_queue_and_notifications.sql` use `auth.uid()` in RLS policies.
- Plain non-Supabase PostgreSQL requires either removing/replacing the `auth.users(id)` foreign key and `auth.uid()` policy expressions, or provisioning an explicit `auth` compatibility schema before running migrations `001`–`005`.
- Note for doctor assignment foreign keys: `queue_tokens.doctor_id`, `appointments.doctor_id`, `queue_reassignments`, and `pgReassignTokenTransactional` reference `doctors(id)`. Ensure every active doctor provisioned in `staff_profiles` also has a corresponding `doctors` row in PostgreSQL.

## Consistent Entity ID Strategy

- **PostgreSQL mode (`storage.mode === 'postgres'`):** Newly created patients, queue tokens, departments, and staff accounts generate UUIDs (`nextEntityId(..., true)` / `crypto.randomUUID()`), and `pgPersistPatient`, `pgPersistDepartment`, and `pgPersistQueueTokenInsert` persist those explicit UUIDs so in-memory records and PostgreSQL foreign keys match identically.
- **Public patient registration:** In PostgreSQL mode, patient persistence is awaited before inserting the linked `queue_tokens` row to prevent foreign-key races.
- **Demo Mode (`demo-memory`):** Preserves human-readable prefixed IDs (`pat-*`, `tok-*`, `dept-*`, `usr-*`).

## Token Prefix Mode Normalization

- Migration `003` defaults `queue_settings.token_prefix_mode` to `'department-code'`.
- Canonical API values are `'Department Code'` and `'Sequential'`.
- `normalizeTokenPrefixMode()` and `pgPersistQueueSettings()` normalize legacy values (`'department-code'`, `'opd-date'`, `'sequential'`) cleanly during persistence and startup hydration.

## Restart Hydration

On startup in PostgreSQL mode, `hydrateRuntimeFromPostgres()` restores:
- Active hospital, `departments` (replaces seed array unconditionally even when empty), `staff_profiles` (replaces seed array unconditionally even when empty), `patients`, `queue_tokens`, `appointments`, `queue_settings`, `priority_rules`, `notifications`, `notification_preferences`, `push_subscriptions`, `appointment_reminders`, `audit_logs`, and `queue_reassignments`.
- Per-department `last_token_seq` counters are recomputed from hydrated tokens so post-restart token numbering does not reset to `-001`.
- Expired rows in `staff_sessions` are cleaned up at startup.

## Demo Mode vs. Production Database

- **Development (`NODE_ENV !== 'production'`):** When `DATABASE_URL` is unset or unreachable, the server logs a warning and runs in clearly labelled `demo-memory` mode (data resets on server restart).
- **Production (`NODE_ENV === 'production'`):** `DATABASE_URL` is **mandatory**. The server fails closed (`process.exit(1)` on startup and `HTTP 503 DATABASE_UNAVAILABLE` on API requests) and **never** falls back to in-memory Demo Mode. Seeded `is_demo` staff accounts are also rejected by `POST /api/v1/auth/login` in production or PostgreSQL-backed runtimes.

## Migration 006 — Patient–Doctor Live Chat & Strict Isolation

`supabase/migrations/006_patient_doctor_live_chat.sql` is idempotent and non-destructive:
- **`patients`**: adds `user_id text` (partial unique index) and `email text` (lower partial unique index) to link authenticated patient accounts.
- **`queue_tokens`**: adds `patient_user_id text` and `initial_message text` plus indexes on `(doctor_id, queue_status, issued_at desc)` and `(patient_user_id, issued_at desc)`.
- **`queue_messages`**: adds `sender_id text`, `client_message_id text` (partial unique index on `(token_id, client_message_id)` for duplicate-safe retries), ascending timeline index `(token_id, created_at asc)`, and body-length check constraint.
- **RLS policies**: patients can only access their own records/tickets/messages; doctors can access tickets/messages explicitly assigned to them or unassigned tickets in their own department; Admin/Receptionist retain operational scope.