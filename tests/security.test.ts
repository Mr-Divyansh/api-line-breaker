import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import {
  MIN_STAFF_PASSWORD_LENGTH,
  RateLimiter,
  generateTrackingCredential,
  hashPassword,
  hashTrackingCredential,
  isStrongStaffPassword,
  isDemoStaffAccountAllowed,
  isValidTrackingCredentialFormat,
  parseCookies,
  safeEqualHex,
  securityHeadersMiddleware,
  verifyCsrfForCookieAuth,
  verifyPassword,
} from '../server/security';

test('hashPassword and verifyPassword use salted scrypt verification', () => {
  const pw = 'StrongOpd!Pass2026';
  const a = hashPassword(pw);
  const b = hashPassword(pw);
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.hash, b.hash);
  assert.equal(verifyPassword(pw, a.salt, a.hash), true);
  assert.equal(verifyPassword('wrong-password', a.salt, a.hash), false);
});

test('isStrongStaffPassword enforces minimum 12-character policy', () => {
  assert.equal(MIN_STAFF_PASSWORD_LENGTH, 12);
  assert.equal(isStrongStaffPassword('demo123'), false);
  assert.equal(isStrongStaffPassword('12345678901'), false);
  assert.equal(isStrongStaffPassword('AlbDemo!2026#Opd'), true);
});

test('generateTrackingCredential produces high-entropy opaque tokens and matching SHA-256 hashes', () => {
  const cred1 = generateTrackingCredential();
  const cred2 = generateTrackingCredential();
  assert.notEqual(cred1.raw, cred2.raw);
  assert.ok(cred1.raw.length >= 32);
  assert.equal(isValidTrackingCredentialFormat(cred1.raw), true);
  assert.equal(isValidTrackingCredentialFormat('A-014'), false);
  assert.equal(isValidTrackingCredentialFormat('bad!token'), false);
  assert.equal(safeEqualHex(hashTrackingCredential(cred1.raw), cred1.hash), true);
  assert.equal(safeEqualHex(hashTrackingCredential(cred2.raw), cred1.hash), false);
});

test('parseCookies decodes cookie headers safely', () => {
  const parsed = parseCookies('alb_session=abc%2B123; other=value');
  assert.equal(parsed.alb_session, 'abc+123');
  assert.equal(parsed.other, 'value');
});

test('RateLimiter blocks excess requests and resets after window elapses', () => {
  const limiter = new RateLimiter(3, 10_000);
  const t0 = 1_000_000;
  assert.equal(limiter.check('ip:1', t0).allowed, true);
  assert.equal(limiter.check('ip:1', t0 + 100).allowed, true);
  assert.equal(limiter.check('ip:1', t0 + 200).allowed, true);

  const blocked = limiter.check('ip:1', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  // After window expires, requests are allowed again
  assert.equal(limiter.check('ip:1', t0 + 10_500).allowed, true);
});

test('verifyCsrfForCookieAuth blocks cross-origin state-changing cookie requests', () => {
  const makeReq = (method: string, headers: Record<string, string>) =>
    ({ method, headers }) as unknown as Request;

  assert.equal(
    verifyCsrfForCookieAuth(makeReq('POST', { host: 'localhost:3000', origin: 'https://evil.example' }), true),
    false,
  );
  assert.equal(
    verifyCsrfForCookieAuth(makeReq('POST', { host: 'localhost:3000', origin: 'http://localhost:3000' }), true),
    true,
  );
  assert.equal(
    verifyCsrfForCookieAuth(
      makeReq('POST', { host: 'localhost:3000', origin: 'https://other.example', 'x-requested-with': 'XMLHttpRequest' }),
      true,
    ),
    true,
  );
  assert.equal(
    verifyCsrfForCookieAuth(makeReq('GET', { host: 'localhost:3000', origin: 'https://evil.example' }), true),
    true,
  );
});

test('securityHeadersMiddleware allows same-origin camera access for QR scanning', () => {
  const headers: Record<string, string> = {};
  const mockRes = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  } as unknown as Response;
  let nextCalled = false;
  securityHeadersMiddleware({} as Request, mockRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.match(headers['Permissions-Policy'] || '', /\bcamera=\(self\)/);
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
});


test('demo staff accounts are rejected in production and PostgreSQL-backed runtimes', () => {
  assert.equal(isDemoStaffAccountAllowed(true, 'production', 'postgres'), false);
  assert.equal(isDemoStaffAccountAllowed(true, 'production', 'unavailable'), false);
  assert.equal(isDemoStaffAccountAllowed(true, 'development', 'postgres'), false);
  assert.equal(isDemoStaffAccountAllowed(true, 'development', 'demo-memory'), true);
  assert.equal(isDemoStaffAccountAllowed(false, 'production', 'postgres'), true);
});
