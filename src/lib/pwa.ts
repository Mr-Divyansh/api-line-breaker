import { useCallback, useEffect, useRef, useState } from 'react';
import { registerNotificationServiceWorker } from './pushClient';

export const INSTALL_DISMISS_STORAGE_KEY = 'alb_pwa_install_dismissed_at';
export const INSTALL_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function isInstallDismissedRecently(
  rawTimestamp: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!rawTimestamp) return false;
  const parsed = Number(rawTimestamp);
  if (!Number.isFinite(parsed) || parsed <= 0) return false;
  return nowMs - parsed < INSTALL_DISMISS_COOLDOWN_MS;
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [justRecovered, setJustRecovered] = useState(false);
  const wasOfflineRef = useRef(!isOnline);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustRecovered(true);
        timer = setTimeout(() => setJustRecovered(false), 4500);
      }
    };
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setJustRecovered(false);
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return { isOnline, justRecovered };
}

export function useServiceWorkerUpdate() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;
    let cleanupUpdateFound: (() => void) | null = null;

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    void registerNotificationServiceWorker().then((reg) => {
      if (!active || !reg) return;

      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
      }

      const handleUpdateFound = () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        const onStateChange = () => {
          if (
            nextWorker.state === 'installed' &&
            navigator.serviceWorker.controller &&
            active
          ) {
            setWaitingWorker(nextWorker);
            setDismissed(false);
          }
        };
        nextWorker.addEventListener('statechange', onStateChange);
      };

      reg.addEventListener('updatefound', handleUpdateFound);
      cleanupUpdateFound = () => reg.removeEventListener('updatefound', handleUpdateFound);
    });

    return () => {
      active = false;
      cleanupUpdateFound?.();
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingWorker]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    updateAvailable: Boolean(waitingWorker) && !dismissed,
    applyUpdate,
    dismissUpdate,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [dismissedRecently, setDismissedRecently] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<'idle' | 'accepted' | 'dismissed'>('idle');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(Boolean(standalone));

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    try {
      setDismissedRecently(
        isInstallDismissedRecently(window.localStorage.getItem(INSTALL_DISMISS_STORAGE_KEY)),
      );
    } catch {
      setDismissedRecently(false);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setLastOutcome('accepted');
      try {
        window.localStorage.removeItem(INSTALL_DISMISS_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setLastOutcome('accepted');
        setIsInstalled(true);
        return true;
      }
      setLastOutcome('dismissed');
      setDismissedRecently(true);
      try {
        window.localStorage.setItem(INSTALL_DISMISS_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt) && !isInstalled && !dismissedRecently,
    isInstalled,
    isIOS,
    lastOutcome,
    install,
  };
}
