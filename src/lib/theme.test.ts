import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRevealRadius,
  getNextTheme,
  resolveInitialTheme,
  resolveToggleOrigin,
} from './theme';

test('resolveInitialTheme honors valid stored preference and falls back cleanly', () => {
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme('invalid', false), 'light');
});

test('getNextTheme flips cleanly between light and dark', () => {
  assert.equal(getNextTheme('light'), 'dark');
  assert.equal(getNextTheme('dark'), 'light');
});

test('computeRevealRadius covers all four viewport corners from any click point', () => {
  // Click at top-left (0, 0) must cover bottom-right corner (1440, 900)
  const rCorner = computeRevealRadius(0, 0, 1440, 900);
  assert.ok(rCorner >= Math.hypot(1440, 900));

  // Click near top-right navbar toggle (1280, 56) must cover bottom-left corner (0, 900)
  const rNavbar = computeRevealRadius(1280, 56, 1440, 900);
  assert.ok(rNavbar >= Math.hypot(1280, 844));
  assert.ok(rNavbar >= Math.hypot(160, 844));
  assert.ok(rNavbar >= Math.hypot(1280, 56));
  assert.ok(rNavbar >= Math.hypot(160, 56));

  // Click dead-center (500, 400) on 1000x800 equals half diagonal
  const rCenter = computeRevealRadius(500, 400, 1000, 800);
  assert.equal(rCenter, Math.ceil(Math.hypot(500, 400)));
});

test('resolveToggleOrigin uses pointer coordinates and falls back to center for keyboard', () => {
  const rect = { left: 100, top: 20, width: 40, height: 40 };
  assert.deepEqual(resolveToggleOrigin(112, 34, rect), { x: 112, y: 34 });
  assert.deepEqual(resolveToggleOrigin(0, 0, rect), { x: 120, y: 40 });
});
