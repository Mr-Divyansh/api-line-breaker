/**
 * Native Browser Notifications, Service Worker & Push Subscription helpers.
 * Zero SMS / WhatsApp APIs. Strictly honors user permission and preferences.
 */

export type NotificationEventType =
  | 'token_generated'
  | 'queue_updated'
  | 'turn_approaching'
  | 'called_by_doctor'
  | 'appointment_reminder'
  | 'department_changed'
  | 'new_staff_message'
  | 'appointment_cancelled';

export type NotificationPreferences = Record<NotificationEventType, boolean>;

export const NOTIFICATION_EVENT_META: readonly {
  id: NotificationEventType;
  label: string;
  description: string;
}[] = [
  { id: 'token_generated', label: 'Token Generated', description: 'When your OPD token is issued.' },
  { id: 'queue_updated', label: 'Queue Updated', description: 'When your queue position changes.' },
  { id: 'turn_approaching', label: 'Turn Approaching', description: 'When 2 or fewer patients remain ahead.' },
  { id: 'called_by_doctor', label: 'Called by Doctor', description: 'When you are called to the room.' },
  { id: 'appointment_reminder', label: 'Appointment Reminder', description: 'Before a scheduled appointment.' },
  { id: 'department_changed', label: 'Department Changed', description: 'If staff updates your department.' },
  { id: 'new_staff_message', label: 'New Staff Message', description: 'When reception or doctor sends a note.' },
  { id: 'appointment_cancelled', label: 'Appointment Cancelled', description: 'If an appointment is cancelled.' },
] as const;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  token_generated: true,
  queue_updated: true,
  turn_approaching: true,
  called_by_doctor: true,
  appointment_reminder: true,
  department_changed: true,
  new_staff_message: true,
  appointment_cancelled: true,
};

export interface StoredLocalNotificationState {
  enabled: boolean;
  preferences: NotificationPreferences;
  subscriptionEndpoint: string | null;
}

export interface BrowserPushCapabilities {
  notificationSupported: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  iosNeedsHomeScreen: boolean;
}

export interface PushServerConfig {
  vapid_configured: boolean;
  vapid_public_key: string | null;
  delivery_mode: string;
  note: string;
  subscription_count?: number;
}

const PREFS_STORAGE_KEY = 'alb_notif_prefs_v1';
const sentEventTags = new Set<string>();

export function detectBrowserPushCapabilities(): BrowserPushCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      notificationSupported: false,
      serviceWorkerSupported: false,
      pushManagerSupported: false,
      permission: 'unsupported',
      iosNeedsHomeScreen: false,
    };
  }
  const notificationSupported = typeof window.Notification === 'function';
  const serviceWorkerSupported = 'serviceWorker' in navigator;
  const pushManagerSupported = 'PushManager' in window;
  const permission: NotificationPermission | 'unsupported' = notificationSupported
    ? window.Notification.permission
    : 'unsupported';

  const ua = navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  return {
    notificationSupported,
    serviceWorkerSupported,
    pushManagerSupported,
    permission,
    iosNeedsHomeScreen: isIos && !isStandalone,
  };
}

export function readNotificationState(): StoredLocalNotificationState {
  if (typeof window === 'undefined') {
    return {
      enabled: false,
      preferences: { ...DEFAULT_NOTIFICATION_PREFS },
      subscriptionEndpoint: null,
    };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        enabled: false,
        preferences: { ...DEFAULT_NOTIFICATION_PREFS },
        subscriptionEndpoint: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredLocalNotificationState>;
    return {
      enabled: Boolean(parsed.enabled),
      preferences: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(parsed.preferences ?? {}),
      },
      subscriptionEndpoint:
        typeof parsed.subscriptionEndpoint === 'string' ? parsed.subscriptionEndpoint : null,
    };
  } catch {
    return {
      enabled: false,
      preferences: { ...DEFAULT_NOTIFICATION_PREFS },
      subscriptionEndpoint: null,
    };
  }
}

export function saveNotificationState(state: StoredLocalNotificationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

/**
 * Displays a native browser notification via Service Worker (or Notification API fallback)
 * ONLY if the user enabled alerts, granted permission, and opted in to that event type.
 * Deduplicates by `tag` so rapid polling never spams the user.
 */
export async function dispatchLocalBrowserNotification(params: {
  eventType: NotificationEventType;
  title: string;
  body: string;
  tag: string;
  url?: string;
  force?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof window.Notification !== 'function') return false;
  if (window.Notification.permission !== 'granted') return false;

  const state = readNotificationState();
  if (!params.force && (!state.enabled || !state.preferences[params.eventType])) {
    return false;
  }
  if (!params.force && sentEventTags.has(params.tag)) {
    return false;
  }
  sentEventTags.add(params.tag);
  if (sentEventTags.size > 120) {
    const first = sentEventTags.values().next().value;
    if (first) sentEventTags.delete(first);
  }

  const safeUrl =
    params.url && params.url.startsWith('/') && !params.url.startsWith('//') ? params.url : '/';

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(params.title, {
        body: params.body,
        icon: '/icon-192.png',
        badge: '/favicon-32x32.png',
        tag: params.tag,
        data: { url: safeUrl },
      });
      return true;
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new window.Notification(params.title, {
      body: params.body,
      icon: '/icon-192.png',
      tag: params.tag,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Attempts to subscribe to real Web Push when server VAPID keys are configured.
 * Returns null gracefully when VAPID keys are not set or PushManager is unavailable.
 */
export async function tryCreatePushSubscription(
  vapidPublicKey: string | null,
): Promise<PushSubscriptionJSON | null> {
  if (!vapidPublicKey) return null;
  if (typeof window === 'undefined' || !('PushManager' in window)) return null;
  try {
    const reg = await registerNotificationServiceWorker();
    if (!reg?.pushManager) return null;
    const existing = await reg.pushManager.getSubscription();
    if (existing) return existing.toJSON();
    const created = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    });
    return created.toJSON();
  } catch {
    return null;
  }
}

export async function unsubscribeBrowserPush(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return null;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    return endpoint;
  } catch {
    return null;
  }
}

export function clearNotificationDedupCache(): void {
  sentEventTags.clear();
}
