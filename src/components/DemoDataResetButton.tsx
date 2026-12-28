import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';

interface DemoDataResetButtonProps {
  onReset: () => Promise<void> | void;
  variant?: 'sidebar' | 'card' | 'subtle';
  label?: string;
}

export function DemoDataResetButton({
  onReset,
  variant = 'card',
  label = 'DEMO DATA RESET',
}: DemoDataResetButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy]);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReset();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset demo data.');
    } finally {
      setBusy(false);
    }
  };

  const triggerClass =
    variant === 'sidebar'
      ? 'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold tracking-wide text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 transition-colors cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-wide text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 border border-amber-300/80 dark:border-amber-700/60 transition-colors cursor-pointer'
        : 'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold tracking-wide text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-950/80 border border-amber-300 dark:border-amber-700/70 transition-colors cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className={triggerClass}
      >
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-reset-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setOpen(false);
          }}
          className="fixed inset-0 z-[120] bg-[#050C1A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-6 shadow-2xl space-y-4 text-[#172B4D] dark:text-[#F3F6FC]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h3 id="demo-reset-title" className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC]">
                    Confirm DEMO DATA RESET
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                    Local Browser Database (IndexedDB)
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close reset confirmation"
                onClick={() => !busy && setOpen(false)}
                className="p-1 rounded text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1B2B45] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              This will wipe all locally saved demo appointments, queue tokens, status updates, patient-doctor messages, and demo notifications in this browser, and restore the fresh default seed dataset. Your Light/Dark theme preference will be kept.
            </p>
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-lg p-2.5">
              Normal logout never resets demo data. Only use this button when you want a completely fresh testing state.
            </p>

            {error && (
              <p className="text-xs font-medium text-[#DC4545] dark:text-[#FCA5A5]">{error}</p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] bg-slate-100 dark:bg-[#1B2B45] hover:bg-slate-200 dark:hover:bg-[#243757] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#DC4545] hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Yes, Reset Demo Data
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
