import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Lock,
  MessageSquare,
  Navigation,
  RefreshCw,
  Search,
  Send,
  Ticket,
} from 'lucide-react';
import { apiRequest, ApiError, getSavedPatientSlips, type SavedPatientSlip } from '../lib/api';
import { formatCountdown, formatTime, formatWaitMins, statusBarClass, statusTextClass } from '../lib/format';
import type { QueueMessage, QueueSettings, QueueStatusHistoryEntry, QueueToken } from '../types';

interface TrackTokenViewProps {
  initialTrackingToken?: string | null;
  onNavigateToLocation: (locationCode: string) => void;
  onGoRegister: () => void;
}

interface PrivateLookupResponse {
  token: QueueToken;
  history: QueueStatusHistoryEntry[];
  messages: QueueMessage[];
  grace_settings?: QueueSettings;
}

interface PublicStatusResponse {
  token: QueueToken;
  privacy_mode: 'public-status-only';
}

interface DemoSlipItem {
  token_number: string;
  tracking_token: string;
}

export function TrackTokenView({
  initialTrackingToken,
  onNavigateToLocation,
  onGoRegister,
}: TrackTokenViewProps) {
  const [trackingToken, setTrackingToken] = useState<string>(initialTrackingToken || '');
  const [publicQuery, setPublicQuery] = useState('');
  const [privateResult, setPrivateResult] = useState<PrivateLookupResponse | null>(null);
  const [publicResult, setPublicResult] = useState<QueueToken | null>(null);
  const [savedSlips, setSavedSlips] = useState<SavedPatientSlip[]>(() => getSavedPatientSlips());
  const [demoSlips, setDemoSlips] = useState<DemoSlipItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');
  const [msgError, setMsgError] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    apiRequest<DemoSlipItem[]>('/public/demo-slips')
      .then((rows) => setDemoSlips(rows))
      .catch(() => setDemoSlips([]));
  }, []);

  const loadPrivateSlip = useCallback(async (rawCred: string, silent = false) => {
    const cleaned = rawCred.trim();
    if (!cleaned) return;
    if (!silent) {
      setLoading(true);
      setError(null);
      setPublicResult(null);
    }
    try {
      const data = await apiRequest<PrivateLookupResponse>(`/public/track/${encodeURIComponent(cleaned)}`);
      setTrackingToken(cleaned);
      setPrivateResult(data);
      setError(null);
      setSavedSlips(getSavedPatientSlips());
    } catch (err) {
      if (!silent) {
        setPrivateResult(null);
        setError(err instanceof ApiError ? err.message : 'Unable to open that private tracking link.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadPublicStatus = useCallback(async (rawTokenNo: string, silent = false) => {
    const cleaned = rawTokenNo.trim().toUpperCase();
    if (!cleaned) return;
    if (!silent) {
      setLoading(true);
      setError(null);
      setPrivateResult(null);
    }
    try {
      const data = await apiRequest<PublicStatusResponse>(`/public/status/${encodeURIComponent(cleaned)}`);
      setPublicResult(data.token);
      setError(null);
    } catch (err) {
      if (!silent) {
        setPublicResult(null);
        setError(err instanceof ApiError ? err.message : 'Unable to check token status.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialTrackingToken) {
      loadPrivateSlip(initialTrackingToken);
    }
  }, [initialTrackingToken, loadPrivateSlip]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Poll server state every 4s for live status & server-side no-show/auto-advance updates
  useEffect(() => {
    if (privateResult && trackingToken) {
      const id = setInterval(() => loadPrivateSlip(trackingToken, true), 4000);
      return () => clearInterval(id);
    }
    if (publicResult) {
      const id = setInterval(() => loadPublicStatus(publicResult.token_number, true), 4000);
      return () => clearInterval(id);
    }
  }, [privateResult, trackingToken, publicResult, loadPrivateSlip, loadPublicStatus]);

  const sendMessage = async (text: string) => {
    if (!privateResult || !trackingToken || !text.trim()) return;
    setSendingMsg(true);
    setMsgError(null);
    try {
      await apiRequest(`/public/track/${encodeURIComponent(trackingToken)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text.trim() }),
      });
      setMsgText('');
      loadPrivateSlip(trackingToken, true);
    } catch (err) {
      setMsgError(err instanceof ApiError ? err.message : 'Unable to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const activeToken = privateResult?.token ?? publicResult;
  const countdown =
    activeToken?.queue_status === 'Called'
      ? formatCountdown(activeToken.grace_expires_at, nowMs)
      : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#1769E0] mb-1">
          No Login Required · Privacy-Protected Tracking
        </p>
        <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
          Track Live Queue Status
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Open your private QR slip link to view full queue updates and message staff, or check a token number below for anonymous status only.
        </p>
      </div>

      {/* Saved Session Slips (No Login Convenience) */}
      {savedSlips.length > 0 && (
        <div className="bg-[#EAF3FF]/60 border border-[#1769E0]/20 rounded-xl p-4">
          <p className="text-xs font-semibold text-[#123B66] mb-2.5">
            Your Recent Slips in This Browser Session
          </p>
          <div className="flex flex-wrap gap-2">
            {savedSlips.map((slip) => (
              <button
                key={slip.tracking_token}
                type="button"
                onClick={() => loadPrivateSlip(slip.tracking_token)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  trackingToken === slip.tracking_token && privateResult
                    ? 'bg-[#1769E0] text-white border-[#1769E0]'
                    : 'bg-white text-[#123B66] border-slate-300 hover:border-[#1769E0]'
                }`}
              >
                <Ticket className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="font-mono">{slip.token_number}</span>
                <span className="font-normal opacity-80">{slip.department_name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Public Anonymous Status Lookup */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadPublicStatus(publicQuery);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type="text"
              value={publicQuery}
              onChange={(e) => setPublicQuery(e.target.value)}
              placeholder="Check public status by token number (e.g. A-015)"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-slate-300 font-mono text-sm uppercase text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !publicQuery.trim()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Checking...' : 'Check Status'}
          </button>
        </form>

        {demoSlips.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#64748B]">
            <span>Preview full demo slip (with messaging):</span>
            {demoSlips.map((slip) => (
              <button
                key={slip.token_number}
                type="button"
                onClick={() => loadPrivateSlip(slip.tracking_token)}
                className="font-mono font-semibold text-[#1769E0] hover:underline cursor-pointer"
              >
                {slip.token_number}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !activeToken && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
          <div className="h-4 w-44 bg-slate-200 rounded" />
          <div className="h-12 w-36 bg-slate-200 rounded" />
          <div className="grid grid-cols-4 gap-4 pt-4 border-t border-slate-100">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded" />
            ))}
          </div>
        </div>
      )}

      {!activeToken && !error && !loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#123B66]">Ready to track your turn</p>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            Register to get a private QR tracking slip, or preview sample slip{' '}
            <span className="font-mono font-semibold text-[#1769E0]">A-015</span> above to test the live grace countdown and simulated staff chat.
          </p>
          <button
            type="button"
            onClick={onGoRegister}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer"
          >
            Get My Token
          </button>
        </div>
      )}

      {activeToken && (
        <div className="alb-panel-enter grid lg:grid-cols-12 gap-6 items-start">
          {/* Main Token Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className={`h-1.5 w-full ${statusBarClass(activeToken.queue_status)}`} />
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    {activeToken.department_name} · {activeToken.floor_room}
                  </p>
                  <p className="font-mono text-5xl font-bold text-[#123B66] tabular-nums mt-1">
                    {activeToken.token_number}
                  </p>
                  <p className={`mt-2 text-sm font-semibold ${statusTextClass(activeToken.queue_status)}`}>
                    Status: {activeToken.queue_status}
                    {activeToken.priority === 'Emergency' && ' · Priority Triage'}
                  </p>
                  {privateResult && activeToken.status_reason && (
                    <p className="mt-1 text-xs text-[#64748B]">{activeToken.status_reason}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeToken.location_code && (
                    <button
                      type="button"
                      onClick={() => onNavigateToLocation(activeToken.location_code!)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1769E0] bg-[#EAF3FF] rounded-lg hover:bg-[#1769E0]/15 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Route to Room
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      privateResult
                        ? loadPrivateSlip(trackingToken)
                        : loadPublicStatus(activeToken.token_number)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Refresh
                  </button>
                </div>
              </div>

              {/* Grace Countdown Banner */}
              {activeToken.queue_status === 'Called' && countdown && (
                <div className="mt-6 p-4 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" strokeWidth={1.75} />
                    <div>
                      <p className="text-sm font-bold text-[#92400E]">
                        Token called — please proceed to {activeToken.floor_room}
                      </p>
                      <p className="text-xs text-[#92400E]/85 mt-0.5">
                        Synced from server timestamp.
                        {activeToken.extension_minutes > 0 && (
                          <> Extended +{activeToken.extension_minutes} min.</>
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
                    {activeToken.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Your Position</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#123B66] tabular-nums">
                    {activeToken.queue_position === 0
                      ? 'Called'
                      : activeToken.queue_position
                        ? `#${activeToken.queue_position}`
                        : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Tokens Ahead</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#172B4D] tabular-nums">
                    {activeToken.patients_ahead ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Est. Wait</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1769E0] tabular-nums">
                    {formatWaitMins(activeToken.estimated_wait_mins)}
                  </p>
                </div>
              </div>

              {privateResult && (
                <div className="mt-7 pt-6 border-t border-slate-200">
                  <h2 className="font-display text-sm font-bold text-[#123B66] mb-3">
                    Queue Event History
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {privateResult.history.map((h) => (
                      <div key={h.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div>
                          <span className={`font-semibold ${statusTextClass(h.new_status)}`}>
                            {h.previous_status ? `${h.previous_status} → ${h.new_status}` : h.new_status}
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
              )}
            </div>
          </div>

          {/* Right Panel: Private Simulated Messaging OR Privacy Lock Notice */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col shadow-xs">
            {privateResult ? (
              <>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2 font-display font-bold text-sm text-[#123B66]">
                    <MessageSquare className="w-4 h-4 text-[#1769E0]" strokeWidth={1.75} />
                    Private Queue Messages
                  </div>
                  <span className="text-[11px] font-medium text-[#64748B]">Simulated Demo</span>
                </div>

                <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto flex-1 pr-1">
                  {privateResult.messages.map((m) => {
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
                  {privateResult.messages.length === 0 && (
                    <p className="text-xs text-[#64748B] py-8 text-center">
                      No messages yet. Let staff know if you are on your way when called.
                    </p>
                  )}
                </div>

                {msgError && (
                  <p className="mt-2 text-xs text-[#DC4545]">{msgError}</p>
                )}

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
                      maxLength={280}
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
                      <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </form>
                  <p className="text-[10px] text-[#64748B]">
                    In-app simulated messaging only — does not send real SMS or WhatsApp alerts. Protected by your private slip link.
                  </p>
                </div>
              </>
            ) : (
              <div className="py-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-[#EAF3FF] text-[#1769E0] flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <p className="font-display font-bold text-sm text-[#123B66]">
                  Public Status Preview Only
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  For patient privacy, queue messages and event history are hidden on token-number lookups. Open your private QR slip link issued during registration to chat with staff.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
