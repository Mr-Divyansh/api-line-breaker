import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import {
  INSTALL_DISMISS_COOLDOWN_MS,
  isInstallDismissedRecently,
} from '../src/lib/pwa.ts';

interface SwHarness {
  listeners: Record<string, Array<(event: Record<string, unknown>) => void>>;
  storedCaches: Map<string, Map<string, Response>>;
  wasSkipWaitingCalled: () => boolean;
  wasClientsClaimed: () => boolean;
  notifications: Array<{ title: string; options: Record<string, unknown> }>;
  fetchCalls: string[];
  setFetchImpl: (fn: (input: RequestInfo | URL) => Promise<Response>) => void;
}

function loadServiceWorkerHarness(): SwHarness {
  const code = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  const listeners: Record<string, Array<(event: Record<string, unknown>) => void>> = {};
  const storedCaches = new Map<string, Map<string, Response>>();
  const notifications: Array<{ title: string; options: Record<string, unknown> }> = [];
  const fetchCalls: string[] = [];
  let skipWaitingCalled = false;
  let clientsClaimed = false;
  let fetchImpl: (input: RequestInfo | URL) => Promise<Response> = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return new Response(`body:${url}`, {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  };

  const makeCache = (name: string) => {
    if (!storedCaches.has(name)) storedCaches.set(name, new Map());
    const bucket = storedCaches.get(name)!;
    const keyFor = (req: RequestInfo | URL) =>
      typeof req === 'string' ? req : req instanceof URL ? req.pathname + req.search : new URL(req.url).pathname + new URL(req.url).search;
    return {
      addAll: async (urls: string[]) => {
        for (const u of urls) {
          bucket.set(u, new Response(`precached:${u}`, { status: 200 }));
        }
      },
      match: async (req: RequestInfo | URL) => bucket.get(keyFor(req)),
      put: async (req: RequestInfo | URL, res: Response) => {
        bucket.set(keyFor(req), res);
      },
    };
  };

  const cachesApi = {
    open: async (name: string) => makeCache(name),
    keys: async () => [...storedCaches.keys()],
    delete: async (name: string) => storedCaches.delete(name),
  };

  const selfMock = {
    location: { origin: 'https://hospital.example' },
    addEventListener: (type: string, fn: (event: Record<string, unknown>) => void) => {
      listeners[type] = listeners[type] ?? [];
      listeners[type].push(fn);
    },
    skipWaiting: () => {
      skipWaitingCalled = true;
    },
    clients: {
      claim: async () => {
        clientsClaimed = true;
      },
      matchAll: async () => [],
      openWindow: async () => undefined,
    },
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        notifications.push({ title, options });
      },
    },
  };

  const sandbox = {
    self: selfMock,
    caches: cachesApi,
    URL,
    Response,
    fetch: (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetchCalls.push(url);
      return fetchImpl(input);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'public/sw.js' });

  return {
    listeners,
    storedCaches,
    wasSkipWaitingCalled: () => skipWaitingCalled,
    wasClientsClaimed: () => clientsClaimed,
    notifications,
    fetchCalls,
    setFetchImpl: (fn) => {
      fetchImpl = fn;
    },
  };
}

async function dispatchSwEvent(
  harness: SwHarness,
  type: string,
  extra: Record<string, unknown> = {},
): Promise<{ responded: boolean; response?: Response }> {
  let promise: Promise<unknown> | null = null;
  let respondPromise: Promise<Response> | null = null;
  const event = {
    ...extra,
    waitUntil: (p: Promise<unknown>) => {
      promise = p;
    },
    respondWith: (p: Promise<Response>) => {
      respondPromise = p;
    },
  };
  for (const fn of harness.listeners[type] ?? []) {
    fn(event);
  }
  if (promise) await promise;
  if (respondPromise) {
    return { responded: true, response: await respondPromise };
  }
  return { responded: false };
}

test('index.html has exactly one canonical manifest link and valid manifest metadata/icons', () => {
  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const manifestLinks = [...indexHtml.matchAll(/<link[^>]+rel=["']manifest["'][^>]+href=["']([^"']+)["']/gi)];
  assert.equal(manifestLinks.length, 1, 'Expected exactly one <link rel="manifest"> in index.html');
  assert.equal(manifestLinks[0][1], '/manifest.webmanifest');
  assert.match(indexHtml, /<link rel="apple-touch-icon"[^>]+href="\/apple-touch-icon\.png"/);

  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8')) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
  };

  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12);
  assert.match(manifest.theme_color, /^#[0-9a-fA-F]{6}$/);
  assert.match(manifest.background_color, /^#[0-9a-fA-F]{6}$/);

  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  for (const icon of manifest.icons) {
    assert.notEqual(icon.purpose, 'any maskable', 'Do not combine any maskable on unverified icon padding');
    const diskPath = path.resolve('public', icon.src.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing manifest icon ${icon.src}`);
  }
});

test('Service Worker precaches only static shell assets and waits for explicit SKIP_WAITING', async () => {
  const harness = loadServiceWorkerHarness();

  await dispatchSwEvent(harness, 'install');
  assert.equal(harness.wasSkipWaitingCalled(), false, 'Install must not aggressively call skipWaiting()');

  const cacheNames = [...harness.storedCaches.keys()];
  assert.equal(cacheNames.length, 1);
  assert.match(cacheNames[0], /^alb-static-shell-v/);

  const precached = [...harness.storedCaches.get(cacheNames[0])!.keys()];
  assert.ok(precached.includes('/offline.html'));
  assert.ok(precached.includes('/manifest.webmanifest'));
  assert.ok(precached.includes('/icon-192.png'));
  assert.ok(precached.includes('/icon-maskable-192.png'));
  assert.ok(precached.includes('/icon-maskable-512.png'));
  for (const entry of precached) {
    assert.equal(entry.startsWith('/api/'), false);
    assert.equal(entry.startsWith('/track'), false);
    assert.equal(entry.startsWith('/admin'), false);
  }

  await dispatchSwEvent(harness, 'message', { data: { type: 'SKIP_WAITING' } });
  assert.equal(harness.wasSkipWaitingCalled(), true);
});

test('Service Worker activate cleans outdated shell caches and claims clients without touching unrelated caches', async () => {
  const harness = loadServiceWorkerHarness();
  harness.storedCaches.set('alb-static-shell-v2.1.0', new Map());
  harness.storedCaches.set('alb-static-shell-v2.2.0', new Map());
  harness.storedCaches.set('other-app-cache', new Map());

  await dispatchSwEvent(harness, 'activate');
  assert.equal(harness.storedCaches.has('alb-static-shell-v2.1.0'), false);
  assert.equal(harness.storedCaches.has('alb-static-shell-v2.2.0'), true);
  assert.equal(harness.storedCaches.has('other-app-cache'), true);
  assert.equal(harness.wasClientsClaimed(), true);
});

test('Service Worker keeps /api/*, private tracking queries, non-GET, and cross-origin strictly network-only', async () => {
  const harness = loadServiceWorkerHarness();
  await dispatchSwEvent(harness, 'install');

  const bypassedRequests = [
    { method: 'GET', url: 'https://hospital.example/api/v1/health', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/auth/me', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/queues/tokens/CRD-001', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/messages/tok_1', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/appointments', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/notifications', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/api/v1/push/public-key', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/?track=secret123', mode: 'cors' },
    { method: 'POST', url: 'https://hospital.example/assets/app.js', mode: 'cors' },
    { method: 'GET', url: 'https://third-party.example/assets/app.js', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/track/CRED123', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/patient', mode: 'cors' },
    { method: 'GET', url: 'https://hospital.example/admin', mode: 'cors' },
  ];

  for (const req of bypassedRequests) {
    const out = await dispatchSwEvent(harness, 'fetch', { request: req });
    assert.equal(out.responded, false, `Expected SW to bypass ${req.method} ${req.url}`);
  }
});

test('Service Worker caches safe public static assets, skips private/no-store responses, and serves offline.html on failed navigate', async () => {
  const harness = loadServiceWorkerHarness();
  await dispatchSwEvent(harness, 'install');

  const originalTypeDescriptor = Object.getOwnPropertyDescriptor(Response.prototype, 'type');
  Object.defineProperty(Response.prototype, 'type', {
    get() {
      return 'basic';
    },
    configurable: true,
  });

  try {
    const staticReq = { method: 'GET', url: 'https://hospital.example/assets/main-abc.js', mode: 'cors' };
    const first = await dispatchSwEvent(harness, 'fetch', { request: staticReq });
    assert.equal(first.responded, true);
    assert.equal(first.response?.status, 200);

    // Confirm cached when network is offline
    harness.setFetchImpl(async () => {
      throw new Error('offline');
    });
    const second = await dispatchSwEvent(harness, 'fetch', { request: staticReq });
    assert.equal(second.responded, true);
    assert.equal(second.response?.status, 200);

    // Must NOT store Cache-Control: private or no-store responses
    harness.setFetchImpl(async () =>
      new Response('secret', {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store' },
      }),
    );
    const privReq = { method: 'GET', url: 'https://hospital.example/assets/priv-1.js', mode: 'cors' };
    await dispatchSwEvent(harness, 'fetch', { request: privReq });
    const cache = harness.storedCaches.get('alb-static-shell-v2.2.0')!;
    assert.equal(cache.has('/assets/priv-1.js'), false);

    // Navigation offline fallback returns precached /offline.html
    harness.setFetchImpl(async () => {
      throw new Error('network down');
    });
    const navOut = await dispatchSwEvent(harness, 'fetch', {
      request: { method: 'GET', url: 'https://hospital.example/track/ABC-001', mode: 'navigate' },
    });
    assert.equal(navOut.responded, true);
    assert.equal(await navOut.response?.text(), 'precached:/offline.html');
  } finally {
    if (originalTypeDescriptor) {
      Object.defineProperty(Response.prototype, 'type', originalTypeDescriptor);
    }
  }
});

test('Service Worker preserves Web Push handling and sanitizes untrusted URLs', async () => {
  const harness = loadServiceWorkerHarness();
  await dispatchSwEvent(harness, 'push', {
    data: {
      json: () => ({
        title: 'Token Called',
        body: 'Proceed to Room 101',
        url: '//evil.example/phish',
        tag: 'token-call',
      }),
    },
  });
  assert.equal(harness.notifications.length, 1);
  assert.equal(harness.notifications[0].title, 'Token Called');
  assert.equal((harness.notifications[0].options.data as { url: string }).url, '/');
});

test('PWA install dismissal cooldown and UI wiring stay accurate', () => {
  const now = 1_700_000_000_000;
  assert.equal(isInstallDismissedRecently(null, now), false);
  assert.equal(isInstallDismissedRecently(String(now - 60_000), now), true);
  assert.equal(isInstallDismissedRecently(String(now - INSTALL_DISMISS_COOLDOWN_MS - 1), now), false);

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const footerSrc = fs.readFileSync(path.resolve('src/components/PublicFooter.tsx'), 'utf8');
  const shellSrc = fs.readFileSync(path.resolve('src/components/WorkspaceShell.tsx'), 'utf8');
  const offlineHtml = fs.readFileSync(path.resolve('public/offline.html'), 'utf8');

  assert.match(appSrc, /<PwaStatusBanner\s*\/>/);
  assert.match(footerSrc, /<PwaInstallButton\s+variant="footer"\s*\/>/);
  assert.match(shellSrc, /<PwaInstallButton\s+variant="sidebar"\s*\/>/);
  assert.match(offlineHtml, /never cached offline/i);
  assert.match(offlineHtml, /112/);
});
