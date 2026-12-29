import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDoctorWorkloads,
  DEFAULT_PRIORITY_RULES,
  detectPeakHours,
  estimateSmartWaitTime,
  findBestReplacementDoctor,
  sortTokensSmartPriority,
} from '../src/lib/queueIntelligence';
import { LocalDemoEngine, DemoDbError } from '../src/lib/localDemoDb';
import { validateEnvironment } from '../server/envValidation';
import {
  clearPushSubscriptionsForTest,
  dispatchWebPushToUser,
  isValidPushEndpoint,
  savePushSubscription,
} from '../server/pushService';

test('estimateSmartWaitTime marks estimates approximate, blends history, and accounts for doctor count', () => {
  const insufficient = estimateSmartWaitTime({
    patientsAhead: 4,
    defaultConsultMins: 10,
    completedConsultDurationsMins: [],
    availableDoctors: 1,
  });
  assert.equal(insufficient.is_approximate, true);
  assert.equal(insufficient.confidence, 'insufficient_history');
  assert.equal(insufficient.estimated_wait_mins, 40);

  const highConfTwoDocs = estimateSmartWaitTime({
    patientsAhead: 4,
    defaultConsultMins: 10,
    completedConsultDurationsMins: [8, 8, 8, 8, 8],
    availableDoctors: 2,
  });
  assert.equal(highConfTwoDocs.confidence, 'high');
  assert.ok(highConfTwoDocs.estimated_wait_mins < insufficient.estimated_wait_mins);
});

test('sortTokensSmartPriority enforces Emergency > Maternity > Standard with anti-starvation fairness boost', () => {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  const sorted = sortTokensSmartPriority(
    [
      { id: '1', token_number: 'A-001', priority: 'Standard', priority_category: 'Standard', issued_at: minsAgo(5) },
      { id: '2', token_number: 'A-002', priority: 'Standard', priority_category: 'Maternity', issued_at: minsAgo(10) },
      { id: '3', token_number: 'A-003', priority: 'Emergency', priority_category: 'Emergency', issued_at: minsAgo(1) },
      { id: '4', token_number: 'A-004', priority: 'Standard', priority_category: 'Standard', issued_at: minsAgo(120) },
    ],
    DEFAULT_PRIORITY_RULES,
    now,
  );
  // Emergency is always first
  assert.equal(sorted[0].id, '3');
  // Long-waiting Standard patient (120m -> +80 fairness boost) overtakes recent Maternity (+70)
  assert.equal(sorted[1].id, '4');
  assert.equal(sorted[2].id, '2');
  assert.equal(sorted[3].id, '1');
});

test('Self-service patient registration CANNOT escalate priority to Emergency in Demo Mode', () => {
  const engine = new LocalDemoEngine();
  const res = engine.registerToken({
    full_name: 'Test Walk-In',
    age: 32,
    phone: '9999999999',
    department_id: 'dept-gm',
    priority: 'Emergency',
    priority_note: 'Tried to self-escalate',
    registration_source: 'Self-Service',
  });
  assert.equal(res.token.priority, 'Standard');
});

test('findBestReplacementDoctor strictly stays in the SAME department and ignores unavailable doctors', () => {
  const chosen = findBestReplacementDoctor({
    departmentId: 'dept-gm',
    excludeDoctorId: 'doc-1',
    doctors: [
      { id: 'doc-1', name: 'Dr. A', department_id: 'dept-gm', availability_status: 'Off Duty', is_active: true },
      { id: 'doc-2', name: 'Dr. B', department_id: 'dept-gm', availability_status: 'Available', is_active: true },
      { id: 'doc-3', name: 'Dr. C', department_id: 'dept-or', availability_status: 'Available', is_active: true },
    ],
    tokens: [],
  });
  assert.equal(chosen?.id, 'doc-2');

  const none = findBestReplacementDoctor({
    departmentId: 'dept-gm',
    excludeDoctorId: 'doc-1',
    doctors: [
      { id: 'doc-1', name: 'Dr. A', department_id: 'dept-gm', availability_status: 'Off Duty', is_active: true },
      { id: 'doc-3', name: 'Dr. C', department_id: 'dept-or', availability_status: 'Available', is_active: true },
    ],
    tokens: [],
  });
  assert.equal(none, null);
});

test('LocalDemoEngine blocks cross-department reassignment and tracks doctor workloads', () => {
  const engine = new LocalDemoEngine();
  const admin = engine.toAuthUser(engine.getAccountByEmail('admin@hospital.demo')!);
  const drMehta = engine.toAuthUser(engine.getAccountByEmail('dr.mehta@hospital.demo')!);
  const drKulkarni = engine.toAuthUser(engine.getAccountByEmail('dr.kulkarni@hospital.demo')!);

  const gmWaiting = engine.getStaffQueues(drMehta).waiting[0];
  assert.ok(gmWaiting);

  assert.throws(
    () => engine.reassignToken(admin, gmWaiting.id, drKulkarni.id, 'Cross-dept attempt'),
    (err: unknown) => err instanceof DemoDbError && err.code === 'CROSS_DEPARTMENT_FORBIDDEN',
  );

  const workloads = computeDoctorWorkloads({
    doctors: [drMehta, drKulkarni].map((d) => ({
      id: d.id,
      name: d.name,
      department_id: d.department_id,
      availability_status: d.availability_status,
      is_active: true,
    })),
    departments: engine.listDepartments(true),
    tokens: engine.getSnapshot().tokens,
  });
  assert.equal(workloads.length, 2);
});

test('detectPeakHours flags insufficient data honestly and detects peaks when sample size is met', () => {
  const sparse = detectPeakHours({
    tokens: [{ department_id: 'dept-gm', issued_at: new Date().toISOString() }],
    departments: [{ id: 'dept-gm', name: 'General Medicine' }],
  });
  assert.equal(sparse.insufficient_data, true);
  assert.equal(sparse.peak_window, null);

  const base = new Date('2026-12-29T10:15:00Z');
  const rich = detectPeakHours({
    tokens: [
      { department_id: 'dept-gm', issued_at: base.toISOString() },
      { department_id: 'dept-gm', issued_at: new Date('2026-12-29T10:20:00Z').toISOString() },
      { department_id: 'dept-gm', issued_at: new Date('2026-12-29T10:45:00Z').toISOString() },
      { department_id: 'dept-gm', issued_at: new Date('2026-12-29T10:50:00Z').toISOString() },
      { department_id: 'dept-gm', issued_at: new Date('2026-12-29T11:10:00Z').toISOString() },
      { department_id: 'dept-gm', issued_at: new Date('2026-12-29T14:05:00Z').toISOString() },
    ],
    departments: [{ id: 'dept-gm', name: 'General Medicine' }],
  });
  assert.equal(rich.insufficient_data, false);
  assert.ok(rich.peak_window);
});

test('validateEnvironment enforces DATABASE_URL in production without leaking secrets', () => {
  const prodMissing = validateEnvironment({ NODE_ENV: 'production' });
  assert.equal(prodMissing.valid, false);
  assert.ok(prodMissing.errors.length >= 1);

  const devOk = validateEnvironment({ NODE_ENV: 'development', VAPID_PRIVATE_KEY: 'secret-value-xyz' });
  assert.equal(devOk.valid, true);
  assert.equal(JSON.stringify(devOk).includes('secret-value-xyz'), false);
});

test('Web Push service rejects private/non-HTTPS endpoints, reports unconfigured honestly, and expires 410 subscriptions', async () => {
  clearPushSubscriptionsForTest();
  assert.equal(isValidPushEndpoint('http://example.com/push'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1/push'), false);
  assert.equal(isValidPushEndpoint('https://169.254.169.254/latest'), false);
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'), true);

  savePushSubscription({
    userId: 'usr-1',
    userRole: 'Patient',
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    keys: { p256dh: 'p256dh-test-key', auth: 'auth-test' },
  });

  // Without VAPID keys configured -> honest provider_not_configured
  const unconfigured = await dispatchWebPushToUser({
    userId: 'usr-1',
    title: 'Called',
    body: 'Please proceed',
    env: {},
  });
  assert.equal(unconfigured[0].delivery_status, 'provider_not_configured');

  // With VAPID keys + transport returning 410 Gone -> marks expired_subscription
  const expired = await dispatchWebPushToUser({
    userId: 'usr-1',
    title: 'Called',
    body: 'Please proceed',
    env: {
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
      VAPID_SUBJECT: 'mailto:admin@example.com',
    },
    transport: {
      send: async () => ({ ok: false, statusCode: 410 }),
    },
  });
  assert.equal(expired[0].delivery_status, 'expired_subscription');
});
