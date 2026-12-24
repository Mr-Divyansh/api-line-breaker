import { useState, useEffect, useCallback } from 'react';
import { Clock, MessageSquare, Navigation, RefreshCw, Search, Send } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatCountdown, formatTime, formatWaitMins, statusBarClass, statusTextClass } from '../lib/format';
import type { QueueMessage, QueueSettings, QueueStatusHistoryEntry, QueueToken } from '../types';

interface TrackTokenViewProps {
  initialToken?: string | null;
  onNavigateToLocation: (locationCode: string) => void;
}

interface LookupResponse {
  token: QueueToken;
  history: QueueStatusHistoryEntry[];
  messages: QueueMessage[];
  grace_settings?: QueueSettings;
}

export function TrackTokenView({ initialToken, onNavigateToLocation }: TrackTokenViewProps) {
  const [query, setQuery] = useState(initialToken || '');
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const lookup = useCallback(async (raw: string, silent = false) => {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await apiRequest<LookupResponse>(`/queues/tokens/${encodeURIComponent(cleaned)}`);
      setResult(data);
      setError(null);
    } catch (err) {
      if (!silent) {
        setResult(null);
        setError(err instanceof ApiError ? err.message : 'Unable to fetch token status.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) {
      setQuery(initialToken);
      lookup(initialToken);
    }
  }, [initialToken, lookup]);

  // Tick countdown clock every second
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Poll server state every 4s for live status & server-side no-show updates
  useEffect(() => {
    if (!result) return;
    const id = setInterval(() => {
      lookup(result.token.token_number, true);
    }, 4000);
    return () => clearInterval(id);
  }, [result, lookup]);

  const sendMessage = async (text: string) => {
    if (!result || !text.trim()) return;
    setSendingMsg(true);
    try {
      await apiRequest(`/queues/tokens/${encodeURIComponent(result.token.token_number)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text.trim() }),
      });
      setMsgText('');
      lookup(result.token.token_number, true);
    } catch {
      // ignore
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookup(query);
  };

  const countdown =
    result?.token.queue_status === 'Called'
      ? formatCountdown(result.token.grace_expires_at, nowMs)
      : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <p className="text-xs font-semibold text-[#1769E0] mb-1">
          Patient Dashboard · Live Queue Updates
        </p>
        <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
          Track Live Queue Status
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Enter your department token number to follow your turn, see the arrival grace countdown, and send a simulated update to staff. No personal details are shown publicly.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter token number (e.g. A-015)"
            className="w-full pl-10 pr-4 py-3 rounded-lg bg-white border border-slate-300 font-mono text-sm uppercase text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-6 py-3 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? 'Checking...' : 'Check Status'}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] mb-8">
        <span>Sample tokens:</span>
        {['A-014', 'A-015', 'A-016', 'B-008', 'C-004'].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setQuery(sample);
              lookup(sample);
            }}
            className="font-mono font-semibold text-[#1769E0] hover:underline cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {error}
        </div>
      )}

      {!result && !error && !loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="font-display text-lg font-bold text-[#123B66]">Ready to track your turn</p>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Try <span className="font-mono font-semibold text-[#1769E0]">A-015</span> to see an active 5-minute grace countdown and simulated staff messages.
          </p>
        </div>
      )}

      {result && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Main Token Status Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className={`h-1.5 w-full ${statusBarClass(result.token.queue_status)}`} />
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    {result.token.department_name} · {result.token.floor_room}
                  </p>
                  <p className="font-mono text-5xl font-bold text-[#123B66] tabular-nums mt-1">
                    {result.token.token_number}
                  </p>
                  <p className={`mt-2 text-sm font-semibold ${statusTextClass(result.token.queue_status)}`}>
                    Status: {result.token.queue_status}
                    {result.token.priority === 'Emergency' && ' · Priority Triage'}
                  </p>
                  {result.token.status_reason && (
                    <p className="mt-1 text-xs text-[#64748B]">{result.token.status_reason}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {result.token.location_code && (
                    <button
                      type="button"
                      onClick={() => onNavigateToLocation(result.token.location_code!)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1769E0] bg-[#EAF3FF] rounded-lg hover:bg-[#1769E0]/15 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Route to Room
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => lookup(result.token.token_number)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh
                  </button>
                </div>
              </div>

              {/* 5-Minute Grace Countdown Alert */}
              {result.token.queue_status === 'Called' && countdown && (
                <div className="mt-6 p-4 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-[#92400E]">
                        Your token has been called — please proceed to {result.token.floor_room}
                      </p>
                      <p className="text-xs text-[#92400E]/85 mt-0.5">
                        Arrival grace period synced from server timestamp.
                        {result.token.extension_minutes > 0 && (
                          <> Extended +{result.token.extension_minutes} min ({result.token.extension_reason}).</>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold text-[#92400E]">Remaining</p>
                    <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums">{countdown}</p>
                  </div>
                </div>
              )}

              <div className="mt-7 pt-6 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-5">
                <div>
                  <p className="text-xs text-[#64748B]">Now Serving</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#16A36A] tabular-nums">
                    {result.token.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Your Position</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#123B66] tabular-nums">
                    {result.token.queue_position === 0
                      ? 'Called'
                      : result.token.queue_position
                        ? `#${result.token.queue_position}`
                        : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Tokens Ahead</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#172B4D] tabular-nums">
                    {result.token.patients_ahead ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Est. Wait</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1769E0] tabular-nums">
                    {formatWaitMins(result.token.estimated_wait_mins)}
                  </p>
                </div>
              </div>

              <div className="mt-7 pt-6 border-t border-slate-200">
                <h2 className="font-display text-sm font-bold text-[#123B66] mb-3">
                  Queue Event History
                </h2>
                <div className="divide-y divide-slate-100">
                  {result.history.map((h) => (
                    <div key={h.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div>
                        <span className={`font-semibold ${statusTextClass(h.new_status)}`}>
                          {h.new_status}
                        </span>
                        <span className="text-[#64748B]">
                          {h.note ? ` · ${h.note}` : ''} · {h.changed_by_name}
                        </span>
                      </div>
                      <span className="font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatTime(h.changed_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Simulated Patient ↔ Staff Messaging Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-[#123B66]">
                <MessageSquare className="w-4 h-4 text-[#1769E0]" />
                Queue Messages
              </div>
              <span className="text-[11px] font-medium text-[#64748B]">Simulated Demo</span>
            </div>

            <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto flex-1 pr-1">
              {result.messages.map((m) => {
                const isPatient = m.sender_role === 'Patient';
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-lg text-xs border ${
                      isPatient
                        ? 'bg-[#EAF3FF] border-[#1769E0]/20 ml-6'
                        : 'bg-[#F8FAFC] border-slate-200 mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-[#123B66]">{m.sender_name}</span>
                      <span className="font-mono text-[10px] text-[#64748B]">{formatTime(m.created_at)}</span>
                    </div>
                    <p className="text-[#172B4D] leading-relaxed">{m.body}</p>
                  </div>
                );
              })}
              {result.messages.length === 0 && (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  No messages yet. Let staff know if you are on your way when called.
                </p>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {['Yes, I am on my way.', 'Need 2 extra minutes near lift.'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    disabled={sendingMsg}
                    onClick={() => sendMessage(quick)}
                    className="px-2.5 py-1 text-[11px] font-medium text-[#1769E0] bg-[#EAF3FF]/70 rounded hover:bg-[#EAF3FF] cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(msgText);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Write a message to staff..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !msgText.trim()}
                  aria-label="Send message"
                  className="px-3 py-2 rounded-lg bg-[#1769E0] text-white hover:bg-[#123B66] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
              <p className="text-[10px] text-[#64748B]">
                In-app simulated messaging only — does not send real SMS or WhatsApp alerts.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
