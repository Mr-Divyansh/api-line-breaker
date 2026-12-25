const PATIENT_SLIPS_KEY = 'alb_patient_slips_v1';

export interface SavedPatientSlip {
  token_number: string;
  department_name: string;
  tracking_token: string;
  issued_at: string;
}

// Staff authentication uses HttpOnly cookies ONLY — never stored in localStorage.
// The helpers below store ONLY the patient's own opaque tracking slip pointers in sessionStorage
// so returning to the Track page during the same browser session stays convenient without login.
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

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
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
