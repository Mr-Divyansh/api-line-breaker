import { useState, useEffect, useCallback, useRef } from 'react';
import { CalendarClock, Check, Copy, Download, Flag, RefreshCw, Search, UserPlus } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins, statusTextClass } from '../lib/format';
import { buildTrackingUrl, downloadTicketPng } from '../lib/qrTicket';
import { useQueueRealtime } from '../lib/realtime';
import {
  DEFAULT_PRIORITY_POLICY,
  PRIORITY_CATEGORIES,
  canRoleAssignPriorityCategory,
  getPriorityCategoryDef,
  resolveEffectivePriorityCategory,
  type PriorityCategory,
  type PriorityPolicySettings,
} from '../lib/priorityPolicy';
import type {
  AppointmentRecord,
  AuthUser,
  AvailabilityStatus,
  Department,
  PatientRecord,
  QueueSettings,
  QueueToken,
} from '../types';

interface IssuedWalkInSlip {
  token_number: string;
  patient_name: string;
  department_name: string;
  floor_room: string;
  tracking_token: string;
  tracking_path: string;
}

interface StaffQueueResponse {
  department: Department | null;
  grace_settings?: QueueSettings;
  in_consultation: QueueToken[];
  called: QueueToken[];
  waiting: QueueToken[];
  completed: QueueToken[];
}

interface ReceptionDashboardProps {
  user?: AuthUser;
  departments: Department[];
  onRefreshDepartments: () => void;
}

const AVAILABILITY_OPTIONS: AvailabilityStatus[] = ['Available', 'In Clinic', 'On Break', 'Off Duty'];

export function ReceptionDashboard({
  user,
  departments,
  onRefreshDepartments,
}: ReceptionDashboardProps) {
  const [queueData, setQueueData] = useState<StaffQueueResponse | null>(null);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [availability, setAvailability] = useState<AvailabilityStatus>(
    user?.availability_status || 'Available',
  );
  const [selectedFilterDept, setSelectedFilterDept] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PatientRecord[]>([]);
  const [searching, setSearching] = useState(false);

  // Walk-in registration form state
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [visitReason, setVisitReason] = useState('');
  const [walkInPriority, setWalkInPriority] = useState<PriorityCategory>('standard');
  const [deptId, setDeptId] = useState(departments[0]?.id || 'dept-gm');
  const [submitting, setSubmitting] = useState(false);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [priorityModalToken, setPriorityModalToken] = useState<QueueToken | null>(null);
  const [priorityModalCat, setPriorityModalCat] = useState<PriorityCategory>('standard');
  const [priorityModalNote, setPriorityModalNote] = useState('');
  const [priorityBusy, setPriorityBusy] = useState(false);
  const [issuedSlip, setIssuedSlip] = useState<IssuedWalkInSlip | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [downloadingSlip, setDownloadingSlip] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const slipQrRef = useRef<HTMLDivElement | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const qs = selectedFilterDept
        ? `?department_id=${encodeURIComponent(selectedFilterDept)}`
        : '';
      const [data, apts] = await Promise.all([
        apiRequest<StaffQueueResponse>(`/staff/queues${qs}`),
        apiRequest<AppointmentRecord[]>('/appointments?status=Scheduled'),
      ]);
      setQueueData(data);
      setAppointments(apts);
    } catch {
      // handled silently on auto refresh
    }
  }, [selectedFilterDept]);

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    onEvent: (event) => {
      void loadQueue();
      onRefreshDepartments();
      if (event.type === 'token:created' && event.token_number) {
        const isDemoEvent = event.is_demo === true || event.reason === 'demo_arrival';
        setNotice({
          type: 'ok',
          text: isDemoEvent
            ? `Demo patient arrived: token ${event.token_number} added to the queue.`
            : `New patient arrived: token ${event.token_number} added to the queue.`,
        });
      }
    },
  });

  useEffect(() => {
    loadQueue();
    const id = setInterval(loadQueue, liveConnected ? 15000 : 6000);
    return () => clearInterval(id);
  }, [loadQueue, liveConnected]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }
      setSearching(true);
      try {
        const rows = await apiRequest<PatientRecord[]>(
          `/patients/search?q=${encodeURIComponent(searchQuery.trim())}`,
        );
        setSearchResults(rows);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const handleAvailabilityChange = async (next: AvailabilityStatus) => {
    try {
      await apiRequest('/staff/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({ availability_status: next }),
      });
      setAvailability(next);
      setNotice({ type: 'ok', text: `Desk availability updated to ${next}.` });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update status.',
      });
    }
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const patient = await apiRequest<PatientRecord>('/patients', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          age: Number(age),
          phone: phone.trim(),
          visit_reason: visitReason.trim() || undefined,
        }),
      });
      const token = await apiRequest<QueueToken & { tracking_token: string; tracking_path: string }>(
        '/queues/tokens',
        {
          method: 'POST',
          body: JSON.stringify({
            patient_id: patient.id,
            department_id: deptId,
            priority_category: walkInPriority,
          }),
        },
      );
      setIssuedSlip({
        token_number: token.token_number,
        patient_name: patient.full_name,
        department_name: token.department_name,
        floor_room: token.floor_room,
        tracking_token: token.tracking_token,
        tracking_path: token.tracking_path,
      });
      setNotice({
        type: 'ok',
        text: `Issued token ${token.token_number} for ${patient.full_name} in ${token.department_name} (${token.floor_room}).`,
      });
      setFullName('');
      setAge('');
      setPhone('');
      setVisitReason('');
      setWalkInPriority('standard');
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not register patient.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickIssue = async (patient: PatientRecord) => {
    setNotice(null);
    try {
      const token = await apiRequest<QueueToken & { tracking_token: string; tracking_path: string }>(
        '/queues/tokens',
        {
          method: 'POST',
          body: JSON.stringify({
            patient_id: patient.id,
            department_id: deptId,
          }),
        },
      );
      setIssuedSlip({
        token_number: token.token_number,
        patient_name: patient.full_name,
        department_name: token.department_name,
        floor_room: token.floor_room,
        tracking_token: token.tracking_token,
        tracking_path: token.tracking_path,
      });
      setNotice({
        type: 'ok',
        text: `Issued token ${token.token_number} for ${patient.full_name} in ${token.department_name}.`,
      });
      setSearchQuery('');
      setSearchResults([]);
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not issue token.',
      });
    }
  };

  const handleAppointmentCheckIn = async (apt: AppointmentRecord) => {
    setCheckingInId(apt.id);
    setNotice(null);
    try {
      const res = await apiRequest<
        AppointmentRecord & { issued_token?: QueueToken; tracking_token?: string }
      >(`/appointments/${encodeURIComponent(apt.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Checked In', check_in_token: true }),
      });
      if (res.issued_token && res.tracking_token) {
        setIssuedSlip({
          token_number: res.issued_token.token_number,
          patient_name: apt.patient_name,
          department_name: res.issued_token.department_name,
          floor_room: res.issued_token.floor_room,
          tracking_token: res.tracking_token,
          tracking_path: `/?track=${encodeURIComponent(res.tracking_token)}`,
        });
      }
      setNotice({
        type: 'ok',
        text: `Checked in ${apt.patient_name}${res.issued_token ? ` · Token ${res.issued_token.token_number} issued` : ''}.`,
      });
      loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Check-in failed.',
      });
    } finally {
      setCheckingInId(null);
    }
  };

  const activeTokens = [
    ...(queueData?.in_consultation ?? []),
    ...(queueData?.called ?? []),
    ...(queueData?.waiting ?? []),
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66] dark:text-[#F3F6FC]">
            Reception &amp; Assisted Registration
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] mt-1">
            Register walk-in patients, check in scheduled appointments, and issue private tokens.
            {' · '}
            <span className={liveConnected ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#64748B] dark:text-[#9FB0C7]'}>
              {liveConnected ? 'Live updates connected' : 'Auto-refresh active'}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {user && (
            <select
              aria-label="Desk availability"
              value={availability}
              onChange={(e) => handleAvailabilityChange(e.target.value as AvailabilityStatus)}
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg text-[#123B66] dark:text-[#F3F6FC]"
            >
              {AVAILABILITY_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => {
              loadQueue();
              onRefreshDepartments();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Queues
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`p-4 rounded-lg border text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#0F6E47] dark:text-[#6EE7B7]'
              : 'border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-[#DC4545] dark:text-[#FCA5A5]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {issuedSlip && (
        <div className="bg-[#EAF3FF]/70 dark:bg-[#13294B]/70 border border-[#1769E0]/25 dark:border-[#38BDF8]/30 rounded-xl p-5 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div
              ref={slipQrRef}
              className="p-2 bg-white border border-slate-200 rounded-lg shrink-0 alb-qr-plate"
            >
              <QRCodeSVG
                value={buildTrackingUrl(issuedSlip.tracking_token)}
                size={76}
                fgColor="#0B1428"
                bgColor="#FFFFFF"
                level="M"
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#1769E0] dark:text-[#60A5FA]">
                PRIVATE PATIENT SLIP
              </p>
              <p className="font-mono text-2xl font-bold text-[#123B66] dark:text-[#F3F6FC] tabular-nums">
                {issuedSlip.token_number}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                {issuedSlip.patient_name} · {issuedSlip.department_name} ({issuedSlip.floor_room})
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const url = buildTrackingUrl(issuedSlip.tracking_token);
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedSlip(true);
                  setTimeout(() => setCopiedSlip(false), 2000);
                } catch {
                  // ignore clipboard restriction
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] cursor-pointer"
            >
              {copiedSlip ? (
                <Check className="w-3.5 h-3.5 text-[#16A36A]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedSlip ? 'Link Copied' : 'Copy Private Link'}
            </button>
            <button
              type="button"
              disabled={downloadingSlip}
              onClick={async () => {
                setDownloadingSlip(true);
                try {
                  const ok = await downloadTicketPng({
                    tokenNumber: issuedSlip.token_number,
                    departmentName: issuedSlip.department_name,
                    floorRoom: issuedSlip.floor_room,
                    status: 'Issued',
                    qrContainerEl: slipQrRef.current,
                  });
                  if (!ok) {
                    setNotice({ type: 'err', text: 'Could not generate PNG ticket. Use Print Slip instead.' });
                  }
                } catch {
                  setNotice({ type: 'err', text: 'Could not download PNG ticket. Please try Print Slip.' });
                } finally {
                  setDownloadingSlip(false);
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingSlip ? 'Saving...' : 'Download Slip'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-[#123B66] dark:bg-[#1769E0] rounded-lg hover:bg-[#1769E0] cursor-pointer"
            >
              Print Slip
            </button>
            <button
              type="button"
              onClick={() => setIssuedSlip(null)}
              className="px-2.5 py-2 text-xs text-[#64748B] dark:text-[#9FB0C7] hover:text-[#123B66] dark:hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Walk-in Registration Form */}
        <form
          onSubmit={handleWalkInSubmit}
          className="lg:col-span-5 bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#123B66] dark:text-[#F3F6FC] font-display font-bold text-base">
            <UserPlus className="w-4 h-4 text-[#1769E0] dark:text-[#60A5FA]" />
            Walk-In Registration
          </div>

          <div>
            <label htmlFor="rec-name" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
              Patient Full Name
            </label>
            <input
              id="rec-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Kiran Desai"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-age" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                Age
              </label>
              <input
                id="rec-age"
                type="number"
                min={0}
                max={120}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="42"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            <div>
              <label htmlFor="rec-phone" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                Phone
              </label>
              <input
                id="rec-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98200 00000"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-dept" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
              Department
            </label>
            <select
              id="rec-dept"
              value={deptId}
              onChange={(e) => setDeptId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.waiting_count ?? 0} waiting · {formatWaitMins(d.estimated_wait_mins)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rec-reason" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
              Visit Reason (Optional)
            </label>
            <input
              id="rec-reason"
              type="text"
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              placeholder="e.g., Follow-up consultation"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            />
          </div>

          <div>
            <label htmlFor="rec-priority" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
              Priority Category (Authorized Staff Only)
            </label>
            <select
              id="rec-priority"
              value={walkInPriority}
              onChange={(e) => setWalkInPriority(e.target.value as PriorityCategory)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            >
              {PRIORITY_CATEGORIES.filter((cat) => {
                if (cat.id === 'standard') return true;
                const policy: PriorityPolicySettings =
                  queueData?.grace_settings?.priority_policy ?? DEFAULT_PRIORITY_POLICY;
                return canRoleAssignPriorityCategory(user?.role || 'Receptionist', cat.id, policy).ok;
              }).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
              Hospital-approved categories only. Clinical urgency is assigned by doctors.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Issuing Token...' : 'Register & Issue Token'}
          </button>

          {/* Existing Patient Quick Lookup */}
          <div className="pt-5 border-t border-slate-200 dark:border-[#2B3B52]">
            <label htmlFor="rec-search" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1.5">
              Quick Lookup Existing Patient
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] dark:text-[#9FB0C7] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="rec-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, or PT-ref..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            {searching && (
              <p className="mt-2 text-xs text-[#64748B] dark:text-[#9FB0C7]">Searching...</p>
            )}
            {searchResults.length > 0 && (
              <div className="mt-2 divide-y divide-slate-100 dark:divide-[#24344C] border border-slate-200 dark:border-[#2B3B52] rounded-lg max-h-48 overflow-y-auto overscroll-contain bg-white dark:bg-[#0E192A]">
                {searchResults.map((p) => (
                  <div key={p.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#123B66] dark:text-[#F3F6FC] truncate">
                        {p.full_name}
                      </p>
                      <p className="text-[#64748B] dark:text-[#9FB0C7] font-mono">
                        {p.patient_reference} · {p.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickIssue(p)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:bg-[#EAF3FF] dark:hover:bg-[#1B2B45] rounded whitespace-nowrap cursor-pointer"
                    >
                      Issue Token
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Right Column: Active Queues + Scheduled Appointments Check-In */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">
                  Active Queue Tokens
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                  {activeTokens.length} active across selected scope
                </p>
              </div>
              <select
                aria-label="Filter by department"
                value={selectedFilterDept}
                onChange={(e) => setSelectedFilterDept(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2B3B52] text-xs font-medium bg-white dark:bg-[#0E192A] text-[#123B66] dark:text-[#F3F6FC]"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2B3B52] bg-[#F8FAFC] dark:bg-[#0E192A] text-xs font-semibold text-[#64748B] dark:text-[#9FB0C7]">
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Issued / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#24344C]">
                  {activeTokens.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4 font-mono font-bold text-[#123B66] dark:text-[#F3F6FC] tabular-nums whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{t.token_number}</span>
                          {(t.priority === 'Emergency' ||
                            (t.priority_category && t.priority_category !== 'standard')) && (
                            <span
                              className={`font-sans text-[10.5px] font-bold px-1.5 py-0.5 rounded border ${
                                t.priority_category === 'emergency' || t.priority === 'Emergency'
                                  ? 'text-[#DC4545] border-[#DC4545]/35 bg-[#DC4545]/5 dark:text-[#FCA5A5]'
                                  : 'text-amber-800 border-amber-300/70 bg-amber-50 dark:text-amber-200 dark:bg-amber-950/40 dark:border-amber-700/50'
                              }`}
                            >
                              {t.priority_label || 'Priority'}
                            </span>
                          )}
                          {t.wait_aging_alert && (
                            <span className="font-sans text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-200">
                              Long wait
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#172B4D] dark:text-[#E2EEFF]">
                            {t.patient_name}
                          </span>
                          {t.is_demo && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              DEMO
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#9FB0C7] font-mono">
                          {t.patient_reference} · {t.registration_source}
                        </div>
                        {t.priority_note && (
                          <div className="text-[11px] font-medium text-[#DC4545] dark:text-[#FCA5A5] mt-0.5">
                            Note: {t.priority_note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#64748B] dark:text-[#9FB0C7] whitespace-nowrap">
                        <div>{t.department_name}</div>
                        {t.eta_breakdown && t.queue_status === 'Waiting' && (
                          <div className="text-[11px] text-[#1769E0] dark:text-[#55D6E8]">
                            ETA {t.eta_breakdown.min_wait_mins}–{t.eta_breakdown.max_wait_mins}m
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${statusTextClass(t.queue_status)}`}>
                        {t.queue_status}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums">
                            {formatTime(t.issued_at)}
                          </span>
                          {(t.queue_status === 'Waiting' || t.queue_status === 'Called') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPriorityModalToken(t);
                                setPriorityModalCat(
                                  resolveEffectivePriorityCategory({
                                    priority: t.priority,
                                    priority_category: t.priority_category as PriorityCategory | undefined,
                                  }),
                                );
                                setPriorityModalNote(t.priority_note || '');
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300/70 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
                            >
                              <Flag className="h-3 w-3" />
                              Priority
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {activeTokens.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                        No active tokens waiting in this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Upcoming Scheduled Appointments for Quick Check-In */}
          <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#1769E0] dark:text-[#60A5FA]" />
                <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">
                  Scheduled Appointments Check-In
                </h2>
              </div>
              <span className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                {appointments.length} pending
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#24344C]">
              {appointments.slice(0, 6).map((apt) => (
                <div
                  key={apt.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#182740]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#123B66] dark:text-[#F3F6FC] truncate">
                        {apt.patient_name}
                      </p>
                      {apt.is_demo && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          DEMO
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                      {apt.department_name} · {apt.reason} · {formatTime(apt.scheduled_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={checkingInId === apt.id}
                    onClick={() => handleAppointmentCheckIn(apt)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1769E0] hover:bg-[#123B66] rounded-lg disabled:opacity-55 cursor-pointer whitespace-nowrap"
                  >
                    {checkingInId === apt.id ? 'Checking In...' : 'Check In & Issue Token'}
                  </button>
                </div>
              ))}
              {appointments.length === 0 && (
                <p className="px-5 py-8 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                  No pending scheduled appointments right now.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {priorityModalToken && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050C1A]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (priorityBusy) return;
              setPriorityBusy(true);
              try {
                const updated = await apiRequest<QueueToken>(
                  `/queues/tokens/${encodeURIComponent(priorityModalToken.id)}/status`,
                  {
                    method: 'PATCH',
                    body: JSON.stringify({
                      priority_category: priorityModalCat,
                      ...(priorityModalCat !== 'standard' && priorityModalNote.trim()
                        ? { priority_note: priorityModalNote.trim() }
                        : {}),
                    }),
                  },
                );
                setNotice({
                  type: 'ok',
                  text: `Token ${updated.token_number} priority updated to ${getPriorityCategoryDef(priorityModalCat).label}.`,
                });
                setPriorityModalToken(null);
                setPriorityModalNote('');
                void loadQueue();
              } catch (err) {
                setNotice({
                  type: 'err',
                  text: err instanceof ApiError ? err.message : 'Unable to update priority category.',
                });
              } finally {
                setPriorityBusy(false);
              }
            }}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#2B3B52] dark:bg-[#131F33]"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]">
                Set Priority — {priorityModalToken.token_number}
              </h3>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#9FB0C7]">
                Hospital-approved priority categories only. Reception staff cannot assign urgent clinical tiers.
              </p>
            </div>
            <div>
              <label htmlFor="rec-modal-cat" className="mb-1 block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF]">
                Category
              </label>
              <select
                id="rec-modal-cat"
                value={priorityModalCat}
                onChange={(e) => setPriorityModalCat(e.target.value as PriorityCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#2B3B52] dark:bg-[#0E192A] dark:text-[#F3F6FC]"
              >
                {PRIORITY_CATEGORIES.filter((cat) => {
                  if (cat.id === 'standard') return true;
                  const policy: PriorityPolicySettings =
                    queueData?.grace_settings?.priority_policy ?? DEFAULT_PRIORITY_POLICY;
                  return canRoleAssignPriorityCategory(user?.role || 'Receptionist', cat.id, policy).ok;
                }).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            {priorityModalCat !== 'standard' && (
              <div>
                <label htmlFor="rec-modal-note" className="mb-1 block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF]">
                  Reason Note (Optional)
                </label>
                <input
                  id="rec-modal-note"
                  type="text"
                  maxLength={200}
                  value={priorityModalNote}
                  onChange={(e) => setPriorityModalNote(e.target.value)}
                  placeholder="e.g., Wheelchair assistance requested"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#2B3B52] dark:bg-[#0E192A] dark:text-[#F3F6FC]"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPriorityModalToken(null)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-[#64748B] hover:bg-slate-100 dark:text-[#9FB0C7] dark:hover:bg-[#1B2B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={priorityBusy}
                className="rounded-lg bg-[#1769E0] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123B66] disabled:opacity-60 cursor-pointer"
              >
                {priorityBusy ? 'Saving...' : 'Save Priority'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
