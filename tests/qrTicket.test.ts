import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTrackingRefFromQr } from '../src/lib/qrTicket.ts';
import { getTrackingPath, resolveViewFromLocation } from '../src/lib/routing.ts';

const VALID_CRED = 'abc123XYZ_0987654321_safe';

test('extractTrackingRefFromQr parses relative /track/<credential> path', () => {
  assert.deepEqual(extractTrackingRefFromQr(`/track/${VALID_CRED}`), {
    kind: 'credential',
    value: VALID_CRED,
  });
});

test('extractTrackingRefFromQr parses relative /?track=<credential> query', () => {
  assert.deepEqual(extractTrackingRefFromQr(`/?track=${VALID_CRED}`), {
    kind: 'credential',
    value: VALID_CRED,
  });
});

test('extractTrackingRefFromQr parses known production deployment /track/<credential> URL', () => {
  assert.deepEqual(
    extractTrackingRefFromQr(`https://api-line-breaker.vercel.app/track/${VALID_CRED}`),
    {
      kind: 'credential',
      value: VALID_CRED,
    },
  );
});

test('extractTrackingRefFromQr parses raw token numbers case-insensitively', () => {
  assert.deepEqual(extractTrackingRefFromQr('a-015'), {
    kind: 'token-number',
    value: 'A-015',
  });
  assert.deepEqual(extractTrackingRefFromQr('opd-2026-001'), {
    kind: 'token-number',
    value: 'OPD-2026-001',
  });
});

test('extractTrackingRefFromQr parses raw opaque tracking credential', () => {
  assert.deepEqual(extractTrackingRefFromQr(VALID_CRED), {
    kind: 'credential',
    value: VALID_CRED,
  });
});

test('extractTrackingRefFromQr rejects unsafe schemes and invalid strings', () => {
  assert.equal(extractTrackingRefFromQr('javascript:alert(1)'), null);
  assert.equal(extractTrackingRefFromQr('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(extractTrackingRefFromQr('vbscript:msgbox(1)'), null);
  assert.equal(extractTrackingRefFromQr('file:///etc/passwd'), null);
  assert.equal(extractTrackingRefFromQr(''), null);
  assert.equal(extractTrackingRefFromQr('hello world'), null);
  assert.equal(extractTrackingRefFromQr('short'), null);
});

test('getTrackingPath and resolveViewFromLocation support /track/<credential> routes', () => {
  assert.equal(getTrackingPath(VALID_CRED), `/track/${VALID_CRED}`);
  assert.deepEqual(resolveViewFromLocation(`/track/${VALID_CRED}`, ''), {
    view: 'track',
    trackingToken: VALID_CRED,
    deptId: null,
  });
});

test('extractTrackingRefFromQr rejects personal data payloads (phone, email, full name)', () => {
  assert.equal(extractTrackingRefFromQr('+91 98200 00000'), null);
  assert.equal(extractTrackingRefFromQr('9820000000'), null);
  assert.equal(extractTrackingRefFromQr('patient@hospital.demo'), null);
  assert.equal(extractTrackingRefFromQr('Ramesh Iyer A-015'), null);
  assert.equal(extractTrackingRefFromQr('https://evil.example/track/' + VALID_CRED), null);
});

