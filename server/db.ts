import { Pool, type PoolClient } from 'pg';

export type StorageMode = 'postgres' | 'demo-memory';

export interface DatabaseStatus {
  mode: StorageMode;
  persistent: boolean;
  provider: string;
  connected: boolean;
  message: string;
}

let pool: Pool | null = null;
let status: DatabaseStatus = {
  mode: 'demo-memory',
  persistent: false,
  provider: 'Local In-Memory Store',
  connected: false,
  message:
    'DATABASE_URL is not configured. Running in clearly labelled DEMO MODE using in-memory sample data (data resets on server restart).',
};

export function getDatabaseStatus(): DatabaseStatus {
  return status;
}

export function getPgPool(): Pool | null {
  return pool;
}

export async function initDatabase(): Promise<DatabaseStatus> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    pool = null;
    status = {
      mode: 'demo-memory',
      persistent: false,
      provider: 'Local In-Memory Store',
      connected: false,
      message:
        'DATABASE_URL is not configured. Running in clearly labelled DEMO MODE using in-memory sample data (data resets on server restart).',
    };
    return status;
  }

  try {
    const nextPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.DATABASE_SSL === 'false' ? false : connectionString.includes('supabase') ? { rejectUnauthorized: false } : undefined,
    });

    await nextPool.query('SELECT 1');
    pool = nextPool;
    const isSupabase = connectionString.includes('supabase');
    status = {
      mode: 'postgres',
      persistent: true,
      provider: isSupabase ? 'Supabase PostgreSQL' : 'PostgreSQL',
      connected: true,
      message: `Connected to ${isSupabase ? 'Supabase PostgreSQL' : 'PostgreSQL'} via DATABASE_URL.`,
    };
  } catch (err) {
    pool = null;
    const msg = err instanceof Error ? err.message : 'Connection failed';
    status = {
      mode: 'demo-memory',
      persistent: false,
      provider: 'Local In-Memory Store (Fallback)',
      connected: false,
      message: `PostgreSQL connection failed (${msg}). Falling back to local DEMO MODE sample data until DATABASE_URL is reachable.`,
    };
  }

  return status;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  if (!pool) {
    throw new Error('PostgreSQL pool is not connected.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Concurrency-safe parameterized SQL token issuance helper for PostgreSQL deployments.
 * Uses the `issue_next_token` function defined in supabase/migrations/001_initial_schema.sql.
 */
export async function issueTokenInPostgres(params: {
  hospitalId: string;
  departmentId: string;
  patientId: string;
  doctorId: string | null;
  trackingTokenHash: string;
}) {
  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT * FROM issue_next_token($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text)`,
      [
        params.hospitalId,
        params.departmentId,
        params.patientId,
        params.doctorId,
        params.trackingTokenHash,
      ],
    );
    return res.rows[0];
  });
}
