-- API Line Breaker — Supabase / PostgreSQL Reference Schema
-- Covers all 16 entities with constraints, indexes, concurrency-safe token counter, and RLS policies.
-- NOTE: Not executed in Demo Mode. Apply in Supabase SQL Editor when connecting a live PostgreSQL database.

create extension if not exists "pgcrypto";

create table if not exists hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  contact text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  name text not null,
  code text not null,
  floor_room text not null,
  location_code text,
  description text,
  avg_consultation_mins integer not null default 8 check (avg_consultation_mins between 2 and 90),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (hospital_id, code)
);

create table if not exists staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  hospital_id uuid not null references hospitals(id) on delete cascade,
  name text not null,
  email text not null unique,
  role text not null check (role in ('Admin', 'Doctor', 'Receptionist')),
  designation text not null,
  department_id uuid references departments(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists doctors (
  id uuid primary key default gen_random_uuid(),
  staff_profile_id uuid not null unique references staff_profiles(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  room_label text,
  is_available boolean not null default true
);

create table if not exists patients (
  id uuid primary key default gen_random_uuid(),
  patient_reference text not null unique,
  full_name text not null,
  age integer check (age between 0 and 120),
  phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists patient_registrations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  doctor_id uuid references doctors(id) on delete set null,
  visit_reason text,
  registration_source text not null default 'Self-Service' check (registration_source in ('Self-Service', 'Reception')),
  created_at timestamptz not null default now()
);

create table if not exists queue_counters (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  department_id uuid not null references departments(id) on delete cascade,
  service_date date not null default current_date,
  last_number integer not null default 0,
  unique (hospital_id, department_id, service_date)
);

create table if not exists queue_tokens (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  doctor_id uuid references doctors(id) on delete set null,
  patient_id uuid not null references patients(id) on delete restrict,
  registration_id uuid references patient_registrations(id) on delete set null,
  service_date date not null default current_date,
  token_number text not null,
  queue_status text not null default 'Waiting' check (
    queue_status in ('Waiting', 'Called', 'In Consultation', 'Completed', 'Skipped', 'Cancelled', 'No Show')
  ),
  priority text not null default 'Standard' check (priority in ('Standard', 'Emergency')),
  priority_note text,
  status_reason text,
  issued_at timestamptz not null default now(),
  called_at timestamptz,
  grace_expires_at timestamptz,
  extension_minutes integer not null default 0,
  extension_reason text,
  extended_by uuid references staff_profiles(id) on delete set null,
  consultation_started_at timestamptz,
  completed_at timestamptz,
  unique (hospital_id, department_id, service_date, token_number)
);

create index if not exists idx_tokens_dept_status on queue_tokens(department_id, service_date, queue_status);
create index if not exists idx_tokens_number on queue_tokens(token_number);

create table if not exists queue_events (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references queue_tokens(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references staff_profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists queue_messages (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references queue_tokens(id) on delete cascade,
  sender_role text not null check (sender_role in ('Patient', 'Doctor', 'Receptionist', 'Admin', 'System')),
  sender_name text not null,
  body text not null,
  simulated boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists hospital_floors (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  floor_number integer not null,
  label text not null,
  wing_summary text,
  unique (hospital_id, floor_number)
);

create table if not exists hospital_locations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  floor_id uuid not null references hospital_floors(id) on delete cascade,
  code text not null,
  name text not null,
  category text not null check (category in ('Entrance', 'Department', 'Diagnostics', 'Emergency', 'Amenity', 'Transit', 'Ward')),
  x integer not null,
  y integer not null,
  description text,
  is_accessible boolean not null default true,
  unique (hospital_id, code)
);

create table if not exists navigation_nodes (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null unique references hospital_locations(id) on delete cascade,
  is_active boolean not null default true
);

create table if not exists navigation_edges (
  id uuid primary key default gen_random_uuid(),
  from_node_id uuid not null references navigation_nodes(id) on delete cascade,
  to_node_id uuid not null references navigation_nodes(id) on delete cascade,
  weight_meters integer not null check (weight_meters > 0),
  is_vertical boolean not null default false
);

create table if not exists navigation_routes (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references hospitals(id) on delete cascade,
  from_location_id uuid not null references hospital_locations(id) on delete cascade,
  to_location_id uuid not null references hospital_locations(id) on delete cascade,
  steps_json jsonb not null default '[]'::jsonb,
  total_distance_m integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id text not null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  created_at timestamptz not null default now()
);

-- Concurrency-safe token generator RPC
create or replace function issue_next_token(
  p_hospital_id uuid,
  p_department_id uuid,
  p_patient_id uuid,
  p_doctor_id uuid default null
) returns queue_tokens language plpgsql security definer as $$
declare
  v_code text;
  v_seq integer;
  v_token queue_tokens;
begin
  select code into v_code from departments where id = p_department_id and is_active = true;
  if v_code is null then
    raise exception 'Department not active';
  end if;

  insert into queue_counters (hospital_id, department_id, service_date, last_number)
  values (p_hospital_id, p_department_id, current_date, 1)
  on conflict (hospital_id, department_id, service_date)
  do update set last_number = queue_counters.last_number + 1
  returning last_number into v_seq;

  insert into queue_tokens (
    hospital_id, department_id, doctor_id, patient_id, service_date, token_number
  ) values (
    p_hospital_id, p_department_id, p_doctor_id, p_patient_id, current_date,
    v_code || '-' || lpad(v_seq::text, 3, '0')
  ) returning * into v_token;

  return v_token;
end;
$$;

-- Row Level Security
alter table hospitals enable row level security;
alter table departments enable row level security;
alter table staff_profiles enable row level security;
alter table doctors enable row level security;
alter table patients enable row level security;
alter table patient_registrations enable row level security;
alter table queue_tokens enable row level security;
alter table queue_events enable row level security;
alter table queue_messages enable row level security;
alter table hospital_floors enable row level security;
alter table hospital_locations enable row level security;
alter table audit_logs enable row level security;

create policy "Public read active departments" on departments for select using (is_active = true);
create policy "Public read hospital locations" on hospital_locations for select using (true);
create policy "Public read hospital floors" on hospital_floors for select using (true);
create policy "Staff read own profile" on staff_profiles for select using (auth.uid() = id);
create policy "Admin full staff access" on staff_profiles for all using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role = 'Admin')
);
create policy "Doctor scoped queue tokens" on queue_tokens for all using (
  exists (
    select 1 from staff_profiles sp
    where sp.id = auth.uid()
      and (sp.role in ('Admin', 'Receptionist') or (sp.role = 'Doctor' and sp.department_id = queue_tokens.department_id))
  )
);
