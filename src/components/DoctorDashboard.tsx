import { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Clock,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatCountdown, formatTime, statusTextClass } from '../lib/format';
import type { AuthUser, Department, QueueMessage, QueueSettings, QueueToken, TokenStatus } from '../types';

interface DoctorQueueData {
  department: Department | null;
  grace_settings: QueueSettings;
  in_consultation: QueueToken[];
  called: QueueToken[];
  waiting: QueueToken[];
  completed: QueueToken[];
}

interface DoctorDashboardProps {
  user: AuthUser;
  departments: Department[];
  onRefreshDepartments: () => void;
}

export function DoctorDashboard({
  user,
  departments,
  onRefreshDepartments,
}: DoctorDashboardProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    user.role === 'Doctor' ? user.department_id || 'dept-gm' : departments[0]?.id || 'dept-gm',
  );
  const [queueData, setQueueData] = useState<DoctorQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals
  const [emergencyModalToken, setEmergencyModalToken] = useState<QueueToken | null>(null);
  const [emergencyNote, setEmergencyNote] = useState('');
  const [extendToken, setExtendToken] = useState<QueueToken | null>(null);
  const [extendMins, setExtendMins] = useState('5');
  const [extendReason, setExtendReason] = useState('Patient confirmed on the way');
  const [msgToken, setMsgToken] = useState<QueueToken | null>(null);
  const [messages, setMessages] = useState<QueueMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  const loadQueue = useCallback(async () => {
    try {
      const qs = user.role === 'Admin' && selectedDeptId ? `?department_id=${encodeURIComponent(selectedDeptId)}` : '';
      const data = await apiRequest<DoctorQueueData>(`/staff/queues${qs}`);
      setQueueData(data);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load queue.',
      });
    } finally {
      setLoading(false);
    }
  }, [user.role, selectedDeptId]);

  useEffect(() => {
    loadQueue();
    const id = setInterval(loadQueue, 4000);
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(id);
      clearInterval(clock);
    };
  }, [loadQueue]);

  const openMessages = async (token: QueueToken) => {
    setMsgToken(token);
    try {
      const rows = await apiRequest<QueueMessage[]>(`/queues/tokens/${encodeURIComponent(token.id)}/messages`);
      setMessages(rows);
    } catch {
      setMessages([]);
    }
  };

  const handleSendReply = async (text: string) => {
    if (!msgToken || !text.trim()) return;
    try {
      await apiRequest(`/queues/tokens/${encodeURIComponent(msgToken.id)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text.trim() }),
      });
      setReplyText('');
      const rows = await apiRequest<QueueMessage[]>(`/queues/tokens/${encodeURIComponent(msgToken.id)}/messages`);
      setMessages(rows);
    } catch {
      // ignore
    }
  };

  const handleSetGracePreset = async (seconds: number) => {
    try {
      await apiRequest('/settings/queue', {
        method: 'PATCH',
        body: JSON.stringify({ grace_period_seconds: seconds }),
      });
      setNotice({
        type: 'ok',
        text: `Grace period updated to ${seconds < 60 ? `${seconds}s (demo timer)` : `${seconds / 60} min (standard)`}.`,
      });
      loadQueue();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not update timer.' });
    }
  };

  const handleCallNext = async () => {
    const deptId = queueData?.department?.id || selectedDeptId;
    if (!deptId) return;
    setNotice(null);
    setBusyId('call-next');
    try {
      const called = await apiRequest<QueueToken>(`/queues/departments/${encodeURIComponent(deptId)}/call-next`, {
        method: 'POST',
      });
      setNotice({
        type: 'ok',
        text: `Called token ${called.token_number} (${called.patient_name || called.patient_reference}). Grace countdown started.`,
      });
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Unable to call next patient.' });
    } finally {
      setBusyId(null);
    }
  };

  const updateStatus = async (token: QueueToken, status: TokenStatus, note?: string) => {
    setNotice(null);
    setBusyId(token.id);
    try {
      await apiRequest<QueueToken>(`/queues/tokens/${encodeURIComponent(token.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ queue_status: status, note }),
      });
      setNotice({ type: 'ok', text: `Token ${token.token_number} marked ${status}.` });
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Status update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendToken) return;
    setBusyId(extendToken.id);
    try {
      await apiRequest(`/queues/tokens/${encodeURIComponent(extendToken.id)}/extend`, {
        method: 'POST',
        body: JSON.stringify({
          minutes: Number(extendMins),
          reason: extendReason.trim(),
        }),
      });
      setNotice({
        type: 'ok',
        text: `Extended waiting allowance for ${extendToken.token_number} by +${extendMins} min.`,
      });
      setExtendToken(null);
      loadQueue();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not extend waiting allowance.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyModalToken) return;
    setBusyId(emergencyModalToken.id);
    try {
      await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(emergencyModalToken.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            priority: 'Emergency',
            priority_note: emergencyNote.trim() || 'Authorized medical triage escalation',
          }),
        },
      );
      setNotice({
        type: 'ok',
        text: `Token ${emergencyModalToken.token_number} escalated to Emergency priority and audit logged.`,
      });
      setEmergencyModalToken(null);
      setEmergencyNote('');
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Unable to escalate token.' });
    } finally {
      setBusyId(null);
    }
  };

  const currentInConsult = queueData?.in_consultation[0] ?? null;
  const calledTokens = queueData?.called ?? [];
  const waitingTokens = queueData?.waiting ?? [];
  const completedTokens = queueData?.completed ?? [];
  const graceSec = queueData?.grace_settings?.grace_period_seconds ?? 300;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66]">
            {queueData?.department?.name || 'Department'} Consultation Queue
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            {queueData?.department?.floor_room}
            {user.role === 'Doctor' && ' · Assigned department access only'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user.role === 'Admin' && (
            <select
              aria-label="Select department queue"
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-[#123B66]"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadQueue}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={busyId === 'call-next' || waitingTokens.length === 0}
            onClick={handleCallNext}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-50 cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            Call Next Patient
          </button>
        </div>
      </div>

      {/* Grace Period Info / Admin-Only Demo Selector */}
      <div className="bg-[#EAF3FF]/60 border border-[#1769E0]/20 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#123B66]">
          <Clock className="w-4 h-4 text-[#1769E0]" />
          <span>
            <strong>No-Show Grace Period:</strong>{' '}
            {graceSec < 60 ? `${graceSec}s (accelerated demo mode)` : `${graceSec / 60} min (standard)`}
            {' · '}
            <span className="text-[#64748B]">
              Auto-advance: {queueData?.grace_settings?.auto_advance_enabled ? 'On' : 'Off'}
            </span>
          </span>
        </div>
        {user.role === 'Admin' ? (
          <div className="flex items-center gap-1.5">
            {[
              { sec: 15, label: '15s Demo' },
              { sec: 30, label: '30s Demo' },
              { sec: 300, label: '5m Standard' },
            ].map((preset) => (
              <button
                key={preset.sec}
                type="button"
                onClick={() => handleSetGracePreset(preset.sec)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  graceSec === preset.sec
                    ? 'bg-[#1769E0] text-white'
                    : 'bg-white text-[#123B66] border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">
            Global duration configured by Hospital Admin
          </span>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className={`p-4 rounded-lg border text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#0F6E47]'
              : 'border-[#DC4545]/30 bg-[#DC4545]/5 text-[#DC4545]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Current Active Patient Cards */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-sm font-bold text-[#123B66] mb-4">
            In Consultation
          </h2>
          {currentInConsult ? (
            <div>
              <p className="font-mono text-4xl font-bold text-[#123B66] tabular-nums">
                {currentInConsult.token_number}
              </p>
              <p className="mt-2 font-semibold text-[#172B4D]">
                {currentInConsult.patient_name} · {currentInConsult.patient_age} yrs
              </p>
              {currentInConsult.visit_reason && (
                <p className="text-sm text-[#64748B] mt-1">{currentInConsult.visit_reason}</p>
              )}
              <p className="text-xs text-[#64748B] mt-2 font-mono">
                Started {formatTime(currentInConsult.consultation_started_at)} · Ref {currentInConsult.patient_reference}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === currentInConsult.id}
                  onClick={() => updateStatus(currentInConsult, 'Completed', 'Consultation completed')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#16A36A] rounded-lg hover:bg-[#128557] cursor-pointer"
                >
                  Complete Consultation
                </button>
                <button
                  type="button"
                  onClick={() => openMessages(currentInConsult)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1769E0] border border-slate-300 rounded-lg hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Message
                </button>
                <button
                  type="button"
                  disabled={busyId === currentInConsult.id}
                  onClick={() => updateStatus(currentInConsult, 'Cancelled', 'Cancelled during visit')}
                  className="px-3 py-2 text-xs font-medium text-[#DC4545] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel Token
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#64748B] py-6">
              No consultation is currently active. Start a called patient or call the next token.
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-sm font-bold text-[#123B66] mb-4">
            Called — 5-Minute Arrival Grace
          </h2>
          {calledTokens.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {calledTokens.map((t) => {
                const countdown = formatCountdown(t.grace_expires_at, nowMs);
                return (
                  <div key={t.id} className="py-3 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums">
                          {t.token_number}
                        </p>
                        <p className="text-sm font-medium text-[#172B4D]">
                          {t.patient_name} · {t.patient_age} yrs
                        </p>
                        {t.extension_minutes > 0 && (
                          <p className="text-xs text-[#16A36A] font-medium mt-0.5">
                            Extended +{t.extension_minutes}m · {t.extension_reason}
                          </p>
                        )}
                      </div>
                      {countdown && (
                        <div className="text-right">
                          <p className="text-[10px] font-semibold text-[#B45309]">Grace Left</p>
                          <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums">
                            {countdown}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => updateStatus(t, 'In Consultation', 'Patient arrived')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#123B66] rounded-lg hover:bg-[#1769E0] cursor-pointer"
                      >
                        Start Consultation
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExtendToken(t);
                          setExtendMins('5');
                          setExtendReason('Patient confirmed on the way');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-[#1769E0] bg-[#EAF3FF] rounded-lg hover:bg-[#1769E0]/15 cursor-pointer"
                      >
                        Extend Wait
                      </button>
                      <button
                        type="button"
                        onClick={() => openMessages(t)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Messages
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => updateStatus(t, 'Skipped', 'Temporarily skipped by doctor')}
                        className="px-3 py-1.5 text-xs font-medium text-[#7C3AED] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Skip
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => updateStatus(t, 'No Show', 'Marked No Show manually')}
                        className="px-3 py-1.5 text-xs font-medium text-[#64748B] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        No Show
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-[#64748B] py-6">
              No called patients right now. Click &ldquo;Call Next Patient&rdquo; to start the arrival grace timer.
            </p>
          )}
        </div>
      </div>

      {/* Waiting Queue Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display font-bold text-[#123B66]">Waiting Queue</h2>
          <span className="text-xs text-[#64748B] tabular-nums">{waitingTokens.length} waiting</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Issued</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading &&
                waitingTokens.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] tabular-nums">#{idx + 1}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#123B66] tabular-nums whitespace-nowrap">
                      {t.token_number}
                      {t.priority === 'Emergency' && (
                        <span className="ml-2 font-sans text-xs font-semibold text-[#DC4545]">Priority</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#172B4D]">{t.patient_name}</div>
                      <div className="text-xs text-[#64748B]">{t.visit_reason || t.patient_reference}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatTime(t.issued_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                      <button type="button" onClick={() => updateStatus(t, 'Called', 'Called by doctor')} className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer">
                        Call
                      </button>
                      <button type="button" onClick={() => openMessages(t)} className="text-xs font-semibold text-[#123B66] hover:underline cursor-pointer">
                        Msg
                      </button>
                      <button type="button" onClick={() => updateStatus(t, 'Skipped', 'Skipped by doctor')} className="text-xs font-medium text-[#7C3AED] hover:underline cursor-pointer">
                        Skip
                      </button>
                      {t.priority !== 'Emergency' && (
                        <button type="button" onClick={() => setEmergencyModalToken(t)} className="text-xs font-semibold text-[#DC4545] hover:underline cursor-pointer">
                          Priority
                        </button>
                      )}
                      <button type="button" onClick={() => updateStatus(t, 'Cancelled', 'Cancelled by doctor')} className="text-xs font-medium text-[#64748B] hover:text-[#DC4545] cursor-pointer">
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              {!loading && waitingTokens.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                    Queue is clear. No patients waiting right now.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Closed / Skipped / No-Show Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display font-bold text-[#123B66]">Completed, Skipped &amp; No-Show Today</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4 text-right">Closed / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {completedTokens.map((t) => {
                const canExtend = t.queue_status === 'Skipped' || t.queue_status === 'No Show';
                return (
                  <tr key={t.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-[#123B66] tabular-nums">{t.token_number}</td>
                    <td className="py-3 px-4 text-[#172B4D]">{t.patient_name}</td>
                    <td className={`py-3 px-4 font-semibold ${statusTextClass(t.queue_status)}`}>{t.queue_status}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{t.status_reason || '—'}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {canExtend ? (
                        <button
                          type="button"
                          onClick={() => {
                            setExtendToken(t);
                            setExtendMins('5');
                            setExtendReason('Patient arrived late — grace allowance extended');
                          }}
                          className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer"
                        >
                          Extend Wait
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-[#64748B] tabular-nums">{formatTime(t.completed_at)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {completedTokens.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-[#64748B]">
                    No completed, skipped, or no-show tokens recorded yet today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Extend Waiting Allowance Modal */}
      {extendToken && (
        <div className="fixed inset-0 z-50 bg-[#123B66]/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmExtend} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[#123B66]">
              Extend Waiting Allowance ({extendToken.token_number})
            </h3>
            <p className="text-xs text-[#64748B]">
              Prevents automatic no-show expiry and notifies the patient in the simulated message log.
            </p>
            <div>
              <label htmlFor="ext-min" className="block text-xs font-semibold text-[#123B66] mb-1">
                Additional Minutes
              </label>
              <select
                id="ext-min"
                value={extendMins}
                onChange={(e) => setExtendMins(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="3">+3 minutes</option>
                <option value="5">+5 minutes</option>
                <option value="10">+10 minutes</option>
                <option value="15">+15 minutes</option>
              </select>
            </div>
            <div>
              <label htmlFor="ext-reason" className="block text-xs font-semibold text-[#123B66] mb-1">
                Reason (Recorded in Audit Log)
              </label>
              <input
                id="ext-reason"
                type="text"
                required
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setExtendToken(null)} className="px-4 py-2 text-sm text-[#64748B] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
                Save Extension
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Simulated Messaging Modal */}
      {msgToken && (
        <div className="fixed inset-0 z-50 bg-[#123B66]/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#123B66]">
                  Messages · {msgToken.token_number} ({msgToken.patient_name})
                </h3>
                <p className="text-[11px] text-[#64748B]">Simulated in-app demo messaging (not SMS/WhatsApp)</p>
              </div>
              <button type="button" onClick={() => setMsgToken(null)} className="p-1 text-[#64748B] hover:bg-slate-100 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2 border-y border-slate-100 py-3">
              {messages.map((m) => (
                <div key={m.id} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs">
                  <div className="flex justify-between font-semibold text-[#123B66] mb-0.5">
                    <span>{m.sender_name}</span>
                    <span className="font-mono font-normal text-[#64748B]">{formatTime(m.created_at)}</span>
                  </div>
                  <p className="text-[#172B4D]">{m.body}</p>
                </div>
              ))}
              {messages.length === 0 && (
                <p className="text-xs text-center text-[#64748B] py-4">No messages yet.</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleSendReply('Your token has been called. Are you available?')}
                className="px-2.5 py-1 text-[11px] bg-[#EAF3FF] text-[#1769E0] rounded cursor-pointer"
              >
                Ask availability
              </button>
              <button
                type="button"
                onClick={() => handleSendReply('Please proceed to the consultation room now.')}
                className="px-2.5 py-1 text-[11px] bg-[#EAF3FF] text-[#1769E0] rounded cursor-pointer"
              >
                Call to room
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendReply(replyText);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Type reply..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button type="submit" className="px-3 py-2 rounded-lg bg-[#1769E0] text-white cursor-pointer">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Emergency Escalation Modal */}
      {emergencyModalToken && (
        <div className="fixed inset-0 z-50 bg-[#123B66]/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmEmergency} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#DC4545] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#123B66]">
                  Authorize Emergency Priority
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  Escalate <span className="font-mono font-bold">{emergencyModalToken.token_number}</span> ahead of standard waiting tokens. Audit logged.
                </p>
              </div>
            </div>
            <input
              type="text"
              required
              value={emergencyNote}
              onChange={(e) => setEmergencyNote(e.target.value)}
              placeholder="Clinical triage protocol reason"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEmergencyModalToken(null)} className="px-4 py-2 text-sm text-[#64748B] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#DC4545] rounded-lg cursor-pointer">
                Confirm Priority
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
