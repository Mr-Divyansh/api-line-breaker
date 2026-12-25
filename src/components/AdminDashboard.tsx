import { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Plus, RefreshCw } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins } from '../lib/format';
import type {
  AnalyticsOverview,
  AuditLogEntry,
  DailyFlowPoint,
  Department,
  DepartmentAnalyticsRow,
  HospitalLocation,
  HourlyFlowPoint,
  LocationCategory,
  QueueSettings,
  StaffMember,
  StorageStatus,
  UserRole,
} from '../types';

type AdminTab = 'analytics' | 'departments' | 'staff' | 'facilities' | 'settings' | 'audit';

interface AdminDashboardProps {
  onRefreshDepartments: () => void;
}

export function AdminDashboard({ onRefreshDepartments }: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [deptStats, setDeptStats] = useState<DepartmentAnalyticsRow[]>([]);
  const [hourlyFlow, setHourlyFlow] = useState<HourlyFlowPoint[]>([]);
  const [dailyFlow, setDailyFlow] = useState<DailyFlowPoint[]>([]);
  const [flowMode, setFlowMode] = useState<'hourly' | 'daily'>('hourly');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [locations, setLocations] = useState<HospitalLocation[]>([]);
  const [settings, setSettings] = useState<QueueSettings | null>(null);
  const [audits, setAudits] = useState<AuditLogEntry[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Department state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptRoom, setDeptRoom] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptMins, setDeptMins] = useState('10');

  // Add Staff state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('Doctor');
  const [staffDesig, setStaffDesig] = useState('');
  const [staffDeptId, setStaffDeptId] = useState('dept-gm');

  // Add Facility state
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');
  const [locCat, setLocCat] = useState<LocationCategory>('Amenity');
  const [locFloor, setLocFloor] = useState('0');
  const [locDesc, setLocDesc] = useState('');

  // Settings form state
  const [graceSec, setGraceSec] = useState('300');
  const [defaultExt, setDefaultExt] = useState('5');
  const [autoNoShow, setAutoNoShow] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [dash, ov, ds, flow, depts, st, locs, cfg, au] = await Promise.all([
        apiRequest<{ storage: StorageStatus }>('/admin/dashboard'),
        apiRequest<AnalyticsOverview>('/analytics/overview'),
        apiRequest<DepartmentAnalyticsRow[]>('/analytics/departments'),
        apiRequest<{ hourly: HourlyFlowPoint[]; daily: DailyFlowPoint[] }>('/analytics/patient-flow'),
        apiRequest<Department[]>('/admin/departments'),
        apiRequest<StaffMember[]>('/admin/staff'),
        apiRequest<HospitalLocation[]>('/admin/locations'),
        apiRequest<QueueSettings>('/settings/queue'),
        apiRequest<AuditLogEntry[]>('/admin/audit-logs'),
      ]);
      setStorageStatus(dash.storage);
      setOverview(ov);
      setDeptStats(ds);
      setHourlyFlow(flow.hourly);
      setDailyFlow(flow.daily);
      setDepartments(depts);
      setStaff(st);
      setLocations(locs);
      setSettings(cfg);
      setGraceSec(String(cfg.grace_period_seconds));
      setDefaultExt(String(cfg.default_extension_minutes));
      setAutoNoShow(cfg.auto_no_show_enabled);
      setAutoAdvance(Boolean(cfg.auto_advance_enabled));
      setAudits(au);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load admin metrics.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/admin/departments', {
        method: 'POST',
        body: JSON.stringify({
          name: deptName.trim(),
          code: deptCode.trim().toUpperCase(),
          floor_room: deptRoom.trim(),
          description: deptDesc.trim(),
          avg_consultation_mins: Number(deptMins),
        }),
      });
      setNotice({ type: 'ok', text: `Department "${deptName.trim()}" added.` });
      setDeptName('');
      setDeptCode('');
      setDeptRoom('');
      setDeptDesc('');
      setDeptMins('10');
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not add department.' });
    }
  };

  const handleToggleDept = async (dept: Department) => {
    try {
      await apiRequest(`/admin/departments/${encodeURIComponent(dept.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !dept.is_active }),
      });
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName.trim(),
          email: staffEmail.trim(),
          password: staffPass,
          role: staffRole,
          designation: staffDesig.trim(),
          department_id: staffRole === 'Doctor' ? staffDeptId : null,
        }),
      });
      setNotice({ type: 'ok', text: `Staff account created for ${staffName.trim()}.` });
      setStaffName('');
      setStaffEmail('');
      setStaffPass('');
      setStaffDesig('');
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not create staff account.' });
    }
  };

  const handleToggleStaff = async (member: StaffMember) => {
    try {
      await apiRequest(`/admin/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !member.is_active }),
      });
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    }
  };

  const handleAddFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/admin/locations', {
        method: 'POST',
        body: JSON.stringify({
          code: locCode.trim().toUpperCase(),
          name: locName.trim(),
          category: locCat,
          floor_number: Number(locFloor),
          description: locDesc.trim(),
        }),
      });
      setNotice({ type: 'ok', text: `Added facility "${locName.trim()}" to the indoor demo map.` });
      setLocCode('');
      setLocName('');
      setLocDesc('');
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not add facility.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/settings/queue', {
        method: 'PATCH',
        body: JSON.stringify({
          grace_period_seconds: Number(graceSec),
          default_extension_minutes: Number(defaultExt),
          auto_no_show_enabled: autoNoShow,
          auto_advance_enabled: autoAdvance,
        }),
      });
      setNotice({ type: 'ok', text: 'Queue grace timer settings updated.' });
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not save settings.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1769E0] mb-1">
            {storageStatus?.mode === 'postgres'
              ? 'POSTGRESQL CONNECTED · PERSISTENT STORAGE'
              : 'DEMO MODE — LOCAL IN-MEMORY STORE (SAMPLE DATA)'}
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66]">
            Hospital Admin &amp; Analytics
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            {storageStatus?.message || 'Monitor queues, manage departments, staff, facilities, and no-show grace timers.'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(
          [
            { id: 'analytics', label: 'Analytics' },
            { id: 'departments', label: 'Departments' },
            { id: 'staff', label: 'Staff' },
            { id: 'facilities', label: 'Facilities' },
            { id: 'settings', label: 'Queue Timer' },
            { id: 'audit', label: 'Audit Logs' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-white text-[#123B66] shadow-xs' : 'text-[#64748B] hover:text-[#123B66]'
            }`}
          >
            {item.label}
          </button>
        ))}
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

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              { label: 'Registrations', value: overview?.total_registrations_today ?? 0, color: 'text-[#123B66]' },
              { label: 'Active Tokens', value: overview?.active_tokens ?? 0, color: 'text-[#1769E0]' },
              { label: 'Waiting Now', value: overview?.waiting_tokens ?? 0, color: 'text-[#123B66]' },
              { label: 'Completed', value: overview?.completed_consultations ?? 0, color: 'text-[#16A36A]' },
              { label: 'No Shows', value: overview?.no_show_tokens ?? 0, color: 'text-[#DC4545]' },
              { label: 'Avg Wait Time', value: formatWaitMins(overview?.avg_wait_mins), color: 'text-[#123B66]' },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[#123B66] mb-1">
                Department Distribution
              </h2>
              <p className="text-xs text-[#64748B] mb-5">Active vs completed tokens by department</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptStats} margin={{ top: 5, right: 10, left: -16, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="department_code" tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 12 }} allowDecimals={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="active_tokens" name="Active" fill="#1769E0" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="completed_consultations" name="Completed" fill="#16A36A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <h2 className="font-display text-base font-bold text-[#123B66]">Patient Flow Trend</h2>
                  <p className="text-xs text-[#64748B]">Registrations and completed consultations</p>
                </div>
                <div className="inline-flex p-0.5 bg-slate-100 rounded-md text-xs">
                  <button type="button" onClick={() => setFlowMode('hourly')} className={`px-2.5 py-1 rounded font-medium cursor-pointer ${flowMode === 'hourly' ? 'bg-white text-[#123B66] shadow-xs' : 'text-[#64748B]'}`}>
                    Hourly
                  </button>
                  <button type="button" onClick={() => setFlowMode('daily')} className={`px-2.5 py-1 rounded font-medium cursor-pointer ${flowMode === 'daily' ? 'bg-white text-[#123B66] shadow-xs' : 'text-[#64748B]'}`}>
                    Weekly
                  </button>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={
                      flowMode === 'hourly'
                        ? hourlyFlow.map((p) => ({ label: p.hour, registrations: p.registrations, completed: p.completed }))
                        : dailyFlow.map((p) => ({ label: p.day, registrations: p.registrations, completed: p.completed }))
                    }
                    margin={{ top: 5, right: 10, left: -16, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="registrations" name="Registrations" stroke="#123B66" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="completed" name="Completed" stroke="#16A36A" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display font-bold text-[#123B66]">Department Breakdown</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Registered</th>
                    <th className="py-3 px-4 text-right">Waiting</th>
                    <th className="py-3 px-4 text-right">Completed</th>
                    <th className="py-3 px-4 text-right">No Show</th>
                    <th className="py-3 px-4 text-right">Avg Wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {deptStats.map((row) => (
                    <tr key={row.department_id}>
                      <td className="py-3 px-4 font-semibold text-[#123B66]">
                        {row.department_name} <span className="font-mono text-xs text-[#64748B]">({row.department_code})</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{row.total_registered}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#1769E0]">{row.waiting_tokens}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#16A36A]">{row.completed_consultations}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#DC4545]">{row.no_show_tokens}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatWaitMins(row.avg_wait_mins)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddDepartment} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display font-bold text-[#123B66] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Department
            </h2>
            <input type="text" required placeholder="Department Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required maxLength={4} placeholder="Code (D)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg" />
              <input type="number" required min={3} max={60} placeholder="Avg mins" value={deptMins} onChange={(e) => setDeptMins(e.target.value)} className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg" />
            </div>
            <input type="text" required placeholder="Floor & Room" value={deptRoom} onChange={(e) => setDeptRoom(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="text" required placeholder="Short description" value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Create Department
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4 text-right">Avg Consult</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((d) => (
                    <tr key={d.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#123B66]">{d.name}</div>
                        <div className="font-mono text-xs text-[#64748B]">{d.code}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#64748B]">{d.floor_room}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">{d.avg_consultation_mins}m</td>
                      <td className={`py-3.5 px-4 font-semibold ${d.is_active ? 'text-[#16A36A]' : 'text-[#64748B]'}`}>
                        {d.is_active ? 'Active' : 'Paused'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button type="button" onClick={() => handleToggleDept(d)} className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer">
                          {d.is_active ? 'Pause' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddStaff} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display font-bold text-[#123B66] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Staff Account
            </h2>
            <input type="text" required placeholder="Full Name" value={staffName} onChange={(e) => setStaffName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="email" required placeholder="Email address" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="text" required placeholder="Designation" value={staffDesig} onChange={(e) => setStaffDesig(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-3">
              <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="Doctor">Doctor</option>
                <option value="Receptionist">Receptionist</option>
                <option value="Admin">Admin</option>
              </select>
              <input
                type="password"
                required
                minLength={12}
                placeholder="Min 12 characters"
                value={staffPass}
                onChange={(e) => setStaffPass(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            {staffRole === 'Doctor' && (
              <select value={staffDeptId} onChange={(e) => setStaffDeptId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Add Staff Member
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Assigned Dept</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#123B66]">{m.name}</div>
                        <div className="text-xs text-[#64748B]">{m.designation} · {m.email}</div>
                      </td>
                      <td className="py-3.5 px-4">{m.role}</td>
                      <td className="py-3.5 px-4 text-[#64748B]">{m.department_name || 'All / Central'}</td>
                      <td className={`py-3.5 px-4 font-semibold ${m.is_active ? 'text-[#16A36A]' : 'text-[#64748B]'}`}>
                        {m.is_active ? 'Active' : 'Disabled'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button type="button" onClick={() => handleToggleStaff(m)} className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer">
                          {m.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'facilities' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddFacility} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display font-bold text-[#123B66] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Map Location
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required placeholder="Code (CAF-01)" value={locCode} onChange={(e) => setLocCode(e.target.value)} className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg" />
              <select value={locFloor} onChange={(e) => setLocFloor(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="0">Ground Floor</option>
                <option value="1">First Floor</option>
                <option value="2">Second Floor</option>
              </select>
            </div>
            <input type="text" required placeholder="Facility Name (e.g. Cafeteria)" value={locName} onChange={(e) => setLocName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <select value={locCat} onChange={(e) => setLocCat(e.target.value as LocationCategory)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="Amenity">Amenity</option>
              <option value="Department">Department</option>
              <option value="Diagnostics">Diagnostics</option>
              <option value="Emergency">Emergency</option>
              <option value="Ward">Ward</option>
            </select>
            <input type="text" required placeholder="Short description" value={locDesc} onChange={(e) => setLocDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Add to Indoor Map
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Facility</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Floor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {locations.map((l) => (
                    <tr key={l.code}>
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#1769E0]">{l.code}</td>
                      <td className="py-3 px-4 font-medium text-[#123B66]">{l.name}</td>
                      <td className="py-3 px-4 text-[#64748B]">{l.category}</td>
                      <td className="py-3 px-4 text-[#64748B]">{l.floor_label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#123B66]">
              No-Show Grace Period Settings
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Current setting: <span className="font-mono font-semibold text-[#123B66]">{settings?.grace_period_seconds ?? 300}s</span>. Use shorter values (e.g. 15s or 30s) during hackathon demonstrations to showcase automatic server-side no-show transitions.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-grace" className="block text-xs font-semibold text-[#123B66] mb-1">
                Grace Period (seconds)
              </label>
              <input id="set-grace" type="number" min={10} max={1800} value={graceSec} onChange={(e) => setGraceSec(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums" />
            </div>
            <div>
              <label htmlFor="set-ext" className="block text-xs font-semibold text-[#123B66] mb-1">
                Default Extension (minutes)
              </label>
              <input id="set-ext" type="number" min={1} max={30} value={defaultExt} onChange={(e) => setDefaultExt(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[#172B4D] cursor-pointer">
            <input type="checkbox" checked={autoNoShow} onChange={(e) => setAutoNoShow(e.target.checked)} className="w-4 h-4 accent-[#1769E0]" />
            Automatically mark expired Called tokens as No Show (server-side timer)
          </label>
          <label className="flex items-center gap-2.5 text-sm text-[#172B4D] cursor-pointer">
            <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} className="w-4 h-4 accent-[#1769E0]" />
            Automatically call next Waiting patient when a Called token expires
          </label>
          <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
            Save Timer Settings
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-bold text-[#123B66]">Operational Audit Trail</h2>
            <p className="text-xs text-[#64748B] mt-0.5">Recorded without passwords or sensitive patient details.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">{formatTime(log.created_at)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-[#123B66]">{log.actor_name}</span>
                      <span className="text-xs text-[#64748B]"> · {log.actor_role}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] whitespace-nowrap">{log.entity_type}</td>
                    <td className="py-3 px-4 text-[#172B4D]">{log.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
