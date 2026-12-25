import { useState, useEffect, useCallback } from 'react';
import { Check, Copy, RefreshCw, Search, UserPlus } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins, statusTextClass } from '../lib/format';
import type { Department, PatientRecord, QueueToken } from '../types';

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
  in_consultation: QueueToken[];
  called: QueueToken[];
  waiting: QueueToken[];
  completed: QueueToken[];
}

interface ReceptionDashboardProps {
  departments: Department[];
  onRefreshDepartments: () => void;
}

export function ReceptionDashboard({
  departments,
  onRefreshDepartments,
}: ReceptionDashboardProps) {
  const [queueData, setQueueData] = useState<StaffQueueResponse | null>(null);
  const [selectedFilterDept, setSelectedFilterDept] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PatientRecord[]>([]);
  const [searching, setSearching] = useState(false);

  // Walk-in registration form state
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [visitReason, setVisitReason] = useState('');
  const [deptId, setDeptId] = useState(departments[0]?.id || 'dept-gm');
  const [submitting, setSubmitting] = useState(false);
  const [issuedSlip, setIssuedSlip] = useState<IssuedWalkInSlip | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const qs = selectedFilterDept ? `?department_id=${encodeURIComponent(selectedFilterDept)}` : '';
      const data = await apiRequest<StaffQueueResponse>(`/staff/queues${qs}`);
      setQueueData(data);
    } catch {
      // handled silently on auto refresh
    }
  }, [selectedFilterDept]);

  useEffect(() => {
    loadQueue();
    const id = setInterval(loadQueue, 6000);
    return () => clearInterval(id);
  }, [loadQueue]);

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
      const token = await apiRequest<QueueToken & { tracking_token: string; tracking_path: string }>('/queues/tokens', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patient.id,
          department_id: deptId,
        }),
      });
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
      const token = await apiRequest<QueueToken & { tracking_token: string; tracking_path: string }>('/queues/tokens', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patient.id,
          department_id: deptId,
        }),
      });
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

  const activeTokens = [
    ...(queueData?.in_consultation ?? []),
    ...(queueData?.called ?? []),
    ...(queueData?.waiting ?? []),
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66]">
            Reception & Assisted Registration
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Register walk-in patients, look up existing records, and issue department-wise tokens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadQueue();
            onRefreshDepartments();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Queues
        </button>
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

      {issuedSlip && (
        <div className="bg-[#EAF3FF]/70 border border-[#1769E0]/25 rounded-xl p-5 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
              <QRCodeSVG
                value={
                  typeof window !== 'undefined'
                    ? `${window.location.origin}${issuedSlip.tracking_path}`
                    : issuedSlip.tracking_path
                }
                size={76}
                fgColor="#123B66"
                bgColor="#FFFFFF"
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#1769E0]">PRIVATE PATIENT SLIP</p>
              <p className="font-mono text-2xl font-bold text-[#123B66] tabular-nums">{issuedSlip.token_number}</p>
              <p className="text-xs text-[#64748B]">
                {issuedSlip.patient_name} · {issuedSlip.department_name} ({issuedSlip.floor_room})
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const url =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}${issuedSlip.tracking_path}`
                    : issuedSlip.tracking_path;
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedSlip(true);
                  setTimeout(() => setCopiedSlip(false), 2000);
                } catch {
                  // ignore clipboard restriction
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {copiedSlip ? <Check className="w-3.5 h-3.5 text-[#16A36A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSlip ? 'Link Copied' : 'Copy Private Link'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#123B66] rounded-lg hover:bg-[#1769E0] cursor-pointer"
            >
              Print Slip
            </button>
            <button
              type="button"
              onClick={() => setIssuedSlip(null)}
              className="px-2.5 py-2 text-xs text-[#64748B] hover:text-[#123B66] cursor-pointer"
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
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#123B66] font-display font-bold text-base">
            <UserPlus className="w-4 h-4 text-[#1769E0]" />
            Walk-In Registration
          </div>

          <div>
            <label htmlFor="rec-name" className="block text-xs font-semibold text-[#123B66] mb-1">
              Patient Full Name
            </label>
            <input
              id="rec-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Kiran Desai"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-age" className="block text-xs font-semibold text-[#123B66] mb-1">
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
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            <div>
              <label htmlFor="rec-phone" className="block text-xs font-semibold text-[#123B66] mb-1">
                Phone
              </label>
              <input
                id="rec-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="555-0188"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-dept" className="block text-xs font-semibold text-[#123B66] mb-1">
              Department
            </label>
            <select
              id="rec-dept"
              value={deptId}
              onChange={(e) => setDeptId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.waiting_count ?? 0} waiting · {formatWaitMins(d.estimated_wait_mins)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rec-reason" className="block text-xs font-semibold text-[#123B66] mb-1">
              Visit Reason (Optional)
            </label>
            <input
              id="rec-reason"
              type="text"
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              placeholder="e.g., Follow-up consultation"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Issuing Token...' : 'Register & Issue Token'}
          </button>

          {/* Existing Patient Quick Lookup */}
          <div className="pt-5 border-t border-slate-200">
            <label htmlFor="rec-search" className="block text-xs font-semibold text-[#123B66] mb-1.5">
              Quick Lookup Existing Patient
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="rec-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, or PT-ref..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            {searching && <p className="mt-2 text-xs text-[#64748B]">Searching...</p>}
            {searchResults.length > 0 && (
              <div className="mt-2 divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                {searchResults.map((p) => (
                  <div key={p.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#123B66] truncate">{p.full_name}</p>
                      <p className="text-[#64748B] font-mono">{p.patient_reference} · {p.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickIssue(p)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#1769E0] hover:bg-[#EAF3FF] rounded whitespace-nowrap cursor-pointer"
                    >
                      Issue Token
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Active Queues Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-[#123B66]">Active Queue Tokens</h2>
              <p className="text-xs text-[#64748B]">{activeTokens.length} active across selected scope</p>
            </div>
            <select
              aria-label="Filter by department"
              value={selectedFilterDept}
              onChange={(e) => setSelectedFilterDept(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium bg-white text-[#123B66]"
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
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTokens.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-[#123B66] tabular-nums whitespace-nowrap">
                      {t.token_number}
                      {t.priority === 'Emergency' && (
                        <span className="ml-1.5 font-sans text-[11px] font-semibold text-[#DC4545]">
                          Priority
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#172B4D]">{t.patient_name}</div>
                      <div className="text-xs text-[#64748B] font-mono">{t.patient_reference} · {t.registration_source}</div>
                    </td>
                    <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">{t.department_name}</td>
                    <td className={`py-3 px-4 font-semibold whitespace-nowrap ${statusTextClass(t.queue_status)}`}>
                      {t.queue_status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatTime(t.issued_at)}
                    </td>
                  </tr>
                ))}
                {activeTokens.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                      No active tokens waiting in this view.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
