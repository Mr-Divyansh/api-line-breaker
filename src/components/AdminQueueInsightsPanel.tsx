import { useCallback, useEffect, useState } from 'react';
import { Activity, Clock, Loader2, RefreshCw, UserCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { DoctorWorkloadRow, PeakHourAnalysisResult } from '../lib/queueIntelligence';

export function AdminQueueInsightsPanel() {
  const [workloads, setWorkloads] = useState<DoctorWorkloadRow[]>([]);
  const [peaks, setPeaks] = useState<PeakHourAnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wl, pk] = await Promise.all([
        apiRequest<DoctorWorkloadRow[]>('/analytics/workload'),
        apiRequest<PeakHourAnalysisResult>('/analytics/peak-hours'),
      ]);
      setWorkloads(wl);
      setPeaks(pk);
    } catch {
      // keep existing UI calm
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReassignDoctor = async (doc: DoctorWorkloadRow) => {
    setBusyDocId(doc.doctor_id);
    setNotice(null);
    try {
      const res = await apiRequest<{ reassigned_count: number; skipped_count: number; token_numbers: string[] }>(
        `/queues/doctors/${encodeURIComponent(doc.doctor_id)}/reassign-unavailable`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: `${doc.doctor_name} marked ${doc.availability_status}` }),
        },
      );
      setNotice(
        res.reassigned_count > 0
          ? `Reassigned ${res.reassigned_count} token(s) (${res.token_numbers.join(', ')}) within ${doc.department_name}.`
          : `No eligible replacement available in ${doc.department_name} (${res.skipped_count} kept in queue).`,
      );
      await load();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to reassign tokens.');
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Peak Hour Detection */}
      <div className="lg:col-span-6 bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#1769E0]" />
            Peak Hour Detection
          </h3>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs text-[#64748B] hover:text-[#1769E0] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading && !peaks ? (
          <div className="py-6 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[#1769E0]" />
          </div>
        ) : peaks ? (
          <>
            <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#0E192A] border border-slate-200/80 dark:border-[#24344C] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#64748B] dark:text-[#9FB0C7]">Peak OPD Window</span>
                <span className="font-mono font-bold text-[#123B66] dark:text-[#F3F6FC]">
                  {peaks.insufficient_data ? 'Insufficient data' : peaks.peak_window}
                </span>
              </div>
              {peaks.insights.map((line, i) => (
                <p key={i} className="text-[#475569] dark:text-[#CBD5E1]">
                  {line}
                </p>
              ))}
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto overscroll-contain pr-1">
              {peaks.departments.map((d) => (
                <div
                  key={d.department_id}
                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-[#24344C] last:border-0"
                >
                  <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC] truncate">
                    {d.department_name}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B] dark:text-[#9FB0C7] shrink-0">
                    {d.insufficient_data ? `${d.total_tokens} visits (low sample)` : `${d.peak_hour_label} (${d.peak_count})`}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Doctor Workload & Safe Same-Department Reassignment */}
      <div className="lg:col-span-6 bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#16A36A]" />
            Doctor Workload & Reassignment
          </h3>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#9FB0C7]">
            Same-dept only
          </span>
        </div>

        {notice && (
          <p className="text-xs rounded-lg bg-[#EAF3FF] dark:bg-[#1769E0]/15 text-[#123B66] dark:text-[#BFDBFE] px-3 py-2">
            {notice}
          </p>
        )}

        <div className="space-y-2 max-h-56 overflow-y-auto overscroll-contain pr-1">
          {workloads.map((w) => (
            <div
              key={w.doctor_id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-[#24344C] px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-[#123B66] dark:text-[#F3F6FC] truncate">
                  {w.doctor_name}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7] truncate">
                  {w.department_name} · {w.availability_status}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0E192A] text-[#334155] dark:text-[#E2E8F0]">
                  {w.active_load} active
                </span>
                {w.load_status === 'unavailable' && w.waiting_count + w.called_count > 0 && (
                  <button
                    type="button"
                    disabled={busyDocId === w.doctor_id}
                    onClick={() => void handleReassignDoctor(w)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1769E0] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <UserCheck className="w-3 h-3" />
                    Reassign
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
