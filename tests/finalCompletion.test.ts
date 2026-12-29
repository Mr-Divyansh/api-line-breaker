import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateGraceExpiryAndProgression,
  sortWaitingTokens,
} from '../server/queueEngine.ts';
import {
  pgDeletePushSubscription,
  pgLoadPriorityRules,
  pgPersistPriorityRules,
} from '../server/pgRepository.ts';
import {
  clearPushSubscriptionsForTest,
  dispatchWebPushToUser,
  getPublicPushStatus,
  isPushAllowedByPreferences,
  isValidPushKeys,
  savePushSubscription,
} from '../server/pushService.ts';
import { LocalDemoEngine } from '../src/lib/localDemoDb.ts';
import { createDemoSeedSnapshot } from '../src/lib/demoSeed.ts';
import {
  DEFAULT_PRIORITY_RULES,
  type PriorityCategory,
} from '../src/lib/queueIntelligence.ts';
import type { AuthUser } from '../src/types.ts';

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

// =====================================================================
// TASK 1: SMART PRIORITY QUEUE INTEGRATION
// =====================================================================
test('sortWaitingTokens orders all 6 priority categories accurately', () => {
  const categories: PriorityCategory[] = [
    'Standard',
    'Priority',
    'Pediatric',
    'Senior Citizen',
    'Maternity',
    'Emergency',
  ];
  const ordered = sortWaitingTokens(
    categories.map((cat, idx) => ({
      token_number: `A-00${idx + 1}`,
      priority: cat === 'Emergency' ? 'Emergency' : 'Standard',
      priority_category: cat,
      issued_at: minsAgo(10),
    })),
    DEFAULT_PRIORITY_RULES,
    NOW,
  );
  assert.deepEqual(
    ordered.map((t) => t.priority_category),
    ['Emergency', 'Maternity', 'Senior Citizen', 'Pediatric', 'Priority', 'Standard'],
  );
});

test('sortWaitingTokens preserves FIFO within equivalent priority levels', () => {
  const ordered = sortWaitingTokens(
    [
      { token_number: 'A-003', priority: 'Standard', priority_category: 'Senior Citizen', issued_at: minsAgo(5) },
      { token_number: 'A-001', priority: 'Standard', priority_category: 'Senior Citizen', issued_at: minsAgo(25) },
      { token_number: 'A-002', priority: 'Standard', priority_category: 'Senior Citizen', issued_at: minsAgo(15) },
      { token_number: 'A-005', priority: 'Standard', priority_category: 'Standard', issued_at: minsAgo(4) },
      { token_number: 'A-004', priority: 'Standard', priority_category: 'Standard', issued_at: minsAgo(12) },
    ],
    DEFAULT_PRIORITY_RULES,
    NOW,
  );
  assert.deepEqual(
    ordered.map((t) => t.token_number),
    ['A-001', 'A-002', 'A-003', 'A-004', 'A-005'],
  );
});

test('sortWaitingTokens applies configurable weights and anti-starvation fairness without beating Emergency', () => {
  const customRules = {
    weights: {
      Emergency: 100,
      Maternity: 55,
      'Senior Citizen': 60,
      Pediatric: 90,
      Priority: 40,
      Standard: 0,
    },
    fairness_wait_threshold_mins: 30,
    fairness_boost_per_min: 2,
    fairness_max_boost: 85,
  };
  const ordered = sortWaitingTokens(
    [
      { token_number: 'A-001', priority: 'Standard', priority_category: 'Maternity', issued_at: minsAgo(5) },
      { token_number: 'A-002', priority: 'Standard', priority_category: 'Pediatric', issued_at: minsAgo(5) },
      { token_number: 'A-003', priority: 'Standard', priority_category: 'Standard', issued_at: minsAgo(120) }, // +85 fairness
      { token_number: 'A-004', priority: 'Emergency', priority_category: 'Emergency', issued_at: minsAgo(1) },
    ],
    customRules,
    NOW,
  );
  assert.deepEqual(
    ordered.map((t) => t.token_number),
    ['A-004', 'A-002', 'A-003', 'A-001'],
  );
});

test('evaluateGraceExpiryAndProgression auto-calls next token using smart priorityRules', () => {
  const tokens = [
    {
      id: 'tok-called',
      hospital_id: 'hosp-1',
      department_id: 'dept-gm',
      doctor_id: null,
      patient_id: 'p1',
      token_number: 'A-001',
      tracking_token_hash: 'h1',
      queue_status: 'Called' as const,
      priority: 'Standard' as const,
      priority_category: 'Standard' as const,
      issued_at: minsAgo(20),
      called_at: minsAgo(10),
      grace_expires_at: minsAgo(1),
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: 'Self-Service' as const,
    },
    {
      id: 'tok-std',
      hospital_id: 'hosp-1',
      department_id: 'dept-gm',
      doctor_id: null,
      patient_id: 'p2',
      token_number: 'A-002',
      tracking_token_hash: 'h2',
      queue_status: 'Waiting' as const,
      priority: 'Standard' as const,
      priority_category: 'Standard' as const,
      issued_at: minsAgo(15),
      called_at: null,
      grace_expires_at: null,
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: 'Self-Service' as const,
    },
    {
      id: 'tok-mat',
      hospital_id: 'hosp-1',
      department_id: 'dept-gm',
      doctor_id: null,
      patient_id: 'p3',
      token_number: 'A-003',
      tracking_token_hash: 'h3',
      queue_status: 'Waiting' as const,
      priority: 'Standard' as const,
      priority_category: 'Maternity' as const,
      issued_at: minsAgo(5),
      called_at: null,
      grace_expires_at: null,
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: 'Reception' as const,
    },
  ];
  const res = evaluateGraceExpiryAndProgression({
    tokens,
    gracePeriodSeconds: 300,
    autoNoShowEnabled: true,
    autoAdvanceEnabled: true,
    priorityRules: DEFAULT_PRIORITY_RULES,
    nowMs: NOW,
  });
  assert.equal(res.expiredTokens.length, 1);
  assert.equal(res.autoCalledTokens.length, 1);
  assert.equal(res.autoCalledTokens[0].token.token_number, 'A-003');
});

test('LocalDemoEngine enforces Emergency RBAC parity, configurable rules, and smart callNext order', () => {
  const snap = createDemoSeedSnapshot(NOW);
  const engine = new LocalDemoEngine(snap);
  const admin: AuthUser = { id: 'usr-admin-1', name: 'Admin', email: 'admin@hospital.demo', role: 'Admin', designation: 'Admin', department_id: null };
  const doctor: AuthUser = { id: 'usr-doc-gm', name: 'Dr. Mehta', email: 'dr.mehta@hospital.demo', role: 'Doctor', designation: 'Doctor', department_id: 'dept-gm' };
  const receptionist: AuthUser = { id: 'usr-rec-1', name: 'Priya', email: 'reception@hospital.demo', role: 'Receptionist', designation: 'Reception', department_id: null };

  // Clear existing waiting/called in dept-gm so our callNext test is deterministic
  snap.tokens = snap.tokens.filter((t) => t.department_id !== 'dept-gm');

  // Self-service cannot assign Maternity or Emergency
  const selfTok = engine.registerToken({
    full_name: 'Self Patient',
    age: 29,
    phone: '555-9001',
    department_id: 'dept-gm',
    priority: 'Emergency',
    priority_category: 'Maternity',
    registration_source: 'Self-Service',
  });
  assert.equal(selfTok.token.priority, 'Standard');
  assert.equal(selfTok.token.priority_category, 'Standard');

  // Receptionist cannot escalate via issueTokenForPatient
  const pat = engine.createWalkInPatient(receptionist, {
    full_name: 'Walk In',
    age: 40,
    phone: '555-9002',
  });
  assert.throws(
    () =>
      engine.issueTokenForPatient(receptionist, {
        patient_id: pat.id,
        department_id: 'dept-gm',
        priority: 'Emergency',
      }),
    /Only doctors or administrators/i,
  );

  // Receptionist CAN assign Senior Citizen
  const seniorIssued = engine.issueTokenForPatient(receptionist, {
    patient_id: pat.id,
    department_id: 'dept-gm',
    priority_category: 'Senior Citizen',
  });
  assert.equal(seniorIssued.priority_category, 'Senior Citizen');

  // Receptionist cannot escalate existing token to Emergency
  assert.throws(
    () =>
      engine.updateTokenStatus(receptionist, seniorIssued.id, {
        priority_category: 'Emergency',
      }),
    /Only doctors or administrators/i,
  );

  // Only Admin can update priority rules
  assert.throws(() => engine.updatePriorityRules(doctor, { fairness_max_boost: 50 }), /cannot perform this action/i);
  const updatedRules = engine.updatePriorityRules(admin, {
    weights: { Pediatric: 95, 'Senior Citizen': 65 },
  });
  assert.equal(updatedRules.weights.Pediatric, 95);

  // Doctor issues Pediatric token; callNext must pick Pediatric ahead of Senior Citizen & Standard
  const pedPat = engine.createWalkInPatient(receptionist, {
    full_name: 'Child Patient',
    age: 6,
    phone: '555-9003',
  });
  const pedIssued = engine.issueTokenForPatient(doctor, {
    patient_id: pedPat.id,
    department_id: 'dept-gm',
    priority_category: 'Pediatric',
  });
  const called = engine.callNext(doctor, 'dept-gm');
  assert.equal(called.id, pedIssued.id);
});

// =====================================================================
// TASK 2: STATIC MIGRATION & REPOSITORY CONTRACT VALIDATION
// =====================================================================
test('Supabase migrations 001-004 are non-destructive and migration 004 enforces constraints and RLS', () => {
  const dir = path.resolve(process.cwd(), 'supabase/migrations');
  const files = ['001_initial_schema.sql', '002_rls_policies.sql', '003_complete_operations.sql', '004_smart_queue_and_notifications.sql'];
  for (const f of files) {
    const content = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/\bdrop\s+table\b/i.test(content), `${f} must not drop tables`);
    assert.ok(!/\btruncate\s+/i.test(content), `${f} must not truncate tables`);
  }
  const m004 = fs.readFileSync(path.join(dir, '004_smart_queue_and_notifications.sql'), 'utf8');
  assert.ok(m004.includes('chk_queue_tokens_priority_category'));
  assert.ok(m004.includes('unique (appointment_id, reminder_window)'));
  assert.ok(m004.includes('endpoint_hash text not null unique'));
  assert.ok(m004.includes('alter table push_subscriptions enable row level security'));
  assert.ok(m004.includes('alter table notifications enable row level security'));
  assert.ok(m004.includes('alter table priority_rules enable row level security'));
  assert.ok(!m004.includes('idx_queue_messages_token_created'), 'redundant index must stay removed');
});

test('pgPersistPriorityRules, pgLoadPriorityRules, and pgDeletePushSubscription use parameterized queries', async () => {
  const queries: { text: string; values?: unknown[] }[] = [];
  const mockPool = {
    async query(text: string, values?: unknown[]) {
      queries.push({ text, values });
      return { rows: [{ weights: DEFAULT_PRIORITY_RULES.weights }], rowCount: 1 };
    },
    async connect() {
      throw new Error('Not used');
    },
  };
  const saved = await pgPersistPriorityRules('00000000-0000-0000-0000-000000000001', DEFAULT_PRIORITY_RULES, mockPool);
  assert.equal(saved.ok, true);
  assert.match(queries[0].text, /\$1::uuid/);
  const loaded = await pgLoadPriorityRules('00000000-0000-0000-0000-000000000001', mockPool);
  assert.equal(loaded.ok, true);
  const deleted = await pgDeletePushSubscription('usr-1', 'hash-abc', mockPool);
  assert.equal(deleted, true);
  assert.match(queries[2].text, /DELETE FROM push_subscriptions WHERE user_id = \$1 AND endpoint_hash = \$2/);
});

// =====================================================================
// TASK 3: WEB PUSH KEYS, PREFERENCES & SERVICE WORKER SAFETY
// =====================================================================
test('Web Push validates keys, enforces notification preferences, and keeps private key hidden', async () => {
  clearPushSubscriptionsForTest();
  assert.equal(isValidPushKeys({ p256dh: 'short', auth: 'bad' }), false);
  assert.equal(isValidPushKeys({ p256dh: 'B'.repeat(40), auth: 'A'.repeat(22) }), true);

  assert.equal(
    isPushAllowedByPreferences('message', {
      enabled: true,
      browser_push_enabled: false,
      queue_updates: true,
      messages: true,
      appointments: true,
      reassignments: true,
    }),
    false,
  );
  assert.equal(
    isPushAllowedByPreferences('message', {
      enabled: true,
      browser_push_enabled: true,
      queue_updates: true,
      messages: false,
      appointments: true,
      reassignments: true,
    }),
    false,
  );

  savePushSubscription({
    userId: 'u-pref-test',
    userRole: 'Patient',
    endpoint: 'https://fcm.googleapis.com/fcm/send/pref-test',
    keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(22) },
  });
  const skipped = await dispatchWebPushToUser({
    userId: 'u-pref-test',
    title: 'Test',
    body: 'Msg',
    kind: 'message',
    preferences: {
      enabled: true,
      browser_push_enabled: true,
      queue_updates: true,
      messages: false,
      appointments: true,
      reassignments: true,
    },
    env: {},
  });
  assert.equal(skipped.length, 0);

  const publicStatus = getPublicPushStatus({
    VAPID_PUBLIC_KEY: 'pub-example',
    VAPID_PRIVATE_KEY: 'super-secret-private-key',
    VAPID_SUBJECT: 'mailto:ops@example.com',
  });
  assert.ok(!JSON.stringify(publicStatus).includes('super-secret-private-key'));

  const sw = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.ok(sw.includes("!parsed.url.startsWith('//')"));
  assert.ok(sw.includes("!rawUrl.startsWith('//')"));
});

// =====================================================================
// TASK 4: CI & LIGHTHOUSE CONFIG CHECKS
// =====================================================================
test('Lighthouse config and workflow files are valid and upload hidden reports', () => {
  const lh = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'lighthouserc.json'), 'utf8'));
  assert.equal(lh.ci.upload.outputDir, '.lighthouseci');
  assert.ok(lh.ci.collect.url.some((u: string) => u.endsWith('/emergency')));
  const lhWorkflow = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/lighthouse.yml'), 'utf8');
  assert.ok(lhWorkflow.includes('include-hidden-files: true'));
  const ciWorkflow = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
  assert.ok(ciWorkflow.includes('bun run lint'));
  assert.ok(ciWorkflow.includes('bun run test'));
  assert.ok(ciWorkflow.includes('bun run build'));
});
