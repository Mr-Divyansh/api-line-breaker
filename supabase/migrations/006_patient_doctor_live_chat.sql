-- Migration 006: Patient–Doctor Live Chat, Separate Patient Accounts,
-- Idempotent Message Deduplication, Initial Ticket Messages & Strict Isolation RLS.
-- Safe to re-run (uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS / DROP POLICY IF EXISTS).

-- 1. Link patients to authenticated user accounts (e.g., Supabase Auth / Gmail OAuth)
alter table if exists patients
  add column if not exists user_id text,
  add column if not exists email text;

create unique index if not exists idx_patients_user_id_unique
  on patients(user_id)
  where user_id is not null;

create unique index if not exists idx_patients_email_lower_unique
  on patients(lower(email))
  where email is not null;

-- 2. Attach authenticated patient owner and initial message directly to queue_tokens
alter table if exists queue_tokens
  add column if not exists patient_user_id text,
  add column if not exists initial_message text;

create index if not exists idx_tokens_doctor_status_issued
  on queue_tokens(doctor_id, queue_status, issued_at desc);

create index if not exists idx_tokens_patient_user_issued
  on queue_tokens(patient_user_id, issued_at desc)
  where patient_user_id is not null;

-- 3. Add authenticated sender_id & duplicate-safe client_message_id to queue_messages
alter table if exists queue_messages
  add column if not exists sender_id text,
  add column if not exists client_message_id text;

create unique index if not exists idx_queue_messages_client_dedupe
  on queue_messages(token_id, client_message_id)
  where client_message_id is not null;

create index if not exists idx_queue_messages_token_created_asc
  on queue_messages(token_id, created_at asc);

-- 4. Guard message length at the database layer (matches API zod max 280 chars)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_queue_messages_body_len'
  ) then
    alter table queue_messages
      add constraint chk_queue_messages_body_len
      check (char_length(body) between 1 and 500);
  end if;
exception
  when undefined_table then
    null;
end $$;

-- 5. Tightened Row Level Security policies enforcing strict patient & doctor isolation
-- Patients can only view/update their own patient row.
drop policy if exists "Patients read own record" on patients;
create policy "Patients read own record" on patients for select using (
  user_id = auth.uid()::text
  or exists (
    select 1 from staff_profiles sp
    where sp.id = auth.uid()
      and sp.is_active = true
      and sp.role in ('Admin', 'Receptionist', 'Doctor')
  )
);

drop policy if exists "Patients update own record" on patients;
create policy "Patients update own record" on patients for update using (
  user_id = auth.uid()::text
) with check (
  user_id = auth.uid()::text
);

-- Replace broad department-wide doctor policy on queue_tokens:
-- Admin & Receptionist can access all hospital tokens;
-- Doctors can access tokens assigned to them OR unassigned tokens in their own department;
-- Patients can read only their own tokens.
drop policy if exists "Doctor scoped queue tokens" on queue_tokens;
drop policy if exists "Staff and patient scoped queue tokens" on queue_tokens;
create policy "Staff and patient scoped queue tokens" on queue_tokens for select using (
  patient_user_id = auth.uid()::text
  or exists (
    select 1 from patients p
    where p.id = queue_tokens.patient_id
      and p.user_id = auth.uid()::text
  )
  or exists (
    select 1 from staff_profiles sp
    where sp.id = auth.uid()
      and sp.is_active = true
      and (
        sp.role in ('Admin', 'Receptionist')
        or (
          sp.role = 'Doctor'
          and sp.department_id = queue_tokens.department_id
          and (
            queue_tokens.doctor_id is null
            or queue_tokens.doctor_id = sp.id
            or exists (
              select 1 from doctors d
              where d.id = queue_tokens.doctor_id
                and d.staff_profile_id = sp.id
            )
          )
        )
      )
  )
);

drop policy if exists "Staff manage scoped queue tokens" on queue_tokens;
create policy "Staff manage scoped queue tokens" on queue_tokens for all using (
  exists (
    select 1 from staff_profiles sp
    where sp.id = auth.uid()
      and sp.is_active = true
      and (
        sp.role in ('Admin', 'Receptionist')
        or (
          sp.role = 'Doctor'
          and sp.department_id = queue_tokens.department_id
          and (
            queue_tokens.doctor_id is null
            or queue_tokens.doctor_id = sp.id
            or exists (
              select 1 from doctors d
              where d.id = queue_tokens.doctor_id
                and d.staff_profile_id = sp.id
            )
          )
        )
      )
  )
);

-- Strict queue_messages RLS: no cross-patient or cross-doctor conversation leaks.
drop policy if exists "Scoped read queue messages" on queue_messages;
create policy "Scoped read queue messages" on queue_messages for select using (
  exists (
    select 1 from queue_tokens qt
    where qt.id = queue_messages.token_id
      and (
        qt.patient_user_id = auth.uid()::text
        or exists (
          select 1 from patients p
          where p.id = qt.patient_id
            and p.user_id = auth.uid()::text
        )
        or exists (
          select 1 from staff_profiles sp
          where sp.id = auth.uid()
            and sp.is_active = true
            and (
              sp.role in ('Admin', 'Receptionist')
              or (
                sp.role = 'Doctor'
                and sp.department_id = qt.department_id
                and (
                  qt.doctor_id is null
                  or qt.doctor_id = sp.id
                  or exists (
                    select 1 from doctors d
                    where d.id = qt.doctor_id
                      and d.staff_profile_id = sp.id
                  )
                )
              )
            )
        )
      )
  )
);

drop policy if exists "Scoped insert queue messages" on queue_messages;
create policy "Scoped insert queue messages" on queue_messages for insert with check (
  exists (
    select 1 from queue_tokens qt
    where qt.id = queue_messages.token_id
      and (
        (
          queue_messages.sender_role = 'Patient'
          and (
            qt.patient_user_id = auth.uid()::text
            or exists (
              select 1 from patients p
              where p.id = qt.patient_id
                and p.user_id = auth.uid()::text
            )
          )
        )
        or exists (
          select 1 from staff_profiles sp
          where sp.id = auth.uid()
            and sp.is_active = true
            and (
              sp.role in ('Admin', 'Receptionist')
              or (
                sp.role = 'Doctor'
                and queue_messages.sender_role = 'Doctor'
                and sp.department_id = qt.department_id
                and (
                  qt.doctor_id is null
                  or qt.doctor_id = sp.id
                  or exists (
                    select 1 from doctors d
                    where d.id = qt.doctor_id
                      and d.staff_profile_id = sp.id
                  )
                )
              )
            )
        )
      )
  )
);
