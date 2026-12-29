import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

export const MIN_STAFF_PASSWORD_LENGTH = 12;
export const SESSION_COOKIE_NAME = 'alb_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// =====================================================================
// PASSWORD HASHING & VERIFICATION (scrypt + constant-time comparison)
// =====================================================================
export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isStrongStaffPassword(password: string): boolean {
  return typeof password === 'string' && password.length >= MIN_STAFF_PASSWORD_LENGTH && password.length <= 128;
}

/** Demo staff accounts must never authenticate against a production or PostgreSQL-backed runtime. */
export function isDemoStaffAccountAllowed(
  isDemoAccount: boolean,
  nodeEnv: string | undefined,
  storageMode: 'postgres' | 'demo-memory' | 'unavailable',
): boolean {
  if (!isDemoAccount) return true;
  return nodeEnv !== 'production' && storageMode !== 'postgres';
}

// =====================================================================
// OPAQUE HIGH-ENTROPY PATIENT TRACKING CREDENTIALS
// =====================================================================
export function generateTrackingCredential(): { raw: string; hash: string } {
  // 24 bytes = 192 bits of entropy, base64url encoded (32 chars)
  const raw = crypto.randomBytes(24).toString('base64url');
  return { raw, hash: hashTrackingCredential(raw) };
}

export function hashTrackingCredential(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim(), 'utf8').digest('hex');
}

export function safeEqualHex(aHex: string, bHex: string): boolean {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function isValidTrackingCredentialFormat(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{24,64}$/.test(raw.trim());
}

// =====================================================================
// COOKIE HELPERS (HttpOnly; Secure; SameSite=None; Partitioned)
// =====================================================================
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (req.secure) return true;
  // Local dev HTTP (127.0.0.1 / localhost) needs Secure omitted so curl/local browsers store cookies
  const host = String(req.headers.host ?? '').toLowerCase();
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('0.0.0.0')) {
    return false;
  }
  return process.env.NODE_ENV === 'production';
}

export function setSessionCookie(req: Request, res: Response, token: string, maxAgeMs = SESSION_TTL_MS) {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

// =====================================================================
// SLIDING-WINDOW IN-MEMORY RATE LIMITER
// =====================================================================
export class RateLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(key, active);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }

    active.push(nowMs);
    this.buckets.set(key, active);

    // Opportunistic pruning to prevent unbounded growth
    if (this.buckets.size > 2000) {
      for (const [k, list] of this.buckets.entries()) {
        if (list.every((ts) => ts <= cutoff)) this.buckets.delete(k);
      }
    }

    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, this.maxRequests - active.length) };
  }

  reset() {
    this.buckets.clear();
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

// =====================================================================
// SECURITY HEADERS & ORIGIN / CSRF PROTECTION
// =====================================================================
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
  // NOTE: Intentionally omit X-Frame-Options because the preview environment runs inside an iframe.
  next();
}

export function createCorsMiddleware(allowedOriginsEnv?: string) {
  const configured = (allowedOriginsEnv ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        originHost = '';
      }
      const reqHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const isSameOrigin = Boolean(originHost && reqHost && originHost === reqHost);
      const isExplicitlyAllowed = configured.includes(origin);

      if (isSameOrigin || isExplicitlyAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Tracking-Token');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      }
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  };
}

export function verifyCsrfForCookieAuth(req: Request, usedCookieAuth: boolean): boolean {
  if (!usedCookieAuth) return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;

  // Custom header check (cannot be set cross-origin without CORS preflight)
  if (req.headers['x-requested-with']) return true;

  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser direct API client
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}
