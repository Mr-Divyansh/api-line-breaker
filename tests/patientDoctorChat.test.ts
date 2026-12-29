import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  pgLoadQueueEvents,
  pgLoadQueueMessages,
  pgPersistPatient,
  pgPersistQueueMessage,
  pgPersistQueueTokenInsert,
  pgPersistStaffUser,
  type QueryablePool,
} from '../server/pgRepository.ts';
import {
  getSupabaseAuthPublicConfig,
  verifySupabaseAccessToken,
} from '../server/supabaseAuth.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeMockPool(
  handler: (text: string, values?: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number },
) {
  const calls: Array<{ text: string; values?: unknown[] }> = [];
  const pool: QueryablePool = {
    query: async (text: string, values?: unknown[]) => {
      calls.push({ text, values });
      return handler(text, values);
    },
    connect: async () => {
      throw new Error('Not needed in query-level mock');
    },
  };
  return { pool, calls };
}

test('Migration 006 adds patient user linking, initial ticket message, sender_id, and idempotent client_message_id', () => {
  const sql = readProjectFile('supabase/migrations/006_patient_doctor_live_chat.sql');

  assert.match(sql, /alter table if exists patients/i);
  assert.match(sql, /add column if not exists user_id text/i);
  assert.match(sql, /add column if not exists email text/i);
  assert.match(sql, /idx_patients_user_id_unique/i);
  assert.match(sql, /idx_patients_email_lower_unique/i);

  assert.match(sql, /alter table if exists queue_tokens/i);
  assert.match(sql, /add column if not exists patient_user_id text/i);
  assert.match(sql, /add column if not exists initial_message text/i);
  assert.match(sql, /idx_tokens_doctor_status_issued/i);
  assert.match(sql, /idx_tokens_patient_user_issued/i);

  assert.match(sql, /alter table if exists queue_messages/i);
  assert.match(sql, /add column if not exists sender_id text/i);
  assert.match(sql, /add column if not exists client_message_id text/i);
  assert.match(sql, /create unique index if not exists idx_queue_messages_client_dedupe/i);
  assert.match(sql, /on queue_messages\(token_id, client_message_id\)/i);
});

test('Migration 006 tightens RLS on patients, queue_tokens, and queue_messages for strict doctor & patient isolation', () => {
  const sql = readProjectFile('supabase/migrations/006_patient_doctor_live_chat.sql');

  assert.match(sql, /create policy "Patients read own record" on patients/i);
  assert.match(sql, /create policy "Staff and patient scoped queue tokens" on queue_tokens/i);
  assert.match(sql, /create policy "Scoped read queue messages" on queue_messages/i);
  assert.match(sql, /create policy "Scoped insert queue messages" on queue_messages/i);
  assert.match(sql, /queue_tokens\.doctor_id is null/i);
  assert.match(sql, /d\.staff_profile_id = sp\.id/i);
  assert.doesNotMatch(sql, /drop table/i);
  assert.doesNotMatch(sql, /truncate\s+/i);
});

test('PostgreSQL repository persists queue messages with sender_id and client_message_id and deduplicates conflicts', async () => {
  const tokenId = '55555555-5555-4555-8555-555555555555';
  const msgId = '66666666-6666-4666-8666-666666666666';
  const seen = new Map<string, string>();
  const { pool, calls } = makeMockPool((text, values) => {
    if (/INSERT INTO queue_messages/i.test(text)) {
      const key = `${String(values?.[0])}:${String(values?.[2])}`;
      if (seen.has(key)) return { rows: [], rowCount: 0 };
      const id = String(values?.[9]);
      seen.set(key, id);
      return { rows: [{ id }], rowCount: 1 };
    }
    if (/SELECT id FROM queue_messages/i.test(text)) {
      const key = `${String(values?.[0])}:${String(values?.[1])}`;
      return { rows: [{ id: seen.get(key) }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });

  const first = await pgPersistQueueMessage(
    {
      id: msgId,
      tokenId,
      senderId: 'user-pat-1',
      clientMessageId: 'cid-hello-1',
      senderRole: 'Patient',
      senderName: 'Asha (A-001)',
      body: 'Hello Doctor, I need help.',
    },
    pool,
  );
  assert.equal(first.ok, true);
  assert.deepEqual(first.data, { id: msgId, deduplicated: false });
  assert.match(calls[0].text, /ON CONFLICT \(token_id, client_message_id\)/i);

  const dup = await pgPersistQueueMessage(
    {
      id: '77777777-7777-4777-8777-777777777777',
      tokenId,
      senderId: 'user-pat-1',
      clientMessageId: 'cid-hello-1',
      senderRole: 'Patient',
      senderName: 'Asha (A-001)',
      body: 'Hello Doctor, I need help.',
    },
    pool,
  );
  assert.equal(dup.ok, true);
  assert.deepEqual(dup.data, { id: msgId, deduplicated: true });
});

test('pgPersistQueueMessage rejects non-UUID token IDs cleanly', async () => {
  const { pool, calls } = makeMockPool(() => ({ rows: [], rowCount: 0 }));
  const res = await pgPersistQueueMessage(
    {
      tokenId: 'tok-demo-1',
      senderRole: 'Patient',
      senderName: 'Demo',
      body: 'Hi',
    },
    pool,
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, 'INVALID_UUID');
  assert.equal(calls.length, 0);
});

test('pgLoadQueueMessages and pgLoadQueueEvents hydrate chronological records for restart safety', async () => {
  const tokenId = '55555555-5555-4555-8555-555555555555';
  const msgId = '66666666-6666-4666-8666-666666666666';
  const { pool } = makeMockPool((text) => {
    if (/FROM queue_messages/i.test(text)) {
      return {
        rows: [
          {
            id: msgId,
            token_id: tokenId,
            sender_id: 'usr-pat-1',
            client_message_id: 'cid-1',
            sender_role: 'Patient',
            sender_name: 'Asha',
            body: 'Hello Doctor, I need help.',
            simulated: false,
            read_by_doctor: true,
            read_by_patient: true,
            read_at: '2026-12-29T12:01:00.000Z',
            created_at: '2026-12-29T12:00:00.000Z',
          },
        ],
        rowCount: 1,
      };
    }
    if (/FROM queue_events/i.test(text)) {
      return {
        rows: [
          {
            id: 'evt-1',
            token_id: tokenId,
            previous_status: null,
            new_status: 'Waiting',
            changed_by_label: 'Asha',
            note: 'Token issued',
            created_at: '2026-12-29T12:00:00.000Z',
          },
        ],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  });

  const msgs = await pgLoadQueueMessages(500, pool);
  assert.equal(msgs.ok, true);
  assert.equal(msgs.data?.[0]?.client_message_id, 'cid-1');
  assert.equal(msgs.data?.[0]?.sender_id, 'usr-pat-1');

  const evts = await pgLoadQueueEvents(500, pool);
  assert.equal(evts.ok, true);
  assert.equal(evts.data?.[0]?.new_status, 'Waiting');
});

test('pgPersistPatient, pgPersistQueueTokenInsert, and pgPersistStaffUser persist chat-linking fields and doctor rows', async () => {
  const hospitalId = '11111111-1111-4111-8111-111111111111';
  const deptId = '22222222-2222-4222-8222-222222222222';
  const doctorId = '33333333-3333-4333-8333-333333333333';
  const patientId = '44444444-4444-4444-8444-444444444444';
  const tokenId = '55555555-5555-4555-8555-555555555555';
  const { pool, calls } = makeMockPool(() => ({ rows: [], rowCount: 1 }));

  const patOk = await pgPersistPatient(
    {
      id: patientId,
      patient_reference: 'PT-9001',
      user_id: 'supa-user-1',
      email: 'PATIENT@Example.com',
      full_name: 'Synthetic Patient',
      age: 29,
      phone: '+1 555 010 0100',
      created_at: '2026-12-29T12:00:00.000Z',
    },
    pool,
  );
  assert.equal(patOk, true);
  assert.match(calls[0].text, /user_id, email/i);
  assert.equal(calls[0].values?.includes('patient@example.com'), true);
  assert.equal(calls[0].values?.includes('supa-user-1'), true);

  const tokOk = await pgPersistQueueTokenInsert(
    {
      id: tokenId,
      hospital_id: hospitalId,
      department_id: deptId,
      doctor_id: doctorId,
      patient_id: patientId,
      patient_user_id: 'supa-user-1',
      initial_message: 'Hello Doctor, I need help.',
      token_number: 'GM-001',
      tracking_token_hash: 'a'.repeat(64),
      queue_status: 'Waiting',
      priority: 'Standard',
      issued_at: '2026-12-29T12:00:00.000Z',
      called_at: null,
      grace_expires_at: null,
      extension_minutes: 0,
      extension_reason: null,
      extended_by_name: null,
      consultation_started_at: null,
      completed_at: null,
      registration_source: 'Self-Service',
    },
    pool,
  );
  assert.equal(tokOk, true);
  assert.match(calls[1].text, /patient_user_id,\s*initial_message/i);
  assert.equal(calls[1].values?.includes('Hello Doctor, I need help.'), true);

  const staffOk = await pgPersistStaffUser(
    {
      id: doctorId,
      name: 'Dr. Test',
      email: 'dr.test@example.com',
      password_salt: 'salt',
      password_hash: 'hash',
      role: 'Doctor',
      designation: 'Consultant',
      department_id: deptId,
      is_active: true,
      created_at: '2026-12-29T12:00:00.000Z',
    },
    hospitalId,
    pool,
  );
  assert.equal(staffOk, true);
  assert.equal(calls.some((c) => /INSERT INTO doctors/i.test(c.text)), true);
});

test('getSupabaseAuthPublicConfig never exposes SUPABASE_SERVICE_ROLE_KEY', () => {
  const cfg = getSupabaseAuthPublicConfig({
    SUPABASE_URL: 'https://demo.supabase.co/',
    SUPABASE_ANON_KEY: 'anon-public-key',
    SUPABASE_SERVICE_ROLE_KEY: 'SUPER_SECRET_NEVER_EXPOSE',
  });
  assert.deepEqual(cfg, {
    configured: true,
    url: 'https://demo.supabase.co',
    anon_key: 'anon-public-key',
  });
  assert.equal(JSON.stringify(cfg).includes('SUPER_SECRET_NEVER_EXPOSE'), false);
});

test('verifySupabaseAccessToken fails closed when unconfigured or rejected', async () => {
  const unconfigured = await verifySupabaseAccessToken('x'.repeat(40), {});
  assert.equal(unconfigured.ok, false);
  if (!unconfigured.ok) assert.equal(unconfigured.code, 'SUPABASE_NOT_CONFIGURED');

  const rejected = await verifySupabaseAccessToken(
    'bad-token-' + 'x'.repeat(30),
    { SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_ANON_KEY: 'anon' },
    (async () => new Response('Unauthorized', { status: 401 })) as typeof fetch,
  );
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.code, 'INVALID_ACCESS_TOKEN');
});

test('verifySupabaseAccessToken parses verified Supabase user profile strictly from server response', async () => {
  const okRes = await verifySupabaseAccessToken(
    'valid-jwt-' + 'x'.repeat(30),
    { SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_ANON_KEY: 'anon' },
    (async () =>
      new Response(
        JSON.stringify({
          id: 'auth-uid-123',
          email: 'Alice.Patient@Gmail.com',
          email_confirmed_at: '2026-12-29T10:00:00Z',
          app_metadata: { provider: 'google' },
          user_metadata: { full_name: 'Alice Patient' },
        }),
        { status: 200 },
      )) as typeof fetch,
  );
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.deepEqual(okRes.user, {
      id: 'auth-uid-123',
      email: 'alice.patient@gmail.com',
      name: 'Alice Patient',
      email_verified: true,
      provider: 'google',
    });
  }
});

test('Server implements patient portal/auth routes and strict doctor-assignment checks', () => {
  const serverSrc = readProjectFile('server.ts');

  assert.equal(serverSrc.includes('/api/v1/patient/register'), true);
  assert.equal(serverSrc.includes('/api/v1/patient/login'), true);
  assert.equal(serverSrc.includes('/api/v1/patient/portal'), true);
  assert.equal(serverSrc.includes('/api/v1/patient/tokens/:id/messages'), true);
  assert.equal(serverSrc.includes('/api/v1/patient/tokens/:id/read'), true);
  assert.equal(serverSrc.includes('/api/v1/auth/supabase/exchange'), true);
  assert.equal(serverSrc.includes('function canDoctorAccessToken'), true);
  assert.equal(serverSrc.includes('function isPatientOwnerOfToken'), true);
  assert.equal(serverSrc.includes('DOCTOR_FORBIDDEN'), true);
  assert.equal(serverSrc.includes('pgLoadQueueMessages()'), true);
  assert.equal(serverSrc.includes('pgLoadQueueEvents()'), true);
});

test('Realtime server and client broadcast message:sent and message:read and prefix EventSource with getApiBaseUrl', () => {
  const rtServerSrc = readProjectFile('server/realtime.ts');
  const rtClientSrc = readProjectFile('src/lib/realtime.ts');

  assert.equal(rtServerSrc.includes("'message:sent'"), true);
  assert.equal(rtServerSrc.includes("'message:read'"), true);
  assert.equal(rtClientSrc.includes("'message:sent'"), true);
  assert.equal(rtClientSrc.includes("'message:read'"), true);
  assert.equal(rtClientSrc.includes('getApiBaseUrl()'), true);
});

test('Environment template keeps frontend Supabase placeholders free of secrets', () => {
  const envExample = readProjectFile('.env.example');

  assert.equal(envExample.includes('VITE_SUPABASE_URL='), true);
  assert.equal(envExample.includes('VITE_SUPABASE_ANON_KEY='), true);
  assert.equal(envExample.includes('VITE_SUPABASE_SERVICE_ROLE_KEY'), false);
});
