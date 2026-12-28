import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { apiRequest } from '../lib/api';
import { formatTime, formatWaitMins } from '../lib/format';
import { useQueueRealtime } from '../lib/realtime';
import type { DisplayDepartmentCard } from '../types';

interface DisplayResponse {
  hospital_name: string;
  updated_at: string;
  departments: DisplayDepartmentCard[];
}

interface DisplayScreenViewProps {
  onExit: () => void;
}

export function DisplayScreenView({ onExit }: DisplayScreenViewProps) {
  const [data, setData] = useState<DisplayResponse | null>(null);
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<DisplayResponse>('/display');
      setData(res);
    } catch {
      // retain last good data
    }
  }, []);

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    onEvent: () => {
      void load();
    },
  });

  useEffect(() => {
    load();
    const pollId = setInterval(load, liveConnected ? 15000 : 4000);
    const clockId = setInterval(() => setClock(new Date()), 1000);
    return () => {
      clearInterval(pollId);
      clearInterval(clockId);
    };
  }, [load, liveConnected]);

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const visibleDepartments =
    data?.departments.filter((d) => selectedDept === 'all' || d.department_id === selectedDept) ?? [];

  return (
    <div className="min-h-screen bg-[#0D2A4A] text-white flex flex-col">
      <div className="border-b border-white/15 px-6 lg:px-10 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/75 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Exit
          </button>
          <div className="h-5 w-px bg-white/20 hidden sm:block" />
          <div>
            <BrandLogo size="sm" inverted />
            <p className="text-[11px] text-white/60 mt-0.5">
              Public Waiting-Area Display · Token numbers only (no personal information)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-mono text-xl font-bold tabular-nums leading-none">
              {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-[11px] text-white/60 mt-1">Updated {formatTime(data?.updated_at)}</p>
          </div>
          <button type="button" onClick={load} aria-label="Refresh display" className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button type="button" onClick={toggleFullscreen} aria-label="Toggle fullscreen" className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {data && (
        <div className="px-6 lg:px-10 py-3 border-b border-white/10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDept('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              selectedDept === 'all' ? 'bg-[#1769E0] text-white' : 'text-white/70 hover:bg-white/10'
            }`}
          >
            All Departments
          </button>
          {data.departments.map((d) => (
            <button
              key={d.department_id}
              type="button"
              onClick={() => setSelectedDept(d.department_id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                selectedDept === d.department_id ? 'bg-[#1769E0] text-white' : 'text-white/70 hover:bg-white/10'
              }`}
            >
              {d.department_name}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 p-6 lg:p-10">
        <div
          className={`grid gap-6 ${
            visibleDepartments.length === 1
              ? 'grid-cols-1 max-w-3xl mx-auto'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {visibleDepartments.map((dept) => (
            <div key={dept.department_id} className="bg-white/5 border border-white/15 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">{dept.department_name}</h2>
                    <p className="text-sm text-white/65 mt-0.5">{dept.floor_room}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-white/60">{dept.department_code}</span>
                </div>

                <div className="mt-6 py-5 border-y border-white/15 grid grid-cols-12 gap-4 items-end">
                  <div className="col-span-7">
                    <p className="text-xs font-medium text-white/65">NOW SERVING</p>
                    <p className="mt-1 font-mono text-5xl font-bold text-[#4ADE80] tabular-nums tracking-tight leading-none">
                      {dept.currently_serving?.token_number ?? 'Ready'}
                    </p>
                  </div>
                  <div className="col-span-5 text-right">
                    <p className="text-xs font-medium text-[#FCD34D]">NEXT</p>
                    <p className="mt-1 font-mono text-3xl font-bold text-[#FCD34D] tabular-nums leading-none">
                      {dept.next_token?.token_number ?? '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <p className="text-xs font-medium text-white/65">UPCOMING</p>
                  {dept.upcoming_tokens.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                      {dept.upcoming_tokens.map((t) => (
                        <span key={t.token_number}>{t.token_number}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-sm text-white/45">No additional waiting tokens</p>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/65 tabular-nums">
                <span>{dept.waiting_count} waiting</span>
                <span>Est. wait {formatWaitMins(dept.estimated_wait_mins)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
