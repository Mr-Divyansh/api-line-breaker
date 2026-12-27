import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTargetBacklog,
  computeArrivalProgress,
  DEFAULT_SMOOTH_SCROLL_CONFIG,
  isLikelyTrackpadWheel,
  normalizeWheelDelta,
  stepSmoothScroll,
} from './scrollPhysics';

test('isLikelyTrackpadWheel preserves native scrolling on precision trackpads', () => {
  assert.equal(isLikelyTrackpadWheel(12, 0, 0), true);
  assert.equal(isLikelyTrackpadWheel(40.5, 0, 0), true);
  assert.equal(isLikelyTrackpadWheel(50, 22, 0), true);
  assert.equal(isLikelyTrackpadWheel(100, 0, 0), false);
  assert.equal(isLikelyTrackpadWheel(3, 0, 1), false);
});

test('normalizeWheelDelta scales pixel, line, and page modes and caps spikes', () => {
  assert.equal(normalizeWheelDelta(100, 0, 900), 96);
  assert.equal(normalizeWheelDelta(1000, 0, 900), 420);
  assert.equal(normalizeWheelDelta(-1000, 0, 900), -420);
  assert.equal(normalizeWheelDelta(3, 1, 900), 96);
  assert.equal(normalizeWheelDelta(1, 2, 900), 420);
});

test('clampTargetBacklog bounds scroll target to document and backlog limits', () => {
  assert.equal(clampTargetBacklog(500, 500, 900, 3000, 640), 1140);
  assert.equal(clampTargetBacklog(500, 500, -900, 3000, 640), 0);
  assert.equal(clampTargetBacklog(2800, 2800, 500, 3000, 640), 3000);
});

test('stepSmoothScroll enforces maximum velocity cap per frame', () => {
  const dt = 1 / 60;
  const maxStep = DEFAULT_SMOOTH_SCROLL_CONFIG.maxSpeedPxPerSec * dt;
  const res = stepSmoothScroll(0, 5000, dt, DEFAULT_SMOOTH_SCROLL_CONFIG);
  assert.equal(res.settled, false);
  assert.ok(Math.abs(res.nextY - maxStep) < 0.001, `expected ${maxStep}, got ${res.nextY}`);
});

test('stepSmoothScroll settles smoothly near target', () => {
  const res = stepSmoothScroll(999.8, 1000, 1 / 60, DEFAULT_SMOOTH_SCROLL_CONFIG);
  assert.equal(res.settled, true);
  assert.equal(res.nextY, 1000);
});

test('computeArrivalProgress keeps ambulance visibly entering early and pacing smoothly', () => {
  const vh = 900;
  const topAtMaxScroll = -180;

  // Just entering bottom of screen -> visibly near left entry, not hidden offscreen
  const enter = computeArrivalProgress(vh * 0.98, vh, topAtMaxScroll);
  assert.ok(enter >= 0.08 && enter <= 0.12, `enter=${enter}`);

  // Comfortable mid-viewport -> around halfway down the curved road (NOT already parked!)
  const mid = computeArrivalProgress(vh * 0.56, vh, topAtMaxScroll);
  assert.ok(mid >= 0.45 && mid <= 0.65, `mid=${mid}`);

  // Upper band right under floating navbar -> smoothly parked at front door
  const parked = computeArrivalProgress(vh * 0.14, vh, topAtMaxScroll);
  assert.equal(parked, 1);

  // Short-page safeguard: still reaches 1 before hitting bottom scroll
  const shortPage = computeArrivalProgress(310, 900, 260);
  assert.ok(shortPage >= 0.95, `shortPage=${shortPage}`);
});
