import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDemoPatientDraft,
  chooseDemoArrivalDepartment,
} from '../server/demoArrivals.ts';
import {
  pgLoadQueueSettings,
  pgPersistQueueSettings,
  type QueryablePool,
} from '../server/pgRepository.ts';
import type { StoredDepartment, StoredPatient, StoredToken } from '../server/store.ts';

function readFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeDept(id: string, code: string, name: string): StoredDepartment {
  return {
    id,
    hospital_id: '11111111-1111-4111-8111-111111111111',
    name,
    code,
    floor_room: 'Room 101',
    location_code: `${code}-101`,
    description: name,
    avg_consultation_mins: 8,
    is_active: true,
    last_token_seq: 0,
  };
}

function makeWaitingToken(id: string, department_id: string, token_number: string): StoredToken {
  return {
    id,
    hospital_id: '11111111-1111-4111-8111-111111111111',
    department_id,
    doctor_id: null,
    patient_id: `pat-${id}`,
    token_number,
    tracking_token_hash: 'a'.repeat(64),
    queue_status: 'Waiting',
    priority: 'Standard',
    issued_at: new Date().toISOString(),
    called_at: null,
    grace_expires_at: null,
    extension_minutes: 0,
    extension_reason: null,
    extended_by_name: null,
    consultation_started_at: null,
    completed_at: null,
    registration_source: 'Self-Service',
    is_demo: true,
  };
}

test('buildDemoPatientDraft generates fictional DEMO complaint, non-Emergency priority, and respects target department cap', () => {
  const gm = makeDept('dept-gm', 'A', 'General Medicine');
  const or = makeDept('dept-or', 'B', 'Orthopaedics');
  const existingPatients: StoredPatient[] = [];
  const draft = buildDemoPatientDraft([gm, or], [], existingPatients, 1, {
    maxWaitingPerDept: 2,
    targetDepartmentId: 'dept-or',
    includeInitialMessage: true,
  });

  assert.ok(draft);
  assert.equal(draft.department.id, 'dept-or');
  assert.match(draft.initial_message, /^\[DEMO\] Initial complaint:/);
  assert.notEqual(draft.priority_category as string, 'Emergency');
  assert.match(draft.phone, /^555-/);

  const fullOrTokens = [
    makeWaitingToken('t1', 'dept-or', 'B-001'),
    makeWaitingToken('t2', 'dept-or', 'B-002'),
  ];
  const blocked = chooseDemoArrivalDepartment([gm, or], fullOrTokens, ['dept-gm', 'dept-or'], 2, 'dept-or');
  assert.equal(blocked, null);
});

test('pgPersistQueueSettings and pgLoadQueueSettings persist demo simulation fields and fall back safely before migration 007', async () => {
  const hospitalId = '11111111-1111-4111-8111-111111111111';
  const calls: Array<{ text: string; values?: unknown[] }> = [];
  const pool: QueryablePool = {
    query: async (text: string, values?: unknown[]) => {
      calls.push({ text, values });
      return {
        rows: [
          {
            grace_period_seconds: 300,
            default_extension_minutes: 5,
            auto_no_show_enabled: true,
            auto_advance_enabled: true,
            auto_demo_arrivals_enabled: true,
            demo_arrival_interval_seconds: 30,
            demo_max_waiting_per_dept: 10,
            demo_max_total_tokens: 50,
            demo_batch_size: 4,
          },
        ],
        rowCount: 1,
      };
    },
    connect: async () => {
      throw new Error('Not needed');
    },
  };

  const saved = await pgPersistQueueSettings(
    hospitalId,
    {
      grace_period_seconds: 300,
      default_extension_minutes: 5,
      auto_no_show_enabled: true,
      auto_advance_enabled: true,
      auto_demo_arrivals_enabled: true,
      demo_arrival_interval_seconds: 30,
      demo_max_waiting_per_dept: 10,
      demo_max_total_tokens: 50,
      demo_batch_size: 4,
    },
    pool,
  );
  assert.equal(saved.ok, true);
  assert.match(calls[0].text, /demo_arrival_interval_seconds/i);
  assert.match(calls[0].text, /demo_batch_size/i);

  const loaded = await pgLoadQueueSettings(hospitalId, pool);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.data?.demo_batch_size, 4);

  // Simulate missing column (42703) when migration 007 has not been applied yet
  let attempts = 0;
  const legacyPool: QueryablePool = {
    query: async () => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error('column "demo_batch_size" does not exist') as Error & { code: string };
        err.code = '42703';
        throw err;
      }
      return { rows: [{ grace_period_seconds: 300 }], rowCount: 1 };
    },
    connect: async () => {
      throw new Error('Not needed');
    },
  };
  const fallback = await pgLoadQueueSettings(hospitalId, legacyPool);
  assert.equal(fallback.ok, true);
  assert.equal(attempts, 2);
});

test('Migration 007 is idempotent, adds demo settings, enables missing RLS, and fixes staff_profiles recursion', () => {
  const sql = readFile('supabase/migrations/007_demo_simulation_and_rls_fixes.sql');

  assert.match(sql, /demo_arrival_interval_seconds/i);
  assert.match(sql, /demo_max_waiting_per_dept/i);
  assert.match(sql, /demo_max_total_tokens/i);
  assert.match(sql, /demo_batch_size/i);
  assert.match(sql, /drop constraint staff_profiles_id_fkey/i);
  assert.match(sql, /create or replace function public\.current_staff_role\(\)/i);
  assert.match(sql, /set search_path = public/i);
  assert.match(sql, /alter table if exists staff_sessions enable row level security/i);
  assert.match(sql, /alter table if exists queue_counters enable row level security/i);
  assert.match(sql, /alter table if exists appointments enable row level security/i);
  assert.match(sql, /revoke execute on function public\.issue_next_token/i);
  assert.doesNotMatch(sql, /drop table/i);
  assert.doesNotMatch(sql, /truncate\s+/i);
});

test('DoctorDashboard includes + Add More Patient Queue, checkboxes, batch controls, and no-auto-reply notice', () => {
  const ui = readFile('src/components/DoctorDashboard.tsx');
  assert.equal(ui.includes('+ Add More Patient Queue'), true);
  assert.equal(ui.includes('/demo/arrivals/add-batch'), true);
  assert.equal(ui.includes('Select all waiting patients'), true);
  assert.equal(ui.includes('Call Selected'), true);
  assert.equal(ui.includes('no automatic replies'), true);

  const loginUi = readFile('src/components/StaffLoginView.tsx');
  assert.equal(loginUi.toLowerCase().includes('google'), false);
});

test('Backend keeps demo simulation persistent, idempotent, and free of automatic fake patient replies', () => {
  const serverSrc = readFile('server.ts');
  assert.equal(serverSrc.includes('/api/v1/demo/arrivals/add-batch'), true);
  assert.equal(serverSrc.includes('isDemoSimulationEnabled()'), true);
  assert.equal(serverSrc.includes('createDemoQueuePatient'), true);
  assert.equal(serverSrc.includes('demo-init-'), true);
  assert.equal(/auto.?reply|generateFakeReply/i.test(serverSrc), false);
});
