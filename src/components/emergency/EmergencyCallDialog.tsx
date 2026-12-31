import React, { useEffect, useState } from 'react';
import { Check, Copy, PhoneCall, ShieldAlert, X } from 'lucide-react';

interface EmergencyCallDialogProps {
  open: boolean;
  contactName: string;
  phoneNumber: string;
  onClose: () => void;
}

export const EmergencyCallDialog: React.FC<EmergencyCallDialogProps> = ({
  open,
  contactName,
  phoneNumber,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-call-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D44]/65 p-4"
    >
      <div className="w-full max-w-md rounded-3xl border border-rose-100 dark:border-[#3A2733] bg-white dark:bg-[#1C2D45] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-[#FF7777]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1.5 text-slate-400 dark:text-[#8B9BB2] transition-colors hover:bg-slate-100 dark:hover:bg-[#16243A] hover:text-slate-600 dark:hover:text-[#F3F6FC] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2
          id="emergency-call-dialog-title"
          className="mt-4 text-[20px] font-extrabold text-[#0F2B5B] dark:text-[#F3F6FC]"
        >
          Call {phoneNumber} — {contactName}?
        </h2>

        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-[#B7C4D8]">
          Continuing will open your device&apos;s phone dialer for{' '}
          <strong className="font-mono text-rose-700 dark:text-[#FF7777]">{phoneNumber}</strong>.
          API Line Breaker does <strong>not</strong> place calls automatically or dispatch emergency services.
        </p>

        {/* Manual dial fallback for laptops / unsupported devices */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#2B3B52] bg-slate-50 dark:bg-[#111C2E] px-4 py-3">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 dark:text-[#8B9BB2]">
              Manual Dial Number
            </p>
            <p className="font-mono text-[20px] font-extrabold text-[#0F2B5B] dark:text-[#F3F6FC]">
              {phoneNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] px-3 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-[#F3F6FC] transition-colors hover:bg-sky-50 dark:hover:bg-[#183B68] hover:text-blue-700 dark:hover:text-[#6EA8FF] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#4FD1A5]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] px-5 py-2.5 text-[13px] font-semibold text-slate-700 dark:text-[#F3F6FC] transition-colors hover:bg-slate-50 dark:hover:bg-[#1C2D45] cursor-pointer"
          >
            Cancel
          </button>
          <a
            href={`tel:${phoneNumber}`}
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_20px_rgba(225,29,72,0.28)] transition-colors hover:bg-rose-700"
          >
            <PhoneCall className="h-4 w-4" />
            Continue ({phoneNumber})
          </a>
        </div>
      </div>
    </div>
  );
};
