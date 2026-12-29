import crypto from 'crypto';
import { createRequire } from 'module';
import type * as WebPushTypes from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushTypes;

export type DeliveryStatus =
  | 'pending'
  | 'saved_in_app'
  | 'submitted_to_provider'
  | 'failed'
  | 'expired_subscription'
  | 'provider_not_configured';

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface StoredPushSubscription {
  id: string;
  user_id: string;
  user_role: 'Patient' | 'Receptionist' | 'Doctor' | 'Admin';
  endpoint: string;
  endpoint_hash: string;
  keys: PushSubscriptionKeys;
  status: 'active' | 'expired';
  failure_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface PushDispatchResult {
  subscription_id: string;
  delivery_status: DeliveryStatus;
  error?: string;
}

export interface PushTransportAdapter {
  send(
    subscription: StoredPushSubscription,
    payload: string,
    vapid: { publicKey: string; privateKey: string; subject: string },
  ): Promise<{ ok: boolean; statusCode?: number; error?: string }>;
}

const subscriptionsByHash = new Map<string, StoredPushSubscription>();

export function hashSubscriptionEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint.trim(), 'utf8').digest('hex');
}

export function getVapidConfig(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  publicKey: string | null;
  privateKey: string | null;
  subject: string | null;
} {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() || null;
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || null;
  const subject = env.VAPID_SUBJECT?.trim() || null;
  return {
    configured: Boolean(publicKey && privateKey && subject),
    publicKey,
    privateKey,
    subject,
  };
}

export function isWebPushTransportAvailable(): boolean {
  return typeof webpush?.sendNotification === 'function';
}

export function createWebPushTransport(): PushTransportAdapter {
  return {
    async send(subscription, payload, vapid) {
      try {
        webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
        const res = await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.keys.p256dh,
              auth: subscription.keys.auth,
            },
          },
          payload,
          { TTL: 300 },
        );
        const statusCode = res?.statusCode ?? 201;
        return { ok: statusCode >= 200 && statusCode < 300, statusCode };
      } catch (err) {
        const pushErr = err as { statusCode?: number; body?: string; message?: string };
        return {
          ok: false,
          statusCode: pushErr?.statusCode,
          error: pushErr?.body || pushErr?.message || 'Web Push delivery failed.',
        };
      }
    },
  };
}

export function isValidPushKeys(keys: PushSubscriptionKeys): boolean {
  if (!keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return false;
  const p256dh = keys.p256dh.trim();
  const auth = keys.auth.trim();
  const base64UrlRe = /^[A-Za-z0-9\-_+=]+$/;
  return (
    p256dh.length >= 20 &&
    p256dh.length <= 300 &&
    auth.length >= 8 &&
    auth.length <= 150 &&
    base64UrlRe.test(p256dh) &&
    base64UrlRe.test(auth)
  );
}

export interface NotificationPreferenceFilter {
  enabled: boolean;
  browser_push_enabled: boolean;
  queue_updates: boolean;
  messages: boolean;
  appointments: boolean;
  reassignments: boolean;
}

export function isPushAllowedByPreferences(
  kind: 'message' | 'status' | 'appointment' | 'reassignment' | 'system',
  prefs?: NotificationPreferenceFilter | null,
): boolean {
  if (!prefs) return false;
  if (!prefs.enabled || !prefs.browser_push_enabled) return false;
  switch (kind) {
    case 'message':
      return prefs.messages;
    case 'status':
      return prefs.queue_updates;
    case 'appointment':
      return prefs.appointments;
    case 'reassignment':
      return prefs.reassignments;
    case 'system':
      return true;
    default:
      return false;
  }
}

export function getPublicPushStatus(env: NodeJS.ProcessEnv = process.env) {
  const cfg = getVapidConfig(env);
  const transportReady = isWebPushTransportAvailable();
  const activeCount = Array.from(subscriptionsByHash.values()).filter((s) => s.status === 'active').length;
  const expiredCount = Array.from(subscriptionsByHash.values()).filter((s) => s.status === 'expired').length;
  return {
    configured: cfg.configured && transportReady,
    vapid_configured: cfg.configured,
    transport_available: transportReady,
    public_key: cfg.configured ? cfg.publicKey : null,
    active_subscriptions: activeCount,
    expired_subscriptions: expiredCount,
    message:
      cfg.configured && transportReady
        ? 'Web Push VAPID keys and web-push transport are configured.'
        : 'Web Push VAPID keys are not configured. Notifications are saved reliably in-app only.',
  };
}

export function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block loopback and private ranges to prevent SSRF via spoofed subscription endpoints
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function savePushSubscription(params: {
  userId: string;
  userRole: 'Patient' | 'Receptionist' | 'Doctor' | 'Admin';
  endpoint: string;
  keys: PushSubscriptionKeys;
}): StoredPushSubscription {
  const endpointHash = hashSubscriptionEndpoint(params.endpoint);
  const nowIso = new Date().toISOString();
  const existing = subscriptionsByHash.get(endpointHash);
  const record: StoredPushSubscription = {
    id: existing?.id ?? `psub-${crypto.randomBytes(6).toString('hex')}`,
    user_id: params.userId,
    user_role: params.userRole,
    endpoint: params.endpoint.trim(),
    endpoint_hash: endpointHash,
    keys: {
      p256dh: params.keys.p256dh.trim(),
      auth: params.keys.auth.trim(),
    },
    status: 'active',
    failure_count: 0,
    last_error: null,
    created_at: existing?.created_at ?? nowIso,
    updated_at: nowIso,
  };
  subscriptionsByHash.set(endpointHash, record);
  return record;
}

export function removePushSubscription(userId: string, endpoint: string): boolean {
  const hash = hashSubscriptionEndpoint(endpoint);
  const existing = subscriptionsByHash.get(hash);
  if (!existing || existing.user_id !== userId) return false;
  return subscriptionsByHash.delete(hash);
}

export function listUserPushSubscriptions(userId: string): StoredPushSubscription[] {
  return Array.from(subscriptionsByHash.values()).filter((s) => s.user_id === userId);
}

/**
 * Restores persisted push subscriptions from PostgreSQL into memory on server startup.
 */
export function hydratePushSubscriptions(records: StoredPushSubscription[]): number {
  subscriptionsByHash.clear();
  for (const rec of records) {
    if (!rec.endpoint_hash || !rec.endpoint || !rec.keys?.p256dh || !rec.keys?.auth) continue;
    subscriptionsByHash.set(rec.endpoint_hash, {
      ...rec,
      keys: { p256dh: rec.keys.p256dh, auth: rec.keys.auth },
    });
  }
  return subscriptionsByHash.size;
}

/**
 * Dispatches notifications to a user's active push subscriptions using an injected transport.
 * Never fabricates confirmed delivery: reports `provider_not_configured` when VAPID keys
 * or a real transport adapter are absent, and marks 404/410 responses as `expired_subscription`.
 */
export async function dispatchWebPushToUser(params: {
  userId: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?: 'message' | 'status' | 'appointment' | 'reassignment' | 'system';
  preferences?: NotificationPreferenceFilter | null;
  transport?: PushTransportAdapter;
  onSubscriptionUpdated?: (subscription: StoredPushSubscription) => void | Promise<void>;
  env?: NodeJS.ProcessEnv;
}): Promise<PushDispatchResult[]> {
  if (params.preferences !== undefined && params.kind && !isPushAllowedByPreferences(params.kind, params.preferences)) {
    return [];
  }
  const subs = listUserPushSubscriptions(params.userId).filter((s) => s.status === 'active');
  if (subs.length === 0) return [];

  const cfg = getVapidConfig(params.env);
  const activeTransport =
    params.transport ?? (cfg.configured && isWebPushTransportAvailable() ? createWebPushTransport() : null);
  if (!cfg.configured || !cfg.publicKey || !cfg.privateKey || !cfg.subject || !activeTransport) {
    return subs.map((s) => ({
      subscription_id: s.id,
      delivery_status: 'provider_not_configured' as const,
      error: cfg.configured
        ? 'No Web Push encryption/delivery transport configured in this runtime.'
        : 'VAPID keys are not configured.',
    }));
  }

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.url ?? '/',
    tag: params.tag ?? 'api-line-breaker',
    sent_at: new Date().toISOString(),
  });

  const results: PushDispatchResult[] = [];
  for (const sub of subs) {
    try {
      const resp = await activeTransport.send(sub, payload, {
        publicKey: cfg.publicKey,
        privateKey: cfg.privateKey,
        subject: cfg.subject,
      });
      if (resp.ok) {
        sub.updated_at = new Date().toISOString();
        sub.last_error = null;
        await params.onSubscriptionUpdated?.(sub);
        results.push({
          subscription_id: sub.id,
          delivery_status: 'submitted_to_provider',
        });
      } else if (resp.statusCode === 404 || resp.statusCode === 410) {
        sub.status = 'expired';
        sub.failure_count += 1;
        sub.last_error = `Push endpoint expired (HTTP ${resp.statusCode})`;
        sub.updated_at = new Date().toISOString();
        await params.onSubscriptionUpdated?.(sub);
        results.push({
          subscription_id: sub.id,
          delivery_status: 'expired_subscription',
          error: sub.last_error,
        });
      } else {
        sub.failure_count += 1;
        sub.last_error = resp.error || `Provider returned HTTP ${resp.statusCode ?? 500}`;
        sub.updated_at = new Date().toISOString();
        await params.onSubscriptionUpdated?.(sub);
        results.push({
          subscription_id: sub.id,
          delivery_status: 'failed',
          error: sub.last_error,
        });
      }
    } catch (err) {
      sub.failure_count += 1;
      sub.last_error = err instanceof Error ? err.message : 'Push dispatch error';
      sub.updated_at = new Date().toISOString();
      await params.onSubscriptionUpdated?.(sub);
      results.push({
        subscription_id: sub.id,
        delivery_status: 'failed',
        error: sub.last_error,
      });
    }
  }
  return results;
}

export function clearPushSubscriptionsForTest(): void {
  subscriptionsByHash.clear();
}
