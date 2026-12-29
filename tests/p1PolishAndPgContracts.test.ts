import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { PoolClient } from 'pg';
import { validatePriorityRulesDraft } from '../src/components/AdminPriorityRulesPanel.tsx';
import { DEFAULT_PRIORITY_RULES, type PriorityCategory } from '../src/lib/queueIntelligence.ts';
import { resolveViewFromLocation } from '../src/lib/routing.ts';
import { LocalDemoEngine } from '../src/lib/localDemoDb.ts';
import {
  isUuid,
  pgPersistReassignment,
  pgPersistTokenStatus,
  pgReassignTokenTransactional,
  type QueryablePool,
} from '../server/pgRepository.ts';
import type { StoredToken } from '../server/store.ts';

function draftWeightsFromDefaults(overrides: Partial<Record<PriorityCategory, string>> = {}): Record<PriorityCategory, string> {
  return {
    Emergency: String(DEFAULT_PRIORITY_RULES.weights.Emergency),
    Maternity: String(DEFAULT_PRIORITY_RULES.weights.Maternity),
    'Senior Citizen': String(DEFAULT_PRIORITY_RULES.weights['Senior Citizen']),
    Pediatric: String(DEFAULT_PRIORITY_RULES.weights.Pediatric),
    Priority: String(DEFAULT_PRIORITY_RULES.weights.Priority),
    Standard: String(DEFAULT_PRIORITY_RULES.weights.Standard),
    ...overrides,
  };
}

function createMockPool(handler: (sql: string, params?: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number | null }) {
  const queries: { sql: string; params?: unknown[] }[] = [];
  let released = false;

  const client = {
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
      return handler(sql, params);
    },
    release: () => {
      released = true;
    },
  } as unknown as PoolClient;

  const pool: QueryablePool = {
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
      return handler(sql, params);
    },
    connect: async () => client,
  };

  return {
    pool,
    queries,
    isReleased: () => released,
  };
}

test('Admin Priority Rules validation accepts defaults and rejects invalid values', () => {
  const valid = validatePriorityRulesDraft(
    draftWeightsFromDefaults(),
    String(DEFAULT_PRIORITY_RULES.fairness_wait_threshold_mins),
    String(DEFAULT_PRIORITY_RULES.fairness_boost_per_min),
    String(DEFAULT_PRIORITY_RULES.fairness_max_boost),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.value.weights, DEFAULT_PRIORITY_RULES.weights);
  }

  const badEmergencyLow = validatePriorityRulesDraft(
    draftWeightsFromDefaults({ Emergency: '49' }),
    '45',
    '1.5',
    '80',
  );
  assert.equal(badEmergencyLow.ok, false);
  if (!badEmergencyLow.ok) {
    assert.ok(badEmergencyLow.errors.some((e) => e.field === 'Emergency'));
  }

  const badEmergencyHigh = validatePriorityRulesDraft(
    draftWeightsFromDefaults({ Emergency: '501' }),
    '45',
    '1.5',
    '80',
  );
  assert.equal(badEmergencyHigh.ok, false);

  const badStandardHigh = validatePriorityRulesDraft(
    draftWeightsFromDefaults({ Standard: '101' }),
    '45',
    '1.5',
    '80',
  );
  assert.equal(badStandardHigh.ok, false);
  if (!badStandardHigh.ok) {
    assert.ok(badStandardHigh.errors.some((e) => e.field === 'Standard'));
  }

  const badDecimalWeight = validatePriorityRulesDraft(
    draftWeightsFromDefaults({ Maternity: '70.5' }),
    '45',
    '1.5',
    '80',
  );
  assert.equal(badDecimalWeight.ok, false);

  const badFairness = validatePriorityRulesDraft(
    draftWeightsFromDefaults(),
    '4',
    '25',
    '501',
  );
  assert.equal(badFairness.ok, false);
  if (!badFairness.ok) {
    const fields = badFairness.errors.map((e) => e.field);
    assert.ok(fields.includes('fairness_wait_threshold_mins'));
    assert.ok(fields.includes('fairness_boost_per_min'));
    assert.ok(fields.includes('fairness_max_boost'));
  }
});

test('AdminDashboard mounts AdminPriorityRulesPanel using existing API route and inline reset confirmation', () => {
  const adminSrc = fs.readFileSync(path.resolve('src/components/AdminDashboard.tsx'), 'utf8');
  const panelSrc = fs.readFileSync(path.resolve('src/components/AdminPriorityRulesPanel.tsx'), 'utf8');
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');

  assert.match(adminSrc, /import\s+\{\s*AdminPriorityRulesPanel\s*\}\s+from\s+'\.\/AdminPriorityRulesPanel'/);
  assert.match(adminSrc, /<AdminPriorityRulesPanel\s*\/>/);

  for (const label of ['Emergency', 'Maternity', 'Senior Citizen', 'Pediatric', 'Priority', 'Standard']) {
    assert.ok(panelSrc.includes(`'${label}'`), `Expected priority category "${label}" in editor`);
  }
  assert.ok(panelSrc.includes("'/settings/priority-rules'"));
  assert.equal(panelSrc.includes('window.confirm'), false);
  assert.equal(panelSrc.includes('window.alert'), false);
  assert.match(serverSrc, /app\.patch\('\/api\/v1\/settings\/priority-rules',\s*requireRoles\('Admin'\)/);
});

test('Demo Mode updatePriorityRules enforces Admin RBAC and matches backend bounds', () => {
  const engine = new LocalDemoEngine();
  const snap = engine.getSnapshot();
  const admin = snap.accounts.find((a) => a.role === 'Admin')!;
  const doctor = snap.accounts.find((a) => a.role === 'Doctor')!;
  const receptionist = snap.accounts.find((a) => a.role === 'Receptionist')!;

  assert.throws(() => engine.updatePriorityRules(doctor, { weights: { Priority: 90 } }), /cannot perform/i);
  assert.throws(() => engine.updatePriorityRules(receptionist, { weights: { Priority: 90 } }), /cannot perform/i);

  const updated = engine.updatePriorityRules(admin, {
    fairness_wait_threshold_mins: 999,
    fairness_boost_per_min: 99,
    fairness_max_boost: 999,
    weights: {
      Emergency: 10,
      Maternity: 999,
      'Senior Citizen': 68,
      Pediatric: -5,
      Priority: 55,
      Standard: 250,
    },
  });

  assert.equal(updated.fairness_wait_threshold_mins, 360);
  assert.equal(updated.fairness_boost_per_min, 20);
  assert.equal(updated.fairness_max_boost, 500);
  assert.equal(updated.weights.Emergency, 50);
  assert.equal(updated.weights.Maternity, 400);
  assert.equal(updated.weights['Senior Citizen'], 68);
  assert.equal(updated.weights.Pediatric, 0);
  assert.equal(updated.weights.Priority, 55);
  assert.equal(updated.weights.Standard, 100);
});

test('isUuid and pgPersistReassignment guard against non-UUID demo identifiers', async () => {
  const uuidA = '11111111-1111-4111-8111-111111111111';
  const uuidB = '22222222-2222-4222-8222-222222222222';
  const uuidC = '33333333-3333-4333-8333-333333333333';

  assert.equal(isUuid(uuidA), true);
  assert.equal(isUuid('tok_demo_001'), false);
  assert.equal(isUuid(null), false);

  const demoMock = createMockPool(() => ({ rows: [], rowCount: 1 }));
  const skipped = await pgPersistReassignment(
    {
      id: 'reas_1',
      token_id: 'tok_demo_001',
      department_id: 'dept_cardio',
      from_doctor_id: 'doc_1',
      to_doctor_id: 'doc_2',
      reason: 'Doctor shift change',
      reassigned_by_id: 'adm_1',
      reassigned_by_name: 'Admin User',
      created_at: new Date().toISOString(),
    },
    demoMock.pool,
  );
  assert.equal(skipped, false);
  assert.equal(demoMock.queries.length, 0);

  const pgMock = createMockPool(() => ({ rows: [], rowCount: 1 }));
  const persisted = await pgPersistReassignment(
    {
      id: 'reas_2',
      token_id: uuidA,
      department_id: uuidB,
      from_doctor_id: null,
      to_doctor_id: uuidC,
      reason: 'Load balancing',
      reassigned_by_id: 'adm_1',
      reassigned_by_name: 'Admin User',
      created_at: new Date().toISOString(),
    },
    pgMock.pool,
  );
  assert.equal(persisted, true);
  assert.equal(pgMock.queries.length, 1);
  assert.match(pgMock.queries[0].sql, /INSERT INTO queue_reassignments/);
});

test('pgPersistTokenStatus persists priority_weight and falls back cleanly when omitted', async () => {
  const baseToken: StoredToken = {
    id: '11111111-1111-4111-8111-111111111111',
    department_id: '22222222-2222-4222-8222-222222222222',
    doctor_id: '33333333-3333-4333-8333-333333333333',
    patient_id: '44444444-4444-4444-8444-444444444444',
    token_number: 'CRD-010',
    tracking_token_hash: 'a'.repeat(64),
    tracking_token_last4: '1234',
    queue_status: 'Waiting',
    priority: 'Emergency',
    priority_category: 'Emergency',
    priority_note: 'Chest pain',
    status_reason: null,
    issued_at: new Date().toISOString(),
    called_at: null,
    grace_expires_at: null,
    extension_minutes: 0,
    extension_reason: null,
    consultation_started_at: null,
    completed_at: null,
    source: 'Reception',
    is_demo: false,
  };

  const withWeightMock = createMockPool(() => ({ rows: [], rowCount: 1 }));
  assert.equal(await pgPersistTokenStatus({ ...baseToken, priority_weight: 120 }, withWeightMock.pool), true);
  assert.match(withWeightMock.queries[0].sql, /priority_weight = COALESCE\(\$4, priority_weight\)/);
  assert.equal(withWeightMock.queries[0].params?.[2], 'Emergency');
  assert.equal(withWeightMock.queries[0].params?.[3], 120);

  const withoutWeightMock = createMockPool(() => ({ rows: [], rowCount: 1 }));
  assert.equal(await pgPersistTokenStatus(baseToken, withoutWeightMock.pool), true);
  assert.equal(withoutWeightMock.queries[0].params?.[3], null);
});

test('pgReassignTokenTransactional commits atomically for valid same-department reassignment', async () => {
  const tokenId = '11111111-1111-4111-8111-111111111111';
  const deptId = '22222222-2222-4222-8222-222222222222';
  const fromDocId = '33333333-3333-4333-8333-333333333333';
  const toDocId = '44444444-4444-4444-8444-444444444444';

  const mock = createMockPool((sql) => {
    if (/SELECT id, department_id, doctor_id, queue_status/i.test(sql)) {
      return {
        rows: [{ id: tokenId, department_id: deptId, doctor_id: fromDocId, queue_status: 'Waiting', token_number: 'CRD-005' }],
      };
    }
    if (/SELECT id, department_id, is_available FROM doctors/i.test(sql)) {
      return {
        rows: [{ id: toDocId, department_id: deptId, is_available: true }],
      };
    }
    return { rows: [], rowCount: 1 };
  });

  const res = await pgReassignTokenTransactional(
    {
      reassignmentId: 'reas_tx_1',
      tokenId,
      targetDoctorId: toDocId,
      reason: 'Doctor stepped out for ward round',
      actorId: 'adm_1',
      actorName: 'Admin One',
    },
    mock.pool,
  );

  assert.equal(res.ok, true);
  assert.deepEqual(res.data, {
    token_id: tokenId,
    department_id: deptId,
    from_doctor_id: fromDocId,
    to_doctor_id: toDocId,
  });
  assert.equal(mock.isReleased(), true);
  const sqlList = mock.queries.map((q) => q.sql);
  assert.equal(sqlList[0], 'BEGIN');
  assert.match(sqlList[1], /FOR UPDATE/);
  assert.match(sqlList[2], /FROM doctors/);
  assert.match(sqlList[3], /UPDATE queue_tokens SET doctor_id = \$1::uuid/);
  assert.match(sqlList[4], /INSERT INTO queue_reassignments/);
  assert.match(sqlList[5], /INSERT INTO queue_events/);
  assert.equal(sqlList[6], 'COMMIT');
});

test('pgReassignTokenTransactional rolls back on invalid state, cross-department, duplicate, unavailable doctor, and rejects non-UUID', async () => {
  const tokenId = '11111111-1111-4111-8111-111111111111';
  const deptA = '22222222-2222-4222-8222-222222222222';
  const deptB = '99999999-9999-4999-8999-999999999999';
  const docA = '33333333-3333-4333-8333-333333333333';
  const docB = '44444444-4444-4444-8444-444444444444';

  const nonUuidMock = createMockPool(() => ({ rows: [] }));
  const badId = await pgReassignTokenTransactional(
    {
      reassignmentId: 'r1',
      tokenId: 'tok_demo_1',
      targetDoctorId: docB,
      reason: 'test',
      actorId: 'a1',
      actorName: 'Admin',
    },
    nonUuidMock.pool,
  );
  assert.equal(badId.ok, false);
  assert.equal(badId.code, 'INVALID_UUID');
  assert.equal(nonUuidMock.queries.length, 0);

  const scenarios: {
    name: string;
    expectedCode: string;
    tokenRow: Record<string, unknown> | null;
    doctorRow?: Record<string, unknown> | null;
    targetDoctorId?: string;
  }[] = [
    { name: 'missing token', expectedCode: 'TOKEN_NOT_FOUND', tokenRow: null },
    {
      name: 'closed token',
      expectedCode: 'TOKEN_CLOSED',
      tokenRow: { id: tokenId, department_id: deptA, doctor_id: docA, queue_status: 'Completed' },
    },
    {
      name: 'duplicate assignment',
      expectedCode: 'DUPLICATE_ASSIGNMENT',
      tokenRow: { id: tokenId, department_id: deptA, doctor_id: docA, queue_status: 'Waiting' },
      targetDoctorId: docA,
    },
    {
      name: 'cross department',
      expectedCode: 'CROSS_DEPARTMENT_FORBIDDEN',
      tokenRow: { id: tokenId, department_id: deptA, doctor_id: docA, queue_status: 'Waiting' },
      doctorRow: { id: docB, department_id: deptB, is_available: true },
    },
    {
      name: 'unavailable doctor',
      expectedCode: 'DOCTOR_UNAVAILABLE',
      tokenRow: { id: tokenId, department_id: deptA, doctor_id: docA, queue_status: 'Waiting' },
      doctorRow: { id: docB, department_id: deptA, is_available: false },
    },
  ];

  for (const sc of scenarios) {
    const mock = createMockPool((sql) => {
      if (/FROM queue_tokens/i.test(sql)) {
        return { rows: sc.tokenRow ? [sc.tokenRow] : [] };
      }
      if (/FROM doctors/i.test(sql)) {
        return { rows: sc.doctorRow ? [sc.doctorRow] : [] };
      }
      return { rows: [], rowCount: 1 };
    });

    const out = await pgReassignTokenTransactional(
      {
        reassignmentId: `reas_${sc.expectedCode}`,
        tokenId,
        targetDoctorId: sc.targetDoctorId ?? docB,
        reason: `Test ${sc.name}`,
        actorId: 'adm_1',
        actorName: 'Admin',
      },
      mock.pool,
    );
    assert.equal(out.ok, false, sc.name);
    assert.equal(out.code, sc.expectedCode, sc.name);
    assert.equal(mock.isReleased(), true, `${sc.name} releases client`);
    assert.equal(mock.queries[mock.queries.length - 1]?.sql, 'ROLLBACK', `${sc.name} rolls back`);
  }
});

test('CI, Lighthouse, and package.json scripts stay synchronized and map to real routes', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
    scripts: Record<string, string>;
  };
  const ciYml = fs.readFileSync(path.resolve('.github/workflows/ci.yml'), 'utf8');
  const lhYml = fs.readFileSync(path.resolve('.github/workflows/lighthouse.yml'), 'utf8');
  const lhrc = JSON.parse(fs.readFileSync(path.resolve('lighthouserc.json'), 'utf8')) as {
    ci: { collect: { url: string[]; staticDistDir: string } };
  };

  assert.equal(fs.existsSync(path.resolve('bun.lock')), true);
  assert.match(ciYml, /bun install --frozen-lockfile/);
  for (const script of ['lint', 'test', 'build']) {
    assert.ok(pkg.scripts[script], `package.json missing script "${script}"`);
    assert.ok(ciYml.includes(`bun run ${script}`), `ci.yml missing "bun run ${script}"`);
  }

  assert.match(lhYml, /include-hidden-files:\s*true/);
  assert.match(lhYml, /retention-days:\s*\d+/);
  assert.match(lhYml, /bun run build/);
  assert.equal(lhrc.ci.collect.staticDistDir, './dist');

  for (const rawUrl of lhrc.ci.collect.url) {
    const parsed = new URL(rawUrl);
    if (parsed.pathname === '/index.html') continue;
    const resolved = resolveViewFromLocation(parsed.pathname);
    assert.notEqual(resolved.view, 'home', `Lighthouse route ${parsed.pathname} unexpectedly fell back to home`);
  }
});
