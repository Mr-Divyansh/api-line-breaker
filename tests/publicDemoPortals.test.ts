import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const serverSrc = fs.readFileSync('server.ts', 'utf8');

describe('Public demo portal routes', () => {
  it('keeps the public staff demo-account catalogue disabled in production and PostgreSQL mode', () => {
    const routeStart = serverSrc.indexOf("app.get('/api/v1/public/demo-accounts'");
    const routeEnd = serverSrc.indexOf("app.get('/api/v1/public/demo-slips'", routeStart);
    assert.ok(routeStart >= 0 && routeEnd > routeStart, 'missing public demo-account route');

    const routeSrc = serverSrc.slice(routeStart, routeEnd);
    assert.match(routeSrc, /!DEMO_MODE_ENABLED/);
    assert.match(routeSrc, /getDatabaseStatus\(\)\.mode === 'postgres'/);
    assert.match(routeSrc, /process\.env\.NODE_ENV === 'production'/);
    assert.match(routeSrc, /password:\s*DEMO_STAFF_PASSWORD/);
    for (const role of ["'Admin'", "'Doctor'", "'Receptionist'"]) {
      assert.ok(routeSrc.includes(role), `missing demo staff role ${role}`);
    }
  });

  it('creates synthetic patient demo accounts without a reusable staff password', () => {
    const routeStart = serverSrc.indexOf("app.post('/api/v1/patient/demo-login'");
    const routeEnd = serverSrc.indexOf("app.get('/api/v1/patient/portal'", routeStart);
    assert.ok(routeStart >= 0 && routeEnd > routeStart, 'missing patient demo-login route');

    const routeSrc = serverSrc.slice(routeStart, routeEnd);
    assert.match(routeSrc, /isDemoStaffAccountAllowed\(true, process\.env\.NODE_ENV, getDatabaseStatus\(\)\.mode\)/);
    assert.match(routeSrc, /role:\s*'Patient'/);
    assert.match(routeSrc, /password_salt:\s*''/);
    assert.match(routeSrc, /password_hash:\s*''/);
    assert.match(routeSrc, /is_active:\s*true/);
    assert.match(routeSrc, /is_demo:\s*true/);
    assert.match(routeSrc, /issueUserSessionCookie\(req, res, user\)/);
    assert.doesNotMatch(routeSrc, /DEMO_STAFF_PASSWORD/);
  });

  it('protects the patient portal with the Patient role', () => {
    assert.match(
      serverSrc,
      /app\.get\('\/api\/v1\/patient\/portal',\s*requireRoles\('Patient'\)/,
    );
  });
});
