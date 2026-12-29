import { useEffect, useState } from 'react';
import { Download, RefreshCw, Smartphone, Wifi, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall, useServiceWorkerUpdate } from '../lib/pwa';

export function PwaStatusBanner() {
  const { isOnline, justRecovered } = useOnlineStatus();
  const { updateAvailable, applyUpdate, dismissUpdate } = useServiceWorkerUpdate();

  if (isOnline && !justRecovered && !updateAvailable) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[120] space-y-2 pointer-events-none">
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-[#2B2212] text-amber-950 dark:text-amber-100 shadow-lg px-4 py-3 flex items-start gap-3"
        >
          <WifiOff aria-hidden="true" className="w-5 h-5 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-bold">You are offline</p>
            <p className="text-xs leading-relaxed text-amber-900/90 dark:text-amber-100/90">
              Live queue status, private tracking links, and messaging require an internet connection. Offline views never show outdated queue numbers as live.
            </p>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold underline underline-offset-2 hover:text-amber-700 dark:hover:text-white cursor-pointer"
            >
              <RefreshCw aria-hidden="true" className="w-3 h-3" />
              Retry connection
            </button>
          </div>
        </div>
      )}

      {isOnline && justRecovered && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-[#102920] text-emerald-950 dark:text-emerald-100 shadow-lg px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold"
        >
          <Wifi aria-hidden="true" className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <span>Back online — live queue syncing has resumed.</span>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-xl border border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#131F33] text-[#0B1428] dark:text-[#F3F6FC] shadow-lg px-4 py-3 flex items-start gap-3"
        >
          <RefreshCw aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5 text-[#1769E0] dark:text-[#55D6E8]" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-semibold">
              A newer version of API Line Breaker is ready.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyUpdate}
                className="px-3 py-1.5 rounded-lg bg-[#1769E0] hover:bg-[#123B66] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Update &amp; Reload
              </button>
              <button
                type="button"
                onClick={dismissUpdate}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#475569] dark:text-[#B7C4D8] hover:bg-slate-100 dark:hover:bg-[#1B2B45] cursor-pointer"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface PwaInstallButtonProps {
  variant?: 'footer' | 'sidebar';
}

export function PwaInstallButton({ variant = 'footer' }: PwaInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) return null;

  const baseCls =
    variant === 'sidebar'
      ? 'w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-white/12 hover:bg-white/20 transition-colors cursor-pointer'
      : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#1769E0] hover:bg-[#1E88FF] transition-colors cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={baseCls}>
        <Download aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          variant === 'sidebar'
            ? baseCls
            : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white/90 bg-white/10 hover:bg-white/18 border border-white/15 transition-colors cursor-pointer'
        }
      >
        <Smartphone aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
        {isIOS ? 'Install on iOS' : 'Install App'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[140] bg-[#050C1A]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-6 shadow-xl text-[#0B1428] dark:text-[#F3F6FC] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="pwa-install-guide-title" className="font-display text-lg font-bold">
                {isIOS ? 'Install on iPhone / iPad' : 'Install API Line Breaker'}
              </h2>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="p-1 rounded-lg text-[#475569] dark:text-[#B7C4D8] hover:bg-slate-100 dark:hover:bg-[#1B2B45] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-[#475569] dark:text-[#B7C4D8] space-y-2 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari&rsquo;s toolbar.</li>
                <li>Scroll down and select <strong>Add to Home Screen</strong>.</li>
                <li>Confirm <strong>Add</strong> to launch API Line Breaker like an app.</li>
              </ol>
            ) : (
              <p className="text-sm text-[#475569] dark:text-[#B7C4D8] leading-relaxed">
                Open your browser&rsquo;s menu and select <strong>Install app</strong> or <strong>Add to Home Screen</strong>. Note that live queue data always requires an active internet connection.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#1769E0] hover:bg-[#123B66] text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
