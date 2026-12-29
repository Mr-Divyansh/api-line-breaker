import { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  PhoneCall,
  QrCode,
  ShieldCheck,
  Stethoscope,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PublicFooter } from './PublicFooter';
import { apiRequest, ApiError } from '../lib/api';
import {
  getDashboardViewForRole,
  getWorkspaceLabel,
  mapAuthErrorMessage,
  validateStaffLoginForm,
  type LoginFieldErrors,
} from '../lib/authValidation';
import type { AppView } from '../lib/format';
import { formatWaitMins } from '../lib/format';
import type { AuthUser, Department } from '../types';
import hospitalInteriorBg from '../assets/images/login_hospital_interior_1798468441928.jpg';

interface StaffLoginViewProps {
  user?: AuthUser | null;
  departments?: Department[];
  onSelectDeptForRegister?: (deptId: string) => void;
  redirectReason?: string | null;
  onLoginSuccess: (user: AuthUser) => void;
  onLogout?: () => Promise<void> | void;
  onNavigate?: (view: AppView) => void;
  onBackHome: () => void;
}

interface DemoAccountItem {
  label: string;
  email: string;
  role: string;
  summary: string;
}

interface DemoAccountsResponse {
  demo_mode: boolean;
  password: string;
  accounts: DemoAccountItem[];
}

interface DemoPatientAccountItem {
  id: string;
  name: string;
  email: string;
  token_number: string | null;
  queue_status: string | null;
  department_name: string | null;
  doctor_name: string | null;
}

type LoginTab = 'staff' | 'patient';

export function StaffLoginView({
  user = null,
  departments = [],
  onSelectDeptForRegister,
  redirectReason = null,
  onLoginSuccess,
  onLogout,
  onNavigate,
  onBackHome,
}: StaffLoginViewProps) {
  const [activeTab, setActiveTab] = useState<LoginTab>('staff');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [demoInfo, setDemoInfo] = useState<DemoAccountsResponse | null>(null);
  const [demoPatients, setDemoPatients] = useState<DemoPatientAccountItem[]>([]);
  const [demoPatientLoading, setDemoPatientLoading] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [demoQuickRole, setDemoQuickRole] = useState<'patient' | 'doctor' | 'reception' | 'admin' | null>(null);
  const [patientAuthMode, setPatientAuthMode] = useState<'login' | 'register'>('login');
  const [patientFullName, setPatientFullName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientPassword, setPatientPassword] = useState('');
  const [patientAuthBusy, setPatientAuthBusy] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);

  const activeDepartments = departments.filter((d) => d.is_active !== false);
  const chosenDept =
    activeDepartments.find((d) => d.id === selectedDeptId) ?? activeDepartments[0] ?? null;

  const staffTabRef = useRef<HTMLButtonElement | null>(null);
  const patientTabRef = useRef<HTMLButtonElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<DemoAccountsResponse>('/public/demo-accounts')
      .then((res) => {
        if (active && res.demo_mode && Array.isArray(res.accounts) && res.accounts.length > 0) {
          setDemoInfo(res);
          apiRequest<DemoPatientAccountItem[]>('/public/demo-patients')
            .then((pats) => {
              if (active && Array.isArray(pats)) setDemoPatients(pats);
            })
            .catch(() => undefined);
        }
      })
      .catch(() => {
        if (active) setDemoInfo(null);
      });
    apiRequest<{ configured: boolean }>('/auth/supabase/config')
      .then((cfg) => {
        if (active && cfg?.configured) setSupabaseConfigured(true);
      })
      .catch(() => {
        if (active) setSupabaseConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePatientAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = patientEmail.trim().toLowerCase();
    if (!trimmedEmail || !patientPassword) {
      setError('Please enter your email and password.');
      return;
    }
    if (patientAuthMode === 'register' && patientFullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (patientPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setPatientAuthBusy(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>(
        patientAuthMode === 'register' ? '/patient/register' : '/patient/login',
        {
          method: 'POST',
          body: JSON.stringify(
            patientAuthMode === 'register'
              ? {
                  full_name: patientFullName.trim(),
                  email: trimmedEmail,
                  password: patientPassword,
                }
              : {
                  email: trimmedEmail,
                  password: patientPassword,
                },
          ),
        },
      );
      onLoginSuccess(res.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : patientAuthMode === 'register'
            ? 'Unable to create your patient account.'
            : 'Unable to sign in to your patient account.',
      );
    } finally {
      setPatientAuthBusy(false);
    }
  };

  const handlePatientDemoLogin = async (patientEmail: string, fromQuickCard = false) => {
    setError(null);
    setDemoPatientLoading(patientEmail);
    if (fromQuickCard) setDemoQuickRole('patient');
    try {
      const res = await apiRequest<{ user: AuthUser }>('/patient/demo-login', {
        method: 'POST',
        body: JSON.stringify({ email: patientEmail }),
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign into demo patient account.');
    } finally {
      setDemoPatientLoading(null);
      if (fromQuickCard) setDemoQuickRole(null);
    }
  };

  const handleQuickRoleEntry = async (roleKey: 'patient' | 'doctor' | 'reception' | 'admin') => {
    if (!demoInfo?.demo_mode) return;
    setError(null);

    if (roleKey === 'patient') {
      if (demoPatients.length > 0) {
        await handlePatientDemoLogin(demoPatients[0].email, true);
      } else {
        setActiveTab('patient');
        safeNavigate('register');
      }
      return;
    }

    const preferredEmail =
      roleKey === 'doctor'
        ? 'dr.mehta@hospital.demo'
        : roleKey === 'reception'
          ? 'reception@hospital.demo'
          : 'admin@hospital.demo';

    const matchedAccount =
      demoInfo.accounts.find((a) => a.email.toLowerCase() === preferredEmail) ??
      demoInfo.accounts.find((a) => {
        const r = a.role.toLowerCase();
        if (roleKey === 'doctor') return r.includes('doctor');
        if (roleKey === 'reception') return r.includes('reception');
        return r.includes('admin');
      });

    if (!matchedAccount) {
      setError(`No demo ${roleKey} account is currently configured.`);
      return;
    }

    setEmail(matchedAccount.email);
    setFieldErrors({});
    setDemoQuickRole(roleKey);
    try {
      await performLogin(matchedAccount.email, demoInfo.password, true);
    } finally {
      setDemoQuickRole(null);
    }
  };

  const safeNavigate = (target: AppView) => {
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (target === 'home') onBackHome();
  };

  const performLogin = async (loginEmail: string, loginPass: string, isDemoQuickAction = false) => {
    setError(null);
    setLoading(true);
    if (isDemoQuickAction) setDemoLoadingEmail(loginEmail);
    try {
      const res = await apiRequest<{ user: AuthUser; session_mode?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      setPassword('');
      onLoginSuccess(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(mapAuthErrorMessage(err.status, err.code, err.message));
      } else {
        setError(mapAuthErrorMessage());
      }
    } finally {
      setLoading(false);
      setDemoLoadingEmail(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateStaffLoginForm(email, password);
    setFieldErrors(check.fieldErrors);
    if (!check.ok) {
      if (check.fieldErrors.email) {
        emailInputRef.current?.focus();
      } else if (check.fieldErrors.password) {
        passwordInputRef.current?.focus();
      }
      return;
    }

    void performLogin(check.normalizedEmail, password, false);
  };

  const handleSignOut = async () => {
    if (!onLogout) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, tab: LoginTab) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: LoginTab = tab === 'staff' ? 'patient' : 'staff';
      setActiveTab(next);
      (next === 'staff' ? staffTabRef.current : patientTabRef.current)?.focus();
    }
  };

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const roleDashboard = user ? getDashboardViewForRole(user.role) : 'home';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-[#F1F5FA] dark:bg-[#050C1A] text-[#0F1E36] dark:text-white transition-colors duration-200">
      {/* Main Hospital Interior Atmospheric Login Stage */}
      <section className="relative flex-1 overflow-hidden">
        {/* Modern sunlit hospital reception backdrop */}
        <img
          src={hospitalInteriorBg}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-[0.42] dark:opacity-[0.28] scale-[1.01] transition-opacity duration-300"
        />

        {/* Light Mode readable architectural scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 dark:hidden bg-gradient-to-br from-[#F6F9FD]/92 via-[#EEF4FB]/82 to-[#E4EEF9]/90"
        />

        {/* Dark Mode calm clinical scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute inset-0 bg-gradient-to-b from-[#050C1A]/86 via-[#071226]/78 to-[#050B18]/92"
        />

        {/* Subtle ambient corner glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_50%_at_16%_18%,rgba(22,119,242,0.12),transparent_68%),radial-gradient(ellipse_48%_46%_at_86%_80%,rgba(14,165,233,0.09),transparent_68%)] dark:bg-[radial-gradient(ellipse_65%_52%_at_16%_18%,rgba(22,119,242,0.24),transparent_66%),radial-gradient(ellipse_50%_46%_at_86%_80%,rgba(56,189,248,0.14),transparent_66%)]"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
          {/* Top Bar inside Login Stage */}
          <div className="flex items-center justify-between gap-4 mb-8 sm:mb-10">
            <button
              type="button"
              onClick={onBackHome}
              className="alb-btn-press inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-[#123B66] dark:text-white/85 hover:text-[#1677F2] dark:hover:text-white bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/90 dark:border-white/12 shadow-[0_1px_2px_rgba(11,20,40,0.05)] backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </button>

            <div className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-[#123B66]/85 dark:text-[#93C5FD]">
              <ShieldCheck className="w-4 h-4 text-[#1677F2] dark:text-[#38BDF8]" />
              Protected Browser Session
            </div>
          </div>

          {/* Two-Column Responsive Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Brand & Trust Context */}
            <div className="order-2 lg:order-1 lg:col-span-5 space-y-6 lg:pt-4 alb-hero-rise">
              <div className="dark:hidden">
                <BrandLogo size="lg" />
              </div>
              <div className="hidden dark:block">
                <BrandLogo size="lg" inverted />
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#1677F2] dark:text-[#38BDF8]">
                  Hospital Queue &amp; Portal Access
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1B36] dark:text-white leading-[1.12] text-balance">
                  Secure Staff Access.{' '}
                  <span className="text-[#1677F2] dark:text-[#38BDF8]">
                    Zero Barrier for Patients.
                  </span>
                </h1>
                <p className="text-sm sm:text-[15px] text-[#3B4F6B] dark:text-white/75 leading-relaxed max-w-md">
                  Sign in with your assigned hospital staff email to open your role-specific Reception, Doctor, or Admin workspace.
                </p>
              </div>

              {/* Verified Security Highlights */}
              <div className="space-y-3.5 pt-4 border-t border-slate-300/70 dark:border-white/12">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#1677F2]/10 dark:bg-[#1677F2]/20 border border-[#1677F2]/20 dark:border-[#38BDF8]/30 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-[#1677F2] dark:text-[#38BDF8]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F1E36] dark:text-white">
                      Server-Verified Role Security
                    </p>
                    <p className="text-xs text-[#475569] dark:text-white/65 leading-relaxed">
                      Passwords are verified with salted scrypt hashing and expiring HttpOnly cookies — never stored in local storage.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#1677F2]/10 dark:bg-[#1677F2]/20 border border-[#1677F2]/20 dark:border-[#38BDF8]/30 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4 text-[#1677F2] dark:text-[#38BDF8]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F1E36] dark:text-white">
                      Dedicated OPD Workspaces
                    </p>
                    <p className="text-xs text-[#475569] dark:text-white/65 leading-relaxed">
                      Automatic redirect to Reception Desk, Doctor Queue, or Admin Console based on your authorized role.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#16A36A]/10 dark:bg-[#16A36A]/18 border border-[#16A36A]/25 dark:border-[#34D399]/30 flex items-center justify-center shrink-0">
                    <Ticket className="w-4 h-4 text-[#0F7D52] dark:text-[#34D399]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F1E36] dark:text-white">
                      Patients Never Need a Login
                    </p>
                    <p className="text-xs text-[#475569] dark:text-white/65 leading-relaxed">
                      Token registration and live queue tracking work directly with private QR links — no account required.
                    </p>
                  </div>
                </div>
              </div>

              {/* Patient Shortcut & Emergency Guidance */}
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('patient');
                    patientTabRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-[#123B66] dark:text-white bg-white/90 dark:bg-[#1677F2]/22 hover:bg-white dark:hover:bg-[#1677F2]/35 border border-slate-300/80 dark:border-[#38BDF8]/35 shadow-[0_1px_2px_rgba(11,20,40,0.05)] transition-colors cursor-pointer"
                >
                  <Ticket className="w-3.5 h-3.5 text-[#1677F2] dark:text-[#38BDF8]" />
                  Patient Queue Access
                </button>
                <button
                  type="button"
                  onClick={() => safeNavigate('emergency')}
                  className="inline-flex items-center gap-2 text-left text-xs font-semibold text-[#C81E2E] dark:text-[#FCA5A5] hover:underline transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F52235] rounded"
                >
                  <PhoneCall className="w-3.5 h-3.5 shrink-0 text-[#DC2626] dark:text-[#F87171]" />
                  <span>Emergency? View 112 / 108 guidance</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Right Authentication Card */}
            <div className="order-1 lg:order-2 lg:col-span-7 alb-hero-pop">
              <div className="relative rounded-2xl bg-white/95 dark:bg-[#0B172E]/94 border border-slate-200/90 dark:border-white/[0.12] shadow-[0_20px_60px_rgba(11,27,54,0.12)] dark:shadow-[0_24px_70px_rgba(0,0,0,0.52)] overflow-hidden backdrop-blur-xl transition-colors duration-200">
                {/* Server-Gated Demo Mode 4-Role Quick Entry */}
                {demoInfo?.demo_mode && !user && (
                  <div className="p-4 sm:p-5 pb-3 border-b border-slate-200/80 dark:border-white/[0.09] bg-gradient-to-br from-[#F0F7FF] via-[#F8FBFF] to-[#EEF4FF] dark:from-[#0E203F] dark:via-[#0B172E] dark:to-[#0A1428]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1677F2] dark:text-[#38BDF8]">
                          Demo Mode · Choose a Portal
                        </p>
                        <p className="text-xs text-[#475569] dark:text-white/65 mt-0.5">
                          Sample data only — disabled automatically in production or when PostgreSQL is connected.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {(
                        [
                          {
                            key: 'patient',
                            label: 'Patient',
                            hint: 'Queue & Messages',
                            icon: Ticket,
                            accent: 'text-[#0F7D52] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-700/40',
                          },
                          {
                            key: 'doctor',
                            label: 'Doctor',
                            hint: 'Call & Consult',
                            icon: Stethoscope,
                            accent: 'text-[#1677F2] dark:text-[#60A5FA] bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-700/40',
                          },
                          {
                            key: 'reception',
                            label: 'Reception',
                            hint: 'Walk-in & Slip',
                            icon: ClipboardList,
                            accent: 'text-[#C2410C] dark:text-[#FDBA74] bg-orange-50 dark:bg-orange-950/50 border-orange-200/80 dark:border-orange-700/40',
                          },
                          {
                            key: 'admin',
                            label: 'Admin',
                            hint: 'Analytics & Logs',
                            icon: ShieldCheck,
                            accent: 'text-[#123B66] dark:text-[#93C5FD] bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-700/40',
                          },
                        ] as const
                      ).map((item) => {
                        const Icon = item.icon;
                        const isBusy = demoQuickRole === item.key;
                        const anyBusy = loading || demoPatientLoading !== null;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            disabled={anyBusy}
                            onClick={() => void handleQuickRoleEntry(item.key)}
                            className="alb-btn-press min-h-[44px] flex flex-col items-start gap-1.5 rounded-xl bg-white dark:bg-[#081226] border border-slate-200/90 dark:border-white/12 p-3 text-left hover:border-[#1677F2] dark:hover:border-[#38BDF8] hover:shadow-[0_6px_18px_rgba(22,119,242,0.12)] disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
                          >
                            <span
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.accent}`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Icon className="w-4 h-4" />
                              )}
                            </span>
                            <span className="text-xs font-bold text-[#0B1B36] dark:text-white leading-tight">
                              Enter as {item.label}
                            </span>
                            <span className="text-[10.5px] text-[#64748B] dark:text-white/55 leading-tight">
                              {isBusy ? 'Signing in...' : item.hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Segmented Mode Switcher: Staff Sign In vs Patient Access */}
                <div className="p-4 sm:p-5 pb-0">
                  <div
                    role="tablist"
                    aria-label="Choose portal access type"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5FA] dark:bg-[#060E1F] border border-slate-200/80 dark:border-white/[0.08]"
                  >
                    <button
                      ref={staffTabRef}
                      id="tab-staff"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'staff'}
                      aria-controls="panel-staff"
                      onClick={() => setActiveTab('staff')}
                      onKeyDown={(e) => handleTabKeyDown(e, 'staff')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8] ${
                        activeTab === 'staff'
                          ? 'bg-[#1677F2] text-white shadow-[0_4px_14px_rgba(22,119,242,0.28)]'
                          : 'text-[#475569] dark:text-white/65 hover:text-[#0F1E36] dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Login as Staff</span>
                    </button>

                    <button
                      ref={patientTabRef}
                      id="tab-patient"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'patient'}
                      aria-controls="panel-patient"
                      onClick={() => setActiveTab('patient')}
                      onKeyDown={(e) => handleTabKeyDown(e, 'patient')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8] ${
                        activeTab === 'patient'
                          ? 'bg-[#1677F2] text-white shadow-[0_4px_14px_rgba(22,119,242,0.28)]'
                          : 'text-[#475569] dark:text-white/65 hover:text-[#0F1E36] dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <Ticket className="w-4 h-4 shrink-0" />
                      <span>Login as Patient</span>
                    </button>
                  </div>
                </div>

                {/* Tab Panel 1: Staff Authentication */}
                {activeTab === 'staff' && (
                  <div
                    id="panel-staff"
                    role="tabpanel"
                    aria-labelledby="tab-staff"
                    className="p-5 sm:p-8 alb-panel-enter"
                  >
                    {redirectReason && !user && (
                      <div
                        role="status"
                        className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-[#EAF3FF] dark:bg-[#1677F2]/14 border border-[#1677F2]/25 dark:border-[#38BDF8]/30 text-sm text-[#123B66] dark:text-[#BAE6FD]"
                      >
                        <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#1677F2] dark:text-[#38BDF8]" />
                        <span>{redirectReason}</span>
                      </div>
                    )}

                    {/* Already Signed-In State */}
                    {user ? (
                      <div className="space-y-6 py-2">
                        <div className="flex items-start gap-4 p-4 rounded-xl bg-emerald-50 dark:bg-[#16A36A]/12 border border-emerald-200 dark:border-[#34D399]/30">
                          <CheckCircle2 className="w-6 h-6 text-[#0F7D52] dark:text-[#34D399] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#0F7D52] dark:text-[#6EE7B7]">
                              Active Staff Session
                            </p>
                            <h2 className="font-display text-xl font-bold text-[#0B1B36] dark:text-white mt-0.5 truncate">
                              {user.name}
                            </h2>
                            <p className="text-sm text-[#3B4F6B] dark:text-white/75 mt-0.5 truncate">
                              {user.role}
                              {user.department_name ? ` · ${user.department_name}` : ''}
                            </p>
                            <p className="text-xs font-mono text-[#64748B] dark:text-white/55 mt-1 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => safeNavigate(roleDashboard)}
                            className="alb-btn-press inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-[#1677F2] hover:bg-[#1262CA] shadow-[0_6px_18px_rgba(22,119,242,0.28)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]"
                          >
                            Open {getWorkspaceLabel(roleDashboard)}
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={loggingOut}
                            onClick={handleSignOut}
                            className="alb-btn-press inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-[#123B66] dark:text-white/85 hover:text-[#0B1B36] dark:hover:text-white bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] border border-slate-200 dark:border-white/15 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
                          >
                            {loggingOut ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <LogOut className="w-4 h-4" />
                            )}
                            {loggingOut ? 'Signing Out...' : 'Sign Out'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="mb-6">
                          <h2 className="font-display text-2xl font-bold text-[#0B1B36] dark:text-white">
                            Staff Sign In
                          </h2>
                          <p className="mt-1.5 text-sm text-[#475569] dark:text-white/65">
                            Enter your hospital staff email and password to access your authorized dashboard.
                          </p>
                        </div>

                        {error && (
                          <div
                            role="alert"
                            aria-live="assertive"
                            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 dark:border-[#F52235]/40 bg-red-50 dark:bg-[#F52235]/12 text-sm text-[#991B1B] dark:text-[#FECACA]"
                          >
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626] dark:text-[#F87171]" />
                            <span>{error}</span>
                          </div>
                        )}

                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                          {/* Staff Email */}
                          <div>
                            <label
                              htmlFor="login-email"
                              className="block text-sm font-medium text-[#1E293B] dark:text-white/90 mb-1.5"
                            >
                              Staff Email
                            </label>
                            <div className="relative">
                              <Mail
                                aria-hidden="true"
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-white/40"
                              />
                              <input
                                ref={emailInputRef}
                                id="login-email"
                                name="email"
                                type="email"
                                inputMode="email"
                                autoComplete="username"
                                spellCheck={false}
                                value={email}
                                disabled={loading}
                                aria-invalid={Boolean(fieldErrors.email)}
                                aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                                onChange={(e) => {
                                  setEmail(e.target.value);
                                  if (fieldErrors.email) {
                                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                                  }
                                }}
                                placeholder="name@hospital.demo"
                                className={`w-full pl-10 pr-4 py-3 rounded-xl bg-[#F8FAFC] dark:bg-[#060E1F] border text-sm text-[#0F1E36] dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/35 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1677F2]/35 dark:focus:ring-[#1677F2]/60 disabled:opacity-60 ${
                                  fieldErrors.email
                                    ? 'border-[#DC2626] dark:border-[#F87171] focus:border-[#DC2626]'
                                    : 'border-slate-300 dark:border-white/15 focus:border-[#1677F2] dark:focus:border-[#38BDF8]'
                                }`}
                              />
                            </div>
                            {fieldErrors.email && (
                              <p
                                id="login-email-error"
                                role="alert"
                                className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]"
                              >
                                {fieldErrors.email}
                              </p>
                            )}
                          </div>

                          {/* Password */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label
                                htmlFor="login-password"
                                className="block text-sm font-medium text-[#1E293B] dark:text-white/90"
                              >
                                Password
                              </label>
                              {capsLockOn && (
                                <span className="text-[11px] font-medium text-[#B45309] dark:text-[#FDBA74]">
                                  Caps Lock is on
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Lock
                                aria-hidden="true"
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-white/40"
                              />
                              <input
                                ref={passwordInputRef}
                                id="login-password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                value={password}
                                disabled={loading}
                                aria-invalid={Boolean(fieldErrors.password)}
                                aria-describedby={
                                  fieldErrors.password ? 'login-password-error' : undefined
                                }
                                onKeyDown={handlePasswordKeyEvent}
                                onKeyUp={handlePasswordKeyEvent}
                                onBlur={() => setCapsLockOn(false)}
                                onChange={(e) => {
                                  setPassword(e.target.value);
                                  if (fieldErrors.password) {
                                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                                  }
                                }}
                                placeholder="Enter your staff password"
                                className={`w-full pl-10 pr-12 py-3 rounded-xl bg-[#F8FAFC] dark:bg-[#060E1F] border text-sm text-[#0F1E36] dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/35 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1677F2]/35 dark:focus:ring-[#1677F2]/60 disabled:opacity-60 ${
                                  fieldErrors.password
                                    ? 'border-[#DC2626] dark:border-[#F87171] focus:border-[#DC2626]'
                                    : 'border-slate-300 dark:border-white/15 focus:border-[#1677F2] dark:focus:border-[#38BDF8]'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                aria-pressed={showPassword}
                                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 dark:text-white/55 hover:text-[#0F1E36] dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                            {fieldErrors.password && (
                              <p
                                id="login-password-error"
                                role="alert"
                                className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5]"
                              >
                                {fieldErrors.password}
                              </p>
                            )}
                          </div>

                          <button
                            type="submit"
                            disabled={loading}
                            className="alb-btn-press w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-[#1677F2] hover:bg-[#1262CA] dark:hover:bg-[#2585FF] disabled:opacity-65 disabled:cursor-not-allowed shadow-[0_8px_22px_rgba(22,119,242,0.28)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]"
                          >
                            {loading && !demoLoadingEmail ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Signing In...
                              </>
                            ) : (
                              <>
                                Sign In to Staff Portal
                                <ArrowRight className="w-4 h-4" />
                              </>
                            )}
                          </button>
                        </form>

                        <p className="mt-4 text-xs text-[#64748B] dark:text-white/55 leading-relaxed">
                          Need access or a password reset? Contact your hospital administrator.
                        </p>

                        {/* Server-Controlled Demo Preview Panel */}
                        {demoInfo && (
                          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10">
                            <button
                              type="button"
                              onClick={() => setDemoOpen((v) => !v)}
                              aria-expanded={demoOpen}
                              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8] rounded-lg py-1"
                            >
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#B45309] dark:text-[#FDBA74]">
                                  Demo Mode Preview Accounts
                                </p>
                                <p className="text-[11px] text-[#64748B] dark:text-white/55 mt-0.5">
                                  Sample roles provided by the server for testing — disabled when a real database is connected.
                                </p>
                              </div>
                              {demoOpen ? (
                                <ChevronUp className="w-4 h-4 text-slate-500 dark:text-white/50 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-500 dark:text-white/50 shrink-0" />
                              )}
                            </button>

                            {demoOpen && (
                              <div className="mt-3 divide-y divide-slate-200 dark:divide-white/[0.08] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#060E1F]/80 overflow-hidden">
                                {demoInfo.accounts.map((acct) => {
                                  const isBusy = demoLoadingEmail === acct.email;
                                  return (
                                    <div
                                      key={acct.email}
                                      className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-slate-100/80 dark:hover:bg-white/[0.04] transition-colors"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-semibold text-[#0F1E36] dark:text-white truncate">
                                          {acct.label}
                                        </p>
                                        <p className="text-[11px] font-mono text-[#64748B] dark:text-white/55 truncate">
                                          {acct.email}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={loading}
                                        onClick={() => {
                                          setEmail(acct.email);
                                          setFieldErrors({});
                                          void performLogin(acct.email, demoInfo.password, true);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1677F2] dark:text-[#93C5FD] bg-[#EAF3FF] dark:bg-[#1677F2]/18 hover:bg-[#1677F2] hover:text-white dark:hover:bg-[#1677F2]/35 border border-[#1677F2]/25 dark:border-[#1677F2]/40 disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
                                      >
                                        {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                                        {isBusy ? 'Signing In...' : `Enter as ${acct.role}`}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Tab Panel 2: Patient Queue Access */}
                {activeTab === 'patient' && (
                  <div
                    id="panel-patient"
                    role="tabpanel"
                    aria-labelledby="tab-patient"
                    className="p-5 sm:p-8 space-y-6 alb-panel-enter"
                  >
                    <div>
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F7D52] dark:text-[#34D399] mb-2">
                        <CheckCircle2 className="w-4 h-4" />
                        No Account Required — Or Sign In to a Demo Patient Portal
                      </div>
                      <h2 className="font-display text-2xl font-bold text-[#0B1B36] dark:text-white">
                        Patient Portal &amp; Queue Access
                      </h2>
                      <p className="mt-1.5 text-sm text-[#475569] dark:text-white/65 leading-relaxed">
                        Sign in to your patient account to create tickets and chat live with your doctor, or take a quick walk-in token without logging in.
                      </p>
                    </div>

                    {/* Patient Account Sign In / Register Form */}
                    <form
                      onSubmit={(e) => void handlePatientAccountSubmit(e)}
                      className="rounded-xl bg-[#F8FAFC] dark:bg-[#060E1F] border border-slate-200 dark:border-white/10 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#123B66] dark:text-[#93C5FD]">
                          {patientAuthMode === 'login' ? 'Patient Account Sign In' : 'Create Patient Account'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setPatientAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                          }}
                          className="text-xs font-semibold text-[#1677F2] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          {patientAuthMode === 'login' ? 'Need an account?' : 'Already have an account?'}
                        </button>
                      </div>

                      {patientAuthMode === 'register' && (
                        <div>
                          <label htmlFor="pat-full-name" className="sr-only">Full name</label>
                          <input
                            id="pat-full-name"
                            type="text"
                            required
                            value={patientFullName}
                            onChange={(e) => setPatientFullName(e.target.value)}
                            placeholder="Full name"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1A33] text-sm text-[#0F1E36] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1677F2]"
                          />
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="pat-email" className="sr-only">Email</label>
                          <input
                            id="pat-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={patientEmail}
                            onChange={(e) => setPatientEmail(e.target.value)}
                            placeholder="you@gmail.com"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1A33] text-sm text-[#0F1E36] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1677F2]"
                          />
                        </div>
                        <div>
                          <label htmlFor="pat-password" className="sr-only">Password</label>
                          <input
                            id="pat-password"
                            type="password"
                            autoComplete={patientAuthMode === 'register' ? 'new-password' : 'current-password'}
                            required
                            minLength={8}
                            value={patientPassword}
                            onChange={(e) => setPatientPassword(e.target.value)}
                            placeholder="Password (8+ chars)"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1A33] text-sm text-[#0F1E36] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1677F2]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#64748B] dark:text-white/55">
                          {supabaseConfigured
                            ? 'Supabase Auth is configured for verified Google / email sign-in.'
                            : 'Uses isolated server-side patient sessions (HttpOnly cookie).'}
                        </span>
                        <button
                          type="submit"
                          disabled={patientAuthBusy}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1677F2] hover:bg-[#123B66] disabled:opacity-60 cursor-pointer"
                        >
                          {patientAuthBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {patientAuthMode === 'login' ? 'Sign In' : 'Create Account'}
                        </button>
                      </div>
                    </form>

                    {demoPatients.length > 0 && (
                      <div className="rounded-xl bg-[#EAF3FF]/65 dark:bg-[#0D2144]/70 border border-[#1677F2]/25 dark:border-[#38BDF8]/25 p-4 space-y-3">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#123B66] dark:text-[#93C5FD]">
                            Demo Patient Accounts (IndexedDB Shared DB)
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-white/60 mt-0.5">
                            Each patient only sees their own tokens, appointments, and conversation with their assigned doctor.
                          </p>
                        </div>
                        <div className="divide-y divide-slate-200/80 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#060E1F]/80 overflow-hidden">
                          {demoPatients.map((pat) => {
                            const busy = demoPatientLoading === pat.email;
                            return (
                              <div
                                key={pat.id}
                                className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-semibold text-[#0F1E36] dark:text-white truncate">
                                    {pat.name}{' '}
                                    {pat.token_number && (
                                      <span className="font-mono text-[11px] font-bold text-[#1677F2] dark:text-[#60A5FA]">
                                        · {pat.token_number}
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] dark:text-white/55 truncate">
                                    {pat.department_name || 'OPD'}
                                    {pat.doctor_name ? ` · ${pat.doctor_name}` : ''}
                                    {pat.queue_status ? ` · ${pat.queue_status}` : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={demoPatientLoading !== null}
                                  onClick={() => void handlePatientDemoLogin(pat.email)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#1677F2] hover:bg-[#123B66] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                >
                                  {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                                  {busy ? 'Opening...' : 'Patient Login'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {error && (
                      <div className="p-3 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 text-xs font-medium text-[#DC4545] dark:text-[#FCA5A5]">
                        {error}
                      </div>
                    )}

                    {activeDepartments.length > 0 && (
                      <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#060E1F] border border-slate-200 dark:border-white/10 p-4 space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            id="patient-dept-heading"
                            className="text-xs font-semibold uppercase tracking-[0.1em] text-[#123B66] dark:text-[#93C5FD]"
                          >
                            Select Department
                          </p>
                          {chosenDept && (
                            <span className="text-[11px] font-mono text-[#64748B] dark:text-white/60 tabular-nums">
                              Est. {formatWaitMins(chosenDept.estimated_wait_mins ?? 0)}
                            </span>
                          )}
                        </div>

                        <div
                          role="group"
                          aria-labelledby="patient-dept-heading"
                          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                        >
                          {activeDepartments.slice(0, 6).map((dept) => {
                            const selected = chosenDept?.id === dept.id;
                            return (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => setSelectedDeptId(dept.id)}
                                className={`text-left px-3 py-2.5 rounded-lg border text-xs transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-[#EAF3FF] dark:bg-[#1677F2]/22 border-[#1677F2] dark:border-[#38BDF8] text-[#0B1B36] dark:text-white'
                                    : 'bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-[#334155] dark:text-white/75 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
                                }`}
                              >
                                <span className="block font-semibold truncate">{dept.name}</span>
                                <span className="block text-[11px] text-[#64748B] dark:text-white/55 truncate mt-0.5">
                                  {dept.floor_room}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (chosenDept && onSelectDeptForRegister) {
                              onSelectDeptForRegister(chosenDept.id);
                            } else {
                              safeNavigate('register');
                            }
                          }}
                          className="alb-btn-press w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] shadow-[0_6px_18px_rgba(249,115,22,0.28)] transition-all cursor-pointer"
                        >
                          <Ticket className="w-4 h-4 shrink-0" />
                          <span>
                            {chosenDept ? `Get Token for ${chosenDept.name}` : 'Get a Token'}
                          </span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    )}

                    <div className="space-y-3">
                      {activeDepartments.length === 0 && (
                        <button
                          type="button"
                          onClick={() => safeNavigate('register')}
                          className="alb-btn-press w-full text-left p-4 rounded-xl bg-[#EAF3FF] dark:bg-[#1677F2]/14 hover:bg-[#DDEBFD] dark:hover:bg-[#1677F2]/22 border border-[#1677F2]/25 dark:border-[#1677F2]/35 flex items-center justify-between gap-4 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#1677F2] text-white flex items-center justify-center shrink-0">
                              <Ticket className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0B1B36] dark:text-white">
                                Get a Digital OPD Token
                              </p>
                              <p className="text-xs text-[#475569] dark:text-white/65 mt-0.5 leading-relaxed">
                                Choose your department and receive a private QR tracking slip automatically.
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#1677F2] dark:text-[#93C5FD] shrink-0" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => safeNavigate('track')}
                        className="alb-btn-press w-full text-left p-4 rounded-xl bg-[#F8FAFC] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/12 flex items-center justify-between gap-4 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] dark:bg-[#0D2144] border border-[#1677F2]/20 dark:border-white/15 text-[#1677F2] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                            <QrCode className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0B1B36] dark:text-white">
                              Track an Existing Token
                            </p>
                            <p className="text-xs text-[#475569] dark:text-white/65 mt-0.5 leading-relaxed">
                              Open your private QR link or look up your queue position by token number.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 dark:text-white/60 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => safeNavigate('find-place')}
                        className="alb-btn-press w-full text-left p-4 rounded-xl bg-[#F8FAFC] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/12 flex items-center justify-between gap-4 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-[#0D2144] border border-orange-200 dark:border-white/15 text-[#EA580C] dark:text-[#FF8A1F] flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0B1B36] dark:text-white">
                              Find a Hospital Department
                            </p>
                            <p className="text-xs text-[#475569] dark:text-white/65 mt-0.5 leading-relaxed">
                              Use the interactive indoor map for step-free directions across all floors.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 dark:text-white/60 shrink-0" />
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#060E1F] border border-slate-200 dark:border-white/[0.08] text-xs text-[#475569] dark:text-white/60 leading-relaxed">
                      <strong className="text-[#0F1E36] dark:text-white/85 font-semibold">
                        Privacy protection:
                      </strong>{' '}
                      Public token-number lookup hides phone numbers, personal details, and staff notes. Only your issued private QR tracking link displays full slip updates.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter onNavigate={safeNavigate} />
    </div>
  );
}
