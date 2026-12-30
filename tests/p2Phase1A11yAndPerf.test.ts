import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

test('App.tsx keeps HomeView eager, lazy-loads non-home routes, and wraps them in ErrorBoundary + Suspense', () => {
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');

  assert.match(appSrc, /import\s+\{\s*HomeView\s*\}\s+from\s+'\.\/components\/HomeView'/);
  for (const name of [
    'RegisterTokenView',
    'TrackTokenView',
    'FindPlaceView',
    'EmergencyView',
    'AboutView',
    'DeveloperProfileView',
    'DisplayScreenView',
    'StaffLoginView',
    'WorkspaceShell',
    'ReceptionDashboard',
    'DoctorDashboard',
    'AdminDashboard',
    'PatientPortalView',
  ]) {
    assert.match(appSrc, new RegExp(`const\\s+${name}\\s*=\\s*lazy\\(`), `Expected ${name} to be lazy-loaded`);
  }
  assert.match(appSrc, /<ViewErrorBoundary/);
  assert.match(appSrc, /<Suspense\s+fallback=/);
  assert.match(appSrc, /className="alb-skip-link"/);
  assert.match(appSrc, /id="main-content"/);
  assert.match(appSrc, /aria-live="polite"/);
});

test('PublicHeader, WorkspaceShell, and DisplayScreenView expose WCAG landmarks, aria-current, and live queue updates', () => {
  const headerSrc = fs.readFileSync(path.resolve('src/components/PublicHeader.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.resolve('src/components/WorkspaceShell.tsx'), 'utf8');
  const displaySrc = fs.readFileSync(path.resolve('src/components/DisplayScreenView.tsx'), 'utf8');

  assert.match(headerSrc, /aria-label="API Line Breaker Home"/);
  assert.match(headerSrc, /aria-current=\{currentView === 'find-place' \? 'page' : undefined\}/);
  assert.match(headerSrc, /aria-current=\{currentView === 'track' \? 'page' : undefined\}/);
  assert.match(headerSrc, /aria-current=\{currentView === 'emergency' \? 'page' : undefined\}/);

  assert.match(shellSrc, /className="alb-skip-link"/);
  assert.match(shellSrc, /id="main-content"/);
  assert.match(shellSrc, /aria-label="API Line Breaker Home"/);
  assert.match(shellSrc, /aria-current=\{active \? 'page' : undefined\}/);
  assert.match(shellSrc, /aria-label=\{t\('nav\.workspaceNavAria'\)\}/);
  assert.match(shellSrc, /aria-label=\{i\.label\}/);

  assert.match(displaySrc, /className="alb-skip-link"/);
  assert.match(displaySrc, /<header\b/);
  assert.match(displaySrc, /<main id="main-content"/);
  assert.match(displaySrc, /aria-live="polite"/);
  assert.match(displaySrc, /Now serving token/);
  assert.match(displaySrc, /aria-pressed=\{selectedDept === 'all'\}/);
  assert.equal(displaySrc.includes('text-white/45'), false);
});

test('HospitalMapSvg exposes interactive rooms and bridges to keyboard and screen-reader users', () => {
  const mapSrc = fs.readFileSync(path.resolve('src/components/map/HospitalMapSvg.tsx'), 'utf8');

  assert.match(mapSrc, /role="group"/);
  assert.equal(mapSrc.includes('role="img"'), false);
  assert.match(mapSrc, /bridge\.label[\s\S]{0,120}onKeyDown|onClick=\{\(\) => onJumpFloor\(bridge\.targetBuildingId, bridge\.targetFloor\)\}[\s\S]{0,200}onKeyDown/);
  assert.equal(mapSrc.includes('cursor-pointer outline-none'), false);
  assert.match(mapSrc, /focus-visible:outline-2/);
});

test('AdminDashboard isolates Recharts inside lazy AdminChartsPanel and uses accessible table headers', () => {
  const adminSrc = fs.readFileSync(path.resolve('src/components/AdminDashboard.tsx'), 'utf8');
  const chartsSrc = fs.readFileSync(path.resolve('src/components/AdminChartsPanel.tsx'), 'utf8');

  assert.equal(adminSrc.includes("from 'recharts'"), false);
  assert.match(adminSrc, /const\s+AdminChartsPanel\s*=\s*lazy\(/);
  assert.match(adminSrc, /<caption className="sr-only">/);
  assert.match(adminSrc, /<th scope="col"/);

  assert.match(chartsSrc, /from 'recharts'/);
  assert.match(chartsSrc, /aria-pressed=\{flowMode === 'hourly'\}/);
  assert.match(chartsSrc, /aria-pressed=\{flowMode === 'daily'\}/);
  assert.match(chartsSrc, /role="img"/);
});

test('Global CSS provides skip-link styling and consistent light/dark focus-visible outlines', () => {
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.match(css, /\.alb-skip-link\s*\{/);
  assert.match(css, /\.alb-skip-link:focus\s*\{/);
  assert.match(css, /\*:focus-visible\s*\{[\s\S]*outline:\s*2px solid #1677F2/);
  assert.match(css, /html\.dark \*:focus-visible\s*\{/);
});

test('Built index.html does not eagerly preload AdminChartsPanel or TrackTokenView bundles', () => {
  const indexHtmlPath = path.resolve('dist/index.html');
  if (!fs.existsSync(indexHtmlPath)) return;
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  assert.equal(/AdminChartsPanel-.*\.js/.test(html), false);
  assert.equal(/TrackTokenView-.*\.js/.test(html), false);
  assert.equal(/AdminDashboard-.*\.js/.test(html), false);
  assert.equal(/FindPlaceView-.*\.js/.test(html), false);
});
