import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  MapPin,
  Monitor,
  Navigation,
  PhoneCall,
  QrCode,
  ShieldCheck,
  Stethoscope,
  Ticket,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BrandLogo } from './BrandLogo';
import type { Department } from '../types';
import { formatWaitMins, type AppView } from '../lib/format';
import heroImage from '../assets/images/hospital_opd_hero_1798150618109.jpg';

interface HomeViewProps {
  departments: Department[];
  onNavigate: (view: AppView) => void;
  onSelectDeptForRegister: (deptId: string) => void;
}

export function HomeView({
  departments,
  onNavigate,
  onSelectDeptForRegister,
}: HomeViewProps) {
  const [qrOpen, setQrOpen] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [showAllDepts, setShowAllDepts] = useState(false);

  const visibleDepartments = showAllDepts ? departments : departments.slice(0, 6);
  const featuredDept = departments[0] ?? null;
  const totalWaiting = departments.reduce((sum, d) => sum + (d.waiting_count ?? 0), 0);
  const totalCompleted = departments.reduce((sum, d) => sum + (d.completed_today ?? 0), 0);
  const avgWait = departments.length
    ? Math.round(
        departments.reduce((sum, d) => sum + (d.estimated_wait_mins ?? 0), 0) /
          departments.length,
      )
    : 0;

  const qrUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?action=register`
      : 'https://api-line-breaker.local/register';

  return (
    <div className="bg-[#F8FAFC]">
      {/* Hero Section inspired by supplied API Line Breaker brand design */}
      <section className="bg-gradient-to-b from-[#EAF3FF]/65 via-white to-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-[#1769E0] mb-3">
                DEMO MODE — SAMPLE DATA · OpenVerse &apos;26 Hackathon
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-balance">
                <span className="text-[#123B66] block">Break the Queue.</span>
                <span className="text-[#1769E0] block">Not the Patient’s Time.</span>
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#64748B] leading-relaxed max-w-xl">
                A smarter way to manage hospital visits. Register digitally, track your department token live, and navigate hospital rooms effortlessly with voice guidance.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  Get Your Token
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('find-place')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-[#EAF3FF] hover:border-[#1769E0]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Navigation className="w-4 h-4 text-[#1769E0]" />
                  Find a Place
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-[#64748B] hover:text-[#123B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  QR Check-In
                </button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#64748B]">
                <button
                  type="button"
                  onClick={() => onNavigate('emergency')}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#DC4545] hover:underline cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Emergency Help &amp; 112
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="hover:text-[#123B66] underline-offset-4 hover:underline cursor-pointer"
                >
                  Track an existing token
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-80 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-[#123B66]">
                {!heroError ? (
                  <img
                    src={heroImage}
                    alt="Modern hospital outpatient reception hall with organized seating"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#123B66] to-[#1769E0]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D2A4A]/90 via-[#0D2A4A]/25 to-transparent" />
                {/* Live Queue Status Card Overlay */}
                <div className="absolute bottom-5 left-5 right-5 bg-[#0D2A4A]/92 backdrop-blur-sm border border-white/15 rounded-xl p-4 sm:p-5 text-white">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-medium text-white/70">
                        OPD · {featuredDept?.name ?? 'General Medicine'}
                      </p>
                      <p className="text-xs text-white/75 mt-1">Currently Serving</p>
                      <p className="font-mono text-4xl sm:text-5xl font-bold text-[#4ADE80] tabular-nums leading-none mt-1">
                        {featuredDept?.currently_serving ?? 'A-014'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-white/70">Next Token</p>
                      <p className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
                        {featuredDept?.next_token ?? 'A-015'}
                      </p>
                      <p className="text-xs text-white/75 mt-1.5 tabular-nums">
                        Est. Wait: {formatWaitMins(featuredDept?.estimated_wait_mins ?? 8)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Step Journey Strip matching reference */}
          <div id="how-it-works" className="mt-14 pt-10 border-t border-slate-200">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#123B66] text-center mb-8">
              A Clearer Journey from Arrival to Consultation
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { num: '1', title: 'Register', desc: 'Scan QR code or fill in basic details with no account required.', icon: QrCode, action: () => onNavigate('register') },
                { num: '2', title: 'Choose Department', desc: 'Select the right OPD department and optional doctor.', icon: Building2, action: () => onNavigate('register') },
                { num: '3', title: 'Get Your Token', desc: 'Receive a unique department-wise digital token instantly.', icon: Ticket, action: () => onNavigate('register') },
                { num: '4', title: 'Track & Navigate', desc: 'Follow live queue updates and indoor voice directions.', icon: Monitor, action: () => onNavigate('track') },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={step.action}
                    className="text-left p-5 bg-[#EAF3FF]/45 hover:bg-[#EAF3FF] border border-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <span className="w-7 h-7 rounded-full bg-[#1769E0] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {step.num}
                      </span>
                      <Icon className="w-5 h-5 text-[#1769E0]" />
                    </div>
                    <h3 className="font-display font-bold text-[#123B66] text-base">{step.title}</h3>
                    <p className="mt-1 text-xs text-[#64748B] leading-relaxed">{step.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Key Features & Who It Serves */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#123B66] mb-5">Key Features</h2>
            <div className="grid sm:grid-cols-2 gap-3.5">
              {[
                { label: 'QR-Based Registration', icon: QrCode, view: 'register' as AppView },
                { label: 'Department-Wise Tokens', icon: Ticket, view: 'register' as AppView },
                { label: 'Live Queue Tracking', icon: Activity, view: 'track' as AppView },
                { label: 'Find a Place Indoor Map', icon: MapPin, view: 'find-place' as AppView },
                { label: 'Voice-Guided Navigation', icon: Volume2, view: 'find-place' as AppView },
                { label: 'Waiting-Room Display', icon: Monitor, view: 'display' as AppView },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <button
                    key={feat.label}
                    type="button"
                    onClick={() => onNavigate(feat.view)}
                    className="flex items-center gap-3 p-4 bg-white border border-slate-200 rounded-xl hover:border-[#1769E0]/60 transition-colors text-left cursor-pointer"
                  >
                    <Icon className="w-5 h-5 text-[#1769E0] shrink-0" />
                    <span className="text-sm font-semibold text-[#123B66]">{feat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#123B66] mb-5">Who It Serves</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="p-5 bg-[#EAF3FF] border border-[#1769E0]/15 rounded-xl text-center hover:border-[#1769E0]/45 transition-colors cursor-pointer"
              >
                <Users className="w-8 h-8 text-[#1769E0] mx-auto" />
                <p className="mt-3 font-display font-bold text-[#123B66]">Patients</p>
                <p className="mt-1 text-xs text-[#64748B]">Save Time. Get Better Care.</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="p-5 bg-[#16A36A]/10 border border-[#16A36A]/20 rounded-xl text-center hover:border-[#16A36A]/50 transition-colors cursor-pointer"
              >
                <Stethoscope className="w-8 h-8 text-[#16A36A] mx-auto" />
                <p className="mt-3 font-display font-bold text-[#123B66]">Doctors &amp; Staff</p>
                <p className="mt-1 text-xs text-[#64748B]">Manage Queues Efficiently.</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="p-5 bg-[#EEF2FF] border border-[#4F46E5]/15 rounded-xl text-center hover:border-[#4F46E5]/40 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-8 h-8 text-[#4F46E5] mx-auto" />
                <p className="mt-3 font-display font-bold text-[#123B66]">Administration</p>
                <p className="mt-1 text-xs text-[#64748B]">Improve Hospital Operations.</p>
              </button>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="font-mono text-2xl font-bold text-[#123B66] tabular-nums">{totalWaiting}</p>
                <p className="text-[11px] text-[#64748B]">Waiting Now</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#16A36A] tabular-nums">{totalCompleted}</p>
                <p className="text-[11px] text-[#64748B]">Completed Today</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#1769E0] tabular-nums">{formatWaitMins(avgWait)}</p>
                <p className="text-[11px] text-[#64748B]">Avg Est. Wait</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Department Queues Table */}
      <section id="departments" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#123B66]">
              Live Department Queues
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Check current serving tokens and approximate wait times across outpatient departments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('display')}
            className="text-sm font-semibold text-[#1769E0] hover:text-[#123B66] whitespace-nowrap cursor-pointer"
          >
            Open Waiting Area Display →
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                  <th className="py-3.5 px-5">Department</th>
                  <th className="py-3.5 px-5">Location</th>
                  <th className="py-3.5 px-5">Currently Serving</th>
                  <th className="py-3.5 px-5">Next</th>
                  <th className="py-3.5 px-5 text-right">Waiting</th>
                  <th className="py-3.5 px-5 text-right">Est. Wait</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visibleDepartments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-[#EAF3FF]/40 transition-colors">
                    <td className="py-4 px-5">
                      <div className="font-semibold text-[#123B66]">{dept.name}</div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        Prefix {dept.code} · {dept.avg_consultation_mins}m avg consult
                      </div>
                    </td>
                    <td className="py-4 px-5 text-[#64748B] whitespace-nowrap">{dept.floor_room}</td>
                    <td className="py-4 px-5 font-mono font-bold text-[#16A36A] tabular-nums">
                      {dept.currently_serving ?? 'Ready'}
                    </td>
                    <td className="py-4 px-5 font-mono font-semibold text-[#123B66] tabular-nums">
                      {dept.next_token ?? '—'}
                    </td>
                    <td className="py-4 px-5 text-right font-mono font-medium tabular-nums">
                      {dept.waiting_count ?? 0}
                    </td>
                    <td className="py-4 px-5 text-right font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatWaitMins(dept.estimated_wait_mins)}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectDeptForRegister(dept.id)}
                        className="text-sm font-semibold text-[#1769E0] hover:text-[#123B66] whitespace-nowrap cursor-pointer"
                      >
                        Get Token
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {departments.length > 6 && (
            <div className="px-5 py-3 border-t border-slate-200 bg-[#F8FAFC] text-center">
              <button
                type="button"
                onClick={() => setShowAllDepts((prev) => !prev)}
                className="text-xs font-semibold text-[#1769E0] hover:text-[#123B66] cursor-pointer"
              >
                {showAllDepts
                  ? 'Show top 6 departments'
                  : `Show all ${departments.length} departments`}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Deep Navy Footer matching reference with ECG accent */}
      <footer className="bg-[#123B66] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-5">
            <BrandLogo size="md" inverted />
            <span className="hidden sm:inline-block h-5 w-px bg-white/20" />
            <p className="text-sm italic text-white/80">
              Break the Queue. Not the Patient’s Time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm text-white/80">
            <button type="button" onClick={() => onNavigate('register')} className="hover:text-white cursor-pointer">
              Register
            </button>
            <button type="button" onClick={() => onNavigate('track')} className="hover:text-white cursor-pointer">
              Track Token
            </button>
            <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white cursor-pointer">
              Find a Place
            </button>
            <button type="button" onClick={() => onNavigate('emergency')} className="hover:text-white cursor-pointer">
              Emergency
            </button>
            <button type="button" onClick={() => onNavigate('login')} className="hover:text-white cursor-pointer">
              Staff Login
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-white/80">
            <svg width="56" height="20" viewBox="0 0 56 20" fill="none" aria-hidden="true">
              <path
                d="M0 10H18L22 3L27 17L31 7L34 10H56"
                stroke="#38BDF8"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>
              Developed by <strong className="text-[#38BDF8]">API Devs</strong>
            </span>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 text-xs text-white/60 flex flex-col sm:flex-row justify-between gap-2">
            <span>DEMO MODE — Sample Data · OpenVerse &apos;26 Hackathon MVP · Not for clinical use.</span>
            <span>City General Hospital — OPD Block · Simulated indoor map &amp; queue messaging</span>
          </div>
        </div>
      </footer>

      {/* QR Code Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#123B66]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Code Patient Registration"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#123B66]">
                  QR Patient Check-In
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  Display this code at hospital entrances for contactless registration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-6 flex flex-col items-center justify-center p-6 bg-[#EAF3FF]/50 border border-slate-200 rounded-lg">
              <QRCodeSVG value={qrUrl} size={184} fgColor="#123B66" bgColor="#FFFFFF" />
              <p className="mt-4 text-xs text-[#64748B] text-center">
                Scan with any smartphone camera to open registration directly.
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#123B66] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrOpen(false);
                  onNavigate('register');
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer"
              >
                Open Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
