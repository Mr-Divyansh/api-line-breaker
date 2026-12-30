import { handleDemoApiRequest } from './demoApiBridge';
import {
  DemoDbError,
  getLocalDemoEngine,
  writeDemoSessionPointer,
} from './localDemoDb';
import type { AuthUser } from '../types';

const PATIENT_SLIPS_KEY = 'alb_patient_slips_v1';

export interface SavedPatientSlip {
  token_number: string;
  department_name: string;
  tracking_token: string;
  issued_at: string;
}

// Keep recent slip pointers in sessionStorage only for non-demo fallback;
// in Demo Mode all tokens and slips persist inside IndexedDB (api_line_breaker_demo_v1).
export function getSavedPatientSlips(): SavedPatientSlip[] {
  try {
    const raw = sessionStorage.getItem(PATIENT_SLIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePatientSlip(slip: SavedPatientSlip) {
  try {
    const prev = getSavedPatientSlips().filter((s) => s.tracking_token !== slip.tracking_token);
    sessionStorage.setItem(PATIENT_SLIPS_KEY, JSON.stringify([slip, ...prev].slice(0, 6)));
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export function clearSavedPatientSlips() {
  try {
    sessionStorage.removeItem(PATIENT_SLIPS_KEY);
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let cachedDemoMode: boolean | null = null;
let modeCheckPromise: Promise<boolean> | null = null;

const API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, '')
    : '';
const PUBLIC_DEMO_PORTALS_ENABLED = import.meta.env?.VITE_ENABLE_PUBLIC_DEMO_PORTALS === 'true';
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const existingSignal = options.signal;
  const onAbort = () => controller.abort();
  if (existingSignal) {
    if (existingSignal.aborted) controller.abort();
    else existingSignal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(408, 'REQUEST_TIMEOUT', 'The server took too long to respond. Please retry.');
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Please check your connection and try again.',
    );
  } finally {
    clearTimeout(timer);
    if (existingSignal) {
      existingSignal.removeEventListener('abort', onAbort);
    }
  }
}

export async function isLocalDemoModeActive(): Promise<boolean> {
  if (cachedDemoMode !== null) return cachedDemoMode;
  if (PUBLIC_DEMO_PORTALS_ENABLED) {
    cachedDemoMode = true;
    return true;
  }
  if (typeof window === 'undefined') return false;
  if (!modeCheckPromise) {
    modeCheckPromise = fetchWithTimeout(
      `${API_BASE_URL}/api/v1/public/demo-accounts`,
      {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      },
      6_000,
    )
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((payload) => {
        const active = Boolean(payload?.success && payload?.data?.demo_mode === true);
        cachedDemoMode = active;
        return active;
      })
      .catch(() => {
        // Fail closed: never activate local demo mode or bypass server auth when the API is unreachable.
        cachedDemoMode = false;
        return false;
      });
  }
  return modeCheckPromise;
}

export type RuntimeStorageKind = 'database' | 'browser-local' | 'demo-memory' | 'unknown';

export function resolveRuntimeStorageKind(params: {
  serverStorageMode?: string | null;
  localDemoBridgeActive?: boolean;
}): RuntimeStorageKind {
  if (params.serverStorageMode === 'postgres') return 'database';
  if (params.localDemoBridgeActive) return 'browser-local';
  if (params.serverStorageMode === 'demo-memory') return 'demo-memory';
  return 'unknown';
}

export function getStoragePersistenceLabel(kind: RuntimeStorageKind): string {
  switch (kind) {
    case 'database':
      return 'Saved to database';
    case 'browser-local':
      return 'Saved locally in this browser';
    case 'demo-memory':
      return 'Temporary demo session — data may be lost after restart';
    default:
      return 'Storage status unavailable';
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };

  const skipBridge =
    path.startsWith('/navigation/') ||
    path.startsWith('/push/') ||
    path === '/health';
  const demoMode = skipBridge ? false : await isLocalDemoModeActive();

  // In Demo Mode, sync staff login with the tab-scoped sessionStorage session pointer
  if (demoMode && path === '/auth/login' && (options.method || 'GET').toUpperCase() === 'POST') {
    const rawBody = typeof options.body === 'string' ? options.body : '{}';
    let parsedBody: { email?: string; password?: string } = {};
    try {
      parsedBody = JSON.parse(rawBody) as { email?: string; password?: string };
    } catch {
      parsedBody = {};
    }
    const email = String(parsedBody.email ?? '').trim().toLowerCase();

    const serverRes = await fetchWithTimeout(`${API_BASE_URL}/api/v1${path}`, {
      ...options,
      headers,
      credentials: 'include',
    }).catch(() => null);

    if (serverRes?.ok) {
      const payload = await serverRes.json().catch(() => null);
      if (payload?.success && payload?.data?.user) {
        const serverUser = payload.data.user as AuthUser;
        const engine = await getLocalDemoEngine();
        const localAcc = engine.getAccountByEmail(serverUser.email) ?? engine.getAccountById(serverUser.id);
        const finalUser = localAcc ? engine.toAuthUser(localAcc) : serverUser;
        writeDemoSessionPointer({
          accountId: finalUser.id,
          email: finalUser.email,
          role: finalUser.role,
          name: finalUser.name,
        });
        return { ...payload.data, user: finalUser } as T;
      }
    }

    // Fallback: allow signing into locally-created IndexedDB demo staff/doctor accounts
    const engine = await getLocalDemoEngine();
    const localAcc = engine.getAccountByEmail(email);
    if (localAcc && localAcc.role !== 'Patient' && String(parsedBody.password ?? '').length >= 6) {
      const user = engine.toAuthUser(localAcc);
      writeDemoSessionPointer({
        accountId: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
      });
      return { user, session_mode: 'local-indexeddb-demo' } as T;
    }

    const errPayload = serverRes ? await serverRes.json().catch(() => null) : null;
    throw new ApiError(
      serverRes?.status ?? 401,
      errPayload?.error?.code || 'INVALID_CREDENTIALS',
      errPayload?.error?.message || 'Incorrect email or password.',
    );
  }

  // Handle all Demo Mode portal reads/writes against the shared IndexedDB store
  if (demoMode) {
    try {
      const bridged = await handleDemoApiRequest(path, options);
      if (bridged.handled) {
        return bridged.data as T;
      }
    } catch (err) {
      if (err instanceof DemoDbError) {
        throw new ApiError(err.status, err.code, err.message);
      }
      throw new ApiError(500, 'DEMO_DB_ERROR', err instanceof Error ? err.message : 'Local database error.');
    }
  }

  const res = await fetchWithTimeout(`${API_BASE_URL}/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    const code = payload?.error?.code || 'REQUEST_FAILED';
    const message = payload?.error?.message || `Request failed (${res.status}).`;
    throw new ApiError(res.status, code, message);
  }
  return payload.data as T;
}
