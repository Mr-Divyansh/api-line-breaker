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

export async function isLocalDemoModeActive(): Promise<boolean> {
  if (cachedDemoMode !== null) return cachedDemoMode;
  if (typeof window === 'undefined') return false;
  if (!modeCheckPromise) {
    modeCheckPromise = fetch('/api/v1/public/demo-accounts', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    })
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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };

  const skipBridge = path.startsWith('/public/demo-accounts') || path.startsWith('/navigation/');
  const demoMode = skipBridge ? false : await isLocalDemoModeActive();

  // In Demo Mode, sync staff login with the shared IndexedDB session pointer
  if (demoMode && path === '/auth/login' && (options.method || 'GET').toUpperCase() === 'POST') {
    const rawBody = typeof options.body === 'string' ? options.body : '{}';
    let parsedBody: { email?: string; password?: string } = {};
    try {
      parsedBody = JSON.parse(rawBody) as { email?: string; password?: string };
    } catch {
      parsedBody = {};
    }
    const email = String(parsedBody.email ?? '').trim().toLowerCase();

    const serverRes = await fetch(`/api/v1${path}`, {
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

  const res = await fetch(`/api/v1${path}`, {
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
