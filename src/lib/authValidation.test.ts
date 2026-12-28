import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessWorkspaceView,
  getDashboardViewForRole,
  mapAuthErrorMessage,
  validateStaffLoginForm,
} from './authValidation';

test('validateStaffLoginForm rejects empty and malformed inputs clearly', () => {
  const empty = validateStaffLoginForm('', '');
  assert.equal(empty.ok, false);
  assert.ok(empty.fieldErrors.email);
  assert.ok(empty.fieldErrors.password);

  const badEmail = validateStaffLoginForm('not-an-email', 'ValidPass!1234');
  assert.equal(badEmail.ok, false);
  assert.ok(badEmail.fieldErrors.email);
  assert.equal(badEmail.fieldErrors.password, undefined);

  const longPw = validateStaffLoginForm('staff@hospital.demo', 'x'.repeat(129));
  assert.equal(longPw.ok, false);
  assert.ok(longPw.fieldErrors.password);
});

test('validateStaffLoginForm accepts valid credentials and normalizes email', () => {
  const result = validateStaffLoginForm('  Admin@Hospital.DEMO ', 'AlbDemo!2026#Opd');
  assert.equal(result.ok, true);
  assert.equal(result.normalizedEmail, 'admin@hospital.demo');
  assert.deepEqual(result.fieldErrors, {});
});

test('getDashboardViewForRole maps every role to the correct dashboard', () => {
  assert.equal(getDashboardViewForRole('Admin'), 'admin');
  assert.equal(getDashboardViewForRole('Doctor'), 'doctor');
  assert.equal(getDashboardViewForRole('Receptionist'), 'reception');
  assert.equal(getDashboardViewForRole('Patient'), 'patient');
});

test('canAccessWorkspaceView enforces role boundaries', () => {
  assert.equal(canAccessWorkspaceView('Admin', 'admin'), true);
  assert.equal(canAccessWorkspaceView('Admin', 'doctor'), true);
  assert.equal(canAccessWorkspaceView('Admin', 'reception'), true);

  assert.equal(canAccessWorkspaceView('Doctor', 'doctor'), true);
  assert.equal(canAccessWorkspaceView('Doctor', 'admin'), false);
  assert.equal(canAccessWorkspaceView('Doctor', 'reception'), false);

  assert.equal(canAccessWorkspaceView('Receptionist', 'reception'), true);
  assert.equal(canAccessWorkspaceView('Receptionist', 'doctor'), false);
  assert.equal(canAccessWorkspaceView('Receptionist', 'admin'), false);

  assert.equal(canAccessWorkspaceView('Patient', 'patient'), true);
  assert.equal(canAccessWorkspaceView('Patient', 'doctor'), false);
  assert.equal(canAccessWorkspaceView('Patient', 'reception'), false);
  assert.equal(canAccessWorkspaceView('Patient', 'admin'), false);
});

test('mapAuthErrorMessage returns safe user-friendly errors', () => {
  assert.match(mapAuthErrorMessage(401, 'INVALID_CREDENTIALS'), /Incorrect email or password/i);
  assert.match(mapAuthErrorMessage(429, 'RATE_LIMITED', 'Wait 30s'), /Wait 30s/);
  assert.match(mapAuthErrorMessage(500, 'INTERNAL_ERROR'), /temporarily unavailable/i);
});
