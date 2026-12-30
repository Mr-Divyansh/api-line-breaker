import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('EmergencyView imports an existing hero background image with fallback and contrast scrim', () => {
  const src = readProjectFile('src/components/EmergencyView.tsx');
  const match = src.match(/import\s+emergencyBayHero\s+from\s+'([^']+)'/);
  assert.ok(match, 'EmergencyView should import emergencyBayHero image');

  const resolvedImg = path.resolve(ROOT, 'src/components', match[1]);
  assert.ok(fs.existsSync(resolvedImg), `Hero image asset must exist at ${resolvedImg}`);
  assert.ok(fs.statSync(resolvedImg).size > 10_000, 'Hero image asset should be non-trivial');

  assert.match(src, /onError=\{\(\) => setHeroImgFailed\(true\)\}/);
  assert.match(src, /alb-emergency-hero-scrim/);

  const css = readProjectFile('src/index.css');
  assert.match(css, /\.alb-emergency-hero-scrim\s*\{/);
  assert.match(css, /html\.dark\s+\.alb-emergency-hero-scrim\s*\{/);
});

test('MobileNavDrawer shows Patient Portal for signed-in patients', () => {
  const src = readProjectFile('src/components/MobileNavDrawer.tsx');
  assert.match(src, /user\.role === 'Patient' \? t\('nav\.patientPortal'\) : t\('nav\.staffPortal'\)/);
  const enSrc = readProjectFile('src/i18n/en.ts');
  assert.match(enSrc, /'nav\.patientPortal': 'Patient Portal'/);
  assert.match(enSrc, /'nav\.staffPortal': 'Staff Portal'/);
});

test('HomeView footer Patient Login button navigates to login instead of track', () => {
  const src = readProjectFile('src/components/HomeView.tsx');
  const match = src.match(/onClick=\{\(\) => onNavigate\('([^']+)'\)\}[^>]*>\s*\{t\('nav\.patientLogin'\)\}/);
  assert.ok(match, 'HomeView footer should render Patient Login button');
  assert.equal(match[1], 'login');
});

test('RegisterTokenView and TrackTokenView surface ticket PNG download errors', () => {
  const regSrc = readProjectFile('src/components/RegisterTokenView.tsx');
  assert.match(regSrc, /setDownloadError\(/);
  assert.match(regSrc, /role="alert"[\s\S]*downloadError/);

  const trackSrc = readProjectFile('src/components/TrackTokenView.tsx');
  assert.match(trackSrc, /setDownloadTicketError\(/);
  assert.match(trackSrc, /role="alert"[^>]*>[\s\S]*downloadTicketError/);
});

test('Call 112 and QR scanner modals support Escape/backdrop dismissal', () => {
  const callDialog = readProjectFile('src/components/emergency/EmergencyCallDialog.tsx');
  assert.match(callDialog, /e\.key === 'Escape'/);
  assert.match(callDialog, /e\.target === e\.currentTarget/);

  const findPlace = readProjectFile('src/components/FindPlaceView.tsx');
  assert.match(findPlace, /e\.key === 'Escape'/);
  assert.match(findPlace, /e\.target === e\.currentTarget/);

  const track = readProjectFile('src/components/TrackTokenView.tsx');
  assert.match(track, /e\.key === 'Escape'/);
  assert.match(track, /e\.target === e\.currentTarget/);

  const scanner = readProjectFile('src/components/QrScannerModal.tsx');
  assert.match(scanner, /e\.target === e\.currentTarget/);
});

test('DisplayScreenView handles initial loading and retryable error states', () => {
  const src = readProjectFile('src/components/DisplayScreenView.tsx');
  assert.match(src, /t\('nav\.loadingDisplay'\)/);
  assert.match(src, /t\('common\.retry'\)/);
  assert.match(src, /setLoadError\(/);
});
