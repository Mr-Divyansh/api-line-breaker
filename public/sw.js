// API Line Breaker Service Worker — Safe Static Shell Caching, Update Lifecycle & Web Push
// SECURITY: Never caches /api/*, authentication routes, private tracking URLs,
// patient messages, appointments, notification history, or session data.

const SW_VERSION = 'v2.1.0';
const CACHE_PREFIX = 'alb-static-shell-';
const SHELL_CACHE = `${CACHE_PREFIX}${SW_VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRECACHE_STATIC_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon.svg',
  '/favicon-32x32.png',
];

const PRIVATE_HTML_PREFIXES = [
  '/track',
  '/patient',
  '/reception',
  '/doctor',
  '/admin',
  '/login',
];

const PUBLIC_STATIC_PATHS = new Set(PRECACHE_STATIC_ASSETS);

function isApiOrSensitivePath(url) {
  const pathname = url.pathname.toLowerCase();
  if (pathname === '/api' || pathname.startsWith('/api/')) return true;
  if (url.searchParams.has('track')) return true;
  return false;
}

function isPrivateHtmlRoute(url) {
  const pathname = url.pathname.toLowerCase();
  if (url.searchParams.has('track')) return true;
  return PRIVATE_HTML_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isCacheableStaticAsset(url) {
  const pathname = url.pathname;
  if (PUBLIC_STATIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/assets/')) {
    return /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff|woff2)$/i.test(pathname);
  }
  return false;
}

function isSafeToStore(response) {
  if (!response || !response.ok || response.type !== 'basic') return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  return true;
}

function sanitizeInternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  return rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';
}

// Install: pre-cache only public static shell assets.
// Do NOT call skipWaiting() aggressively so active sessions are never interrupted mid-flow.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_STATIC_ASSETS)),
  );
});

// Explicit activation signal sent when the user chooses to refresh into a waiting SW update.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Activate: remove outdated API Line Breaker shell caches and claim open tabs cleanly.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Fetch: strictly network-only for /api/* and non-GET requests; safe cache-first for static assets;
// network-first with offline fallback page for navigations (never caches private routes or live queues).
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin HTTP(S) requests; leave third-party origins untouched.
  if (url.origin !== self.location.origin) return;

  // CRITICAL: Leave all /api/* and tracking query requests strictly network-only.
  if (isApiOrSensitivePath(url)) return;

  // Navigation requests: always try network first, never cache private HTML, fall back to offline.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        const fallback = await cache.match(OFFLINE_URL);
        if (fallback) return fallback;
        return new Response(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Offline — API Line Breaker</title></head><body><h1>You are offline</h1><p>Live hospital queue information requires an internet connection.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        );
      }),
    );
    return;
  }

  // Never cache private HTML responses even on non-navigate fetches.
  if (isPrivateHtmlRoute(url)) return;

  // Cache-first only for explicitly allow-listed public static assets.
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkResponse = await fetch(request);
        if (isSafeToStore(networkResponse)) {
          await cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      }),
    );
  }
});

// Web Push handling (preserved from P1)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'API Line Breaker',
    body: 'Your hospital queue status has been updated.',
    url: '/',
    tag: 'api-line-breaker',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: typeof parsed.title === 'string' ? parsed.title : payload.title,
        body: typeof parsed.body === 'string' ? parsed.body : payload.body,
        url:
          typeof parsed.url === 'string' && parsed.url.startsWith('/') && !parsed.url.startsWith('//')
            ? parsed.url
            : '/',
        tag: typeof parsed.tag === 'string' ? parsed.tag : payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 200);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/icon-192.png',
      badge: '/favicon-32x32.png',
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetUrl = sanitizeInternalUrl(rawUrl);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return undefined;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
