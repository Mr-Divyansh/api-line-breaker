import { apiRequest } from './api';

export type BrowserPushPermission = 'unsupported' | 'default' | 'granted' | 'denied';

export function getBrowserPushPermission(): BrowserPushPermission {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  return Notification.permission as BrowserPushPermission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export interface SubscribePushResult {
  ok: boolean;
  permission: BrowserPushPermission;
  status: 'subscribed' | 'provider_not_configured' | 'permission_denied' | 'unsupported' | 'failed';
  message: string;
}

export async function enableBrowserPushSubscription(): Promise<SubscribePushResult> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      status: 'unsupported',
      message: 'This browser does not support Web Push notifications. In-app notifications remain active.',
    };
  }

  let publicKeyPayload: { configured: boolean; public_key: string | null };
  try {
    publicKeyPayload = await apiRequest<{ configured: boolean; public_key: string | null }>('/push/public-key');
  } catch {
    return {
      ok: false,
      permission: getBrowserPushPermission(),
      status: 'provider_not_configured',
      message: 'Server push key is unavailable. Notifications remain saved in-app.',
    };
  }

  if (!publicKeyPayload.configured || !publicKeyPayload.public_key) {
    return {
      ok: false,
      permission: getBrowserPushPermission(),
      status: 'provider_not_configured',
      message: 'Web Push VAPID keys are not configured on the server. Notifications remain saved in-app.',
    };
  }

  const permission = (await Notification.requestPermission()) as BrowserPushPermission;
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      status: 'permission_denied',
      message: 'Browser notification permission was not granted.',
    };
  }

  try {
    const reg = await registerNotificationServiceWorker();
    if (!reg) {
      return {
        ok: false,
        permission,
        status: 'failed',
        message: 'Service Worker could not be registered.',
      };
    }
    const existing = await reg.pushManager.getSubscription();
    const sub =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKeyPayload.public_key),
      }));

    const json = sub.toJSON();
    await apiRequest('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
      }),
    });

    return {
      ok: true,
      permission,
      status: 'subscribed',
      message: 'Browser push subscription saved securely.',
    };
  } catch (err) {
    return {
      ok: false,
      permission,
      status: 'failed',
      message: err instanceof Error ? err.message : 'Unable to register push subscription.',
    };
  }
}

export async function disableBrowserPushSubscription(): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { ok: true, message: 'No active push subscription.' };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => false);
      await apiRequest('/push/subscribe', {
        method: 'DELETE',
        body: JSON.stringify({ endpoint }),
      }).catch(() => undefined);
    }
    return { ok: true, message: 'Browser push subscription removed.' };
  } catch {
    return { ok: false, message: 'Could not remove browser push subscription.' };
  }
}
