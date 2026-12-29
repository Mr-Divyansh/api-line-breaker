-- Migration 007: Demo Patient Simulation Settings & RLS Hardening
-- Safe, non-destructive, and idempotent (safe to re-run on Supabase PostgreSQL).
-- Adds configurable demo simulation columns to queue_settings and resolves
-- RLS recursion / missing-RLS / standalone-staff-FK issues found in 001-006.

-- 1. Configurable demo patient simulation settings on queue_settings
alter table if exists queue_settings
  add column if not exists auto_demo_arrivals_enabled boolean not null default true,
  add column if not exists demo_arrival_interval_seconds integer not null default 45,
  add column if not exists demo_max_waiting_per_dept integer not null default 5,
  add column if not exists demo_max_total_tokens integer not null default 45,
  add column if not exists demo_batch_size integer not null default 3;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_queue_settings_demo_interval') then
    alter table queue_settings
      add constraint chk_queue_settings_demo_interval
      check (demo_arrival_interval_seconds between 15 and 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_queue_settings_demo_max_waiting') then
    alter table queue_settings
      add constraint chk_queue_settings_demo_max_waiting
      check (demo_max_waiting_per_dept between 1 and 30);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_queue_settings_demo_max_total') then
    alter table queue_settings
      add constraint chk_queue_settings_demo_max_total
      check (demo_max_total_tokens between 5 and 200);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_queue_settings_demo_batch') then
    alter table queue_settings
      add constraint chk_queue_settings_demo_batch
      check (demo_batch_size between 1 and 10);
  end if;
exception
  when undefined_table then
    null;
end $$;

-- 2. Index for fast demo queue capping & cleanup queries
create index if not exists idx_queue_tokens_is_demo_status
  on queue_tokens(is_demo, queue_status, issued_at desc)
  where is_demo = true;

-- 3. Allow standalone Express demo/staff accounts in staff_profiles without requiring auth.users rows
do $$
begin
  if exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = current_schema()
      and t.relname = 'staff_profiles'
      and c.conname = 'staff_profiles_id_fkey'
  ) then
    alter table staff_profiles drop constraint staff_profiles_id_fkey;
  end if;
exception
  when undefined_table then
    null;
end $$;

-- 4. SECURITY DEFINER helpers (fixed search_path) to eliminate RLS recursion on staff_profiles
create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select sp.role
  from public.staff_profiles sp
  where sp.id = auth.uid()
    and sp.is_active = true
  limit 1;
$$;

create or replace function public.current_staff_department_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select sp.department_id
  from public.staff_profiles sp
  where sp.id = auth.uid()
    and sp.is_active = true
  limit 1;
$$;

create or replace function public.current_staff_hospital_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select sp.hospital_id
  from public.staff_profiles sp
  where sp.id = auth.uid()
    and sp.is_active = true
  limit 1;
$$;

revoke all on function public.current_staff_role() from public;
revoke all on function public.current_staff_department_id() from public;
revoke all on function public.current_staff_hospital_id() from public;
grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.current_staff_department_id() to authenticated;
grant execute on function public.current_staff_hospital_id() to authenticated;

-- 5. Replace recursive staff_profiles policy from migration 002
drop policy if exists "Admin full staff access" on staff_profiles;
create policy "Admin full staff access" on staff_profiles for all using (
  public.current_staff_role() = 'Admin'
  and staff_profiles.hospital_id = public.current_staff_hospital_id()
) with check (
  public.current_staff_role() = 'Admin'
  and staff_profiles.hospital_id = public.current_staff_hospital_id()
);

-- 6. Enable RLS on previously unprotected operational tables (001 & 003)
alter table if exists staff_sessions enable row level security;
alter table if exists queue_counters enable row level security;
alter table if exists appointments enable row level security;

-- Lock staff_sessions and queue_counters to backend/service_role only (no PostgREST policies)
drop policy if exists "No direct client access to staff sessions" on staff_sessions;
create policy "No direct client access to staff sessions" on staff_sessions for all using (false);

drop policy if exists "No direct client access to queue counters" on queue_counters;
create policy "No direct client access to queue counters" on queue_counters for all using (false);

-- Scope appointments to active hospital staff or owning patient
drop policy if exists "Scoped read appointments" on appointments;
create policy "Scoped read appointments" on appointments for select using (
  exists (
    select 1 from patients p
    where p.id = appointments.patient_id
      and p.user_id = auth.uid()::text
  )
  or (
    appointments.hospital_id = public.current_staff_hospital_id()
    and (
      public.current_staff_role() in ('Admin', 'Receptionist')
      or (
        public.current_staff_role() = 'Doctor'
        and appointments.department_id = public.current_staff_department_id()
      )
    )
  )
);

drop policy if exists "Staff manage scoped appointments" on appointments;
create policy "Staff manage scoped appointments" on appointments for all using (
  appointments.hospital_id = public.current_staff_hospital_id()
  and (
    public.current_staff_role() in ('Admin', 'Receptionist')
    or (
      public.current_staff_role() = 'Doctor'
      and appointments.department_id = public.current_staff_department_id()
    )
  )
);

-- 7. Harden issue_next_token RPC search_path and restrict direct anon/authenticated execution
alter function public.issue_next_token(uuid, uuid, uuid, uuid, text) set search_path = public;
revoke execute on function public.issue_next_token(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;

-- 8. Tighten queue_messages insert policy: prevent sender spoofing & closed-ticket inserts via PostgREST
drop policy if exists "Scoped insert queue messages" on queue_messages;
create policy "Scoped insert queue messages" on queue_messages for insert with check (
  exists (
    select 1 from queue_tokens qt
    where qt.id = queue_messages.token_id
      and qt.queue_status not in ('Completed', 'Cancelled', 'No Show')
      and (
        (
          queue_messages.sender_role = 'Patient'
          and (queue_messages.sender_id is null or queue_messages.sender_id = auth.uid()::text)
          and (
            qt.patient_user_id = auth.uid()::text
            or exists (
              select 1 from patients p
              where p.id = qt.patient_id
                and p.user_id = auth.uid()::text
            )
          )
        )
        or (
          qt.hospital_id = public.current_staff_hospital_id()
          and (queue_messages.sender_id is null or queue_messages.sender_id = auth.uid()::text)
          and (
            (
              public.current_staff_role() in ('Admin', 'Receptionist')
              and queue_messages.sender_role in ('Admin', 'Receptionist', 'System')
            )
            or (
              public.current_staff_role() = 'Doctor'
              and queue_messages.sender_role = 'Doctor'
              and qt.department_id = public.current_staff_department_id()
              and (
                qt.doctor_id is null
                or qt.doctor_id = auth.uid()
                or exists (
                  select 1 from doctors d
                  where d.id = qt.doctor_id
                    and d.staff_profile_id = auth.uid()
                )
              )
            )
          )
        )
      )
  )
);
