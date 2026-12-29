import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LocalDemoEngine } from '../src/lib/localDemoDb.ts';
import {
  executeLocalDemoAddBatch,
  executeLocalDemoToggleArrivals,
  resetLocalDemoBatchCache,
} from '../src/lib/demoApiBridge.ts';
import {
  getStoragePersistenceLabel,
  resolveRuntimeStorageKind,
} from '../src/lib/api.ts';
import { DEMO_MAX_WAITING_PER_DEPT } from '../server/demoArrivals.ts';
import { queueSettings } from '../server/store.ts';
import type { AuthUser } from '../src/types.ts';

function readFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function getDemoUserByRole(engine: LocalDemoEngine, role: AuthUser['role']): AuthUser {
  const acc = engine.getSnapshot().accounts.find((a) => a.role === role);
  assert.ok(acc, `Expected seeded ${role} account`);
  return engine.toAuthUser(acc);
}

test('Local fallback /demo/arrivals/add-batch enforces RBAC matching Express (Doctor, Admin, Receptionist only)', () => {
  resetLocalDemoBatchCache();
  const engine = new LocalDemoEngine();
  const patient = getDemoUserByRole(engine, 'Patient');
  const doctor = getDemoUserByRole(engine, 'Doctor');
  const receptionist = getDemoUserByRole(engine, 'Receptionist');
  const admin = getDemoUserByRole(engine, 'Admin');

  // Patient is rejected even if attempting to spoof role in request payload
  assert.throws(
    () =>
      executeLocalDemoAddBatch(engine, patient, {
        count: 1,
        role: 'Admin',
        user_role: 'Doctor',
      }),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      (err as { status?: number; code?: string }).status === 403 &&
      (err as { code?: string }).code === 'FORBIDDEN',
  );

  // Authorized roles succeed
  const docRes = executeLocalDemoAddBatch(engine, doctor, { count: 1 });
  assert.equal(docRes.added_count, 1);

  const recRes = executeLocalDemoAddBatch(engine, receptionist, {
    count: 1,
    department_id: 'dept-rad',
  });
  assert.equal(recRes.added_count, 1);

  const admRes = executeLocalDemoAddBatch(engine, admin, {
    count: 1,
    department_id: 'dept-lab',
  });
  assert.equal(admRes.added_count, 1);
});

test('Local fallback /demo/arrivals/add-batch deduplicates idempotency_key and creates unique demo patient identifiers', () => {
  resetLocalDemoBatchCache();
  const engine = new LocalDemoEngine();
  const doctor = getDemoUserByRole(engine, 'Doctor');
  const initialPatientCount = engine.getSnapshot().patients.length;

  const first = executeLocalDemoAddBatch(
    engine,
    doctor,
    { count: 2, idempotency_key: 'idem-batch-test-01' },
    1_000_000,
  );
  assert.equal(first.added_count, 2);
  assert.equal(first.deduplicated, false);

  const retry = executeLocalDemoAddBatch(
    engine,
    doctor,
    { count: 2, idempotency_key: 'idem-batch-test-01' },
    1_005_000,
  );
  assert.equal(retry.deduplicated, true);
  assert.equal(retry.added_count, 2);
  assert.equal(engine.getSnapshot().patients.length, initialPatientCount + 2);

  const demoPatients = engine.getSnapshot().patients.slice(initialPatientCount);
  const refs = new Set(demoPatients.map((p) => p.patient_reference));
  const phones = new Set(demoPatients.map((p) => p.phone));
  assert.equal(refs.size, 2);
  assert.equal(phones.size, 2);
  assert.ok([...refs].every((r) => r.startsWith('DEMO-PT-')));

  // Different key in same millisecond still produces unique IDs/refs/phones (does not rely on floor(Date.now()/1000))
  const second = executeLocalDemoAddBatch(
    engine,
    doctor,
    { count: 1, idempotency_key: 'idem-batch-test-02' },
    1_005_000,
  );
  assert.equal(second.added_count, 1);
  assert.equal(engine.getSnapshot().patients.length, initialPatientCount + 3);
  const allNewRefs = new Set(engine.getSnapshot().patients.slice(initialPatientCount).map((p) => p.patient_reference));
  assert.equal(allNewRefs.size, 3);
});

test('Local fallback /demo/arrivals/add-batch enforces department waiting cap and total token cap with 409 QUEUE_AT_CAPACITY', () => {
  resetLocalDemoBatchCache();
  const engine = new LocalDemoEngine();
  const admin = getDemoUserByRole(engine, 'Admin');

  // Cap waiting per dept at 1 on a department with 0 waiting tokens initially (or tighten cap to 1)
  executeLocalDemoToggleArrivals(engine, admin, {
    demo_max_waiting_per_dept: 2,
    demo_max_total_tokens: 45,
  });

  // Department already with >= 2 waiting tokens must throw 409 QUEUE_AT_CAPACITY
  const gmWaitingBefore = engine
    .getSnapshot()
    .tokens.filter((t) => t.department_id === 'dept-gm' && t.queue_status === 'Waiting').length;
  if (gmWaitingBefore < 2) {
    executeLocalDemoAddBatch(engine, admin, {
      count: 2 - gmWaitingBefore,
      department_id: 'dept-gm',
    });
  }

  assert.throws(
    () =>
      executeLocalDemoAddBatch(engine, admin, {
        count: 1,
        department_id: 'dept-gm',
      }),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      (err as { status?: number; code?: string }).status === 409 &&
      (err as { code?: string }).code === 'QUEUE_AT_CAPACITY',
  );

  // Total demo active token cap enforced with 409 QUEUE_AT_CAPACITY
  executeLocalDemoToggleArrivals(engine, admin, {
    demo_max_waiting_per_dept: 20,
    demo_max_total_tokens: 5,
  });
  assert.throws(
    () =>
      executeLocalDemoAddBatch(engine, admin, {
        count: 1,
        department_id: 'dept-lab',
      }),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      (err as { status?: number; code?: string }).status === 409 &&
      (err as { code?: string }).code === 'QUEUE_AT_CAPACITY',
  );
});

test('Doctor can pause/resume automatic demo arrivals and update interval in local demo mode while Admin-only settings stay protected', () => {
  const engine = new LocalDemoEngine();
  const doctor = getDemoUserByRole(engine, 'Doctor');
  const receptionist = getDemoUserByRole(engine, 'Receptionist');
  const patient = getDemoUserByRole(engine, 'Patient');

  const resumed = executeLocalDemoToggleArrivals(engine, doctor, {
    enabled: true,
    demo_arrival_interval_seconds: 30,
  });
  assert.equal(resumed.auto_demo_arrivals_enabled, true);
  assert.equal(resumed.demo_arrival_interval_seconds, 30);
  assert.equal(engine.getSettings().auto_demo_arrivals_enabled, true);
  assert.equal(engine.getSettings().demo_arrival_interval_seconds, 30);

  const paused = executeLocalDemoToggleArrivals(engine, doctor, { enabled: false });
  assert.equal(paused.auto_demo_arrivals_enabled, false);
  assert.equal(engine.getSettings().auto_demo_arrivals_enabled, false);

  // Invalid interval rejected with 400
  assert.throws(
    () => executeLocalDemoToggleArrivals(engine, doctor, { demo_arrival_interval_seconds: 5 }),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      (err as { status?: number; code?: string }).status === 400 &&
      (err as { code?: string }).code === 'VALIDATION_ERROR',
  );

  // Doctor cannot silently overwrite Admin-only settings
  assert.throws(
    () => engine.updateSettings(doctor, { hospital_name: 'Tampered Hospital' }),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      (err as { status?: number; code?: string }).status === 403 &&
      (err as { code?: string }).code === 'FORBIDDEN',
  );

  // Receptionist and Patient cannot toggle demo arrivals
  for (const denied of [receptionist, patient]) {
    assert.throws(
      () => executeLocalDemoToggleArrivals(engine, denied, { enabled: true }),
      (err: unknown) =>
        typeof err === 'object' &&
        err !== null &&
        (err as { status?: number; code?: string }).status === 403,
    );
  }
});

test('Storage persistence label reflects actual runtime storage mode and never shows Saved persistently', () => {
  assert.equal(
    getStoragePersistenceLabel(
      resolveRuntimeStorageKind({ serverStorageMode: 'postgres', localDemoBridgeActive: false }),
    ),
    'Saved to database',
  );
  assert.equal(
    getStoragePersistenceLabel(
      resolveRuntimeStorageKind({ serverStorageMode: 'demo-memory', localDemoBridgeActive: true }),
    ),
    'Saved locally in this browser',
  );
  assert.equal(
    getStoragePersistenceLabel(
      resolveRuntimeStorageKind({ serverStorageMode: 'demo-memory', localDemoBridgeActive: false }),
    ),
    'Temporary demo session — data may be lost after restart',
  );

  const dashboard = readFile('src/components/DoctorDashboard.tsx');
  assert.equal(dashboard.includes('Saved persistently'), false);
  assert.equal(dashboard.includes('getStoragePersistenceLabel(storageKind)'), true);
});

test('Default demo_max_waiting_per_dept is aligned to 5 across store, demoArrivals, local seed, server, and migration 007', () => {
  assert.equal(queueSettings.demo_max_waiting_per_dept, 5);
  assert.equal(DEMO_MAX_WAITING_PER_DEPT, 5);

  const engine = new LocalDemoEngine();
  assert.equal(engine.getSettings().demo_max_waiting_per_dept, 5);

  const mig007 = readFile('supabase/migrations/007_demo_simulation_and_rls_fixes.sql');
  assert.match(mig007, /demo_max_waiting_per_dept integer not null default 5/i);

  const serverSrc = readFile('server.ts');
  assert.equal(serverSrc.includes('queueSettings.demo_max_waiting_per_dept || 5'), true);
  assert.equal(serverSrc.includes('queueSettings.demo_max_waiting_per_dept || 8'), false);

  const deployDoc = readFile('docs/DEPLOYMENT.md');
  assert.match(deployDoc, /single-instance deployment requirement/i);
  assert.match(deployDoc, /exactly one express backend instance/i);
});
