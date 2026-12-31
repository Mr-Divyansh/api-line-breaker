import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateDepartmentPreviewEta,
  calculateSmartEta,
  computeObservedConsultationPace,
} from '../src/lib/smartEta.ts';
import {
  DEFAULT_PRIORITY_POLICY,
  canRoleAssignPriorityCategory,
  categoryToLegacyPriority,
  comparePriorityQueueTokens,
  getPriorityRank,
  isWaitAgingAlert,
  resolveEffectivePriorityCategory,
} from '../src/lib/priorityPolicy.ts';
import {
  emitQueueNotification,
  getPushCapabilities,
  hashOwnerKey,
  isValidPushEndpoint,
  listInAppNotificationsForOwner,
  removePushSubscription,
  updateSubscriptionPreferences,
  upsertPushSubscription,
} from '../server/pushNotifications.ts';

test('Smart ETA: clamps outlier durations and blends with department default', () => {
  const now = Date.parse('2026-12-28T10:00:00.000Z');
  const tokens = [
    // Normal completed visits (10m, 14m)
    {
      queue_status: 'Completed',
      consultation_started_at: new Date(now - 20 * 60000).toISOString(),
      completed_at: new Date(now - 10 * 60000).toISOString(),
    },
    {
      queue_status: 'Completed',
      consultation_started_at: new Date(now - 34 * 60000).toISOString(),
      completed_at: new Date(now - 20 * 60000).toISOString(),
    },
    // Outlier 180m should clamp to 60m
    {
      queue_status: 'Completed',
      consultation_started_at: new Date(now - 200 * 60000).toISOString(),
      completed_at: new Date(now - 20 * 60000).toISOString(),
    },
    // Outlier 0.5m should clamp to 2m
    {
      queue_status: 'Completed',
      consultation_started_at: new Date(now - 30000).toISOString(),
      completed_at: new Date(now).toISOString(),
    },
  ];
  const pace = computeObservedConsultationPace(tokens, 10);
  assert.equal(pace.sampleCount, 4);
  assert.ok(pace.effectiveAvgMins >= 10 && pace.effectiveAvgMins <= 25);
});

test('Smart ETA: respects active doctors, in-consult elapsed time, and terminal states', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
  const inConsult = {
    queue_status: 'In Consultation',
    consultation_started_at: new Date(nowMs - 4 * 60000).toISOString(),
    completed_at: null,
  };

  const singleDocEta = calculateSmartEta({
    tokenStatus: 'Waiting',
    waitingIndex: 3,
    deptTokens: [],
    configuredAvgMins: 10,
    activeDoctorsCount: 1,
    inConsultToken: inConsult,
    calledCount: 1,
    nowMs,
  });

  const multiDocEta = calculateSmartEta({
    tokenStatus: 'Waiting',
    waitingIndex: 3,
    deptTokens: [],
    configuredAvgMins: 10,
    activeDoctorsCount: 2,
    inConsultToken: inConsult,
    calledCount: 1,
    nowMs,
  });

  assert.ok(multiDocEta.estimated_wait_mins < singleDocEta.estimated_wait_mins);
  assert.ok(singleDocEta.min_wait_mins <= singleDocEta.estimated_wait_mins);
  assert.ok(singleDocEta.max_wait_mins >= singleDocEta.estimated_wait_mins);

  const preview = calculateDepartmentPreviewEta({
    waitingCount: 0,
    deptTokens: [],
    configuredAvgMins: 8,
    activeDoctorsCount: 1,
    inConsultToken: null,
    calledCount: 0,
    nowMs,
  });
  assert.ok(preview.estimated_wait_mins <= 1);

  const calledEta = calculateSmartEta({
    tokenStatus: 'Called',
    waitingIndex: 0,
    deptTokens: [],
    configuredAvgMins: 10,
    activeDoctorsCount: 1,
    nowMs,
  });
  assert.equal(calledEta.estimated_wait_mins, 2);
  assert.equal(calledEta.confidence, 'high');

  const doneEta = calculateSmartEta({
    tokenStatus: 'Completed',
    waitingIndex: 0,
    deptTokens: [],
    configuredAvgMins: 10,
    activeDoctorsCount: 1,
    nowMs,
  });
  assert.equal(doneEta.estimated_wait_mins, 0);
});

test('Priority Queue Policy: ranks tiers correctly, preserves FIFO within tier, and falls back when disabled', () => {
  const base = Date.parse('2026-12-28T09:00:00.000Z');
  const tokens = [
    { token_number: 'GM-001', priority: 'Standard', priority_category: 'standard' as const, issued_at: new Date(base).toISOString() },
    { token_number: 'GM-002', priority: 'Standard', priority_category: 'senior' as const, issued_at: new Date(base + 120000).toISOString() },
    { token_number: 'GM-003', priority: 'Standard', priority_category: 'senior' as const, issued_at: new Date(base + 60000).toISOString() },
    { token_number: 'GM-004', priority: 'Emergency', priority_category: 'emergency' as const, issued_at: new Date(base + 300000).toISOString() },
    { token_number: 'GM-005', priority: 'Standard', priority_category: 'followup_urgent' as const, issued_at: new Date(base + 180000).toISOString() },
  ];

  const sorted = [...tokens].sort((a, b) => comparePriorityQueueTokens(a, b, DEFAULT_PRIORITY_POLICY));
  assert.deepEqual(
    sorted.map((t) => t.token_number),
    ['GM-004', 'GM-005', 'GM-003', 'GM-002', 'GM-001'],
  );

  // Disabled category falls back to rank 0 (standard)
  const restrictedPolicy = {
    ...DEFAULT_PRIORITY_POLICY,
    enabled_categories: ['standard' as const, 'emergency' as const],
  };
  assert.equal(
    getPriorityRank({ priority: 'Standard', priority_category: 'senior' }, restrictedPolicy),
    0,
  );

  // Legacy compatibility
  assert.equal(resolveEffectivePriorityCategory({ priority: 'Emergency' }), 'emergency');
  assert.equal(resolveEffectivePriorityCategory({ priority: 'Standard' }), 'standard');
  assert.equal(categoryToLegacyPriority('emergency'), 'Emergency');
  assert.equal(categoryToLegacyPriority('senior'), 'Standard');
});

test('Priority Queue RBAC & Wait Aging Alert', () => {
  // Patient cannot assign any non-standard priority
  assert.equal(canRoleAssignPriorityCategory('Patient', 'senior', DEFAULT_PRIORITY_POLICY).ok, false);
  assert.equal(canRoleAssignPriorityCategory('Patient', 'emergency', DEFAULT_PRIORITY_POLICY).ok, false);

  // Receptionist can assign non-clinical categories, blocked from clinical tiers
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'senior', DEFAULT_PRIORITY_POLICY).ok, true);
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'pregnant', DEFAULT_PRIORITY_POLICY).ok, true);
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'accessibility', DEFAULT_PRIORITY_POLICY).ok, true);
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'followup_urgent', DEFAULT_PRIORITY_POLICY).ok, false);
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'emergency', DEFAULT_PRIORITY_POLICY).ok, false);

  // Admin policy disabling reception non-clinical priority blocks Receptionist
  const noRecPolicy = {
    ...DEFAULT_PRIORITY_POLICY,
    allow_reception_non_clinical_priority: false,
  };
  assert.equal(canRoleAssignPriorityCategory('Receptionist', 'senior', noRecPolicy).ok, false);

  // Doctor & Admin can assign clinical tiers
  assert.equal(canRoleAssignPriorityCategory('Doctor', 'followup_urgent', DEFAULT_PRIORITY_POLICY).ok, true);
  assert.equal(canRoleAssignPriorityCategory('Doctor', 'emergency', DEFAULT_PRIORITY_POLICY).ok, true);
  assert.equal(canRoleAssignPriorityCategory('Admin', 'emergency', DEFAULT_PRIORITY_POLICY).ok, true);

  // Wait aging alert
  const nowMs = Date.parse('2026-12-28T11:00:00.000Z');
  assert.equal(
    isWaitAgingAlert(
      { queue_status: 'Waiting', issued_at: new Date(nowMs - 50 * 60000).toISOString() },
      DEFAULT_PRIORITY_POLICY,
      nowMs,
    ),
    true,
  );
  assert.equal(
    isWaitAgingAlert(
      { queue_status: 'Waiting', issued_at: new Date(nowMs - 10 * 60000).toISOString() },
      DEFAULT_PRIORITY_POLICY,
      nowMs,
    ),
    false,
  );
  assert.equal(
    isWaitAgingAlert(
      { queue_status: 'Completed', issued_at: new Date(nowMs - 120 * 60000).toISOString() },
      DEFAULT_PRIORITY_POLICY,
      nowMs,
    ),
    false,
  );
});

test('Push Notifications: validates HTTPS public endpoints strictly & enforces owner scoping', () => {
  // Reject non-HTTPS and private/loopback/link-local targets
  assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isValidPushEndpoint('https://localhost/push'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1/push'), false);
  assert.equal(isValidPushEndpoint('https://10.0.0.5/push'), false);
  assert.equal(isValidPushEndpoint('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isValidPushEndpoint('https://192.168.1.10/push'), false);
  assert.equal(isValidPushEndpoint('https://172.16.0.1/push'), false);
  assert.equal(isValidPushEndpoint('not-a-url'), false);

  // Accept valid HTTPS push service hosts
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/test-123'), true);
  assert.equal(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true);

  // Owner-scoped lifecycle
  const ownerA = hashOwnerKey('owner-a-secret');
  const ownerB = hashOwnerKey('owner-b-secret');
  const endpoint = 'https://fcm.googleapis.com/fcm/send/phase1-test-endpoint';
  upsertPushSubscription({
    endpoint,
    p256dh: 'test-p256dh-key-123456',
    auth: 'test-auth-key-123456',
    ownerHash: ownerA,
    ownerType: 'tracking',
    preferences: { turn_approaching: false },
  });

  // Other owner cannot update or delete owner A's subscription
  assert.equal(updateSubscriptionPreferences(endpoint, ownerB, { turn_approaching: true }), null);
  assert.equal(removePushSubscription(endpoint, ownerB), false);

  // Owner A can update and delete
  const updated = updateSubscriptionPreferences(endpoint, ownerA, { turn_approaching: true });
  assert.ok(updated);
  assert.equal(updated.preferences.turn_approaching, true);

  // Emitted notification sanitizes unsafe URLs and keeps capabilities honest
  const ntf = emitQueueNotification({
    ownerHash: ownerA,
    eventType: 'called_by_doctor',
    tokenNumber: 'GM-099',
    title: 'Token GM-099 Called',
    body: 'Please proceed to consultation room.',
    url: '//evil.example/phish',
  });
  assert.equal(ntf.url, '/');
  assert.equal(listInAppNotificationsForOwner(ownerA).length >= 1, true);
  assert.equal(listInAppNotificationsForOwner(ownerB).length, 0);

  assert.equal(removePushSubscription(endpoint, ownerA), true);

  const caps = getPushCapabilities(true);
  assert.equal(caps.sms_whatsapp_enabled, false);
});

test('Service Worker avoids caching /api/* routes', () => {
  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const swSource = fs.readFileSync(swPath, 'utf8');
  assert.ok(swSource.includes("addEventListener('push'"));
  assert.ok(swSource.includes("addEventListener('notificationclick'"));
  // API routes must return before any fetch handler cache strategy is applied.
  const apiGuard = swSource.indexOf('if (isApiOrSensitivePath(url)) return;');
  const cacheStrategy = swSource.indexOf('event.respondWith(', apiGuard);
  assert.ok(apiGuard >= 0, 'missing network-only API route guard');
  assert.ok(cacheStrategy > apiGuard, 'API guard must run before cache strategies');
});
