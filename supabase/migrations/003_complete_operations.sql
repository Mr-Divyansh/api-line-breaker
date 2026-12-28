-- Migration 003: Complete Hospital Operations Schema (Non-Destructive)
-- Extends 001_initial_schema.sql with appointments, availability/schedules,
-- demo record flags, standalone auth support, and server-side sessions.
-- Safe to re-run (uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

-- 1. Hospital & Queue Settings preferences
alter table if exists queue_settings
  add column if not exists hospital_name text default 'City General Hospital — OPD Block',
  add column if not exists hospital_address text default '140 Civic Health Avenue, Sector 4',
  add column if not exists hospital_contact text default '+1 (555) 014-8200',
  add column if not exists token_prefix_mode text not null default 'department-code',
  add column if not exists allow_walk_in_self_service boolean not null default true;

-- 2. Demo data flags & operational metadata
alter table if exists departments
  add column if not exists is_demo boolean not null default false;

alter table if exists staff_profiles
  add column if not exists access_role text not null default 'Reception Staff',
  add column if not exists specialization text,
  add column if not exists schedule_summary text,
  add column if not exists room_label text,
  add column if not exists phone text,
  add column if not exists availability_status text not null default 'Available',
  add column if not exists password_salt text,
  add column if not exists password_hash text,
  add column if not exists is_demo boolean not null default false;

alter table if exists doctors
  add column if not exists specialization text,
  add column if not exists schedule_summary text,
  add column if not exists availability_status text not null default 'Available',
  add column if not exists is_demo boolean not null default false;

alter table if exists patients
  add column if not exists visit_reason text,
  add column if not exists is_demo boolean not null default false;

alter table if exists queue_tokens
  add column if not exists registration_source text not null default 'Self-Service',
  add column if not exists is_demo boolean not null default false;

-- 3. Appointments table (links patients, doctors, and departments)
create table if not exists appointments (
  id text primary key,
  hospital_id uuid not null references hospitals(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  doctor_id uuid references doctors(id) on delete set null,
  scheduled_at timestamptz not null,
  status text not null default 'Scheduled' check (
    status in ('Scheduled', 'Checked In', 'Completed', 'Cancelled')
  ),
  reason text,
  notes text,
  linked_token_id uuid references queue_tokens(id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_appointments_dept_time on appointments(department_id, scheduled_at);
create index if not exists idx_appointments_patient on appointments(patient_id);
create index if not exists idx_appointments_status on appointments(status);

-- 4. Server-side session table for persistent HttpOnly cookie auth
create table if not exists staff_sessions (
  token_hash text primary key,
  user_id text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_staff_sessions_expires on staff_sessions(expires_at);

-- 5. Additional operational query indexes
create index if not exists idx_patients_phone on patients(phone);
create index if not exists idx_patients_is_demo on patients(is_demo);
create index if not exists idx_tokens_is_demo on queue_tokens(is_demo);
create index if not exists idx_tokens_issued_at on queue_tokens(issued_at desc);
