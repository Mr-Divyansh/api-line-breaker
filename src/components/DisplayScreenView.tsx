import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { apiRequest } from '../lib/api';
import { formatTime, formatWaitMins } from '../lib/format';
import { useQueueRealtime } from '../lib/realtime';
import { useI18n } from '../i18n/I18nContext';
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
  const { t } = useI18n();
  const [data, setData] = useState<DisplayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const prevServingRef = useRef<Record<string, string | null>>({});

  const load = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await apiRequest<DisplayResponse>('/display');
      const updates: string[] = [];
      for (const dept of res.departments) {
        const nextNum = dept.currently_serving?.token_number ?? null;
        if (dept.department_id in prevServingRef.current && prevServingRef.current[dept.department_id] !== nextNum) {
          if (nextNum) {
            updates.push(`Now serving token ${nextNum} in ${dept.department_name}, ${dept.floor_room}.`);
          }
        }
        prevServingRef.current[dept.department_id] = nextNum;
      }
      if (updates.length > 0) {
        setLiveAnnouncement(updates.join(' '));
      }
      setData(res);
      setLoadError(null);
    } catch {
      setLoadError(t('display.loadError'));
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, [t]);

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    onEvent: () => {
      void load(false);
    },
  });

  useEffect(() => {
    void load(false);
    const pollId = setInterval(() => void load(false), liveConnected ? 15000 : 4000);
    const clockId = setInterval(() => setClock(new Date()), 1000);
    return () => {
      clearInterval(pollId);
      clearInterval(clockId);
    };
  }, [load, liveConnected]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    handleFsChange();
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';

  const toggleFullscreen = async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        if (fullscreenSupported) {
          await document.documentElement.requestFullscreen();
        }
      } else if (typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
      setIsFullscreen(Boolean(document.fullscreenElement));
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  };

  const visibleDepartments =
    data?.departments.filter((d) => selectedDept === 'all' || d.department_id === selectedDept) ?? [];

  return (
    <div className="min-h-screen bg-[#0D2A4A] text-white flex flex-col">
      <a href="#main-content" className="alb-skip-link">
        {t('nav.skipToQueueBoard')}
      </a>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>
      <header className="border-b border-white/15 px-4 sm:px-6 lg:px-10 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 hover:text-white cursor-pointer shrink-0"
          >
            <ArrowLeft aria-hidden="true" className="w-4 h-4 rtl:rotate-180" />
            {t('common.exit')}
          </button>
          <div className="h-5 w-px bg-white/20 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="sr-only">{t('display.srHeading')}</h1>
            <BrandLogo size="sm" inverted />
            <p className="text-[11px] text-white/75 mt-0.5 truncate">
              {t('display.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          <div className="text-right">
            <p className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none">
              {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-[11px] text-white/75 mt-1">
              {liveConnected ? 'Live' : 'Auto-refresh'} · {formatTime(data?.updated_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label={t('common.refresh')}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw aria-hidden="true" className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          {fullscreenSupported && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? t('display.fullscreenExit') : t('display.fullscreenEnter')}
              aria-pressed={isFullscreen}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 aria-hidden="true" className="w-4 h-4" /> : <Maximize2 aria-hidden="true" className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {data && (
        <div
          role="group"
          aria-label="Filter queue display by department"
          className="px-4 sm:px-6 lg:px-10 py-3 border-b border-white/10 flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto"
        >
          <button
            type="button"
            aria-pressed={selectedDept === 'all'}
            onClick={() => setSelectedDept('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              selectedDept === 'all' ? 'bg-[#1769E0] text-white' : 'text-white/80 hover:bg-white/10'
            }`}
          >
            {t('common.allDepartments')}
          </button>
          {data.departments.map((d) => (
            <button
              key={d.department_id}
              type="button"
              aria-pressed={selectedDept === d.department_id}
              onClick={() => setSelectedDept(d.department_id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                selectedDept === d.department_id ? 'bg-[#1769E0] text-white' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              {d.department_name}
            </button>
          ))}
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-10 focus:outline-none">
        {loading && !data && (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-white/75">
            <RefreshCw className="w-7 h-7 animate-spin text-cyan-300" />
            <p className="text-sm font-medium">{t('nav.loadingDisplay')}</p>
          </div>
        )}
        {!loading && !data && loadError && (
          <div className="max-w-md mx-auto mt-16 rounded-2xl border border-rose-400/35 bg-rose-950/40 p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-100">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void load(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1769E0] hover:bg-[#1E88FF] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('common.retry')}
            </button>
          </div>
        )}
        {data && loadError && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-amber-400/35 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-100 flex items-center justify-between gap-3"
          >
            <span>{loadError} Showing last received queue snapshot.</span>
            <button
              type="button"
              onClick={() => void load(true)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
        <div
          className={`grid gap-4 sm:gap-6 ${
            visibleDepartments.length === 1
              ? 'grid-cols-1 max-w-3xl mx-auto'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {visibleDepartments.map((dept) => (
            <div key={dept.department_id} className="bg-white/5 border border-white/15 rounded-xl p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-white break-words">{dept.department_name}</h2>
                    <p className="text-sm text-white/65 mt-0.5">{dept.floor_room}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-white/60 shrink-0">{dept.department_code}</span>
                </div>

                <div className="mt-5 sm:mt-6 py-4 sm:py-5 border-y border-white/15 grid grid-cols-12 gap-3 sm:gap-4 items-end">
                  <div className="col-span-7 min-w-0">
                    <p className="text-xs font-medium text-white/65 uppercase">{t('display.nowServing')}</p>
                    <p className="mt-1 font-mono text-4xl sm:text-5xl font-bold text-[#4ADE80] tabular-nums tracking-tight leading-none">
                      {dept.currently_serving?.token_number ?? t('common.ready')}
                    </p>
                  </div>
                  <div className="col-span-5 text-right rtl:text-left min-w-0">
                    <p className="text-xs font-medium text-[#FCD34D] uppercase">{t('display.nextInLine')}</p>
                    <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#FCD34D] tabular-nums leading-none">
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
                    <p className="mt-1.5 text-sm text-white/75">No additional waiting tokens</p>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/80 tabular-nums">
                <span>{dept.waiting_count} {t('display.waitingCount')}</span>
                <span>{t('display.estimatedWait')} {formatWaitMins(dept.estimated_wait_mins)}</span>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
