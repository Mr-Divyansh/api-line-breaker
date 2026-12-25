import React from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Stethoscope,
  TicketCheck,
  XCircle,
} from 'lucide-react';
import type { TokenStatus } from '../../types';

interface QueueProgressTrackerProps {
  status: TokenStatus;
  issuedAt?: string;
  calledAt?: string | null;
  completedAt?: string | null;
}

const STAGES = [
  { num: '01', label: 'Registered', icon: TicketCheck },
  { num: '02', label: 'Waiting in Queue', icon: Clock },
  { num: '03', label: 'Now Serving', icon: Stethoscope },
  { num: '04', label: 'Completed', icon: Check },
];

export const QueueProgressTracker: React.FC<QueueProgressTrackerProps> = ({
  status,
  issuedAt,
  calledAt,
  completedAt,
}) => {
  const isCancelledLike = status === 'Cancelled' || status === 'No Show';
  const isSkipped = status === 'Skipped';

  // Determine active stage index (0-based)
  let activeStageIdx = 1; // Waiting
  if (status === 'Waiting') activeStageIdx = 1;
  else if (status === 'Called' || status === 'In Consultation') activeStageIdx = 2;
  else if (status === 'Completed') activeStageIdx = 3;

  const progressWidthPct =
    status === 'Completed'
      ? 100
      : activeStageIdx === 2
        ? 66.6
        : activeStageIdx === 1
          ? 33.3
          : 0;

  if (isCancelledLike) {
    return (
      <div
        className="rounded-2xl border border-rose-200/80 bg-rose-50/60 p-5"
        aria-label={`Queue progress halted: ${status}`}
      >
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[14px] font-bold text-rose-900">
                Queue Progress Stopped — {status}
              </p>
              <p className="mt-0.5 text-[12.5px] text-rose-800/80">
                {status === 'Cancelled'
                  ? 'This token was cancelled after registration and is no longer waiting in the queue.'
                  : 'This token expired after the arrival window. Please speak with Reception to re-queue.'}
              </p>
            </div>
          </div>
          {completedAt && (
            <span className="shrink-0 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-rose-700 border border-rose-200">
              Closed {new Date(completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isSkipped && (
        <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-[12.5px] font-medium text-violet-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-violet-600" />
          Token is temporarily skipped. Please contact Reception to return to the active queue.
        </div>
      )}

      {/* Desktop / Tablet horizontal connected progress bar */}
      <div className="relative pt-1">
        {/* Background track line (hidden on mobile stacked view) */}
        <div
          aria-hidden="true"
          className="absolute left-[12.5%] right-[12.5%] top-[25px] hidden h-1 rounded-full bg-sky-100 sm:block"
        />
        {/* Active animated fill line */}
        <div
          aria-hidden="true"
          className="absolute left-[12.5%] top-[25px] hidden h-1 rounded-full bg-gradient-to-r from-[#0F2B5B] via-[#1677F2] to-[#06B6D4] transition-all duration-700 ease-out sm:block"
          style={{ width: `${(progressWidthPct * 0.75).toFixed(1)}%` }}
        />

        <ol className="relative grid grid-cols-1 gap-3 sm:grid-cols-4 sm:gap-2">
          {STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isCompleted =
              status === 'Completed' ? idx <= 3 : idx < activeStageIdx;
            const isActive = status !== 'Completed' && idx === activeStageIdx;

            const hintTime =
              idx === 0 && issuedAt
                ? new Date(issuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : idx === 2 && calledAt
                  ? new Date(calledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : idx === 3 && completedAt
                    ? new Date(completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : null;

            return (
              <li
                key={stage.num}
                aria-current={isActive ? 'step' : undefined}
                className={`flex items-center gap-3 rounded-xl p-2.5 transition-colors sm:flex-col sm:items-center sm:p-1 sm:text-center ${
                  isActive
                    ? 'bg-sky-50/90 sm:bg-transparent'
                    : 'bg-transparent'
                }`}
              >
                <div
                  className={`relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-500 ${
                    isCompleted
                      ? 'border-[#1677F2] bg-[#1677F2] text-white shadow-sm'
                      : isActive
                        ? 'border-cyan-500 bg-white text-cyan-600 shadow-[0_0_0_5px_rgba(6,182,212,0.16)]'
                        : 'border-sky-200 bg-white text-slate-400'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-5 w-5" strokeWidth={2.5} />
                  ) : (
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  )}
                </div>

                <div className="min-w-0 sm:mt-2.5">
                  <p
                    className={`text-[10.5px] font-bold uppercase tracking-wider ${
                      isCompleted || isActive ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  >
                    {stage.num}
                  </p>
                  <p
                    className={`text-[13px] font-bold leading-tight ${
                      isCompleted
                        ? 'text-[#0F2B5B]'
                        : isActive
                          ? 'text-cyan-800'
                          : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {isCompleted
                      ? hintTime || 'Done'
                      : isActive
                        ? status === 'Waiting'
                          ? 'In progress'
                          : 'Active now'
                        : 'Pending'}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
