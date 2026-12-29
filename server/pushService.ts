import crypto from 'crypto';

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

export function getPublicPushStatus(env: NodeJS.ProcessEnv = process.env) {
  const cfg = getVapidConfig(env);
  const activeCount = Array.from(subscriptionsByHash.values()).filter((s) => s.status === 'active').length;
  const expiredCount = Array.from(subscriptionsByHash.values()).filter((s) => s.status === 'expired').length;
  return {
    configured: cfg.configured,
    public_key: cfg.configured ? cfg.publicKey : null,
    active_subscriptions: activeCount,
    expired_subscriptions: expiredCount,
    message: cfg.configured
      ? 'Web Push VAPID keys are configured. Real delivery requires an active push transport provider.'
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
  transport?: PushTransportAdapter;
  env?: NodeJS.ProcessEnv;
}): Promise<PushDispatchResult[]> {
  const subs = listUserPushSubscriptions(params.userId).filter((s) => s.status === 'active');
  if (subs.length === 0) return [];

  const cfg = getVapidConfig(params.env);
  if (!cfg.configured || !cfg.publicKey || !cfg.privateKey || !cfg.subject || !params.transport) {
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
      const resp = await params.transport.send(sub, payload, {
        publicKey: cfg.publicKey,
        privateKey: cfg.privateKey,
        subject: cfg.subject,
      });
      if (resp.ok) {
        sub.updated_at = new Date().toISOString();
        sub.last_error = null;
        results.push({
          subscription_id: sub.id,
          delivery_status: 'submitted_to_provider',
        });
      } else if (resp.statusCode === 404 || resp.statusCode === 410) {
        sub.status = 'expired';
        sub.failure_count += 1;
        sub.last_error = `Push endpoint expired (HTTP ${resp.statusCode})`;
        sub.updated_at = new Date().toISOString();
        results.push({
          subscription_id: sub.id,
          delivery_status: 'expired_subscription',
          error: sub.last_error,
        });
      } else {
        sub.failure_count += 1;
        sub.last_error = resp.error || `Provider returned HTTP ${resp.statusCode ?? 500}`;
        sub.updated_at = new Date().toISOString();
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
