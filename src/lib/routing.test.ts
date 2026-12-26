import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMetaForView,
  getPathForView,
  normalizePathname,
  resolveViewFromLocation,
} from './routing';

test('normalizePathname cleans trailing slashes and casing', () => {
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname('/Developer/'), '/developer');
  assert.equal(normalizePathname('/about///'), '/about');
  assert.equal(normalizePathname(''), '/');
});

test('resolveViewFromLocation maps direct paths and /profile alias', () => {
  assert.equal(resolveViewFromLocation('/about').view, 'about');
  assert.equal(resolveViewFromLocation('/developer').view, 'developer');
  assert.equal(resolveViewFromLocation('/profile').view, 'developer');
  assert.equal(resolveViewFromLocation('/find-place').view, 'find-place');
  assert.equal(resolveViewFromLocation('/emergency').view, 'emergency');
  assert.equal(resolveViewFromLocation('/login').view, 'login');
  assert.equal(resolveViewFromLocation('/reception').view, 'reception');
  assert.equal(resolveViewFromLocation('/doctor').view, 'doctor');
  assert.equal(resolveViewFromLocation('/admin').view, 'admin');
  assert.equal(resolveViewFromLocation('/unknown-route').view, 'home');
});

test('resolveViewFromLocation preserves legacy query parameters', () => {
  const track = resolveViewFromLocation('/', '?track=abc123');
  assert.equal(track.view, 'track');
  assert.equal(track.trackingToken, 'abc123');

  const reg = resolveViewFromLocation('/', '?action=register&dept=dept-gen');
  assert.equal(reg.view, 'register');
  assert.equal(reg.deptId, 'dept-gen');

  assert.equal(resolveViewFromLocation('/', '?action=developer').view, 'developer');
  assert.equal(resolveViewFromLocation('/', '?action=about').view, 'about');
});

test('getPathForView and getMetaForView return valid titles and paths', () => {
  assert.equal(getPathForView('developer'), '/developer');
  assert.equal(getPathForView('about'), '/about');
  const devMeta = getMetaForView('developer');
  assert.match(devMeta.title, /Divyansh Kumar/);
  assert.ok(devMeta.description.length > 30);
});
