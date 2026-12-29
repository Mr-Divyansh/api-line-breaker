import { Pool, type PoolClient } from 'pg';

export type StorageMode = 'postgres' | 'demo-memory' | 'unavailable';

export interface DatabaseStatus {
  mode: StorageMode;
  persistent: boolean;
  provider: string;
  connected: boolean;
  message: string;
}

export interface InitDatabaseOptions {
  connectionString?: string;
  nodeEnv?: string;
  sslEnv?: string;
  poolFactory?: (config: ConstructorParameters<typeof Pool>[0]) => Pick<Pool, 'query' | 'connect'> & { end?: () => Promise<void> };
}

type ActivePool = Pick<Pool, 'query' | 'connect'> & { end?: () => Promise<void> };

let pool: ActivePool | null = null;
let status: DatabaseStatus = {
  mode: process.env.NODE_ENV === 'production' ? 'unavailable' : 'demo-memory',
  persistent: false,
  provider: process.env.NODE_ENV === 'production' ? 'PostgreSQL (Not Initialized)' : 'Local In-Memory Store',
  connected: false,
  message:
    process.env.NODE_ENV === 'production'
      ? 'DATABASE_URL has not been initialized yet.'
      : 'DATABASE_URL is not configured. Running in clearly labelled DEMO MODE using in-memory sample data (data resets on server restart).',
};

export function getDatabaseStatus(): DatabaseStatus {
  return status;
}

export function getPgPool(): ActivePool | null {
  return pool;
}

export function isProductionDatabaseReady(nodeEnv = process.env.NODE_ENV): boolean {
  if (nodeEnv !== 'production') return true;
  return status.mode === 'postgres' && status.connected && pool !== null;
}

function sanitizeDbErrorMessage(raw: string): string {
  // Never leak credentials or full connection URIs in health/error messages
  return raw.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[redacted]').slice(0, 200);
}

export async function initDatabase(options: InitDatabaseOptions = {}): Promise<DatabaseStatus> {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const isProd = nodeEnv === 'production';
  const connectionString = (options.connectionString ?? process.env.DATABASE_URL)?.trim();
  const sslEnv = options.sslEnv ?? process.env.DATABASE_SSL;

  if (!connectionString) {
    pool = null;
    if (isProd) {
      status = {
        mode: 'unavailable',
        persistent: false,
        provider: 'PostgreSQL (Missing DATABASE_URL)',
        connected: false,
        message: 'DATABASE_URL is required in production. Refusing to fall back to temporary in-memory storage.',
      };
    } else {
      status = {
        mode: 'demo-memory',
        persistent: false,
        provider: 'Local In-Memory Store',
        connected: false,
        message:
          'DATABASE_URL is not configured. Running in clearly labelled DEMO MODE using in-memory sample data (data resets on server restart).',
      };
    }
    return status;
  }

  try {
    const createPool = options.poolFactory ?? ((cfg) => new Pool(cfg));
    const nextPool = createPool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl:
        sslEnv === 'false'
          ? false
          : sslEnv === 'true' || connectionString.includes('supabase')
            ? { rejectUnauthorized: false }
            : undefined,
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
    const msg = sanitizeDbErrorMessage(err instanceof Error ? err.message : 'Connection failed');
    if (isProd) {
      status = {
        mode: 'unavailable',
        persistent: false,
        provider: 'PostgreSQL (Connection Failed)',
        connected: false,
        message: `PostgreSQL connection failed in production (${msg}). Refusing to fall back to in-memory data.`,
      };
    } else {
      status = {
        mode: 'demo-memory',
        persistent: false,
        provider: 'Local In-Memory Store (Fallback)',
        connected: false,
        message: `PostgreSQL connection failed (${msg}). Falling back to local DEMO MODE sample data until DATABASE_URL is reachable.`,
      };
    }
  }

  return status;
}

export async function closeDatabase(): Promise<void> {
  if (!pool) return;
  const active = pool;
  pool = null;
  try {
    await active.end?.();
  } catch (err) {
    console.warn('[Database] Error closing PostgreSQL pool:', err instanceof Error ? err.message : String(err));
  }
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  poolOverride?: ActivePool | null,
): Promise<T> {
  const activePool = poolOverride ?? pool;
  if (!activePool) {
    throw new Error('PostgreSQL pool is not connected.');
  }
  const client = await activePool.connect();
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
