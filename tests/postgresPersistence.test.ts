import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { initDatabase } from '../server/db.ts';
import {
  pgCreateSession,
  pgDeleteSession,
  pgGetAdminOverviewCounts,
  pgGetSession,
  pgIssueTokenTransactional,
  pgLoadQueueSettings,
  pgLookupPublicTokenStatus,
  pgLookupTokenByTrackingHash,
  pgPersistQueueSettings,
  type QueryablePool,
} from '../server/pgRepository.ts';

test('initDatabase fails closed in production when DATABASE_URL is missing', async () => {
  const res = await initDatabase({ nodeEnv: 'production', connectionString: '' });
  assert.equal(res.mode, 'unavailable');
  assert.equal(res.connected, false);
  assert.equal(res.persistent, false);
  assert.match(res.message, /required in production/i);
});

test('initDatabase fails closed in production on connection error without leaking credentials', async () => {
  const res = await initDatabase({
    nodeEnv: 'production',
    connectionString: 'postgresql://secretuser:supersecret@db.example:5432/hospital',
    poolFactory: () => ({
      query: async () => {
        throw new Error('Failed connecting to postgresql://secretuser:supersecret@db.example:5432/hospital');
      },
      connect: async () => {
        throw new Error('unused');
      },
    }),
  });
  assert.equal(res.mode, 'unavailable');
  assert.equal(res.connected, false);
  assert.equal(res.persistent, false);
  assert.doesNotMatch(res.message, /supersecret/);
  assert.match(res.message, /\[redacted\]/);
});

test('initDatabase marks postgres mode connected when SELECT 1 succeeds', async () => {
  const res = await initDatabase({
    nodeEnv: 'production',
    connectionString: 'postgresql://app:pass@db.supabase.co:5432/postgres',
    poolFactory: () => ({
      query: async () => ({ rows: [{ '?column?': 1 }] }),
      connect: async () => {
        throw new Error('unused');
      },
    }),
  });
  assert.equal(res.mode, 'postgres');
  assert.equal(res.connected, true);
  assert.equal(res.persistent, true);
  assert.equal(res.provider, 'Supabase PostgreSQL');
});

test('staff_sessions stores only SHA-256 hash and deletes expired sessions', async () => {
  const queries: Array<{ text: string; values?: unknown[] }> = [];
  const rawToken = 'raw-secret-session-token-123456';
  const expectedHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');

  const mockPool: QueryablePool = {
    query: async (text, values) => {
      queries.push({ text, values });
      if (text.includes('SELECT user_id, expires_at')) {
        return {
          rows: [{ user_id: 'usr-admin-1', expires_at: new Date(Date.now() + 60_000).toISOString() }],
        };
      }
      return { rows: [], rowCount: 1 };
    },
    connect: async () => {
      throw new Error('unused');
    },
  };

  const created = await pgCreateSession(rawToken, 'usr-admin-1', Date.now() + 60_000, mockPool);
  assert.equal(created.ok, true);
  assert.equal(queries[0].values?.[0], expectedHash);
  assert.notEqual(queries[0].values?.[0], rawToken);

  const fetched = await pgGetSession(rawToken, mockPool);
  assert.equal(fetched.ok, true);
  assert.equal(fetched.data?.user_id, 'usr-admin-1');

  const deleted = await pgDeleteSession(rawToken, mockPool);
  assert.equal(deleted.ok, true);
  assert.equal(queries[2].values?.[0], expectedHash);
});

test('pgIssueTokenTransactional commits atomically with duplicate check, counter lock, and event insert', async () => {
  const log: string[] = [];
  let released = false;
  const mockClient = {
    query: async (text: string) => {
      const normalized = text.replace(/\s+/g, ' ').trim();
      log.push(normalized);
      if (normalized.startsWith('SELECT token_number')) return { rows: [] };
      if (normalized.startsWith('SELECT code FROM departments')) return { rows: [{ code: 'A' }] };
      if (normalized.startsWith('INSERT INTO queue_counters')) return { rows: [{ last_number: 18 }] };
      if (normalized.startsWith('INSERT INTO queue_tokens')) {
        return {
          rows: [
            {
              id: '00000000-0000-0000-0000-000000000101',
              token_number: 'A-018',
              queue_status: 'Waiting',
              issued_at: '2026-12-28T12:00:00.000Z',
            },
          ],
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => {
      released = true;
    },
  } as unknown as PoolClient;

  const mockPool: QueryablePool = {
    query: async () => ({ rows: [] }),
    connect: async () => mockClient,
  };

  const result = await pgIssueTokenTransactional(
    {
      hospitalId: '00000000-0000-0000-0000-000000000001',
      departmentId: '00000000-0000-0000-0000-000000000002',
      patientId: '00000000-0000-0000-0000-000000000003',
      doctorId: null,
      trackingTokenHash: 'a'.repeat(64),
    },
    mockPool,
  );

  assert.equal(result.ok, true);
  assert.equal(result.data?.token_number, 'A-018');
  assert.equal(log[0], 'BEGIN');
  assert.equal(log[log.length - 1], 'COMMIT');
  assert.ok(log.some((q) => q.startsWith('INSERT INTO queue_counters')));
  assert.ok(log.some((q) => q.startsWith('INSERT INTO queue_events')));
  assert.equal(released, true);
});

test('pgIssueTokenTransactional rolls back when duplicate active token exists', async () => {
  const log: string[] = [];
  const mockClient = {
    query: async (text: string) => {
      const normalized = text.replace(/\s+/g, ' ').trim();
      log.push(normalized);
      if (normalized.startsWith('SELECT token_number')) {
        return { rows: [{ token_number: 'A-015' }] };
      }
      return { rows: [] };
    },
    release: () => undefined,
  } as unknown as PoolClient;

  const mockPool: QueryablePool = {
    query: async () => ({ rows: [] }),
    connect: async () => mockClient,
  };

  const result = await pgIssueTokenTransactional(
    {
      hospitalId: '00000000-0000-0000-0000-000000000001',
      departmentId: '00000000-0000-0000-0000-000000000002',
      patientId: '00000000-0000-0000-0000-000000000003',
      doctorId: null,
      trackingTokenHash: 'b'.repeat(64),
    },
    mockPool,
  );

  assert.equal(result.ok, false);
  assert.equal(result.code, 'DUPLICATE_ACTIVE_TOKEN');
  assert.ok(log.includes('ROLLBACK'));
  assert.ok(!log.includes('COMMIT'));
});

test('public and private tracking SQL reads never select patient PII', async () => {
  const executed: string[] = [];
  const mockPool: QueryablePool = {
    query: async (text) => {
      executed.push(text);
      return { rows: [] };
    },
    connect: async () => {
      throw new Error('unused');
    },
  };

  await pgLookupTokenByTrackingHash('c'.repeat(64), mockPool);
  await pgLookupPublicTokenStatus('A-015', mockPool);

  for (const sql of executed) {
    assert.doesNotMatch(sql, /\bfull_name\b|\bphone\b|\bage\b|\bvisit_reason\b|\bpriority_note\b/i);
  }
  assert.doesNotMatch(executed[1], /\bpatient_reference\b/i);
});

test('queue settings and admin overview handle database failures explicitly', async () => {
  const failingPool: QueryablePool = {
    query: async () => {
      throw new Error('DB connection dropped');
    },
    connect: async () => {
      throw new Error('DB connection dropped');
    },
  };

  const saved = await pgPersistQueueSettings(
    '00000000-0000-0000-0000-000000000001',
    {
      grace_period_seconds: 300,
      default_extension_minutes: 5,
      auto_no_show_enabled: true,
      auto_advance_enabled: true,
    },
    failingPool,
  );
  assert.equal(saved.ok, false);
  assert.equal(saved.code, 'DB_ERROR');

  const loaded = await pgLoadQueueSettings('00000000-0000-0000-0000-000000000001', failingPool);
  assert.equal(loaded.ok, false);

  const counts = await pgGetAdminOverviewCounts(failingPool);
  assert.equal(counts.ok, false);
});
