import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_TRANSITIONS,
  AsyncMutex,
  canExtendStatus,
  canTransition,
  evaluateGraceExpiryAndProgression,
  sortWaitingTokens,
  validateStatusTransition,
} from '../server/queueEngine';
import type { StoredToken } from '../server/store';

function makeToken(overrides: Partial<StoredToken>): StoredToken {
  return {
    id: overrides.id ?? 'tok-1',
    token_number: overrides.token_number ?? 'A-001',
    department_id: overrides.department_id ?? 'dept-gm',
    patient_id: overrides.patient_id ?? 'pat-1',
    doctor_id: overrides.doctor_id ?? null,
    queue_status: overrides.queue_status ?? 'Waiting',
    priority: overrides.priority ?? 'Standard',
    issued_at: overrides.issued_at ?? '2026-01-01T09:00:00.000Z',
    called_at: overrides.called_at ?? null,
    consultation_started_at: overrides.consultation_started_at ?? null,
    completed_at: overrides.completed_at ?? null,
    grace_expires_at: overrides.grace_expires_at ?? null,
    extension_minutes: overrides.extension_minutes ?? 0,
    extension_reason: overrides.extension_reason ?? null,
    extended_by_name: overrides.extended_by_name ?? null,
    status_reason: overrides.status_reason ?? null,
    registration_source: overrides.registration_source ?? 'Patient',
    tracking_token_hash: overrides.tracking_token_hash ?? '0'.repeat(64),
  };
}

test('ALLOWED_TRANSITIONS enforces valid and blocks invalid transitions', () => {
  assert.equal(canTransition('Waiting', 'Called'), true);
  assert.equal(canTransition('Waiting', 'Completed'), false);
  assert.equal(canTransition('Called', 'In Consultation'), true);
  assert.equal(canTransition('Called', 'No Show'), true);
  assert.equal(canTransition('In Consultation', 'Completed'), true);
  assert.equal(canTransition('In Consultation', 'Waiting'), false);
  assert.equal(canTransition('Completed', 'Called'), false);
  assert.deepEqual(ALLOWED_TRANSITIONS.Completed, []);

  const invalid = validateStatusTransition('Completed', 'Waiting');
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.match(invalid.message, /terminal state/i);
});

test('canExtendStatus only allows Called, Skipped, or No Show', () => {
  assert.equal(canExtendStatus('Called'), true);
  assert.equal(canExtendStatus('Skipped'), true);
  assert.equal(canExtendStatus('No Show'), true);
  assert.equal(canExtendStatus('Waiting'), false);
  assert.equal(canExtendStatus('In Consultation'), false);
  assert.equal(canExtendStatus('Completed'), false);
  assert.equal(canExtendStatus('Cancelled'), false);
});

test('sortWaitingTokens puts Emergency priority ahead of FIFO Standard tokens', () => {
  const ordered = sortWaitingTokens([
    makeToken({ token_number: 'A-010', issued_at: '2026-01-01T09:05:00.000Z', priority: 'Standard' }),
    makeToken({ token_number: 'A-012', issued_at: '2026-01-01T09:10:00.000Z', priority: 'Emergency' }),
    makeToken({ token_number: 'A-009', issued_at: '2026-01-01T09:01:00.000Z', priority: 'Standard' }),
  ]);
  assert.deepEqual(
    ordered.map((t) => t.token_number),
    ['A-012', 'A-009', 'A-010'],
  );
});

test('evaluateGraceExpiryAndProgression marks expired Called tokens No Show and safely auto-advances once', () => {
  const nowMs = Date.parse('2026-01-01T10:00:00.000Z');
  const tokens: StoredToken[] = [
    makeToken({
      id: 't1',
      token_number: 'A-015',
      queue_status: 'Called',
      grace_expires_at: '2026-01-01T09:59:00.000Z',
    }),
    makeToken({
      id: 't2',
      token_number: 'A-016',
      queue_status: 'Waiting',
      issued_at: '2026-01-01T09:05:00.000Z',
    }),
    makeToken({
      id: 't3',
      token_number: 'A-017',
      queue_status: 'Waiting',
      issued_at: '2026-01-01T09:08:00.000Z',
    }),
  ];

  const first = evaluateGraceExpiryAndProgression({
    tokens,
    gracePeriodSeconds: 300,
    autoNoShowEnabled: true,
    autoAdvanceEnabled: true,
    nowMs,
  });

  assert.equal(first.expiredTokens.length, 1);
  assert.equal(first.expiredTokens[0].token.token_number, 'A-015');
  assert.equal(first.expiredTokens[0].previousStatus, 'Called');
  assert.equal(tokens[0].queue_status, 'No Show');

  assert.equal(first.autoCalledTokens.length, 1);
  assert.equal(first.autoCalledTokens[0].token.token_number, 'A-016');
  assert.equal(tokens[1].queue_status, 'Called');
  assert.equal(tokens[2].queue_status, 'Waiting');

  // Calling sweep again at the same timestamp must NOT duplicate-call A-017
  const second = evaluateGraceExpiryAndProgression({
    tokens,
    gracePeriodSeconds: 300,
    autoNoShowEnabled: true,
    autoAdvanceEnabled: true,
    nowMs,
  });
  assert.equal(second.expiredTokens.length, 0);
  assert.equal(second.autoCalledTokens.length, 0);
  assert.equal(tokens[2].queue_status, 'Waiting');
});

test('AsyncMutex serializes concurrent queue updates without lost increments', async () => {
  const mutex = new AsyncMutex();
  let counter = 0;
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, idx) =>
      mutex.run(async () => {
        const current = counter;
        await new Promise((r) => setTimeout(r, (12 - idx) % 4));
        counter = current + 1;
        return counter;
      }),
    ),
  );
  assert.equal(counter, 12);
  assert.deepEqual(new Set(results).size, 12);
});
