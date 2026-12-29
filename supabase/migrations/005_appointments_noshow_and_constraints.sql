-- Migration 005: Appointments 'No Show' status alignment, standalone staff lookup index,
-- and production persistence hardening.
-- Safe to re-run (idempotent checks).

-- 1. Align appointments.status check constraint with API (adds 'No Show')
do $$
declare
  v_constraint text;
begin
  select c.conname into v_constraint
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  where t.relname = 'appointments'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%status%';

  if v_constraint is not null then
    execute format('alter table appointments drop constraint %I', v_constraint);
  end if;

  alter table appointments
    add constraint chk_appointments_status
    check (status in ('Scheduled', 'Checked In', 'Completed', 'Cancelled', 'No Show'));
exception
  when undefined_table then
    null;
end $$;

-- 2. Index active staff email lookup & reminder duplicate checks
create index if not exists idx_staff_profiles_email_active on staff_profiles(lower(email), is_active);
create index if not exists idx_push_subs_status_updated on push_subscriptions(status, updated_at desc);
create index if not exists idx_queue_tokens_service_date on queue_tokens(service_date, issued_at desc);
