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
import {
  CalendarPlus,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins, statusTextClass } from '../lib/format';
import { useQueueRealtime } from '../lib/realtime';
import type { ThemeMode } from '../lib/theme';
import { DemoDataResetButton } from './DemoDataResetButton';
import { AdminQueueInsightsPanel } from './AdminQueueInsightsPanel';
import type {
  AccessRole,
  AdminOverviewStats,
  AppointmentRecord,
  AppointmentStatus,
  AuditLogEntry,
  AvailabilityStatus,
  DailyFlowPoint,
  Department,
  DepartmentAnalyticsRow,
  DoctorInfo,
  HospitalLocation,
  HourlyFlowPoint,
  LocationCategory,
  PatientDetail,
  PatientRecord,
  QueueSettings,
  QueueToken,
  StaffMember,
  StorageStatus,
  TokenStatus,
  UserRole,
} from '../types';

type AdminTab =
  | 'overview'
  | 'patients'
  | 'queue'
  | 'doctors'
  | 'staff'
  | 'departments'
  | 'appointments'
  | 'facilities'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  theme: ThemeMode;
  onRefreshDepartments: () => void;
  onResetDemoData?: () => Promise<void> | void;
}

const AVAILABILITY_OPTIONS: AvailabilityStatus[] = ['Available', 'In Clinic', 'On Break', 'Off Duty'];
const ACCESS_ROLES: AccessRole[] = [
  'Super Admin',
  'Hospital Admin',
  'Receptionist',
  'Doctor',
  'Queue Manager',
  'Emergency Staff',
];
const TOKEN_STATUSES: TokenStatus[] = [
  'Waiting',
  'Called',
  'In Consultation',
  'Completed',
  'Skipped',
  'No Show',
  'Cancelled',
];

function DemoBadge({ isDemo }: { isDemo?: boolean }) {
  if (isDemo === false) {
    return (
      <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
        REAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
      DEMO
    </span>
  );
}

export function AdminDashboard({
  theme,
  onRefreshDepartments,
  onResetDemoData,
}: AdminDashboardProps) {
  const isDark = theme === 'dark';
  const inputCls =
    'w-full px-3 py-2 text-sm border border-slate-300 dark:border-[#2B3B52] rounded-lg bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1769E0]';
  const cardCls =
    'bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl';
  const thRowCls =
    'border-b border-slate-200 dark:border-[#2B3B52] bg-[#F8FAFC] dark:bg-[#0E192A] text-xs font-semibold text-[#64748B] dark:text-[#9FB0C7]';
  const tbodyCls = 'divide-y divide-slate-100 dark:divide-[#24344C]';

  const [tab, setTab] = useState<AdminTab>('overview');
  const [adminOverview, setAdminOverview] = useState<AdminOverviewStats | null>(null);
  const [deptStats, setDeptStats] = useState<DepartmentAnalyticsRow[]>([]);
  const [hourlyFlow, setHourlyFlow] = useState<HourlyFlowPoint[]>([]);
  const [dailyFlow, setDailyFlow] = useState<DailyFlowPoint[]>([]);
  const [flowMode, setFlowMode] = useState<'hourly' | 'daily'>('hourly');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [allTokens, setAllTokens] = useState<QueueToken[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [locations, setLocations] = useState<HospitalLocation[]>([]);
  const [settings, setSettings] = useState<QueueSettings | null>(null);
  const [audits, setAudits] = useState<AuditLogEntry[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [patientQuery, setPatientQuery] = useState('');
  const [patientSource, setPatientSource] = useState<'all' | 'demo' | 'real'>('all');
  const [patientDept, setPatientDept] = useState('');
  const [queueQuery, setQueueQuery] = useState('');
  const [queueDept, setQueueDept] = useState('');
  const [queueStatus, setQueueStatus] = useState('');
  const [queueSource, setQueueSource] = useState<'all' | 'demo' | 'real'>('all');
  const [aptStatusFilter, setAptStatusFilter] = useState('');
  const [auditQuery, setAuditQuery] = useState('');

  // Patient detail / edit modal
  const [selectedPatient, setSelectedPatient] = useState<PatientDetail | null>(null);
  const [editPatName, setEditPatName] = useState('');
  const [editPatAge, setEditPatAge] = useState('');
  const [editPatPhone, setEditPatPhone] = useState('');
  const [editPatReason, setEditPatReason] = useState('');

  // Edit department modal
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [editDeptName, setEditDeptName] = useState('');
  const [editDeptRoom, setEditDeptRoom] = useState('');
  const [editDeptMins, setEditDeptMins] = useState('10');

  // Add Department state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptRoom, setDeptRoom] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptMins, setDeptMins] = useState('10');

  // Add Doctor state
  const [docName, setDocName] = useState('');
  const [docEmail, setDocEmail] = useState('');
  const [docPass, setDocPass] = useState('');
  const [docDesig, setDocDesig] = useState('Consultant Physician');
  const [docSpec, setDocSpec] = useState('');
  const [docSchedule, setDocSchedule] = useState('Mon–Sat · 09:00 AM – 04:00 PM');
  const [docRoom, setDocRoom] = useState('');
  const [docDeptId, setDocDeptId] = useState('dept-gm');

  // Add Staff state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('Receptionist');
  const [staffAccessRole, setStaffAccessRole] = useState<AccessRole>('Receptionist');
  const [staffDesig, setStaffDesig] = useState('');
  const [staffDeptId, setStaffDeptId] = useState('dept-gm');

  // Add Appointment state
  const [aptName, setAptName] = useState('');
  const [aptPhone, setAptPhone] = useState('');
  const [aptAge, setAptAge] = useState('34');
  const [aptDeptId, setAptDeptId] = useState('dept-gm');
  const [aptDoctorId, setAptDoctorId] = useState('');
  const [aptDateTime, setAptDateTime] = useState(() => {
    const dt = new Date(Date.now() + 2 * 3600_000);
    return dt.toISOString().slice(0, 16);
  });
  const [aptReason, setAptReason] = useState('');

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
  const [autoDemoArrivals, setAutoDemoArrivals] = useState(true);
  const [demoArrivalInterval, setDemoArrivalInterval] = useState('45');
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [hospitalContact, setHospitalContact] = useState('');
  const [tokenPrefixMode, setTokenPrefixMode] = useState<'Department Code' | 'Sequential'>(
    'Department Code',
  );
  const [allowSelfService, setAllowSelfService] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [ov, ds, flow, depts, docs, st, pats, toks, apts, locs, cfg, au] = await Promise.all([
        apiRequest<AdminOverviewStats>('/admin/overview'),
        apiRequest<DepartmentAnalyticsRow[]>('/analytics/departments'),
        apiRequest<{ hourly: HourlyFlowPoint[]; daily: DailyFlowPoint[] }>('/analytics/patient-flow'),
        apiRequest<Department[]>('/admin/departments'),
        apiRequest<DoctorInfo[]>('/admin/doctors'),
        apiRequest<StaffMember[]>('/admin/staff'),
        apiRequest<PatientRecord[]>('/patients'),
        apiRequest<QueueToken[]>('/admin/queues'),
        apiRequest<AppointmentRecord[]>('/appointments'),
        apiRequest<HospitalLocation[]>('/admin/locations'),
        apiRequest<QueueSettings>('/admin/settings'),
        apiRequest<AuditLogEntry[]>('/admin/audit-logs'),
      ]);
      setAdminOverview(ov);
      setStorageStatus(ov.storage);
      setDeptStats(ds);
      setHourlyFlow(flow.hourly);
      setDailyFlow(flow.daily);
      setDepartments(depts);
      setDoctors(docs);
      setStaff(st);
      setPatients(pats);
      setAllTokens(toks);
      setAppointments(apts);
      setLocations(locs);
      setSettings(cfg);
      setGraceSec(String(cfg.grace_period_seconds));
      setDefaultExt(String(cfg.default_extension_minutes));
      setAutoNoShow(cfg.auto_no_show_enabled);
      setAutoAdvance(Boolean(cfg.auto_advance_enabled));
      setAutoDemoArrivals(cfg.auto_demo_arrivals_enabled !== false);
      setDemoArrivalInterval(String(cfg.demo_arrival_interval_seconds ?? 45));
      setHospitalName(cfg.hospital_name || '');
      setHospitalAddress(cfg.hospital_address || '');
      setHospitalContact(cfg.hospital_contact || '');
      setTokenPrefixMode(
        cfg.token_prefix_mode === 'Sequential' || cfg.token_prefix_mode === 'opd-date'
          ? 'Sequential'
          : 'Department Code',
      );
      setAllowSelfService(cfg.allow_walk_in_self_service !== false);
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

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    onEvent: () => {
      void loadAll();
    },
  });

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, liveConnected ? 20000 : 8000);
    return () => clearInterval(id);
  }, [loadAll, liveConnected]);

  const openPatientDetail = async (id: string) => {
    try {
      const detail = await apiRequest<PatientDetail>(`/patients/${encodeURIComponent(id)}`);
      setSelectedPatient(detail);
      setEditPatName(detail.patient.full_name);
      setEditPatAge(String(detail.patient.age));
      setEditPatPhone(detail.patient.phone);
      setEditPatReason(detail.patient.visit_reason || '');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not load patient.' });
    }
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    try {
      await apiRequest(`/patients/${encodeURIComponent(selectedPatient.patient.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: editPatName.trim(),
          age: Number(editPatAge),
          phone: editPatPhone.trim(),
          visit_reason: editPatReason.trim(),
        }),
      });
      setNotice({ type: 'ok', text: `Updated patient record for ${editPatName.trim()}.` });
      setSelectedPatient(null);
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    }
  };

  const handleTokenStatus = async (token: QueueToken, status: TokenStatus, note?: string) => {
    setBusyId(token.id);
    setNotice(null);
    try {
      await apiRequest(`/queues/tokens/${encodeURIComponent(token.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ queue_status: status, note }),
      });
      setNotice({ type: 'ok', text: `Token ${token.token_number} marked ${status}.` });
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRequeueToken = async (token: QueueToken) => {
    setBusyId(token.id);
    setNotice(null);
    try {
      await apiRequest(`/queues/tokens/${encodeURIComponent(token.id)}/requeue`, {
        method: 'POST',
      });
      setNotice({ type: 'ok', text: `Token ${token.token_number} returned to Waiting queue.` });
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Re-queue failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCallNextDept = async (departmentId: string) => {
    setBusyId(`call-${departmentId}`);
    setNotice(null);
    try {
      const called = await apiRequest<QueueToken>(
        `/queues/departments/${encodeURIComponent(departmentId)}/call-next`,
        { method: 'POST' },
      );
      setNotice({ type: 'ok', text: `Called next token ${called.token_number}.` });
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not call next.' });
    } finally {
      setBusyId(null);
    }
  };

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

  const handleSaveDepartmentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept) return;
    try {
      await apiRequest(`/admin/departments/${encodeURIComponent(editingDept.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editDeptName.trim(),
          floor_room: editDeptRoom.trim(),
          avg_consultation_mins: Number(editDeptMins),
        }),
      });
      setNotice({ type: 'ok', text: `Updated department ${editDeptName.trim()}.` });
      setEditingDept(null);
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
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

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/admin/doctors', {
        method: 'POST',
        body: JSON.stringify({
          name: docName.trim(),
          email: docEmail.trim(),
          password: docPass,
          department_id: docDeptId,
          designation: docDesig.trim(),
          specialization: docSpec.trim() || docDesig.trim(),
          schedule_summary: docSchedule.trim(),
          room_label: docRoom.trim() || undefined,
        }),
      });
      setNotice({ type: 'ok', text: `Added doctor ${docName.trim()}.` });
      setDocName('');
      setDocEmail('');
      setDocPass('');
      setDocSpec('');
      setDocRoom('');
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not add doctor.' });
    }
  };

  const handleUpdateStaffField = async (
    id: string,
    payload: Record<string, string | boolean | null>,
    label: string,
  ) => {
    try {
      await apiRequest(`/admin/staff/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setNotice({ type: 'ok', text: label });
      loadAll();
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
          access_role: staffAccessRole,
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

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patient_name: aptName.trim(),
          patient_phone: aptPhone.trim() || undefined,
          age: Number(aptAge),
          department_id: aptDeptId,
          doctor_id: aptDoctorId || null,
          scheduled_at: new Date(aptDateTime).toISOString(),
          reason: aptReason.trim(),
        }),
      });
      setNotice({ type: 'ok', text: `Scheduled appointment for ${aptName.trim()}.` });
      setAptName('');
      setAptPhone('');
      setAptReason('');
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not create appointment.' });
    }
  };

  const handleUpdateAppointment = async (
    apt: AppointmentRecord,
    status: AppointmentStatus,
    checkInToken = false,
  ) => {
    setBusyId(apt.id);
    setNotice(null);
    try {
      const res = await apiRequest<AppointmentRecord & { issued_token?: QueueToken }>(
        `/appointments/${encodeURIComponent(apt.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, check_in_token: checkInToken }),
        },
      );
      setNotice({
        type: 'ok',
        text: checkInToken && res.issued_token
          ? `Checked in ${apt.patient_name} · Token ${res.issued_token.token_number} issued.`
          : `Appointment marked ${status}.`,
      });
      loadAll();
      onRefreshDepartments();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    } finally {
      setBusyId(null);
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
      setNotice({ type: 'ok', text: `Added facility "${locName.trim()}" to the indoor map.` });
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
      await apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          grace_period_seconds: Number(graceSec),
          default_extension_minutes: Number(defaultExt),
          auto_no_show_enabled: autoNoShow,
          auto_advance_enabled: autoAdvance,
          ...(settings?.demo_mode
            ? {
                auto_demo_arrivals_enabled: autoDemoArrivals,
                demo_arrival_interval_seconds: Math.max(15, Math.min(300, Number(demoArrivalInterval) || 45)),
              }
            : {}),
          hospital_name: hospitalName.trim(),
          hospital_address: hospitalAddress.trim(),
          hospital_contact: hospitalContact.trim(),
          token_prefix_mode: tokenPrefixMode,
          allow_walk_in_self_service: allowSelfService,
        }),
      });
      setNotice({ type: 'ok', text: 'Hospital settings and queue timers updated.' });
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'Could not save settings.' });
    }
  };

  const filteredPatients = patients.filter((p) => {
    if (patientSource === 'demo' && !p.is_demo) return false;
    if (patientSource === 'real' && p.is_demo) return false;
    if (patientDept && p.latest_department_id !== patientDept) return false;
    if (patientQuery.trim()) {
      const q = patientQuery.trim().toLowerCase();
      const hay = `${p.full_name} ${p.patient_reference} ${p.phone} ${p.latest_token_number ?? ''} ${p.visit_reason ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredTokens = allTokens.filter((t) => {
    if (queueDept && t.department_id !== queueDept) return false;
    if (queueStatus && t.queue_status !== queueStatus) return false;
    if (queueSource === 'demo' && !t.is_demo) return false;
    if (queueSource === 'real' && t.is_demo) return false;
    if (queueQuery.trim()) {
      const q = queueQuery.trim().toLowerCase();
      const hay = `${t.token_number} ${t.patient_name ?? ''} ${t.patient_reference ?? ''} ${t.department_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredAppointments = appointments.filter((a) => !aptStatusFilter || a.status === aptStatusFilter);

  const filteredAudits = audits.filter((a) => {
    if (!auditQuery.trim()) return true;
    const q = auditQuery.trim().toLowerCase();
    return `${a.actor_name} ${a.actor_role} ${a.entity_type} ${a.action}`.toLowerCase().includes(q);
  });

  const chartGridColor = isDark ? '#24344C' : '#E2E8F0';
  const chartTickColor = isDark ? '#9FB0C7' : '#64748B';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#0E192A',
        border: '1px solid #2B3B52',
        borderRadius: '10px',
        color: '#F3F6FC',
      }
    : {
        backgroundColor: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: '10px',
        color: '#123B66',
      };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'patients', label: 'Patients' },
    { id: 'queue', label: 'Queue' },
    { id: 'doctors', label: 'Doctors' },
    { id: 'staff', label: 'Staff' },
    { id: 'departments', label: 'Departments' },
    { id: 'appointments', label: 'Appointments' },
    { id: 'facilities', label: 'Facilities' },
    { id: 'settings', label: 'Settings' },
    { id: 'audit', label: 'Audit Logs' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] mb-1">
            {storageStatus?.mode === 'postgres'
              ? 'POSTGRESQL CONNECTED · PERSISTENT STORAGE'
              : storageStatus?.provider?.includes('IndexedDB')
                ? 'LOCAL DEMO MODE — BROWSER INDEXEDDB (SHARED ACROSS ALL PORTALS)'
                : 'DEMO MODE — HYBRID IN-MEMORY STORE (SAMPLE DATA + REAL ENTRIES)'}
            {' · '}
            <span className={liveConnected ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#64748B] dark:text-[#9FB0C7]'}>
              {liveConnected ? 'LIVE SSE' : 'LOCAL SYNC'}
            </span>
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66] dark:text-[#F3F6FC]">
            Hospital Admin &amp; Operations
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] mt-1">
            {storageStatus?.message || 'Monitor live queues, patients, doctors, staff, appointments, facilities, and hospital settings.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onResetDemoData && (
            <DemoDataResetButton
              onReset={async () => {
                await onResetDemoData();
                await loadAll();
                setNotice({ type: 'ok', text: 'Demo data reset to fresh default seed dataset.' });
              }}
              variant="subtle"
            />
          )}
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Data
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-200/75 dark:bg-[#0E192A] border border-transparent dark:border-[#24344C] rounded-xl w-fit max-w-full overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id
                ? 'bg-white dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] shadow-xs'
                : 'text-[#64748B] dark:text-[#9FB0C7] hover:text-[#123B66] dark:hover:text-white'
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
              ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#0F6E47] dark:text-[#6EE7B7]'
              : 'border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-[#DC4545] dark:text-[#FCA5A5]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                label: 'Patients (Total)',
                value: adminOverview?.total_patients ?? 0,
                sub: `${adminOverview?.real_patients ?? 0} real · ${adminOverview?.demo_patients ?? 0} demo`,
                color: 'text-[#123B66] dark:text-[#F3F6FC]',
              },
              {
                label: 'Doctors Available',
                value: `${adminOverview?.available_doctors ?? 0}/${adminOverview?.total_doctors ?? 0}`,
                sub: `${adminOverview?.active_departments ?? 0} depts active`,
                color: 'text-[#16A36A] dark:text-[#4ADE80]',
              },
              {
                label: 'Waiting Now',
                value: adminOverview?.waiting_tokens ?? 0,
                sub: `${adminOverview?.called_tokens ?? 0} called`,
                color: 'text-[#1769E0] dark:text-[#60A5FA]',
              },
              {
                label: 'Completed',
                value: adminOverview?.completed_tokens ?? 0,
                sub: `${adminOverview?.in_consultation_tokens ?? 0} in clinic`,
                color: 'text-[#16A36A] dark:text-[#4ADE80]',
              },
              {
                label: 'Skipped / No Show',
                value: (adminOverview?.skipped_tokens ?? 0) + (adminOverview?.no_show_tokens ?? 0),
                sub: `${adminOverview?.appointments_pending ?? 0} apt pending`,
                color: 'text-[#DC4545] dark:text-[#FCA5A5]',
              },
              {
                label: 'Avg Wait Time',
                value: formatWaitMins(adminOverview?.avg_wait_mins),
                sub: `${adminOverview?.realtime_clients ?? 0} live views`,
                color: 'text-[#123B66] dark:text-[#F3F6FC]',
              },
            ].map((kpi) => (
              <div key={kpi.label} className={`${cardCls} p-4`}>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#9FB0C7]">{kpi.label}</p>
                <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#8B9BB2]">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className={`${cardCls} p-6`}>
              <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC] mb-1">
                Department Distribution
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mb-5">
                Active vs completed tokens by department
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptStats} margin={{ top: 5, right: 10, left: -16, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                    <XAxis dataKey="department_code" tick={{ fill: chartTickColor, fontSize: 12 }} />
                    <YAxis tick={{ fill: chartTickColor, fontSize: 12 }} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12, color: chartTickColor }} />
                    <Bar dataKey="active_tokens" name="Active" fill="#1769E0" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="completed_consultations" name="Completed" fill="#16A36A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={`${cardCls} p-6`}>
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC]">
                    Patient Flow Trend
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                    Registrations and completed consultations
                  </p>
                </div>
                <div className="inline-flex p-0.5 bg-slate-100 dark:bg-[#0E192A] rounded-md text-xs">
                  <button
                    type="button"
                    onClick={() => setFlowMode('hourly')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      flowMode === 'hourly'
                        ? 'bg-white dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] shadow-xs'
                        : 'text-[#64748B] dark:text-[#9FB0C7]'
                    }`}
                  >
                    Hourly
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlowMode('daily')}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      flowMode === 'daily'
                        ? 'bg-white dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] shadow-xs'
                        : 'text-[#64748B] dark:text-[#9FB0C7]'
                    }`}
                  >
                    Weekly
                  </button>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={
                      flowMode === 'hourly'
                        ? hourlyFlow.map((p) => ({
                            label: p.hour,
                            registrations: p.registrations,
                            completed: p.completed,
                          }))
                        : dailyFlow.map((p) => ({
                            label: p.day,
                            registrations: p.registrations,
                            completed: p.completed,
                          }))
                    }
                    margin={{ top: 5, right: 10, left: -16, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                    <XAxis dataKey="label" tick={{ fill: chartTickColor, fontSize: 12 }} />
                    <YAxis tick={{ fill: chartTickColor, fontSize: 12 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12, color: chartTickColor }} />
                    <Line
                      type="monotone"
                      dataKey="registrations"
                      name="Registrations"
                      stroke={isDark ? '#60A5FA' : '#123B66'}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke="#16A36A"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className={`${cardCls} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52]">
              <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">
                Department Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Registered</th>
                    <th className="py-3 px-4 text-right">Waiting</th>
                    <th className="py-3 px-4 text-right">Completed</th>
                    <th className="py-3 px-4 text-right">No Show</th>
                    <th className="py-3 px-4 text-right">Avg Wait</th>
                  </tr>
                </thead>
                <tbody className={`${tbodyCls} tabular-nums`}>
                  {deptStats.map((row) => (
                    <tr key={row.department_id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4 font-semibold text-[#123B66] dark:text-[#F3F6FC]">
                        {row.department_name}{' '}
                        <span className="font-mono text-xs text-[#64748B] dark:text-[#9FB0C7]">
                          ({row.department_code})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#172B4D] dark:text-[#E2EEFF]">
                        {row.total_registered}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#1769E0] dark:text-[#60A5FA]">
                        {row.waiting_tokens}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#16A36A] dark:text-[#4ADE80]">
                        {row.completed_consultations}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#DC4545] dark:text-[#FCA5A5]">
                        {row.no_show_tokens}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#172B4D] dark:text-[#E2EEFF]">
                        {formatWaitMins(row.avg_wait_mins)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <AdminQueueInsightsPanel />
        </div>
      )}

      {/* TAB 2: PATIENTS */}
      {tab === 'patients' && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 flex flex-wrap items-center gap-3`}>
            <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
              <Search className="w-4 h-4 text-[#64748B] dark:text-[#9FB0C7] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={patientQuery}
                onChange={(e) => setPatientQuery(e.target.value)}
                placeholder="Search name, token, phone, or reference..."
                className={`${inputCls} pl-9`}
              />
            </div>
            <select
              aria-label="Filter patient department"
              value={patientDept}
              onChange={(e) => setPatientDept(e.target.value)}
              className={`${inputCls} w-auto`}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              aria-label="Filter patient source"
              value={patientSource}
              onChange={(e) => setPatientSource(e.target.value as 'all' | 'demo' | 'real')}
              className={`${inputCls} w-auto`}
            >
              <option value="all">All Records ({patients.length})</option>
              <option value="real">Real Users Only</option>
              <option value="demo">Demo Seeded Only</option>
            </select>
          </div>

          <div className={`${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Ref / Contact</th>
                    <th className="py-3 px-4">Latest Token</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {filteredPatients.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{p.full_name}</span>
                          <DemoBadge isDemo={p.is_demo} />
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                          {p.age} yrs · {p.visit_reason || 'OPD consultation'}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7]">
                        <div>{p.patient_reference}</div>
                        <div>{p.phone}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-mono font-bold text-[#123B66] dark:text-[#F3F6FC]">
                          {p.latest_token_number || '—'}
                        </span>
                        <div className="text-[#64748B] dark:text-[#9FB0C7]">{p.latest_department_name || ''}</div>
                      </td>
                      <td className={`py-3 px-4 font-semibold ${p.latest_status ? statusTextClass(p.latest_status) : 'text-[#64748B]'}`}>
                        {p.latest_status || 'Registered'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openPatientDetail(p.id)}
                          className="text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          View / Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredPatients.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                        No matching patients found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: QUEUE MANAGEMENT */}
      {tab === 'queue' && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 flex flex-wrap items-center gap-3`}>
            <div className="relative flex-1 min-w-0 sm:min-w-[180px]">
              <Search className="w-4 h-4 text-[#64748B] dark:text-[#9FB0C7] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queueQuery}
                onChange={(e) => setQueueQuery(e.target.value)}
                placeholder="Search token or patient..."
                className={`${inputCls} pl-9`}
              />
            </div>
            <select value={queueDept} onChange={(e) => setQueueDept(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select value={queueStatus} onChange={(e) => setQueueStatus(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="">All Statuses</option>
              {TOKEN_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select value={queueSource} onChange={(e) => setQueueSource(e.target.value as 'all' | 'demo' | 'real')} className={`${inputCls} w-auto`}>
              <option value="all">All Tokens</option>
              <option value="real">Real Only</option>
              <option value="demo">Demo Only</option>
            </select>
            {queueDept && (
              <button
                type="button"
                disabled={busyId === `call-${queueDept}`}
                onClick={() => handleCallNextDept(queueDept)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769E0] hover:bg-[#123B66] rounded-lg cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Call Next
              </button>
            )}
          </div>

          <div className={`${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {filteredTokens.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4 font-mono font-bold text-[#123B66] dark:text-[#F3F6FC] whitespace-nowrap">
                        {t.token_number}
                        {t.priority === 'Emergency' && (
                          <span className="ml-1.5 font-sans text-[10px] font-bold text-[#DC4545] dark:text-[#FCA5A5]">
                            URGENT
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#172B4D] dark:text-[#E2EEFF]">{t.patient_name}</span>
                          <DemoBadge isDemo={t.is_demo} />
                        </div>
                        <p className="text-xs font-mono text-[#64748B] dark:text-[#9FB0C7]">
                          {t.patient_reference} · {t.registration_source}
                        </p>
                        {t.priority === 'Emergency' && t.priority_note && (
                          <p className="text-[11px] font-medium text-[#DC4545] dark:text-[#FCA5A5] mt-0.5">
                            Triage: {t.priority_note}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#9FB0C7] whitespace-nowrap">
                        {t.department_name}
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${statusTextClass(t.queue_status)}`}>
                        {t.queue_status}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5 text-xs font-semibold">
                        {t.queue_status === 'Waiting' && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleTokenStatus(t, 'Called', 'Called by admin')} className="text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer">Call</button>
                        )}
                        {t.queue_status === 'Called' && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleTokenStatus(t, 'In Consultation', 'Started by admin')} className="text-[#123B66] dark:text-[#E2EEFF] hover:underline cursor-pointer">Start</button>
                        )}
                        {t.queue_status === 'In Consultation' && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleTokenStatus(t, 'Completed', 'Completed by admin')} className="text-[#16A36A] dark:text-[#4ADE80] hover:underline cursor-pointer">Complete</button>
                        )}
                        {(t.queue_status === 'Waiting' || t.queue_status === 'Called') && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleTokenStatus(t, 'Skipped', 'Skipped by admin')} className="text-[#7C3AED] dark:text-[#C4B5FD] hover:underline cursor-pointer">Skip</button>
                        )}
                        {(t.queue_status === 'Skipped' || t.queue_status === 'No Show') && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleRequeueToken(t)} className="inline-flex items-center gap-1 text-[#16A36A] dark:text-[#4ADE80] hover:underline cursor-pointer">
                            <RotateCcw className="w-3 h-3" />
                            Re-Queue
                          </button>
                        )}
                        {['Waiting', 'Called', 'In Consultation'].includes(t.queue_status) && (
                          <button type="button" disabled={busyId === t.id} onClick={() => handleTokenStatus(t, 'Cancelled', 'Cancelled by admin')} className="text-[#DC4545] dark:text-[#FCA5A5] hover:underline cursor-pointer">Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredTokens.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                        No queue tokens match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DOCTORS */}
      {tab === 'doctors' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddDoctor} className={`lg:col-span-4 ${cardCls} p-6 space-y-3.5`}>
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Doctor
            </h2>
            <input type="text" required placeholder="Full Name (Dr. ...)" value={docName} onChange={(e) => setDocName(e.target.value)} className={inputCls} />
            <input type="email" required placeholder="Email address" value={docEmail} onChange={(e) => setDocEmail(e.target.value)} className={inputCls} />
            <input type="password" required minLength={12} placeholder="Password (min 12 chars)" value={docPass} onChange={(e) => setDocPass(e.target.value)} className={inputCls} />
            <input type="text" required placeholder="Designation" value={docDesig} onChange={(e) => setDocDesig(e.target.value)} className={inputCls} />
            <input type="text" placeholder="Specialization" value={docSpec} onChange={(e) => setDocSpec(e.target.value)} className={inputCls} />
            <input type="text" placeholder="Schedule summary" value={docSchedule} onChange={(e) => setDocSchedule(e.target.value)} className={inputCls} />
            <div className="grid grid-cols-2 gap-3">
              <select value={docDeptId} onChange={(e) => setDocDeptId(e.target.value)} className={inputCls}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <input type="text" placeholder="Room (e.g. Room 104)" value={docRoom} onChange={(e) => setDocRoom(e.target.value)} className={inputCls} />
            </div>
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Add Doctor
            </button>
          </form>

          <div className={`lg:col-span-8 ${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Availability</th>
                    <th className="py-3 px-4 text-right">Queue / Apt</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {doctors.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{d.name}</span>
                          <DemoBadge isDemo={d.is_demo} />
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                          {d.specialization || d.designation} · {d.schedule_summary}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#64748B] dark:text-[#9FB0C7]">
                        <div className="font-medium text-[#172B4D] dark:text-[#E2EEFF]">{d.department_name}</div>
                        <div>{d.room_label || 'OPD Clinic'}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Availability for ${d.name}`}
                          value={d.availability_status || 'Available'}
                          onChange={(e) =>
                            handleUpdateStaffField(
                              d.id,
                              { availability_status: e.target.value },
                              `Updated ${d.name} availability to ${e.target.value}.`,
                            )
                          }
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC]"
                        >
                          {AVAILABILITY_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#172B4D] dark:text-[#E2EEFF]">
                        {d.active_count ?? 0} / {d.appointments_count ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStaffField(
                              d.id,
                              { is_active: !d.is_active },
                              `${d.name} ${d.is_active ? 'deactivated' : 'activated'}.`,
                            )
                          }
                          className={`text-xs font-semibold hover:underline cursor-pointer ${
                            d.is_active ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#DC4545] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {d.is_active ? 'Active' : 'Inactive'}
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

      {/* TAB 5: STAFF */}
      {tab === 'staff' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddStaff} className={`lg:col-span-4 ${cardCls} p-6 space-y-3.5`}>
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Staff Account
            </h2>
            <input type="text" required placeholder="Full Name" value={staffName} onChange={(e) => setStaffName(e.target.value)} className={inputCls} />
            <input type="email" required placeholder="Email address" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className={inputCls} />
            <input type="text" required placeholder="Designation" value={staffDesig} onChange={(e) => setStaffDesig(e.target.value)} className={inputCls} />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={staffRole}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setStaffRole(nextRole);
                  setStaffAccessRole(
                    nextRole === 'Doctor'
                      ? 'Doctor'
                      : nextRole === 'Admin'
                        ? 'Hospital Admin'
                        : 'Receptionist',
                  );
                }}
                className={inputCls}
              >
                <option value="Receptionist">Receptionist</option>
                <option value="Doctor">Doctor</option>
                <option value="Admin">Admin</option>
              </select>
              <select value={staffAccessRole} onChange={(e) => setStaffAccessRole(e.target.value as AccessRole)} className={inputCls}>
                {ACCESS_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <input type="password" required minLength={12} placeholder="Password (min 12 chars)" value={staffPass} onChange={(e) => setStaffPass(e.target.value)} className={inputCls} />
            {staffRole === 'Doctor' && (
              <select value={staffDeptId} onChange={(e) => setStaffDeptId(e.target.value)} className={inputCls}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Add Staff Member
            </button>
          </form>

          <div className={`lg:col-span-8 ${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Access Role</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {staff.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{m.name}</span>
                          <DemoBadge isDemo={m.is_demo} />
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                          {m.designation} · {m.email}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#172B4D] dark:text-[#E2EEFF]">
                        {m.access_role || m.role}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#64748B] dark:text-[#9FB0C7]">
                        {m.department_name || 'All / Central'}
                      </td>
                      <td className={`py-3.5 px-4 font-semibold ${m.is_active ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#64748B]'}`}>
                        {m.is_active ? 'Active' : 'Disabled'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStaffField(
                              m.id,
                              { is_active: !m.is_active },
                              `${m.name} ${m.is_active ? 'disabled' : 'enabled'}.`,
                            )
                          }
                          className="text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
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

      {/* TAB 6: DEPARTMENTS */}
      {tab === 'departments' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddDepartment} className={`lg:col-span-4 ${cardCls} p-6 space-y-4`}>
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Department
            </h2>
            <input type="text" required placeholder="Department Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} className={inputCls} />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required maxLength={4} placeholder="Code (D)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className={`${inputCls} font-mono uppercase`} />
              <input type="number" required min={3} max={60} placeholder="Avg mins" value={deptMins} onChange={(e) => setDeptMins(e.target.value)} className={`${inputCls} tabular-nums`} />
            </div>
            <input type="text" required placeholder="Floor & Room" value={deptRoom} onChange={(e) => setDeptRoom(e.target.value)} className={inputCls} />
            <input type="text" required placeholder="Short description" value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} className={inputCls} />
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Create Department
            </button>
          </form>

          <div className={`lg:col-span-8 ${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4 text-right">Doctors</th>
                    <th className="py-3 px-4 text-right">Avg Consult</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {departments.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{d.name}</div>
                        <div className="font-mono text-xs text-[#64748B] dark:text-[#9FB0C7]">{d.code}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#64748B] dark:text-[#9FB0C7]">{d.floor_room}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-[#172B4D] dark:text-[#E2EEFF]">{d.doctor_count ?? 0}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#172B4D] dark:text-[#E2EEFF]">{d.avg_consultation_mins}m</td>
                      <td className={`py-3.5 px-4 font-semibold ${d.is_active ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#64748B]'}`}>
                        {d.is_active ? 'Active' : 'Paused'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDept(d);
                            setEditDeptName(d.name);
                            setEditDeptRoom(d.floor_room);
                            setEditDeptMins(String(d.avg_consultation_mins));
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] hover:underline cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleDept(d)}
                          className="text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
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

      {/* TAB 7: APPOINTMENTS */}
      {tab === 'appointments' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleCreateAppointment} className={`lg:col-span-4 ${cardCls} p-6 space-y-3.5`}>
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-[#1769E0]" />
              Schedule Appointment
            </h2>
            <input type="text" required placeholder="Patient Name" value={aptName} onChange={(e) => setAptName(e.target.value)} className={inputCls} />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={0} max={120} required placeholder="Age" value={aptAge} onChange={(e) => setAptAge(e.target.value)} className={inputCls} />
              <input type="tel" placeholder="Phone" value={aptPhone} onChange={(e) => setAptPhone(e.target.value)} className={inputCls} />
            </div>
            <select
              value={aptDeptId}
              onChange={(e) => {
                setAptDeptId(e.target.value);
                setAptDoctorId('');
              }}
              className={inputCls}
            >
              {departments.filter((d) => d.is_active).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select value={aptDoctorId} onChange={(e) => setAptDoctorId(e.target.value)} className={inputCls}>
              <option value="">Any available doctor</option>
              {doctors.filter((d) => d.department_id === aptDeptId).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <input type="datetime-local" required value={aptDateTime} onChange={(e) => setAptDateTime(e.target.value)} className={inputCls} />
            <input type="text" required placeholder="Visit reason" value={aptReason} onChange={(e) => setAptReason(e.target.value)} className={inputCls} />
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Create Appointment
            </button>
          </form>

          <div className={`lg:col-span-8 ${cardCls} overflow-hidden`}>
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2B3B52] flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">Appointments</h2>
              <select value={aptStatusFilter} onChange={(e) => setAptStatusFilter(e.target.value)} className={`${inputCls} w-auto py-1.5 text-xs`}>
                <option value="">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Checked In">Checked In</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
                <option value="No Show">No Show</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Dept / Time</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {filteredAppointments.map((apt) => (
                    <tr key={apt.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{apt.patient_name}</span>
                          <DemoBadge isDemo={apt.is_demo} />
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">{apt.reason}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#9FB0C7]">
                        <div className="font-medium text-[#172B4D] dark:text-[#E2EEFF]">{apt.department_name}</div>
                        <div>{formatTime(apt.scheduled_at)} {apt.linked_token_number ? `· Token ${apt.linked_token_number}` : ''}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF]">
                        {apt.status}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5 text-xs font-semibold">
                        {apt.status === 'Scheduled' && (
                          <button
                            type="button"
                            disabled={busyId === apt.id}
                            onClick={() => handleUpdateAppointment(apt, 'Checked In', true)}
                            className="text-[#1769E0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                          >
                            Check In
                          </button>
                        )}
                        {(apt.status === 'Scheduled' || apt.status === 'Checked In') && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => handleUpdateAppointment(apt, 'Completed', false)}
                              className="text-[#16A36A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => handleUpdateAppointment(apt, 'Cancelled', false)}
                              className="text-[#DC4545] dark:text-[#FCA5A5] hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredAppointments.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                        No appointments match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: FACILITIES */}
      {tab === 'facilities' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddFacility} className={`lg:col-span-4 ${cardCls} p-6 space-y-4`}>
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1769E0]" />
              Add Map Location
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required placeholder="Code (CAF-01)" value={locCode} onChange={(e) => setLocCode(e.target.value)} className={`${inputCls} font-mono uppercase`} />
              <select value={locFloor} onChange={(e) => setLocFloor(e.target.value)} className={inputCls}>
                <option value="0">Ground Floor</option>
                <option value="1">First Floor</option>
                <option value="2">Second Floor</option>
              </select>
            </div>
            <input type="text" required placeholder="Facility Name (e.g. Cafeteria)" value={locName} onChange={(e) => setLocName(e.target.value)} className={inputCls} />
            <select value={locCat} onChange={(e) => setLocCat(e.target.value as LocationCategory)} className={inputCls}>
              <option value="Amenity">Amenity</option>
              <option value="Department">Department</option>
              <option value="Diagnostics">Diagnostics</option>
              <option value="Emergency">Emergency</option>
              <option value="Ward">Ward</option>
            </select>
            <input type="text" required placeholder="Short description" value={locDesc} onChange={(e) => setLocDesc(e.target.value)} className={inputCls} />
            <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Add to Indoor Map
            </button>
          </form>

          <div className={`lg:col-span-8 ${cardCls} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={thRowCls}>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Facility</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Floor</th>
                  </tr>
                </thead>
                <tbody className={tbodyCls}>
                  {locations.map((l) => (
                    <tr key={l.code} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#1769E0] dark:text-[#60A5FA]">{l.code}</td>
                      <td className="py-3 px-4 font-medium text-[#123B66] dark:text-[#F3F6FC]">{l.name}</td>
                      <td className="py-3 px-4 text-[#64748B] dark:text-[#9FB0C7]">{l.category}</td>
                      <td className="py-3 px-4 text-[#64748B] dark:text-[#9FB0C7]">{l.floor_label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className={`${cardCls} p-6 max-w-2xl space-y-6`}>
          <div>
            <h2 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]">
              Hospital &amp; Queue System Settings
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-1">
              Current grace timer:{' '}
              <span className="font-mono font-semibold text-[#123B66] dark:text-[#F3F6FC]">
                {settings?.grace_period_seconds ?? 300}s
              </span>
              . Updates broadcast immediately to all connected dashboards and display screens.
            </p>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9FB0C7]">
              Hospital Information
            </h3>
            <div>
              <label htmlFor="set-hname" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Hospital Name</label>
              <input id="set-hname" type="text" required value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} className={inputCls} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-haddr" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Address</label>
                <input id="set-haddr" type="text" required value={hospitalAddress} onChange={(e) => setHospitalAddress(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="set-hcontact" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Contact Line</label>
                <input id="set-hcontact" type="text" required value={hospitalContact} onChange={(e) => setHospitalContact(e.target.value)} className={inputCls} />
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-[#2B3B52]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9FB0C7]">
              Queue Rules &amp; Timers
            </h3>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="set-grace" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Grace Period (s)</label>
                <input id="set-grace" type="number" min={10} max={1800} value={graceSec} onChange={(e) => setGraceSec(e.target.value)} className={`${inputCls} tabular-nums`} />
              </div>
              <div>
                <label htmlFor="set-ext" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Default Ext (m)</label>
                <input id="set-ext" type="number" min={1} max={30} value={defaultExt} onChange={(e) => setDefaultExt(e.target.value)} className={`${inputCls} tabular-nums`} />
              </div>
              <div>
                <label htmlFor="set-prefix" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Token Prefix Mode</label>
                <select id="set-prefix" value={tokenPrefixMode} onChange={(e) => setTokenPrefixMode(e.target.value as 'Department Code' | 'Sequential')} className={inputCls}>
                  <option value="Department Code">Department Code</option>
                  <option value="Sequential">Sequential</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#64748B] dark:text-[#9FB0C7] font-medium">Grace Presets:</span>
              {[
                { sec: 60, label: '1 min (Demo)' },
                { sec: 300, label: '5 min (Standard)' },
              ].map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => setGraceSec(String(preset.sec))}
                  className={`h-7 px-2.5 rounded-md font-semibold border transition-colors cursor-pointer ${
                    Number(graceSec) === preset.sec
                      ? 'bg-[#1769E0] text-white border-[#1769E0]'
                      : 'bg-white dark:bg-[#0E192A] text-[#123B66] dark:text-[#E2EEFF] border-slate-300 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#1B2B45]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm text-[#172B4D] dark:text-[#E2EEFF] cursor-pointer">
                <input type="checkbox" checked={autoNoShow} onChange={(e) => setAutoNoShow(e.target.checked)} className="w-4 h-4 accent-[#1769E0]" />
                Automatically mark expired Called tokens as No Show (server-side timer)
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[#172B4D] dark:text-[#E2EEFF] cursor-pointer">
                <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} className="w-4 h-4 accent-[#1769E0]" />
                Automatically call next Waiting patient when a Called token expires
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[#172B4D] dark:text-[#E2EEFF] cursor-pointer">
                <input type="checkbox" checked={allowSelfService} onChange={(e) => setAllowSelfService(e.target.checked)} className="w-4 h-4 accent-[#1769E0]" />
                Allow patients to register walk-in tokens online without signing in
              </label>
            </div>

            {settings?.demo_mode && (
              <div className="pt-4 border-t border-slate-200 dark:border-[#2B3B52] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#B45309] dark:text-[#FCD34D]">
                  Demo Mode Arrival Simulator
                </h3>
                <label className="flex items-center gap-2.5 text-sm text-[#172B4D] dark:text-[#E2EEFF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDemoArrivals}
                    onChange={(e) => setAutoDemoArrivals(e.target.checked)}
                    className="w-4 h-4 accent-[#1769E0]"
                  />
                  Automatically introduce fictional DEMO patients into active queues
                </label>
                <div className="max-w-xs">
                  <label htmlFor="set-demo-interval" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                    Demo Arrival Interval (seconds, 15–300)
                  </label>
                  <input
                    id="set-demo-interval"
                    type="number"
                    min={15}
                    max={300}
                    value={demoArrivalInterval}
                    onChange={(e) => setDemoArrivalInterval(e.target.value)}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
              Save Settings
            </button>
            {onResetDemoData && (
              <DemoDataResetButton
                onReset={async () => {
                  await onResetDemoData();
                  await loadAll();
                  setNotice({ type: 'ok', text: 'Local demo IndexedDB database reset to default seed.' });
                }}
              />
            )}
          </div>
        </form>
      )}

      {/* TAB 10: AUDIT LOGS */}
      {tab === 'audit' && (
        <div className={`${cardCls} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">Operational Audit Trail</h2>
              <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-0.5">
                Recorded without passwords or sensitive patient details.
              </p>
            </div>
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Filter logs..."
              className={`${inputCls} w-56 py-1.5 text-xs`}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className={thRowCls}>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className={tbodyCls}>
                {filteredAudits.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums whitespace-nowrap">
                      {formatTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-[#123B66] dark:text-[#F3F6FC]">{log.actor_name}</span>
                      <span className="text-xs text-[#64748B] dark:text-[#9FB0C7]"> · {log.actor_role}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] whitespace-nowrap">
                      {log.entity_type}
                    </td>
                    <td className="py-3 px-4 text-[#172B4D] dark:text-[#E2EEFF]">{log.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Patient Detail / Edit Modal */}
      {selectedPatient && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]">
                    {selectedPatient.patient.full_name}
                  </h3>
                  <DemoBadge isDemo={selectedPatient.patient.is_demo} />
                </div>
                <p className="text-xs font-mono text-[#64748B] dark:text-[#9FB0C7]">
                  {selectedPatient.patient.patient_reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                className="p-1 text-[#64748B] dark:text-[#9FB0C7] hover:bg-slate-100 dark:hover:bg-[#1B2B45] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePatient} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Full Name</label>
                  <input type="text" required value={editPatName} onChange={(e) => setEditPatName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Age</label>
                  <input type="number" min={0} max={120} required value={editPatAge} onChange={(e) => setEditPatAge(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Phone</label>
                <input type="tel" required value={editPatPhone} onChange={(e) => setEditPatPhone(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Visit Reason</label>
                <input type="text" value={editPatReason} onChange={(e) => setEditPatReason(e.target.value)} className={inputCls} />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setSelectedPatient(null)} className="px-3.5 py-2 text-xs text-[#64748B] dark:text-[#9FB0C7] cursor-pointer">
                  Close
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
                  Save Changes
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-slate-200 dark:border-[#2B3B52] space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9FB0C7]">
                Queue History ({selectedPatient.tokens.length})
              </h4>
              {selectedPatient.tokens.map((t) => (
                <div key={t.id} className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0E192A] border border-slate-200 dark:border-[#2B3B52] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#123B66] dark:text-[#F3F6FC]">{t.token_number}</span>
                    <span className="text-[#64748B] dark:text-[#9FB0C7]"> · {t.department_name}</span>
                  </div>
                  <span className={`font-semibold ${statusTextClass(t.queue_status)}`}>{t.queue_status}</span>
                </div>
              ))}
              {selectedPatient.tokens.length === 0 && (
                <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">No queue tokens issued yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Department Modal */}
      {editingDept && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveDepartmentEdit}
            className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]">
              Edit Department ({editingDept.code})
            </h3>
            <div>
              <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Department Name</label>
              <input type="text" required value={editDeptName} onChange={(e) => setEditDeptName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Floor &amp; Room</label>
              <input type="text" required value={editDeptRoom} onChange={(e) => setEditDeptRoom(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">Avg Consultation Minutes</label>
              <input type="number" min={3} max={60} required value={editDeptMins} onChange={(e) => setEditDeptMins(e.target.value)} className={inputCls} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingDept(null)} className="px-4 py-2 text-sm text-[#64748B] dark:text-[#9FB0C7] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer">
                Save Department
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
