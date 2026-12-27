import { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);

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
        }
      })
      .catch(() => {
        if (active) setDemoInfo(null);
      });
    return () => {
      active = false;
    };
  }, []);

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
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-[#050C1A] text-white">
      {/* Main Dark Navy Login Stage */}
      <section className="relative flex-1 overflow-hidden">
        {/* Restrained architectural grid & electric-blue ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 65% 50% at 18% 20%, rgba(22, 119, 242, 0.24), transparent 65%), radial-gradient(ellipse 50% 45% at 88% 75%, rgba(14, 165, 233, 0.14), transparent 65%), linear-gradient(180deg, #050C1A 0%, #071226 52%, #050B18 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #93C5FD 1px, transparent 1px), linear-gradient(to bottom, #93C5FD 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
          {/* Top Navigation Bar inside Login Stage */}
          <div className="flex items-center justify-between gap-4 mb-8 sm:mb-10">
            <button
              type="button"
              onClick={onBackHome}
              className="alb-btn-press inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium text-white/80 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </button>

            <div className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-[#93C5FD]">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
              Protected Browser Session
            </div>
          </div>

          {/* Two-Column Responsive Layout (Auth card first on mobile, right column on desktop) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Brand & Trust Context */}
            <div className="order-2 lg:order-1 lg:col-span-5 space-y-6 lg:pt-4 alb-hero-rise">
              <BrandLogo size="lg" inverted />

              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#38BDF8]">
                  Hospital Queue &amp; Portal Access
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.12] text-balance">
                  Secure Staff Access.{' '}
                  <span className="bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#1677F2] bg-clip-text text-transparent">
                    Zero Barrier for Patients.
                  </span>
                </h1>
                <p className="text-sm sm:text-[15px] text-white/70 leading-relaxed max-w-md">
                  Sign in with your assigned hospital staff email to open your role-specific Reception, Doctor, or Admin workspace.
                </p>
              </div>

              {/* Concise Verified Security Highlights */}
              <div className="space-y-3.5 pt-2 border-t border-white/10">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#1677F2]/15 border border-[#1677F2]/30 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Server-Verified Role Security</p>
                    <p className="text-xs text-white/60 leading-relaxed">
                      Passwords are verified with salted scrypt hashing and expiring HttpOnly cookies — never stored in local storage.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#1677F2]/15 border border-[#1677F2]/30 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4 text-[#38BDF8]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Dedicated OPD Workspaces</p>
                    <p className="text-xs text-white/60 leading-relaxed">
                      Automatic redirect to Reception Desk, Doctor Queue, or Admin Console based on your authorized role.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#16A36A]/15 border border-[#16A36A]/30 flex items-center justify-center shrink-0">
                    <Ticket className="w-4 h-4 text-[#34D399]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">Patients Never Need a Login</p>
                    <p className="text-xs text-white/60 leading-relaxed">
                      Token registration and live queue tracking work directly with private QR links — no account required.
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Patient Shortcut & Emergency Link */}
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('patient');
                    patientTabRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold text-white bg-[#1677F2]/20 hover:bg-[#1677F2]/35 border border-[#38BDF8]/35 transition-colors cursor-pointer"
                >
                  <Ticket className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Login as Patient
                </button>
                <button
                  type="button"
                  onClick={() => safeNavigate('emergency')}
                  className="inline-flex items-center gap-2 text-left text-xs font-semibold text-[#FCA5A5] hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F52235] rounded"
                >
                  <PhoneCall className="w-3.5 h-3.5 shrink-0 text-[#F87171]" />
                  <span>Emergency? View 112 / 108 guidance</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Right Authentication Card */}
            <div className="order-1 lg:order-2 lg:col-span-7 alb-hero-pop">
              <div className="relative rounded-2xl bg-[#0B172E]/95 border border-white/[0.12] shadow-[0_24px_70px_rgba(0,0,0,0.52)] overflow-hidden backdrop-blur-xl">
                {/* Subtle Electric Blue Top Accent Bar */}
                <div
                  aria-hidden="true"
                  className="h-[3px] w-full bg-gradient-to-r from-[#1677F2] via-[#38BDF8] to-[#1677F2]"
                />

                {/* Segmented Mode Switcher: Staff Sign In vs Patient Access */}
                <div className="p-4 sm:p-5 pb-0">
                  <div
                    role="tablist"
                    aria-label="Choose portal access type"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#060E1F] border border-white/[0.08]"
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
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
                        activeTab === 'staff'
                          ? 'bg-[#1677F2] text-white shadow-[0_6px_18px_rgba(22,119,242,0.35)]'
                          : 'text-white/65 hover:text-white hover:bg-white/[0.05]'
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
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
                        activeTab === 'patient'
                          ? 'bg-[#1677F2] text-white shadow-[0_6px_18px_rgba(22,119,242,0.35)]'
                          : 'text-white/65 hover:text-white hover:bg-white/[0.05]'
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
                        className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-[#1677F2]/12 border border-[#38BDF8]/30 text-sm text-[#BAE6FD]"
                      >
                        <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#38BDF8]" />
                        <span>{redirectReason}</span>
                      </div>
                    )}

                    {/* Already Signed-In State */}
                    {user ? (
                      <div className="space-y-6 py-2">
                        <div className="flex items-start gap-4 p-4 rounded-xl bg-[#16A36A]/10 border border-[#34D399]/30">
                          <CheckCircle2 className="w-6 h-6 text-[#34D399] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#6EE7B7]">
                              Active Staff Session
                            </p>
                            <h2 className="font-display text-xl font-bold text-white mt-0.5 truncate">
                              {user.name}
                            </h2>
                            <p className="text-sm text-white/75 mt-0.5 truncate">
                              {user.role}
                              {user.department_name ? ` · ${user.department_name}` : ''}
                            </p>
                            <p className="text-xs font-mono text-white/55 mt-1 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => safeNavigate(roleDashboard)}
                            className="alb-btn-press inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-[#1677F2] hover:bg-[#1E88FF] shadow-[0_8px_22px_rgba(22,119,242,0.32)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
                          >
                            Open {getWorkspaceLabel(roleDashboard)}
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={loggingOut}
                            onClick={handleSignOut}
                            className="alb-btn-press inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white/85 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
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
                          <h2 className="font-display text-2xl font-bold text-white">
                            Staff Sign In
                          </h2>
                          <p className="mt-1.5 text-sm text-white/65">
                            Enter your hospital staff email and password to access your authorized dashboard.
                          </p>
                        </div>

                        {error && (
                          <div
                            role="alert"
                            aria-live="assertive"
                            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl border border-[#F52235]/40 bg-[#F52235]/12 text-sm text-[#FECACA]"
                          >
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                            <span>{error}</span>
                          </div>
                        )}

                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                          {/* Staff Email */}
                          <div>
                            <label
                              htmlFor="login-email"
                              className="block text-sm font-medium text-white/90 mb-1.5"
                            >
                              Staff Email
                            </label>
                            <div className="relative">
                              <Mail
                                aria-hidden="true"
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40"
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
                                className={`w-full pl-10 pr-4 py-3 rounded-xl bg-[#060E1F] border text-sm text-white placeholder:text-white/35 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1677F2]/60 disabled:opacity-60 ${
                                  fieldErrors.email
                                    ? 'border-[#F87171] focus:border-[#F87171]'
                                    : 'border-white/15 focus:border-[#38BDF8]'
                                }`}
                              />
                            </div>
                            {fieldErrors.email && (
                              <p
                                id="login-email-error"
                                role="alert"
                                className="mt-1.5 text-xs font-medium text-[#FCA5A5]"
                              >
                                {fieldErrors.email}
                              </p>
                            )}
                          </div>

                          {/* Password with Show/Hide Toggle & Caps Lock Hint */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label
                                htmlFor="login-password"
                                className="block text-sm font-medium text-white/90"
                              >
                                Password
                              </label>
                              {capsLockOn && (
                                <span className="text-[11px] font-medium text-[#FDBA74]">
                                  Caps Lock is on
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Lock
                                aria-hidden="true"
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40"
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
                                className={`w-full pl-10 pr-12 py-3 rounded-xl bg-[#060E1F] border text-sm text-white placeholder:text-white/35 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1677F2]/60 disabled:opacity-60 ${
                                  fieldErrors.password
                                    ? 'border-[#F87171] focus:border-[#F87171]'
                                    : 'border-white/15 focus:border-[#38BDF8]'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                aria-pressed={showPassword}
                                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-lg text-white/55 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8]"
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
                                className="mt-1.5 text-xs font-medium text-[#FCA5A5]"
                              >
                                {fieldErrors.password}
                              </p>
                            )}
                          </div>

                          <button
                            type="submit"
                            disabled={loading}
                            className="alb-btn-press w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-[#1677F2] hover:bg-[#2585FF] disabled:opacity-65 disabled:cursor-not-allowed shadow-[0_10px_26px_rgba(22,119,242,0.34)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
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

                        {/* Honest Help Text (no fake password reset flow) */}
                        <p className="mt-4 text-xs text-white/55 leading-relaxed">
                          Need access or a password reset? Self-service recovery is not enabled in this prototype — please contact your hospital administrator.
                        </p>

                        {/* Server-Controlled Demo Preview Panel (hidden automatically when disabled or using PostgreSQL) */}
                        {demoInfo && (
                          <div className="mt-6 pt-5 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => setDemoOpen((v) => !v)}
                              aria-expanded={demoOpen}
                              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] rounded-lg py-1"
                            >
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                                  Demo Mode Preview Accounts
                                </p>
                                <p className="text-[11px] text-white/55 mt-0.5">
                                  Sample roles provided by the server for testing — disabled when a real database is connected.
                                </p>
                              </div>
                              {demoOpen ? (
                                <ChevronUp className="w-4 h-4 text-white/50 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-white/50 shrink-0" />
                              )}
                            </button>

                            {demoOpen && (
                              <div className="mt-3 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#060E1F]/80 overflow-hidden">
                                {demoInfo.accounts.map((acct) => {
                                  const isBusy = demoLoadingEmail === acct.email;
                                  return (
                                    <div
                                      key={acct.email}
                                      className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                                          {acct.label}
                                        </p>
                                        <p className="text-[11px] font-mono text-white/55 truncate">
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
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#93C5FD] bg-[#1677F2]/15 hover:bg-[#1677F2]/25 border border-[#1677F2]/35 hover:text-white disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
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

                {/* Tab Panel 2: Login as Patient (Direct department selection + Get Token) */}
                {activeTab === 'patient' && (
                  <div
                    id="panel-patient"
                    role="tabpanel"
                    aria-labelledby="tab-patient"
                    className="p-5 sm:p-8 space-y-6 alb-panel-enter"
                  >
                    <div>
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#34D399] mb-2">
                        <CheckCircle2 className="w-4 h-4" />
                        No Account or Password Required
                      </div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        Patient Queue Access
                      </h2>
                      <p className="mt-1.5 text-sm text-white/65 leading-relaxed">
                        Select your department directly below to get a digital token right away, or track an existing queue slip.
                      </p>
                    </div>

                    {/* Direct Department Selector inside Patient Login */}
                    {activeDepartments.length > 0 && (
                      <div className="rounded-xl bg-[#060E1F] border border-white/10 p-4 space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            id="patient-dept-heading"
                            className="text-xs font-semibold uppercase tracking-[0.1em] text-[#93C5FD]"
                          >
                            Select Department
                          </p>
                          {chosenDept && (
                            <span className="text-[11px] font-mono text-white/60">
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
                                    ? 'bg-[#1677F2]/20 border-[#38BDF8] text-white'
                                    : 'bg-white/[0.03] border-white/10 text-white/75 hover:bg-white/[0.07] hover:text-white'
                                }`}
                              >
                                <span className="block font-semibold truncate">{dept.name}</span>
                                <span className="block text-[11px] text-white/55 truncate mt-0.5">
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
                          className="alb-btn-press w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] hover:brightness-105 shadow-[0_8px_22px_rgba(255,138,31,0.34)] transition-all cursor-pointer"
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
                          className="alb-btn-press w-full text-left p-4 rounded-xl bg-[#1677F2]/12 hover:bg-[#1677F2]/20 border border-[#1677F2]/35 flex items-center justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#1677F2] text-white flex items-center justify-center shrink-0">
                              <Ticket className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white">
                                Get a Digital OPD Token
                              </p>
                              <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                                Choose your department and receive a private QR tracking slip automatically.
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#93C5FD] shrink-0" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => safeNavigate('track')}
                        className="alb-btn-press w-full text-left p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/12 flex items-center justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#0D2144] border border-white/15 text-[#38BDF8] flex items-center justify-center shrink-0">
                            <QrCode className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white">
                              Track an Existing Token
                            </p>
                            <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                              Open your private QR link or look up your queue position by token number.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-white/60 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => safeNavigate('find-place')}
                        className="alb-btn-press w-full text-left p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/12 flex items-center justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#0D2144] border border-white/15 text-[#FF8A1F] flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white">
                              Find a Hospital Department
                            </p>
                            <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                              Use the interactive indoor map for step-free directions across all floors.
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-white/60 shrink-0" />
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#060E1F] border border-white/[0.08] text-xs text-white/60 leading-relaxed">
                      <strong className="text-white/85 font-semibold">Privacy protection:</strong>{' '}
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
