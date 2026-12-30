import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  RefreshCw,
  Send,
  Stethoscope,
  Ticket,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins, statusTextClass } from '../lib/format';
import { useQueueRealtime } from '../lib/realtime';
import { DemoDataResetButton } from './DemoDataResetButton';
import { NotificationPreferencesPanel } from './NotificationPreferencesPanel';
import type {
  AppointmentRecord,
  AuthUser,
  DemoNotification,
  PatientRecord,
  QueueMessage,
  QueueToken,
} from '../types';

interface PatientPortalResponse {
  patient: PatientRecord;
  tokens: (QueueToken & { tracking_token: string })[];
  appointments: AppointmentRecord[];
  notifications: DemoNotification[];
  messages_by_token: Record<string, QueueMessage[]>;
}

interface PatientPortalViewProps {
  user: AuthUser;
  onLogout: () => Promise<void> | void;
  onResetDemoData: () => Promise<void> | void;
  onNavigateToLocation: (locCode: string) => void;
  onGoRegister: () => void;
}

const CLOSED_STATUSES = new Set(['Completed', 'Cancelled']);

export function PatientPortalView({
  user,
  onLogout,
  onResetDemoData,
  onNavigateToLocation,
  onGoRegister,
}: PatientPortalViewProps) {
  const [data, setData] = useState<PatientPortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [msgNotice, setMsgNotice] = useState<{ type: 'ok' | 'err'; text: string; retryText?: string; retryClientId?: string } | null>(null);

  const loadPortal = useCallback(async () => {
    try {
      const res = await apiRequest<PatientPortalResponse>('/patient/portal');
      setData(res);
      setError(null);
      setSelectedTokenId((prev) => {
        if (prev && res.tokens.some((t) => t.id === prev)) return prev;
        return res.tokens[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load your patient portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    onEvent: (event) => {
      if (
        event.type === 'message:sent' ||
        event.type === 'message:read' ||
        event.type === 'queue:updated' ||
        event.type === 'token:created' ||
        event.type === 'poll:fallback'
      ) {
        void loadPortal();
      }
    },
    fallbackPollMs: 8000,
  });

  useEffect(() => {
    void loadPortal();
    const timer = setInterval(() => void loadPortal(), liveConnected ? 15000 : 6000);
    return () => {
      clearInterval(timer);
    };
  }, [loadPortal, liveConnected]);

  const activeToken =
    data?.tokens.find((t) => t.id === selectedTokenId) ?? data?.tokens[0] ?? null;
  const activeMessages = activeToken ? data?.messages_by_token[activeToken.id] ?? [] : [];

  useEffect(() => {
    if (!activeToken) return;
    if ((activeToken.unread_for_patient_count ?? 0) > 0) {
      void apiRequest(`/patient/tokens/${encodeURIComponent(activeToken.id)}/read`, {
        method: 'POST',
      }).catch(() => undefined);
    }
  }, [activeToken?.id, activeToken?.unread_for_patient_count]);

  const handleSendMessage = async (text: string, existingClientId?: string) => {
    const trimmed = text.trim();
    if (!activeToken || !trimmed || sending) return;
    const clientMessageId =
      existingClientId ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setSending(true);
    setMsgNotice(null);
    try {
      const saved = await apiRequest<QueueMessage>(
        `/patient/tokens/${encodeURIComponent(activeToken.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: trimmed, client_message_id: clientMessageId }),
        },
      );
      setMsgText('');
      setData((prev) => {
        if (!prev) return prev;
        const prevList = prev.messages_by_token[activeToken.id] ?? [];
        return {
          ...prev,
          messages_by_token: {
            ...prev.messages_by_token,
            [activeToken.id]: prevList.some((m) => m.id === saved.id)
              ? prevList
              : [...prevList, saved],
          },
        };
      });
      setMsgNotice({
        type: 'ok',
        text: `Message sent to ${activeToken.doctor_name || activeToken.department_name}.`,
      });
    } catch (err) {
      setMsgNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not send message.',
        retryText: trimmed,
        retryClientId: clientMessageId,
      });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center gap-3 text-[#123B66] dark:text-[#F3F6FC]">
        <Loader2 className="w-7 h-7 animate-spin text-[#1769E0]" />
        <p className="text-sm text-[#64748B] dark:text-[#9FB0C7]">Loading your Patient Portal…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-[#DC4545]/30 bg-white dark:bg-[#131F33] p-6 text-center space-y-4">
          <p className="text-sm font-medium text-[#DC4545] dark:text-[#FCA5A5]">{error}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadPortal()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#1769E0] text-white cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canMessageActive = activeToken && !CLOSED_STATUSES.has(activeToken.queue_status);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1769E0] dark:text-[#60A5FA]">
            Patient Portal · {liveConnected ? 'Live Connected' : 'Syncing'}
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#123B66] dark:text-[#F3F6FC] mt-1 break-words">
            Welcome, {data?.patient.full_name || user.name}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-1 font-mono break-all sm:break-normal">
            Ref {data?.patient.patient_reference} · {user.email} · Private view (your records only)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadPortal()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-slate-100 dark:bg-[#1B2B45] hover:bg-slate-200 dark:hover:bg-[#243757] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <DemoDataResetButton onReset={onResetDemoData} variant="subtle" />
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#123B66] hover:bg-[#DC4545] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </div>

      {/* Persistence Hint */}
      <div className="rounded-xl border border-sky-200/80 dark:border-sky-800/50 bg-sky-50/70 dark:bg-sky-950/30 px-4 py-3 text-xs text-[#123B66] dark:text-[#BAE6FD]">
        <strong>Session note:</strong> Clicking <strong>Logout</strong> only ends your current login session — your tickets and messages remain saved across refreshes and future sign-ins.
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: My Tokens + Appointments */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#1769E0]" />
                My Queue Tokens ({data?.tokens.length ?? 0})
              </h2>
              <button
                type="button"
                onClick={onGoRegister}
                className="text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                + New Token
              </button>
            </div>

            {data && data.tokens.length > 0 ? (
              <div className="space-y-2.5">
                {data.tokens.map((tok) => {
                  const selected = activeToken?.id === tok.id;
                  const unread = tok.unread_for_patient_count ?? 0;
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => setSelectedTokenId(tok.id)}
                      className={`w-full text-left rounded-xl border p-4 transition-all cursor-pointer ${
                        selected
                          ? 'border-[#1769E0] bg-[#EAF3FF]/65 dark:bg-[#1769E0]/18 ring-1 ring-[#1769E0]/40'
                          : 'border-slate-200 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#182740]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xl font-extrabold text-[#123B66] dark:text-[#F3F6FC]">
                              {tok.token_number}
                            </span>
                            <span className={`text-xs font-bold ${statusTextClass(tok.queue_status)}`}>
                              {tok.queue_status}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mt-1">
                            {tok.department_name} · {tok.floor_room}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-0.5 flex items-center gap-1">
                            <Stethoscope className="w-3 h-3" />
                            {tok.doctor_name || 'Assigned Department Doctor'}
                          </p>
                        </div>
                        {unread > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#16A36A] text-white">
                            {unread} new
                          </span>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-[#24344C] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
                        <span
                          className="inline-flex items-center gap-1 font-mono"
                          title={tok.wait_explanation || undefined}
                        >
                          <Clock className="w-3 h-3" />
                          {tok.queue_status === 'Called' || tok.queue_status === 'In Consultation'
                            ? 'Now / Your Turn'
                            : tok.queue_position
                              ? `Pos #${tok.queue_position} · ${tok.is_approximate_wait ? '~' : ''}${formatWaitMins(tok.estimated_wait_mins)}`
                              : `Issued ${formatTime(tok.issued_at)}`}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1769E0] dark:text-[#60A5FA]">
                          <MessageCircle className="w-3 h-3" />
                          {tok.message_count ?? 0} msg
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] py-4">
                No tokens yet for your account.
              </p>
            )}
          </div>

          {/* Appointments */}
          <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#1769E0]" />
              My Appointments ({data?.appointments.length ?? 0})
            </h2>
            {data && data.appointments.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-[#24344C]">
                {data.appointments.map((apt) => (
                  <div key={apt.id} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">
                        {apt.department_name}
                      </span>
                      <span className="font-semibold text-[#1769E0] dark:text-[#60A5FA]">
                        {apt.status}
                      </span>
                    </div>
                    <p className="text-[#64748B] dark:text-[#9FB0C7] mt-0.5">
                      {formatTime(apt.scheduled_at)} · {apt.doctor_name || 'Department OPD'}
                    </p>
                    {apt.reason && (
                      <p className="text-[#475569] dark:text-[#CBD5E1] mt-0.5">{apt.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                No scheduled appointments linked to this account.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Doctor Conversation + Notifications */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 sm:p-6 space-y-4">
            {activeToken ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-[#24344C] pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#1769E0] dark:text-[#60A5FA]">
                      Direct Conversation with Assigned Doctor
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC] mt-0.5">
                      {activeToken.doctor_name || activeToken.department_name}
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-0.5">
                      Token <strong className="font-mono">{activeToken.token_number}</strong> · {activeToken.department_name} · {activeToken.floor_room}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToLocation(activeToken.location_code || 'GM-01')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1769E0] dark:text-[#93C5FD] bg-[#EAF3FF] dark:bg-[#183B68] hover:bg-[#1769E0]/15 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Directions
                  </button>
                </div>

                {/* Conversation Thread */}
                <div className="max-h-80 min-h-44 overflow-y-auto overscroll-contain space-y-3 pr-1">
                  {activeMessages.length > 0 ? (
                    activeMessages.map((m) => {
                      const isPatient = m.sender_role === 'Patient';
                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-3 sm:p-3.5 text-sm ${
                            isPatient
                              ? 'ml-4 sm:ml-8 bg-[#EAF3FF]/80 dark:bg-[#13294B] border-[#1769E0]/25 dark:border-[#38BDF8]/30'
                              : 'mr-4 sm:mr-8 bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-1">
                            <span className="text-xs font-bold text-[#123B66] dark:text-[#F3F6FC] break-words">
                              {isPatient ? 'You' : m.sender_name}{' '}
                              <span className="font-normal text-[10px] text-[#64748B] dark:text-[#9FB0C7]">
                                ({m.sender_role})
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-[#64748B] dark:text-[#9FB0C7] shrink-0">
                              {formatTime(m.created_at)}
                            </span>
                          </div>
                          <p className="text-[#172B4D] dark:text-[#E2EEFF] leading-relaxed break-words">{m.body}</p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center space-y-1">
                      <MessageCircle className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm text-[#64748B] dark:text-[#9FB0C7]">
                        No messages yet. Send a note to your assigned doctor below.
                      </p>
                    </div>
                  )}
                </div>

                {msgNotice && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
                      msgNotice.type === 'ok'
                        ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#0F6E47] dark:text-[#6EE7B7]'
                        : 'border-[#DC4545]/30 bg-[#DC4545]/5 text-[#DC4545] dark:text-[#FCA5A5]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {msgNotice.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      {msgNotice.text}
                    </span>
                    {msgNotice.type === 'err' && msgNotice.retryText && (
                      <button
                        type="button"
                        onClick={() => void handleSendMessage(msgNotice.retryText!, msgNotice.retryClientId)}
                        className="px-2.5 py-1 rounded bg-[#DC4545] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {canMessageActive ? (
                  <div className="space-y-2.5 border-t border-slate-100 dark:border-[#24344C] pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Hello doctor, I am waiting outside the room.',
                        'I am on my way and will reach in 2 minutes.',
                        'Can I bring my previous blood report?',
                      ].map((quick) => (
                        <button
                          key={quick}
                          type="button"
                          disabled={sending}
                          onClick={() => void handleSendMessage(quick)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-[#1B2B45] text-[#123B66] dark:text-[#CBD5E1] hover:bg-[#EAF3FF] dark:hover:bg-[#183B68] cursor-pointer"
                        >
                          {quick}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendMessage(msgText);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        maxLength={280}
                        value={msgText}
                        onChange={(e) => setMsgText(e.target.value)}
                        placeholder={`Write a message to ${activeToken.doctor_name || 'your doctor'}…`}
                        className="min-w-0 flex-1 px-3 sm:px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-sm text-[#172B4D] dark:text-[#F3F6FC] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                      />
                      <button
                        type="submit"
                        disabled={sending || !msgText.trim()}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#1769E0] hover:bg-[#123B66] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        <span>Send</span>
                      </button>
                    </form>
                    <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
                      Direct in-app hospital messaging linked to ticket {activeToken.token_number}.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] border-t border-slate-100 dark:border-[#24344C] pt-3">
                    This consultation is {activeToken.queue_status}. You can still read all previous messages and doctor replies above.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] py-10 text-center">
                Select a queue token to view your conversation with the assigned doctor.
              </p>
            )}
          </div>

          {/* Notifications + Preferences */}
          <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#1769E0]" />
                My Notifications ({data?.notifications.length ?? 0})
              </h2>
              {data && data.notifications.some((n) => !n.is_read) && (
                <button
                  type="button"
                  onClick={() => {
                    void apiRequest('/notifications/read-all', { method: 'POST' })
                      .then(() => loadPortal())
                      .catch(() => undefined);
                  }}
                  className="text-[11px] font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              )}
            </div>
            {data && data.notifications.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto overscroll-contain pr-1">
                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3 text-xs ${
                      n.is_read
                        ? 'border-slate-200/80 dark:border-[#24344C] bg-slate-50/70 dark:bg-[#0E192A]/60'
                        : 'border-[#1769E0]/30 bg-[#EAF3FF]/60 dark:bg-[#1769E0]/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#123B66] dark:text-[#F3F6FC]">{n.title}</span>
                      <span className="font-mono text-[10px] text-[#64748B] dark:text-[#9FB0C7]">
                        {formatTime(n.created_at)}
                      </span>
                    </div>
                    <p className="text-[#475569] dark:text-[#CBD5E1] mt-1">{n.body}</p>
                    {n.delivery_status && (
                      <p className="text-[10px] text-[#64748B] dark:text-[#9FB0C7] mt-1 font-mono">
                        Status: {n.delivery_status.replace(/_/g, ' ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                No notifications yet. Replies from your doctor will appear here.
              </p>
            )}
          </div>
          <NotificationPreferencesPanel />
        </div>
      </div>
    </div>
  );
}
