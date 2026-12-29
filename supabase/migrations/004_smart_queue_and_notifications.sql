-- Migration 004: Smart Queue Intelligence, Notifications, Preferences,
-- Web Push Subscriptions, Appointment Reminders & Reassignment Audit Trail.
-- Safe to re-run (uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

-- 1. Extend queue_tokens for configurable priority categories
alter table if exists queue_tokens
  add column if not exists priority_category text not null default 'Standard',
  add column if not exists priority_weight integer not null default 0;

create index if not exists idx_tokens_priority_category on queue_tokens(priority_category, issued_at);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_queue_tokens_priority_category'
  ) then
    alter table queue_tokens
      add constraint chk_queue_tokens_priority_category
      check (priority_category in ('Standard', 'Priority', 'Senior Citizen', 'Maternity', 'Pediatric', 'Emergency'));
  end if;
end $$;

-- 2. Extend queue_messages with explicit read receipts
-- (Note: idx_queue_messages_token on (token_id, created_at) already exists from migration 001.)
alter table if exists queue_messages
  add column if not exists read_by_doctor boolean not null default false,
  add column if not exists read_by_patient boolean not null default false,
  add column if not exists read_at timestamptz;

-- 3. Persistent configurable priority rules
create table if not exists priority_rules (
  hospital_id uuid primary key references hospitals(id) on delete cascade,
  weights jsonb not null default '{"Emergency":100,"Maternity":70,"Senior Citizen":65,"Pediatric":60,"Priority":50,"Standard":0}'::jsonb,
  fairness_wait_threshold_mins integer not null default 45 check (fairness_wait_threshold_mins between 5 and 360),
  fairness_boost_per_min numeric(5,2) not null default 1.50 check (fairness_boost_per_min >= 0),
  fairness_max_boost integer not null default 80 check (fairness_max_boost between 0 and 500),
  updated_at timestamptz not null default now()
);

-- 4. User-isolated persistent notification history with truthful delivery status
create table if not exists notifications (
  id text primary key,
  recipient_role text not null check (recipient_role in ('Patient', 'Receptionist', 'Doctor', 'Admin')),
  recipient_id text,
  department_id uuid references departments(id) on delete set null,
  token_id uuid references queue_tokens(id) on delete set null,
  token_number text,
  title text not null,
  body text not null,
  kind text not null check (kind in ('message', 'status', 'appointment', 'reassignment', 'system')),
  delivery_status text not null default 'saved_in_app' check (
    delivery_status in (
      'pending',
      'saved_in_app',
      'submitted_to_provider',
      'failed',
      'expired_subscription',
      'provider_not_configured'
    )
  ),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on notifications(recipient_role, recipient_id, created_at desc);
create index if not exists idx_notifications_unread on notifications(recipient_role, recipient_id, is_read) where is_read = false;

-- 5. Per-user notification preferences
create table if not exists notification_preferences (
  user_id text primary key,
  user_role text not null check (user_role in ('Patient', 'Receptionist', 'Doctor', 'Admin')),
  enabled boolean not null default true,
  queue_updates boolean not null default true,
  messages boolean not null default true,
  appointments boolean not null default true,
  reassignments boolean not null default true,
  browser_push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 6. Web Push subscription store (unique endpoint hash prevents duplicates)
create table if not exists push_subscriptions (
  id text primary key,
  user_id text not null,
  user_role text not null check (user_role in ('Patient', 'Receptionist', 'Doctor', 'Admin')),
  endpoint_hash text not null unique,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  status text not null default 'active' check (status in ('active', 'expired')),
  failure_count integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subs_user on push_subscriptions(user_id, status);

-- 7. Appointment reminders with duplicate-prevention constraint
create table if not exists appointment_reminders (
  id text primary key,
  appointment_id text not null references appointments(id) on delete cascade,
  reminder_window text not null check (reminder_window in ('24h', '2h', '30m', 'manual')),
  scheduled_for timestamptz not null,
  delivery_status text not null default 'pending' check (
    delivery_status in (
      'pending',
      'saved_in_app',
      'submitted_to_provider',
      'failed',
      'expired_subscription',
      'provider_not_configured'
    )
  ),
  channel text not null default 'in_app' check (channel in ('in_app', 'web_push')),
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (appointment_id, reminder_window)
);

create index if not exists idx_appt_reminders_status on appointment_reminders(delivery_status, scheduled_for);

-- 8. Queue reassignment audit history (never deletes original records)
create table if not exists queue_reassignments (
  id text primary key,
  token_id uuid not null references queue_tokens(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  from_doctor_id uuid references doctors(id) on delete set null,
  to_doctor_id uuid references doctors(id) on delete set null,
  reason text not null,
  reassigned_by_id text not null,
  reassigned_by_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_reassignments_token on queue_reassignments(token_id, created_at desc);

-- 9. Row Level Security on all new operational tables (consistent with migration 002)
alter table priority_rules enable row level security;
alter table notifications enable row level security;
alter table notification_preferences enable row level security;
alter table push_subscriptions enable row level security;
alter table appointment_reminders enable row level security;
alter table queue_reassignments enable row level security;

drop policy if exists "Admin manage priority rules" on priority_rules;
create policy "Admin manage priority rules" on priority_rules for all using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role = 'Admin')
);

drop policy if exists "Staff read priority rules" on priority_rules;
create policy "Staff read priority rules" on priority_rules for select using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid())
);

drop policy if exists "Users read own notifications" on notifications;
create policy "Users read own notifications" on notifications for select using (
  recipient_id = auth.uid()::text
  or exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role in ('Admin', 'Receptionist'))
);

drop policy if exists "Users manage own notification preferences" on notification_preferences;
create policy "Users manage own notification preferences" on notification_preferences for all using (
  user_id = auth.uid()::text
);

drop policy if exists "Users manage own push subscriptions" on push_subscriptions;
create policy "Users manage own push subscriptions" on push_subscriptions for all using (
  user_id = auth.uid()::text
);

drop policy if exists "Staff manage appointment reminders" on appointment_reminders;
create policy "Staff manage appointment reminders" on appointment_reminders for all using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role in ('Admin', 'Receptionist', 'Doctor'))
);

drop policy if exists "Staff read queue reassignments" on queue_reassignments;
create policy "Staff read queue reassignments" on queue_reassignments for select using (
  exists (select 1 from staff_profiles sp where sp.id = auth.uid() and sp.role in ('Admin', 'Receptionist', 'Doctor'))
);
