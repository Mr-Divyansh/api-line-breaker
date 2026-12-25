-- Migration 002: Row Level Security Policies & Demo Hospital Seed
-- Apply after 001_initial_schema.sql.

alter table hospitals enable row level security;
alter table queue_settings enable row level security;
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
alter table navigation_edges enable row level security;
alter table audit_logs enable row level security;

-- Public read-only catalog data (NO patient PII)
drop policy if exists "Public read active departments" on departments;
create policy "Public read active departments" on departments for select using (is_active = true);

drop policy if exists "Public read hospital locations" on hospital_locations;
create policy "Public read hospital locations" on hospital_locations for select using (true);

drop policy if exists "Public read hospital floors" on hospital_floors;
create policy "Public read hospital floors" on hospital_floors for select using (true);

drop policy if exists "Public read navigation edges" on navigation_edges;
create policy "Public read navigation edges" on navigation_edges for select using (true);

-- Staff access strictly scoped by auth role & department
drop policy if exists "Staff read own profile" on staff_profiles;
create policy "Staff read own profile" on staff_profiles for select using (auth.uid() = id);

drop policy if exists "Admin full staff access" on staff_profiles;
create policy "Admin full staff access" on staff_profiles for all using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role = 'Admin')
);

drop policy if exists "Doctor scoped queue tokens" on queue_tokens;
create policy "Doctor scoped queue tokens" on queue_tokens for all using (
  exists (
    select 1 from staff_profiles sp
    where sp.id = auth.uid()
      and (
        sp.role in ('Admin', 'Receptionist')
        or (sp.role = 'Doctor' and sp.department_id = queue_tokens.department_id)
      )
  )
);

drop policy if exists "Admin manage queue settings" on queue_settings;
create policy "Admin manage queue settings" on queue_settings for all using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role = 'Admin')
);

drop policy if exists "Admin read audit logs" on audit_logs;
create policy "Admin read audit logs" on audit_logs for select using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role = 'Admin')
);
