import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEMO_STAFF_PASSWORD,
  isPublicDemoPortalsEnabled,
} from '../server/store.ts';
import { verifyPassword } from '../server/security.ts';

const ORIGINAL_FLAG = process.env.ENABLE_PUBLIC_DEMO_PORTALS;

afterEach(() => {
  if (ORIGINAL_FLAG === undefined) {
    delete process.env.ENABLE_PUBLIC_DEMO_PORTALS;
  } else {
    process.env.ENABLE_PUBLIC_DEMO_PORTALS = ORIGINAL_FLAG;
  }
});

describe('Public Demo Portals — explicit opt-in & isolation', () => {
  it('fails closed unless ENABLE_PUBLIC_DEMO_PORTALS is strictly "true"', () => {
    const falsyValues = [undefined, '', 'false', '0', '1', 'yes', 'on', 'enabled'];
    for (const val of falsyValues) {
      if (val === undefined) {
        delete process.env.ENABLE_PUBLIC_DEMO_PORTALS;
      } else {
        process.env.ENABLE_PUBLIC_DEMO_PORTALS = val;
      }
      assert.equal(isPublicDemoPortalsEnabled(), false, `expected false for ${JSON.stringify(val)}`);
    }

    process.env.ENABLE_PUBLIC_DEMO_PORTALS = 'true';
    assert.equal(isPublicDemoPortalsEnabled(), true);

    process.env.ENABLE_PUBLIC_DEMO_PORTALS = '  TRUE  ';
    assert.equal(isPublicDemoPortalsEnabled(), true);
  });

  it('creates synthetic demo patient users without reusable staff credentials', () => {
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    const routeStart = serverSrc.indexOf("app.post('/api/v1/patient/demo-login'");
    const routeEnd = serverSrc.indexOf("app.get('/api/v1/patient/portal'", routeStart);
    assert.ok(routeStart >= 0 && routeEnd > routeStart, 'missing demo patient login route');
    const routeSrc = serverSrc.slice(routeStart, routeEnd);
    assert.match(routeSrc, /role:\s*'Patient'/);
    assert.match(routeSrc, /password_salt:\s*''/);
    assert.match(routeSrc, /password_hash:\s*''/);
    assert.equal(verifyPassword(DEMO_STAFF_PASSWORD, '', ''), false);
  });

  it('keeps server demo-session endpoints opt-in, RAM-only, and password-free in production', () => {
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    assert.match(serverSrc, /app\.post\('\/api\/v1\/auth\/demo-session'/);
    assert.match(serverSrc, /app\.post\('\/api\/v1\/patient\/demo-login'/);
    assert.match(serverSrc, /app\.get\('\/api\/v1\/patient\/portal'/);
    assert.match(serverSrc, /is_demo_session:\s*true/);
    assert.match(serverSrc, /process\.env\.NODE_ENV !== 'production' && isRuntimeDemoMode\(\)/);
    assert.match(serverSrc, /if \(!req\.isDemoSession && getDatabaseStatus\(\)\.mode === 'postgres'\)/);
    assert.match(serverSrc, /DEMO_ISOLATION/);
  });

  it('ensures static fallback bridge exposes no password and supports all four portal roles', () => {
    const bridgeSrc = fs.readFileSync(path.resolve('src/lib/demoApiBridge.ts'), 'utf8');
    assert.match(bridgeSrc, /pathname === '\/public\/demo-accounts'/);
    assert.match(bridgeSrc, /pathname === '\/auth\/demo-session'/);
    assert.doesNotMatch(bridgeSrc, /DEMO_STAFF_PASSWORD|AlbDemo!2026#Opd/);
    for (const roleKey of ['patient', 'doctor', 'reception', 'admin']) {
      assert.match(bridgeSrc, new RegExp(`${roleKey}:\\s*'[^']+@hospital\\.demo'`));
    }

    const apiSrc = fs.readFileSync(path.resolve('src/lib/api.ts'), 'utf8');
    assert.match(apiSrc, /VITE_ENABLE_PUBLIC_DEMO_PORTALS === 'true'/);
    assert.match(apiSrc, /payload\?\.data\?\.demo_mode === true/);
  });

  it('keeps Login UI copy aligned and hides password-based demo accordion when no password is returned', () => {
    const loginSrc = fs.readFileSync(path.resolve('src/components/StaffLoginView.tsx'), 'utf8');
    assert.match(loginSrc, /Demo Mode · Choose a Portal/);
    assert.match(loginSrc, /Sample data only — isolated demonstration environment\./);
    assert.match(loginSrc, /'\/auth\/demo-session'/);
    assert.match(loginSrc, /demoInfo\?\.password && \(/);
    assert.doesNotMatch(loginSrc, /performLogin\(matchedAccount\.email, demoInfo\.password/);
  });
});
