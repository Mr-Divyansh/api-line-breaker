import { Clock, Stethoscope, Users } from 'lucide-react';
import type { EtaBreakdown } from '../lib/smartEta';

interface SmartEtaCardProps {
  eta: EtaBreakdown;
  compact?: boolean;
}

const CONFIDENCE_LABEL: Record<EtaBreakdown['confidence'], string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Baseline estimate',
};

const CONFIDENCE_STYLE: Record<EtaBreakdown['confidence'], string> = {
  high: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-700/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  medium: 'border-sky-200 bg-sky-50 text-[#1769E0] dark:border-sky-700/50 dark:bg-sky-950/40 dark:text-sky-200',
  low: 'border-slate-200 bg-slate-100 text-[#475569] dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#CBD5E1]',
};

export function SmartEtaCard({ eta, compact = false }: SmartEtaCardProps) {
  const rangeText =
    eta.estimated_wait_mins <= 0
      ? 'Now'
      : eta.min_wait_mins === eta.max_wait_mins
        ? `~${eta.estimated_wait_mins} min`
        : `${eta.min_wait_mins}–${eta.max_wait_mins} min`;

  return (
    <div
      className={`rounded-2xl border border-sky-200/80 bg-sky-50/55 dark:border-[#2B3B52] dark:bg-[#0E192A] ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#1769E0] dark:text-[#55D6E8]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#123B66] dark:text-[#F3F6FC]">
            Smart Estimated Wait
          </span>
        </div>
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${CONFIDENCE_STYLE[eta.confidence]}`}
        >
          {CONFIDENCE_LABEL[eta.confidence]}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-2xl font-extrabold text-[#123B66] dark:text-white tabular-nums">
          {rangeText}
        </span>
        {eta.estimated_wait_mins > 0 && (
          <span className="text-xs font-medium text-[#64748B] dark:text-[#9FB0C7]">
            midpoint ~{eta.estimated_wait_mins} min
          </span>
        )}
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#B7C4D8]">
        {eta.explanation}
      </p>

      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-sky-200/60 pt-2.5 text-[11px] text-[#475569] dark:border-[#24344C] dark:text-[#9FB0C7]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-[#1769E0] dark:text-[#55D6E8]" />
            <strong className="font-semibold text-[#123B66] dark:text-white tabular-nums">
              {eta.patients_ahead}
            </strong>{' '}
            ahead
          </span>
          <span className="inline-flex items-center gap-1">
            <Stethoscope className="h-3.5 w-3.5 text-[#1769E0] dark:text-[#55D6E8]" />
            <strong className="font-semibold text-[#123B66] dark:text-white tabular-nums">
              {eta.active_doctors}
            </strong>{' '}
            active {eta.active_doctors === 1 ? 'doctor' : 'doctors'}
          </span>
          <span>
            Pace:{' '}
            <strong className="font-semibold text-[#123B66] dark:text-white tabular-nums">
              {eta.effective_avg_mins}m
            </strong>
            {eta.sample_count >= 2 ? ` (${eta.sample_count} visits)` : ' (dept default)'}
          </span>
        </div>
      )}
    </div>
  );
}
