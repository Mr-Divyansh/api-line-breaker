import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalDemoEngine, DemoDbError } from '../src/lib/localDemoDb';

test('Patient -> Doctor -> Patient messaging round-trip persists across session switches and resets cleanly only on explicit reset', () => {
  const engine = new LocalDemoEngine();

  // 1. Patient login (Sunita Joshi, Token A-015, assigned to Dr. Arjun Mehta)
  const sunitaAcc = engine.getAccountByEmail('patient.sunita@hospital.demo');
  assert.ok(sunitaAcc);
  const sunita = engine.toAuthUser(sunitaAcc);

  const portalBefore = engine.getPatientPortalData(sunita);
  const tokenA015 = portalBefore.tokens.find((t) => t.token_number === 'A-015');
  assert.ok(tokenA015, 'Sunita should see her own token A-015');

  // 2. Patient sends a message to assigned Doctor
  const sentMsg = engine.sendPatientPortalMessage(
    sunita,
    tokenA015.id,
    'Namaste Dr. Mehta, I have arrived outside Room 102.',
  );
  assert.equal(sentMsg.sender_role, 'Patient');

  // 3. Simulate logout (only session ends — snapshot remains untouched) & Doctor login
  const docAcc = engine.getAccountByEmail('dr.mehta@hospital.demo');
  assert.ok(docAcc);
  const drMehta = engine.toAuthUser(docAcc);

  // 4. Doctor sees unread count and the exact message sent by Sunita
  const docQueue = engine.getStaffQueues(drMehta);
  const a015ForDoc = docQueue.called.find((t) => t.token_number === 'A-015');
  assert.ok(a015ForDoc, 'Dr. Mehta should see A-015 in Called list');
  assert.ok((a015ForDoc.unread_for_doctor_count ?? 0) >= 1, 'Unread badge should flag new patient message');

  const threadForDoc = engine.getTokenMessagesForStaff(drMehta, tokenA015.id);
  assert.ok(
    threadForDoc.some((m) => m.body === 'Namaste Dr. Mehta, I have arrived outside Room 102.'),
    'Doctor must receive the exact message sent by the patient',
  );

  // 5. Doctor replies
  const reply = engine.postTokenMessageForStaff(
    drMehta,
    tokenA015.id,
    'Please come inside Room 102 now, Sunita.',
  );
  assert.equal(reply.sender_role, 'Doctor');

  // 6. Simulate page refresh / browser restart by reconstructing engine from persisted snapshot
  const persistedSnapshot = structuredClone(engine.getSnapshot());
  const restartedEngine = new LocalDemoEngine(persistedSnapshot);

  // 7. Patient logs back in and sees the Doctor's reply
  const portalAfter = restartedEngine.getPatientPortalData(sunita);
  const msgsAfter = portalAfter.messages_by_token[tokenA015.id];
  assert.ok(
    msgsAfter.some((m) => m.body === 'Please come inside Room 102 now, Sunita.'),
    'Patient must see doctor reply after logout/login and restart',
  );
  assert.ok(
    portalAfter.notifications.some((n) => n.body.includes('Please come inside Room 102 now')),
    'Patient notification feed must include doctor reply',
  );

  // 8. Explicit DEMO DATA RESET restores fresh default seed
  restartedEngine.reset();
  const portalReset = restartedEngine.getPatientPortalData(sunita);
  const msgsAfterReset = portalReset.messages_by_token[tokenA015.id];
  assert.equal(
    msgsAfterReset.some((m) => m.body.includes('Namaste Dr. Mehta')),
    false,
    'Explicit reset must clear test messages and re-seed defaults',
  );
});

test('Account-level visibility strictly isolates Patients, Doctors, Reception, and Admin', () => {
  const engine = new LocalDemoEngine();
  const sunita = engine.toAuthUser(engine.getAccountByEmail('patient.sunita@hospital.demo')!);
  const deepak = engine.toAuthUser(engine.getAccountByEmail('patient.deepak@hospital.demo')!);
  const drMehta = engine.toAuthUser(engine.getAccountByEmail('dr.mehta@hospital.demo')!);
  const drKulkarni = engine.toAuthUser(engine.getAccountByEmail('dr.kulkarni@hospital.demo')!);
  const reception = engine.toAuthUser(engine.getAccountByEmail('reception@hospital.demo')!);
  const admin = engine.toAuthUser(engine.getAccountByEmail('admin@hospital.demo')!);

  // Sunita cannot see Deepak's token or message it
  const deepakPortal = engine.getPatientPortalData(deepak);
  const deepakToken = deepakPortal.tokens[0];
  assert.ok(deepakToken);
  assert.equal(
    engine.getPatientPortalData(sunita).tokens.some((t) => t.id === deepakToken.id),
    false,
  );
  assert.throws(
    () => engine.sendPatientPortalMessage(sunita, deepakToken.id, 'Unauthorized'),
    (err: unknown) => err instanceof DemoDbError && err.status === 403,
  );

  // Dr. Mehta (General Medicine) cannot access Orthopaedics messages or admin overview
  const orthoQueue = engine.getStaffQueues(drKulkarni);
  const orthoToken = orthoQueue.waiting[0];
  assert.ok(orthoToken);
  assert.throws(
    () => engine.getTokenMessagesForStaff(drMehta, orthoToken.id),
    (err: unknown) => err instanceof DemoDbError && err.status === 403,
  );
  assert.throws(
    () => engine.getAdminOverview(drMehta),
    (err: unknown) => err instanceof DemoDbError && err.status === 403,
  );

  // Patient cannot access staff queues or admin overview
  assert.throws(
    () => engine.getStaffQueues(sunita),
    (err: unknown) => err instanceof DemoDbError && err.status === 403,
  );

  // Receptionist sees hospital-wide tokens across departments, but cannot open admin overview
  const recQueue = engine.getStaffQueues(reception);
  assert.ok(recQueue.waiting.some((t) => t.department_id === 'dept-gm'));
  assert.ok(recQueue.waiting.some((t) => t.department_id === 'dept-or'));
  assert.throws(
    () => engine.getAdminOverview(reception),
    (err: unknown) => err instanceof DemoDbError && err.status === 403,
  );

  // Admin has full overview access
  const overview = engine.getAdminOverview(admin);
  assert.ok(overview.total_tokens >= 20);
  assert.equal(overview.storage.persistent, true);
});

test('Doctor queue workflow: Complete -> Start next moves patient cleanly into In Consultation, plus all actions', () => {
  const engine = new LocalDemoEngine();
  const drMehta = engine.toAuthUser(engine.getAccountByEmail('dr.mehta@hospital.demo')!);

  // Initially A-014 is In Consultation, A-015 is Called, A-016 is Waiting
  let q = engine.getStaffQueues(drMehta);
  const a014 = q.in_consultation.find((t) => t.token_number === 'A-014');
  const a015 = q.called.find((t) => t.token_number === 'A-015');
  const a016 = q.waiting.find((t) => t.token_number === 'A-016');
  assert.ok(a014 && a015 && a016);

  // Starting A-015 while A-014 is still active must fail with 409
  assert.throws(
    () => engine.updateTokenStatus(drMehta, a015.id, { queue_status: 'In Consultation' }),
    (err: unknown) => err instanceof DemoDbError && err.code === 'ACTIVE_CONSULTATION_EXISTS',
  );

  // Complete A-014 -> Start A-015 -> A-015 MUST appear in In Consultation
  engine.updateTokenStatus(drMehta, a014.id, { queue_status: 'Completed', note: 'Done' });
  engine.updateTokenStatus(drMehta, a015.id, { queue_status: 'In Consultation', note: 'Arrived' });

  q = engine.getStaffQueues(drMehta);
  assert.equal(q.in_consultation.length, 1);
  assert.equal(q.in_consultation[0].token_number, 'A-015');
  assert.ok(q.in_consultation[0].consultation_started_at);

  // Complete A-015, call next (A-016), extend wait, skip, requeue, toggle Emergency, cancel
  engine.updateTokenStatus(drMehta, a015.id, { queue_status: 'Completed' });
  const called = engine.callNext(drMehta, 'dept-gm');
  assert.equal(called.token_number, 'A-016');

  const extended = engine.extendToken(drMehta, called.id, 5, 'On the way');
  assert.equal(extended.extension_minutes, 5);

  const skipped = engine.updateTokenStatus(drMehta, called.id, { queue_status: 'Skipped' });
  assert.equal(skipped.queue_status, 'Skipped');

  const requeued = engine.requeueToken(drMehta, called.id, 'Patient returned');
  assert.equal(requeued.queue_status, 'Waiting');

  const emergency = engine.updateTokenStatus(drMehta, called.id, {
    priority: 'Emergency',
    priority_note: 'Chest discomfort',
  });
  assert.equal(emergency.priority, 'Emergency');

  const cancelled = engine.updateTokenStatus(drMehta, called.id, {
    queue_status: 'Cancelled',
    note: 'Patient left early',
  });
  assert.equal(cancelled.queue_status, 'Cancelled');
});

test('lookupPublicStatus prefers newest active token over historical closed collision', () => {
  const engine = new LocalDemoEngine();
  const snap = engine.getSnapshot();
  const base = snap.tokens[0];
  // Inject a newer active duplicate token with the same token_number as an older Skipped token
  const olderSkipped = snap.tokens.find((t) => t.queue_status === 'Skipped') ?? base;
  const newerActive = {
    ...olderSkipped,
    id: 'tok-collision-new',
    queue_status: 'Waiting' as const,
    issued_at: new Date(Date.now() + 60_000).toISOString(),
  };
  snap.tokens.unshift(newerActive);

  const res = engine.lookupPublicStatus(olderSkipped.token_number);
  assert.equal(res.token.id, 'tok-collision-new');
  assert.equal(res.token.queue_status, 'Waiting');
});

test('getDisplayBoard never exposes patient personal information or tracking credentials', () => {
  const engine = new LocalDemoEngine();
  const snap = engine.getSnapshot();
  const serialized = JSON.stringify(engine.getDisplayBoard());

  for (const pat of snap.patients) {
    assert.equal(serialized.includes(pat.full_name), false, `Display leaked name: ${pat.full_name}`);
    assert.equal(serialized.includes(pat.phone), false, `Display leaked phone: ${pat.phone}`);
  }
  for (const tok of snap.tokens) {
    assert.equal(serialized.includes(tok.tracking_token), false, 'Display leaked tracking credential');
  }
});

test('demo patient list maps cleanly without exposing phone numbers or tracking credentials', () => {
  const engine = new LocalDemoEngine();
  const snap = engine.getSnapshot();
  const patients = engine.listDemoAccountsByRole('Patient');
  assert.ok(patients.length >= 1);
  const serialized = JSON.stringify(
    patients.map((acc) => {
      const tok = snap.tokens
        .filter((t) => t.patient_id === acc.patient_id)
        .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime())[0];
      return {
        id: acc.id,
        name: acc.name,
        email: acc.email,
        token_number: tok?.token_number ?? null,
        queue_status: tok?.queue_status ?? null,
      };
    }),
  );
  for (const tok of snap.tokens) {
    assert.equal(serialized.includes(tok.tracking_token), false);
  }
  for (const pat of snap.patients) {
    assert.equal(serialized.includes(pat.phone), false);
  }
});

