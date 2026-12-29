import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { hashPassword, verifyPassword } from '../server/security.ts';
import {
  pgDeleteExpiredSessions,
  pgLoadAppointmentReminders,
  pgLoadAppointments,
  pgLoadAuditLogs,
  pgLoadDepartments,
  pgLoadNotificationPreferences,
  pgLoadNotifications,
  pgLoadPatients,
  pgLoadPriorityRules,
  pgLoadPushSubscriptions,
  pgLoadQueueSettings,
  pgLoadQueueTokens,
  pgLoadReassignments,
  pgLoadStaffUsers,
  pgPersistAppointment,
  pgPersistDepartment,
  pgPersistNotification,
  pgPersistNotificationPreferences,
  pgPersistPriorityRules,
  pgPersistPushSubscription,
  pgPersistQueueSettings,
  pgPersistQueueTokenInsert,
  pgPersistStaffUser,
  pgResolveActiveHospital,
  type QueryablePool,
} from '../server/pgRepository.ts';
import {
  clearPushSubscriptionsForTest,
  dispatchWebPushToUser,
  hydratePushSubscriptions,
  listUserPushSubscriptions,
  type StoredPushSubscription,
} from '../server/pushService.ts';
import { selectDueAppointmentReminders } from '../server/reminderScheduler.ts';

const HOSP_UUID = '00000000-0000-4000-8000-000000000001';
const DEPT_UUID = '00000000-0000-4000-8000-000000000010';
const STAFF_UUID = '00000000-0000-4000-8000-000000000020';
const PAT_UUID = '00000000-0000-4000-8000-000000000030';
const TOK_UUID = '00000000-0000-4000-8000-000000000040';

function createMockPool(rowsByMatcher: Array<{ match: RegExp; rows: Record<string, unknown>[]; rowCount?: number }>): {
  pool: QueryablePool;
  queries: Array<{ text: string; values: unknown[] }>;
} {
  const queries: Array<{ text: string; values: unknown[] }> = [];
  const pool: QueryablePool = {
    query: async (text: string, values: unknown[] = []) => {
      queries.push({ text, values });
      for (const rule of rowsByMatcher) {
        if (rule.match.test(text)) {
          return { rows: rule.rows, rowCount: rule.rowCount ?? rule.rows.length };
        }
      }
      return { rows: [], rowCount: 1 };
    },
    connect: async () => {
      throw new Error('Not used');
    },
  };
  return { pool, queries };
}

test('PostgreSQL UUID guard prevents non-UUID demo IDs from causing query errors', async () => {
  const { pool, queries } = createMockPool([]);
  const s1 = await pgPersistQueueSettings('hosp-city-opd', {
    grace_period_seconds: 300,
    default_extension_minutes: 5,
    auto_no_show_enabled: true,
    auto_advance_enabled: true,
  }, pool);
  const s2 = await pgLoadQueueSettings('hosp-city-opd', pool);
  const p1 = await pgPersistPriorityRules('hosp-city-opd', {
    weights: { Emergency: 100 },
    fairness_wait_threshold_mins: 45,
    fairness_boost_per_min: 1.5,
    fairness_max_boost: 80,
  }, pool);
  const p2 = await pgLoadPriorityRules('hosp-city-opd', pool);

  assert.equal(s1.code, 'INVALID_UUID');
  assert.equal(s2.code, 'INVALID_UUID');
  assert.equal(p1.code, 'INVALID_UUID');
  assert.equal(p2.code, 'INVALID_UUID');
  assert.equal(queries.length, 0);
});

test('Upsert persistence helpers insert/update staff users, departments, tokens, and appointments with parameterized SQL', async () => {
  const { pool, queries } = createMockPool([]);
  const { salt, hash } = hashPassword('StrongStaffPass#2026');

  assert.equal(
    await pgPersistStaffUser(
      {
        id: STAFF_UUID,
        name: 'Dr. Kavita Rao',
        email: 'kavita@hospital.org',
        password_salt: salt,
        password_hash: hash,
        role: 'Doctor',
        access_role: 'Doctor',
        designation: 'Senior Physician',
        department_id: DEPT_UUID,
        is_active: true,
        is_demo: false,
        created_at: new Date().toISOString(),
      },
      HOSP_UUID,
      pool,
    ),
    true,
  );
  assert.equal(
    await pgPersistDepartment(
      {
        id: DEPT_UUID,
        hospital_id: HOSP_UUID,
        name: 'Cardiology',
        code: 'CD',
        floor_room: 'Floor 2, Room 204',
        location_code: 'CD-204',
        description: 'Heart care',
        avg_consultation_mins: 12,
        is_active: true,
        is_demo: false,
        last_token_seq: 0,
      },
      pool,
    ),
    true,
  );
  assert.equal(
    await pgPersistQueueTokenInsert(
      {
        id: TOK_UUID,
        hospital_id: HOSP_UUID,
        department_id: DEPT_UUID,
        doctor_id: STAFF_UUID,
        patient_id: PAT_UUID,
        token_number: 'CD-001',
        tracking_token_hash: 'a'.repeat(64),
        queue_status: 'Waiting',
        priority: 'Standard',
        priority_category: 'Senior Citizen',
        priority_weight: 65,
        issued_at: new Date().toISOString(),
        called_at: null,
        grace_expires_at: null,
        extension_minutes: 0,
        extension_reason: null,
        extended_by_name: null,
        consultation_started_at: null,
        completed_at: null,
        registration_source: 'Reception',
        is_demo: false,
      },
      pool,
    ),
    true,
  );
  assert.equal(
    await pgPersistAppointment(
      {
        id: 'apt-101',
        hospital_id: HOSP_UUID,
        patient_id: PAT_UUID,
        department_id: DEPT_UUID,
        doctor_id: STAFF_UUID,
        scheduled_at: new Date(Date.now() + 3600_000).toISOString(),
        status: 'No Show',
        reason: 'Follow-up',
        is_demo: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      pool,
    ),
    true,
  );

  assert.match(queries[0].text, /INSERT INTO staff_profiles/i);
  assert.match(queries[0].text, /ON CONFLICT \(email\) DO UPDATE/i);
  assert.match(queries[1].text, /INSERT INTO doctors/i);
  assert.match(queries[1].text, /ON CONFLICT \(staff_profile_id\) DO UPDATE/i);
  assert.match(queries[2].text, /INSERT INTO departments/i);
  assert.match(queries[3].text, /INSERT INTO queue_tokens/i);
  assert.match(queries[4].text, /INSERT INTO appointments/i);
  assert.equal(queries[4].values[6], 'No Show');
});

test('Simulated database restart hydrates hospital, staff credentials, records, notifications, preferences, push subscriptions, and reminders', async () => {
  const nowIso = new Date().toISOString();
  const { salt, hash } = hashPassword('RestartSafePass#2026');
  const { pool } = createMockPool([
    { match: /FROM hospitals/i, rows: [{ id: HOSP_UUID, name: 'Real Hospital', address: '12 Main St', contact: '+91 111' }] },
    { match: /DELETE FROM staff_sessions/i, rows: [], rowCount: 3 },
    { match: /FROM departments/i, rows: [{ id: DEPT_UUID, hospital_id: HOSP_UUID, name: 'Cardiology', code: 'CD', floor_room: '204', location_code: 'CD-204', description: 'Cardiac', avg_consultation_mins: 10, is_active: true, is_demo: false }] },
    { match: /FROM staff_profiles/i, rows: [{ id: STAFF_UUID, name: 'Admin Real', email: 'real.admin@hospital.org', role: 'Admin', access_role: 'Super Admin', designation: 'Director', department_id: null, password_salt: salt, password_hash: hash, is_active: true, is_demo: false, created_at: nowIso }] },
    { match: /FROM patients/i, rows: [{ id: PAT_UUID, patient_reference: 'PAT-100', full_name: 'Asha Verma', age: 44, phone: '+91 90000 00000', visit_reason: 'Checkup', is_demo: false, created_at: nowIso }] },
    { match: /FROM queue_tokens/i, rows: [{ id: TOK_UUID, hospital_id: HOSP_UUID, department_id: DEPT_UUID, doctor_id: STAFF_UUID, patient_id: PAT_UUID, token_number: 'CD-001', tracking_token_hash: 'b'.repeat(64), queue_status: 'Called', priority: 'Standard', priority_category: 'Priority', issued_at: nowIso, called_at: nowIso, grace_expires_at: null, extension_minutes: 0, extension_reason: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: false }] },
    { match: /FROM appointments/i, rows: [{ id: 'apt-1', hospital_id: HOSP_UUID, patient_id: PAT_UUID, department_id: DEPT_UUID, doctor_id: STAFF_UUID, scheduled_at: nowIso, status: 'Scheduled', reason: 'ECG', is_demo: false, created_at: nowIso, updated_at: nowIso }] },
    { match: /FROM notifications/i, rows: [{ id: 'notif-1', recipient_role: 'Patient', recipient_id: PAT_UUID, department_id: DEPT_UUID, token_id: TOK_UUID, token_number: 'CD-001', title: 'Called', body: 'Go to Room 204', kind: 'status', delivery_status: 'saved_in_app', is_read: false, read_at: null, created_at: nowIso }] },
    { match: /FROM notification_preferences/i, rows: [{ user_id: PAT_UUID, user_role: 'Patient', enabled: true, queue_updates: true, messages: true, appointments: true, reassignments: true, browser_push_enabled: true, updated_at: nowIso }] },
    { match: /FROM push_subscriptions/i, rows: [{ id: 'psub-1', user_id: PAT_UUID, user_role: 'Patient', endpoint_hash: 'c'.repeat(64), endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'B'.repeat(40), auth: 'A'.repeat(22), status: 'active', failure_count: 0, last_error: null, created_at: nowIso, updated_at: nowIso }] },
    { match: /FROM appointment_reminders/i, rows: [{ id: 'rem-1', appointment_id: 'apt-1', reminder_window: '2h', scheduled_for: nowIso, delivery_status: 'saved_in_app', channel: 'in_app', error_message: null, sent_at: nowIso, created_at: nowIso }] },
    { match: /FROM audit_logs/i, rows: [{ id: 'aud-1', actor_id: STAFF_UUID, actor_name: 'Admin Real', actor_role: 'Admin', action: 'Created token', entity_type: 'QueueToken', entity_id: TOK_UUID, created_at: nowIso }] },
    { match: /FROM queue_reassignments/i, rows: [] },
  ]);

  const hosp = await pgResolveActiveHospital(pool);
  assert.equal(hosp.data?.id, HOSP_UUID);
  const cleaned = await pgDeleteExpiredSessions(pool);
  assert.equal(cleaned.data, 3);
  const staff = await pgLoadStaffUsers(HOSP_UUID, pool);
  assert.equal(staff.data?.length, 1);
  assert.equal(verifyPassword('RestartSafePass#2026', staff.data![0].password_salt, staff.data![0].password_hash), true);
  assert.equal((await pgLoadDepartments(HOSP_UUID, pool)).data?.length, 1);
  assert.equal((await pgLoadPatients(pool)).data?.length, 1);
  assert.equal((await pgLoadQueueTokens(HOSP_UUID, pool)).data?.length, 1);
  assert.equal((await pgLoadAppointments(HOSP_UUID, pool)).data?.length, 1);
  assert.equal((await pgLoadNotifications(100, pool)).data?.length, 1);
  assert.equal((await pgLoadNotificationPreferences(pool)).data?.[0].browser_push_enabled, true);
  const pushSubs = await pgLoadPushSubscriptions(pool);
  assert.equal(hydratePushSubscriptions(pushSubs.data!), 1);
  assert.equal(listUserPushSubscriptions(PAT_UUID).length, 1);
  assert.equal((await pgLoadAppointmentReminders(100, pool)).data?.length, 1);
  assert.equal((await pgLoadAuditLogs(100, pool)).data?.length, 1);
  assert.equal((await pgLoadReassignments(100, pool)).data?.length, 0);
  clearPushSubscriptionsForTest();
});

test('Expired push subscription (HTTP 410) invokes persistence callback with updated expired status', async () => {
  clearPushSubscriptionsForTest();
  const updated: StoredPushSubscription[] = [];
  hydratePushSubscriptions([
    {
      id: 'psub-exp',
      user_id: 'u-exp',
      user_role: 'Patient',
      endpoint_hash: 'd'.repeat(64),
      endpoint: 'https://fcm.googleapis.com/fcm/send/gone',
      keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(22) },
      status: 'active',
      failure_count: 0,
      last_error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ]);

  const res = await dispatchWebPushToUser({
    userId: 'u-exp',
    title: 'Queue Update',
    body: 'Your turn',
    env: {
      VAPID_PUBLIC_KEY: 'pub-key',
      VAPID_PRIVATE_KEY: 'priv-key',
      VAPID_SUBJECT: 'mailto:ops@example.com',
    },
    transport: {
      send: async () => ({ ok: false, statusCode: 410, error: 'Gone' }),
    },
    onSubscriptionUpdated: (sub) => {
      updated.push({ ...sub });
    },
  });

  assert.equal(res[0].delivery_status, 'expired_subscription');
  assert.equal(updated.length, 1);
  assert.equal(updated[0].status, 'expired');
  assert.equal(updated[0].failure_count, 1);
  clearPushSubscriptionsForTest();
});

test('selectDueAppointmentReminders queues 24h/2h/30m reminders once and skips duplicates and closed appointments', () => {
  const baseMs = Date.UTC(2026, 11, 29, 12, 0, 0);
  const mkAppt = (id: string, offsetMin: number, status: 'Scheduled' | 'Cancelled' | 'Completed') => ({
    id,
    hospital_id: HOSP_UUID,
    patient_id: PAT_UUID,
    department_id: DEPT_UUID,
    doctor_id: null,
    scheduled_at: new Date(baseMs + offsetMin * 60_000).toISOString(),
    status,
    is_demo: false,
    created_at: new Date(baseMs).toISOString(),
    updated_at: new Date(baseMs).toISOString(),
  });

  const due = selectDueAppointmentReminders(
    [
      mkAppt('a-30m', 20, 'Scheduled'),
      mkAppt('a-2h', 90, 'Scheduled'),
      mkAppt('a-24h', 600, 'Scheduled'),
      mkAppt('a-dup', 20, 'Scheduled'),
      mkAppt('a-cancelled', 20, 'Cancelled'),
      mkAppt('a-far', 3000, 'Scheduled'),
    ],
    [
      {
        id: 'rem-dup',
        appointment_id: 'a-dup',
        reminder_window: '30m',
        scheduled_for: new Date(baseMs + 20 * 60_000).toISOString(),
        delivery_status: 'saved_in_app',
        channel: 'in_app',
        created_at: new Date(baseMs).toISOString(),
      },
    ],
    baseMs,
  );

  assert.deepEqual(
    due.map((d) => `${d.appointment.id}:${d.window}`),
    ['a-30m:30m', 'a-2h:2h', 'a-24h:24h'],
  );
});

test('Manifest maskable icons, optimized OG images, and migration 005 alignment exist and meet limits', () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8')) as {
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  const maskable = manifest.icons.filter((i) => i.purpose === 'maskable');
  assert.equal(maskable.length, 2);
  assert.ok(maskable.some((i) => i.src === '/icon-maskable-192.png' && i.sizes === '192x192'));
  assert.ok(maskable.some((i) => i.src === '/icon-maskable-512.png' && i.sizes === '512x512'));
  assert.equal(fs.existsSync(path.resolve('public/icon-maskable-192.png')), true);
  assert.equal(fs.existsSync(path.resolve('public/icon-maskable-512.png')), true);

  const ogLandSize = fs.statSync(path.resolve('public/assets/aistudio/og-landscape.jpg')).size;
  const ogSqSize = fs.statSync(path.resolve('public/assets/aistudio/og-square.jpg')).size;
  assert.ok(ogLandSize < 250 * 1024, `og-landscape.jpg too large: ${ogLandSize}`);
  assert.ok(ogSqSize < 250 * 1024, `og-square.jpg too large: ${ogSqSize}`);

  const mig5 = fs.readFileSync(path.resolve('supabase/migrations/005_appointments_noshow_and_constraints.sql'), 'utf8');
  assert.match(mig5, /'No Show'/);

  const deployDoc = fs.readFileSync(path.resolve('docs/DEPLOYMENT.md'), 'utf8');
  assert.match(deployDoc, /004_smart_queue_and_notifications\.sql/);
  assert.match(deployDoc, /005_appointments_noshow_and_constraints\.sql/);

  // Ensure server.ts wires shutdown, hydration, queue settings persistence, and staff persistence
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.match(serverSrc, /hydrateRuntimeFromPostgres/);
  assert.match(serverSrc, /pgPersistQueueSettings/);
  assert.match(serverSrc, /pgPersistStaffUser/);
  assert.match(serverSrc, /closeDatabase\(\)/);
  assert.match(serverSrc, /processDueAppointmentReminders/);
  assert.match(serverSrc, /pgPersistQueueTokenInsert/);
  assert.match(serverSrc, /pgPersistAppointment\(/);
  assert.match(serverSrc, /onSubscriptionUpdated/);
  assert.ok(pgPersistNotification && pgPersistNotificationPreferences && pgPersistPushSubscription);
});
