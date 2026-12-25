# Database Schema

## Migrations

Authoritative PostgreSQL / Supabase migrations live in `/supabase/migrations/`:

1. `001_initial_schema.sql` — Core tables, constraints, indexes, `tracking_token_hash`, `queue_settings`, `navigation_edges` corridor instructions, and `issue_next_token(...)` RPC with `FOR UPDATE` locking.
2. `002_rls_policies.sql` — Row Level Security policies restricting `staff_profiles`, `patients`, `queue_tokens`, `queue_messages`, and `audit_logs`.

## Key Tables

- `hospitals`, `departments`, `staff_profiles`, `doctors`
- `patients`, `patient_registrations`
- `queue_counters`, `queue_tokens` (includes `tracking_token_hash`, `extension_minutes`, `extension_reason`, `grace_expires_at`), `queue_events`, `queue_messages`
- `queue_settings` (`grace_period_seconds`, `default_extension_minutes`, `auto_no_show_enabled`, `auto_advance_enabled`)
- `hospital_floors`, `hospital_locations`, `navigation_nodes`, `navigation_edges`, `navigation_routes`
- `audit_logs`

## Demo Mode vs. Live Database

- **Demo Mode (current default when `DATABASE_URL` is unset)**: Data resides in memory (`server/store.ts`) and resets on server restart.
- **Live PostgreSQL / Supabase (Requires Configuration)**: Set `DATABASE_URL` (and `DATABASE_SSL` if required) and run both migration files in order.