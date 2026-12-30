import crypto from 'crypto';
import { broadcastQueueEvent } from './realtime.ts';

export type NotificationEventType =
  | 'token_generated'
  | 'queue_updated'
  | 'turn_approaching'
  | 'called_by_doctor'
  | 'appointment_reminder'
  | 'department_changed'
  | 'new_staff_message'
  | 'appointment_cancelled';

export interface NotificationPreferences {
  token_generated: boolean;
  queue_updated: boolean;
  turn_approaching: boolean;
  called_by_doctor: boolean;
  appointment_reminder: boolean;
  department_changed: boolean;
  new_staff_message: boolean;
  appointment_cancelled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  token_generated: true,
  queue_updated: true,
  turn_approaching: true,
  called_by_doctor: true,
  appointment_reminder: true,
  department_changed: true,
  new_staff_message: true,
  appointment_cancelled: true,
};

export interface StoredPushSubscription {
  id: string;
  endpoint: string;
  endpoint_hash: string;
  p256dh: string;
  auth: string;
  owner_hash: string; // SHA-256 of tracking credential or user:<id> (never stores raw secret/phone)
  owner_type: 'tracking' | 'user';
  preferences: NotificationPreferences;
  user_agent?: string;
  created_at: string;
  updated_at: string;
}

export interface InAppNotificationItem {
  id: string;
  owner_hash: string;
  event_type: NotificationEventType;
  token_number: string | null;
  title: string;
  body: string;
  url: string;
  is_read: boolean;
  delivery_channel: 'in_app_and_browser_sw' | 'in_app_only';
  created_at: string;
}

const subscriptions = new Map<string, StoredPushSubscription>();
const inAppNotifications: InAppNotificationItem[] = [];
const MAX_IN_APP_NOTIFICATIONS = 250;

export function getVapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject = process.env.VAPID_SUBJECT?.trim() || '';
  const configured = Boolean(publicKey && privateKey);
  return {
    vapid_configured: configured,
    vapid_public_key: publicKey || null,
    vapid_subject_configured: Boolean(subject),
  };
}

export function getPushCapabilities(includeCount = false) {
  const vapid = getVapidConfig();
  return {
    ...vapid,
    sms_whatsapp_enabled: false,
    delivery_mode: vapid.vapid_configured
      ? 'web_push_and_in_app'
      : 'in_app_and_browser_notification_api',
    note: vapid.vapid_configured
      ? 'Server VAPID keys are configured for Web Push delivery.'
      : 'In-app & active-tab browser notifications work immediately. Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT on the server to enable closed-tab Web Push delivery.',
    ...(includeCount ? { subscription_count: subscriptions.size } : {}),
  };
}

export function hashOwnerKey(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim(), 'utf8').digest('hex');
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local')) {
    return true;
  }
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * Validates a browser Push API subscription endpoint strictly:
 * must use https: and point to a public non-loopback host (prevents SSRF).
 */
export function isValidPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function upsertPushSubscription(params: {
  endpoint: string;
  p256dh: string;
  auth: string;
  ownerHash: string;
  ownerType: 'tracking' | 'user';
  preferences?: Partial<NotificationPreferences>;
  userAgent?: string;
}): StoredPushSubscription {
  const endpointHash = hashOwnerKey(params.endpoint);
  const existing = subscriptions.get(endpointHash);
  const nowIso = new Date().toISOString();
  const mergedPrefs: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(existing?.preferences ?? {}),
    ...(params.preferences ?? {}),
  };

  const record: StoredPushSubscription = {
    id: existing?.id ?? `psub-${crypto.randomBytes(8).toString('hex')}`,
    endpoint: params.endpoint,
    endpoint_hash: endpointHash,
    p256dh: params.p256dh,
    auth: params.auth,
    owner_hash: params.ownerHash,
    owner_type: params.ownerType,
    preferences: mergedPrefs,
    user_agent: params.userAgent?.slice(0, 180),
    created_at: existing?.created_at ?? nowIso,
    updated_at: nowIso,
  };
  subscriptions.set(endpointHash, record);
  return record;
}

export function updateSubscriptionPreferences(
  endpoint: string,
  ownerHash: string,
  preferences: Partial<NotificationPreferences>,
): StoredPushSubscription | null {
  const endpointHash = hashOwnerKey(endpoint);
  const existing = subscriptions.get(endpointHash);
  if (!existing || existing.owner_hash !== ownerHash) return null;
  existing.preferences = {
    ...existing.preferences,
    ...preferences,
  };
  existing.updated_at = new Date().toISOString();
  return existing;
}

export function removePushSubscription(endpoint: string, ownerHash: string): boolean {
  const endpointHash = hashOwnerKey(endpoint);
  const existing = subscriptions.get(endpointHash);
  if (!existing || existing.owner_hash !== ownerHash) return false;
  return subscriptions.delete(endpointHash);
}

/**
 * Emits a privacy-safe (zero PII) notification into the in-app feed and notifies
 * connected SSE clients. Never sends fake SMS or WhatsApp messages.
 */
export function emitQueueNotification(params: {
  ownerHash: string;
  eventType: NotificationEventType;
  tokenNumber?: string | null;
  departmentId?: string | null;
  title: string;
  body: string;
  url?: string;
}): InAppNotificationItem {
  const safeUrl = params.url && params.url.startsWith('/') && !params.url.startsWith('//') ? params.url : '/';
  const matchingSubs = [...subscriptions.values()].filter(
    (s) => s.owner_hash === params.ownerHash && s.preferences[params.eventType] !== false,
  );

  const item: InAppNotificationItem = {
    id: `ntf-${crypto.randomBytes(8).toString('hex')}`,
    owner_hash: params.ownerHash,
    event_type: params.eventType,
    token_number: params.tokenNumber ?? null,
    title: params.title,
    body: params.body,
    url: safeUrl,
    is_read: false,
    delivery_channel: matchingSubs.length > 0 ? 'in_app_and_browser_sw' : 'in_app_only',
    created_at: new Date().toISOString(),
  };

  inAppNotifications.unshift(item);
  if (inAppNotifications.length > MAX_IN_APP_NOTIFICATIONS) {
    inAppNotifications.length = MAX_IN_APP_NOTIFICATIONS;
  }

  // Push non-PII signal over existing SSE stream so open tabs refetch safely
  broadcastQueueEvent({
    type: 'queue:updated',
    department_id: params.departmentId ?? null,
    token_number: params.tokenNumber ?? null,
    reason: `notification:${params.eventType}`,
  });

  return item;
}

export function listInAppNotificationsForOwner(ownerHash: string): InAppNotificationItem[] {
  return inAppNotifications.filter((n) => n.owner_hash === ownerHash).slice(0, 30);
}

export function getSubscriptionCount(): number {
  return subscriptions.size;
}
