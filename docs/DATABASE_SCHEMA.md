# Database Schema

## Migrations

Authoritative PostgreSQL / Supabase migrations live in `/supabase/migrations/` and must be applied in this exact order:

1. `001_initial_schema.sql` — Core hospital, department, staff, patient, queue, navigation tables, constraints, indexes, tracking credential hashes, and concurrency-safe token issuance RPC.
2. `002_rls_policies.sql` — Row Level Security policies for core operational tables.
3. `003_complete_operations.sql` — Additional operational tables, constraints, indexes, and policies for the complete queue workflow.
4. `004_smart_queue_and_notifications.sql` — Priority categories and weights, configurable priority rules, notification history and preferences, Web Push subscriptions, appointment reminders, reassignment audit history, and RLS policies for these tables.

## Key Tables

- Identity and organization: `hospitals`, `departments`, `staff_profiles`, `doctors`
- Patient and queue: `patients`, `patient_registrations`, `queue_counters`, `queue_tokens`, `queue_events`, `queue_messages`
- Queue configuration: `queue_settings`, `priority_rules`
- Notifications: `notifications`, `notification_preferences`, `push_subscriptions`, `appointment_reminders`
- Audit and reassignment: `audit_logs`, `queue_reassignments`
- Indoor navigation: `hospital_floors`, `hospital_locations`, `navigation_nodes`, `navigation_edges`, `navigation_routes`

## Demo Mode vs. Live Database

- **Demo Mode (development only)**: When `DATABASE_URL` is unset outside production, the server uses clearly labelled in-memory sample data. Data resets on server restart.
- **Production**: `NODE_ENV=production` requires a reachable `DATABASE_URL`. Startup fails closed if PostgreSQL is unavailable; production never falls back to in-memory sample data.
- **Important implementation boundary**: Having migrations and write helpers does not by itself prove that every operational dataset is hydrated from PostgreSQL after restart. Verify read/load paths for users, patients, tokens, appointments, notifications, preferences, reminders, push subscriptions, priority rules, and audit history before declaring full production persistence.

## Deployment

Set `DATABASE_URL` and, when required by the provider, `DATABASE_SSL=true`. Apply migrations `001` through `004` in order. See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for the full hosting and environment checklist.
