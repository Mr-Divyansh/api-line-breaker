import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import jsQR from 'jsqr';
import { buildTrackingUrl, downloadTicketPng, extractTrackingRefFromQr } from '../src/lib/qrTicket.ts';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

// ---------------------------------------------------------------------------
// 1. Live Webcam QR Scanning (QrScannerModal + jsQR)
// ---------------------------------------------------------------------------
test('jsQR returns null cleanly on blank frame without throwing', () => {
  const w = 64;
  const h = 64;
  const blank = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < blank.length; i += 4) {
    blank[i] = 255;
    blank[i + 1] = 255;
    blank[i + 2] = 255;
    blank[i + 3] = 255;
  }
  const result = jsQR(blank, w, h, { inversionAttempts: 'attemptBoth' });
  assert.equal(result, null);
});

test('QrScannerModal handles unsupported, denied, error, cleanup, and manual fallback paths', () => {
  const src = readProjectFile('src/components/QrScannerModal.tsx');

  // Camera permission & device error handling
  assert.match(src, /!navigator\.mediaDevices/);
  assert.match(src, /NotAllowedError/);
  assert.match(src, /PermissionDeniedError/);
  assert.match(src, /NotFoundError/);
  assert.match(src, /DevicesNotFoundError/);
  assert.match(src, /Retry Camera/);

  // Frame downscaling, inversion handling, visibility pause, and track cleanup
  assert.match(src, /MAX_SCAN_DIM = 640/);
  assert.match(src, /inversionAttempts: 'attemptBoth'/);
  assert.match(src, /visibilitychange/);
  assert.match(src, /track\.stop\(\)/);
  assert.match(src, /cancelAnimationFrame/);

  // Strict QR parsing + manual fallback + Escape/backdrop close
  assert.match(src, /extractTrackingRefFromQr\(code\.data\)/);
  assert.match(src, /extractTrackingRefFromQr\(manualInput\)/);
  assert.match(src, /e\.key === 'Escape'/);
  assert.match(src, /e\.target === e\.currentTarget/);

  // Same-origin camera Permissions-Policy in server security middleware
  const sec = readProjectFile('server/security.ts');
  assert.match(sec, /camera=\(self\)/);
});

// ---------------------------------------------------------------------------
// 2. PNG Ticket Download & Browser Print Slip
// ---------------------------------------------------------------------------
test('downloadTicketPng safely returns false outside browser DOM and builds non-PII tracking URLs', async () => {
  const ok = await downloadTicketPng({
    tokenNumber: 'A-015',
    departmentName: 'General Medicine',
    floorRoom: 'Ground Floor · Room G-04',
    qrContainerEl: null,
  });
  assert.equal(ok, false);
  assert.equal(buildTrackingUrl(' safeCred_1234567890 '), '/track/safeCred_1234567890');
  assert.deepEqual(extractTrackingRefFromQr('/track/safeCred_1234567890'), {
    kind: 'credential',
    value: 'safeCred_1234567890',
  });
});

test('downloadTicketPng sanitizes filename, excludes patient PII, and print CSS preserves QR plate', () => {
  const qrSrc = readProjectFile('src/lib/qrTicket.ts');
  assert.match(qrSrc, /replace\(\/\[\^A-Za-z0-9_-\]\/g, ''\)/);
  assert.match(qrSrc, /API-Line-Breaker-Ticket-/);
  assert.match(qrSrc, /No personal info stored in QR/);
  assert.doesNotMatch(qrSrc, /patient_name|patientName|phone_number|phoneNumber/);
  assert.match(qrSrc, /URL\.revokeObjectURL\(blobUrl\)/);

  const css = readProjectFile('src/index.css');
  assert.match(css, /@media print\s*\{/);
  assert.match(css, /\.alb-qr-plate\s*\{[\s\S]*break-inside:\s*avoid/);
  assert.match(css, /\.alb-qr-plate\s*\{[\s\S]*page-break-inside:\s*avoid/);
  assert.match(css, /html\.dark main \.alb-qr-plate[\s\S]*background-color:\s*#FFFFFF\s*!important/);

  // Confirm Print button wired in registration, tracking, and reception flows
  assert.match(readProjectFile('src/components/RegisterTokenView.tsx'), /window\.print\(\)/);
  assert.match(readProjectFile('src/components/TrackTokenView.tsx'), /window\.print\(\)/);
  assert.match(readProjectFile('src/components/ReceptionDashboard.tsx'), /window\.print\(\)/);
});

// ---------------------------------------------------------------------------
// 3. Public Display Fullscreen Mode
// ---------------------------------------------------------------------------
test('DisplayScreenView gates fullscreen cleanly, syncs state on fullscreenchange, and cleans up listener', () => {
  const src = readProjectFile('src/components/DisplayScreenView.tsx');
  assert.match(src, /typeof document\.documentElement\?\.requestFullscreen === 'function'/);
  assert.match(src, /document\.addEventListener\('fullscreenchange', handleFsChange\)/);
  assert.match(src, /document\.removeEventListener\('fullscreenchange', handleFsChange\)/);
  assert.match(src, /typeof document\.exitFullscreen === 'function'/);
  assert.match(src, /aria-pressed=\{isFullscreen\}/);
  assert.match(src, /t\('display\.subtitle'\)/);
  const enSrc = readProjectFile('src/i18n/en.ts');
  assert.match(enSrc, /Public Waiting-Area Display · Token numbers only \(no personal information\)/);
});

// ---------------------------------------------------------------------------
// 4. EN / HI Voice Guidance Playback (Web Speech API)
// ---------------------------------------------------------------------------
test('Hospital map routing generates both English and Hindi instructions and supports step-free routing', () => {
  const mapSrc = readProjectFile('src/data/hospitalMapData.ts');
  const enMatches = mapSrc.match(/textEn:/g) ?? [];
  const hiMatches = mapSrc.match(/textHi:/g) ?? [];
  assert.ok(enMatches.length >= 4, 'Expected multiple English route step templates');
  assert.equal(enMatches.length, hiMatches.length, 'Every English step template must have a Hindi pair');
  assert.match(mapSrc, /[\u0900-\u097F]/, 'Expected Devanagari Hindi text in map instructions');
  assert.match(mapSrc, /accessibleOnly/);
  assert.match(mapSrc, /edge\.mode === 'stairs'/);
});

test('DestinationSidebar guards Web Speech API, clamps step index, sets hi-IN/en-IN, and cancels on cleanup', () => {
  const src = readProjectFile('src/components/map/DestinationSidebar.tsx');
  const helperSrc = readProjectFile('src/lib/voiceGuidance.ts');
  assert.match(helperSrc, /typeof window\.speechSynthesis !== 'undefined'/);
  assert.match(helperSrc, /typeof window\.SpeechSynthesisUtterance !== 'undefined'/);
  assert.match(helperSrc, /langTag: 'hi-IN'/);
  assert.match(helperSrc, /langTag: 'en-IN'/);
  assert.match(src, /isSpeechSynthesisSupported\(\)/);
  assert.match(src, /getSpeechProsody\(lang\)/);
  assert.match(src, /voiceLang === 'hi' \? step\.textHi : step\.textEn/);
  assert.match(src, /Math\.min\(Math\.max\(0, activeStepIndex\), route\.steps\.length - 1\)/);
  assert.match(src, /window\.speechSynthesis\.cancel\(\)/);
  assert.match(src, /Voice guidance is not supported in this browser/);
  assert.match(src, /इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है/);
});

// ---------------------------------------------------------------------------
// 5. Demo Data Reset modal dismissal regression
// ---------------------------------------------------------------------------
test('DemoDataResetButton supports Escape and backdrop dismissal when not busy', () => {
  const src = readProjectFile('src/components/DemoDataResetButton.tsx');
  assert.match(src, /e\.key === 'Escape' && !busy/);
  assert.match(src, /e\.target === e\.currentTarget && !busy/);
  assert.match(src, /removeEventListener\('keydown', onKeyDown\)/);
});

// ---------------------------------------------------------------------------
// 6. Real-time SSE client contract
// ---------------------------------------------------------------------------
test('useQueueRealtime subscribes to /api/v1/events/queue with fallback polling and cleanup', () => {
  const src = readProjectFile('src/lib/realtime.ts');
  assert.match(src, /\/api\/v1\/events\/queue/);
  assert.match(src, /source\.addEventListener\('connected'/);
  assert.match(src, /subscribeDemoDbChanges/);
  assert.match(src, /poll:fallback/);
  assert.match(src, /source\?\.close\(\)/);
});
