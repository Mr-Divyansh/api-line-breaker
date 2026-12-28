import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_MAX_WAITING_PER_DEPT,
  buildDemoPatientDraft,
  chooseDemoArrivalDepartment,
  pickFictionalDemoName,
  pruneExcessClosedDemoRecords,
} from '../server/demoArrivals.ts';
import type { StoredDepartment, StoredPatient, StoredToken } from '../server/store.ts';

function makeDept(id: string, code: string, is_active = true): StoredDepartment {
  return {
    id,
    hospital_id: 'hosp-1',
    name: `Dept ${code}`,
    code,
    floor_room: 'Floor 1',
    location_code: `${code}-01`,
    description: 'Test dept',
    avg_consultation_mins: 10,
    is_active,
    last_token_seq: 1,
  };
}

function makePatient(id: string, is_demo: boolean, full_name = `Patient ${id}`): StoredPatient {
  return {
    id,
    patient_reference: `PT-${id}`,
    full_name,
    age: 35,
    phone: '555-0000',
    is_demo,
    created_at: new Date().toISOString(),
  };
}

function makeToken(
  id: string,
  deptId: string,
  patientId: string,
  status: StoredToken['queue_status'],
  is_demo: boolean,
  timeOffsetMs = 0,
): StoredToken {
  const ts = new Date(Date.now() + timeOffsetMs).toISOString();
  return {
    id,
    hospital_id: 'hosp-1',
    department_id: deptId,
    doctor_id: null,
    patient_id: patientId,
    token_number: `T-${id}`,
    tracking_token_hash: 'hash',
    queue_status: status,
    priority: 'Standard',
    issued_at: ts,
    called_at: null,
    grace_expires_at: null,
    extension_minutes: 0,
    extension_reason: null,
    extended_by_name: null,
    consultation_started_at: null,
    completed_at: status === 'Waiting' || status === 'Called' || status === 'In Consultation' ? null : ts,
    registration_source: 'Self-Service',
    is_demo,
  };
}

test('pickFictionalDemoName avoids duplicates already in recent demo pool', () => {
  const first = pickFictionalDemoName(new Set(), 12);
  const second = pickFictionalDemoName(new Set([first.toLowerCase()]), 12);
  assert.notEqual(first, second);
  assert.match(first, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
});

test('chooseDemoArrivalDepartment respects DEMO_MAX_WAITING_PER_DEPT cap', () => {
  const gm = makeDept('dept-gm', 'A');
  const or = makeDept('dept-or', 'B');
  const fullGmTokens = Array.from({ length: DEMO_MAX_WAITING_PER_DEPT }, (_, i) =>
    makeToken(`gm-${i}`, 'dept-gm', `p-${i}`, 'Waiting', true),
  );
  const picked = chooseDemoArrivalDepartment([gm, or], fullGmTokens);
  assert.equal(picked?.id, 'dept-or');

  const fullOrTokens = Array.from({ length: DEMO_MAX_WAITING_PER_DEPT }, (_, i) =>
    makeToken(`or-${i}`, 'dept-or', `po-${i}`, 'Waiting', true),
  );
  const none = chooseDemoArrivalDepartment([gm, or], [...fullGmTokens, ...fullOrTokens]);
  assert.equal(none, null);
});

test('buildDemoPatientDraft produces valid realistic draft for Pediatrics', () => {
  const pd = makeDept('dept-pd', 'PD');
  const draft = buildDemoPatientDraft([pd], [], [], 3);
  assert.ok(draft);
  assert.equal(draft.department.id, 'dept-pd');
  assert.ok(draft.age >= 3 && draft.age <= 12);
  assert.ok(draft.visit_reason.length > 5);
  assert.ok(draft.full_name.includes(' '));
});

test('pruneExcessClosedDemoRecords never removes real patients or active demo tokens', () => {
  const realPatient = makePatient('real-1', false, 'Real Walkin');
  const realClosedToken = makeToken('real-tok', 'dept-gm', 'real-1', 'Completed', false, -999_000);

  const demoPatOld = makePatient('demo-old', true);
  const demoTokOld = makeToken('demo-tok-old', 'dept-gm', 'demo-old', 'Completed', true, -500_000);

  const demoPatMid = makePatient('demo-mid', true);
  const demoTokMid = makeToken('demo-tok-mid', 'dept-gm', 'demo-mid', 'No Show', true, -200_000);

  const demoPatWait = makePatient('demo-wait', true);
  const demoTokWait = makeToken('demo-tok-wait', 'dept-gm', 'demo-wait', 'Waiting', true, -100_000);

  const allPatients = [realPatient, demoPatOld, demoPatMid, demoPatWait];
  const allTokens = [realClosedToken, demoTokOld, demoTokMid, demoTokWait];

  // Cap total demo tokens at 2 -> only oldest closed demo token (demo-tok-old) should be pruned
  const removed = pruneExcessClosedDemoRecords(allTokens, allPatients, 2);
  assert.equal(removed, 1);

  assert.ok(allTokens.some((t) => t.id === 'real-tok'), 'real token must stay');
  assert.ok(allPatients.some((p) => p.id === 'real-1'), 'real patient must stay');
  assert.ok(allTokens.some((t) => t.id === 'demo-tok-wait'), 'active waiting demo token must stay');
  assert.ok(!allTokens.some((t) => t.id === 'demo-tok-old'), 'oldest closed demo token should be archived');
  assert.ok(!allPatients.some((p) => p.id === 'demo-old'), 'orphaned closed demo patient should be archived');
});
