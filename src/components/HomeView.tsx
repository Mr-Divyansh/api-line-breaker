import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Clock,
  MapPin,
  Monitor,
  PhoneCall,
  QrCode,
  Siren,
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
const HERO_BP_IMAGE = '/assets/aistudio/ChatGPT_Image_Dec_25__2026__01_10_37_PM_a94e797c.webp';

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
  const [confirmCallOpen, setConfirmCallOpen] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [showAllDepts, setShowAllDepts] = useState(false);

  const visibleDepartments = showAllDepts ? departments : departments.slice(0, 6);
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

  const heroFeatures = [
    {
      title: 'QR-Based Registration',
      desc: 'Quick and hassle-free check-in',
      icon: QrCode,
      boxClass: 'bg-[#DCEBFF] text-[#0B63F6]',
      action: () => setQrOpen(true),
    },
    {
      title: 'Real-Time Tracking',
      desc: 'Track your queue live',
      icon: Clock,
      boxClass: 'bg-[#CFF8FA] text-[#0891B2]',
      action: () => onNavigate('track'),
    },
    {
      title: 'Smart Notifications',
      desc: 'Get updates on your turn',
      icon: Bell,
      boxClass: 'bg-[#EAE2FF] text-[#7C3AED]',
      action: () => onNavigate('track'),
    },
    {
      title: 'Department Navigation',
      desc: 'Find your way easily',
      icon: MapPin,
      boxClass: 'bg-[#FFEBD1] text-[#EA580C]',
      action: () => onNavigate('find-place'),
    },
  ];

  return (
    <div className="bg-[#F4F8FD] overflow-x-clip">
      {/* ================================================================
          PREMIUM HEALTHCARE SAAS HERO SECTION
          ================================================================ */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#052462] via-[#0947B5] to-[#2F7CE8] text-white">
        {/* Continuous Full-Bleed Atmospheric Base Layer (zero vertical seams) */}
        {!heroError && (
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-0 pointer-events-none select-none overflow-hidden"
          >
            {/* Feathered photograph anchored right so cuff, hand & BP monitor stay crisp */}
            <div
              className="absolute inset-y-0 right-0 w-[88%] xl:w-[82%]"
              style={{
                WebkitMaskImage:
                  'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.03) 10%, rgba(0,0,0,0.16) 22%, rgba(0,0,0,0.48) 36%, rgba(0,0,0,0.82) 50%, rgba(0,0,0,0.96) 62%, #000 72%)',
                maskImage:
                  'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.03) 10%, rgba(0,0,0,0.16) 22%, rgba(0,0,0,0.48) 36%, rgba(0,0,0,0.82) 50%, rgba(0,0,0,0.96) 62%, #000 72%)',
              }}
            >
              <img
                src={HERO_BP_IMAGE}
                alt="Doctor checking a patient's blood pressure with a digital blood pressure monitor"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover object-[76%_46%]"
              />
            </div>

            {/* Full-width seamless navy -> cobalt -> transparent gradient wash */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(100deg, rgba(5,36,98,0.98) 0%, rgba(6,44,118,0.92) 22%, rgba(9,64,168,0.68) 38%, rgba(12,84,204,0.34) 52%, rgba(28,118,228,0.12) 66%, rgba(120,188,255,0.02) 82%, transparent 100%)',
              }}
            />

            {/* Soft radial lighting accent to tie left copy area into clinical photo */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 56% 78% at 24% 48%, rgba(11,99,246,0.28) 0%, rgba(56,225,255,0.08) 42%, transparent 74%)',
              }}
            />

            {/* Gentle full-width bottom glaze for the bottom feature strip */}
            <div
              className="absolute inset-x-0 bottom-0 h-44"
              style={{
                background:
                  'linear-gradient(180deg, rgba(9,64,168,0) 0%, rgba(10,70,176,0.32) 58%, rgba(7,46,124,0.62) 100%)',
              }}
            />

            {/* Soft full-width top glaze behind the floating glass navbar */}
            <div
              className="absolute inset-x-0 top-0 h-32"
              style={{
                background:
                  'linear-gradient(180deg, rgba(5,36,98,0.42) 0%, rgba(5,36,98,0.12) 55%, rgba(5,36,98,0) 100%)',
              }}
            />
          </div>
        )}

        {/* Ambient Layered Glows & Subtle Dot Matrix */}
        <div
          aria-hidden="true"
          className="absolute -left-24 top-1/4 w-[420px] h-[420px] rounded-full bg-[#38E1FF]/20 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute left-0 top-16 bottom-24 w-28 opacity-25 pointer-events-none hidden sm:block"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1.4px, transparent 1.4px)',
            backgroundSize: '14px 14px',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute right-0 bottom-0 w-44 h-44 opacity-30 pointer-events-none hidden sm:block"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1.6px, transparent 1.6px)',
            backgroundSize: '14px 14px',
          }}
        />
        {/* Crisp sweeping light arc at bottom */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 pointer-events-none opacity-45"
          style={{
            background:
              'radial-gradient(120% 100% at 80% 100%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 60%)',
          }}
        />

        {/* Hero Main Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 lg:pt-36 pb-8 sm:pb-10 lg:pb-12">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Column: Copy, CTAs & Emergency Card */}
            <div className="lg:col-span-6 xl:col-span-6">
              {/* Introductory Pill + Subtle Cyan ECG Accent */}
              <div className="flex flex-wrap items-center gap-3 mb-5">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-[#38E1FF]/45 text-[11px] font-bold tracking-[0.09em] text-white shadow-[0_0_20px_rgba(56,225,255,0.18)]">
                  <span className="w-2 h-2 rounded-full bg-[#38E1FF] shadow-[0_0_8px_#38E1FF]" />
                  SMART HOSPITAL QUEUE MANAGEMENT
                </span>
                <svg
                  width="88"
                  height="28"
                  viewBox="0 0 88 28"
                  fill="none"
                  aria-hidden="true"
                  className="hidden sm:block opacity-90 drop-shadow-[0_0_6px_rgba(56,225,255,0.75)]"
                >
                  <path
                    d="M2 15H24L29 10L34 20L39 4L45 24L50 11L54 15H86"
                    stroke="#38E1FF"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* Hero Headline */}
              <h1 className="font-display text-[38px] sm:text-5xl lg:text-[56px] xl:text-[60px] font-extrabold tracking-[-0.025em] leading-[1.06] text-white drop-shadow-[0_2px_16px_rgba(6,32,88,0.35)]">
                Break the{' '}
                <span className="text-[#38E1FF]">Queue.</span>
                <br />
                Not the{' '}
                <span className="bg-gradient-to-r from-[#38E1FF] to-[#5CEBFF] bg-clip-text text-transparent">
                  Patient’s Time.
                </span>
              </h1>

              {/* Supporting Copy */}
              <p className="mt-5 text-[15px] sm:text-[17px] text-[#E6F1FF] leading-relaxed max-w-[490px] font-normal">
                Skip the long waiting lines. Get digital tokens, track your queue in real time and navigate hospital departments with ease.
              </p>

              {/* Main CTA Buttons */}
              <div className="mt-7 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-bold text-white bg-gradient-to-r from-[#0B63F6] via-[#1374FF] to-[#1DA1FF] rounded-xl border border-[#7CC4FF]/50 shadow-[0_10px_28px_rgba(14,132,255,0.48),inset_0_1px_0_rgba(255,255,255,0.35)] hover:from-[#0852CE] hover:to-[#0B78E8] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38E1FF]"
                >
                  <Ticket className="w-4.5 h-4.5 shrink-0" strokeWidth={2.2} />
                  Get a Token
                  <ArrowRight className="w-4.5 h-4.5 shrink-0" strokeWidth={2.2} />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('find-place')}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-semibold text-white bg-white/10 backdrop-blur-md border border-white/50 rounded-xl hover:bg-white/20 hover:border-white/80 transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <MapPin className="w-4.5 h-4.5 shrink-0" strokeWidth={2.1} />
                  Find a Place
                </button>
              </div>

              {/* Compact Emergency Assistance Card (Cancel My Token intentionally removed) */}
              <div className="mt-7 max-w-[445px] bg-[#FFE4E8]/95 backdrop-blur-md border border-[#FCA5A5]/70 rounded-2xl px-4 py-3.5 shadow-[0_12px_28px_rgba(7,31,84,0.25)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#FF1F2D] text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(255,31,45,0.42)]">
                    <Siren className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold text-[#DC1E2C] leading-tight">
                      Emergency Assistance
                    </p>
                    <p className="text-xs sm:text-[13px] font-medium text-[#334155] mt-0.5 truncate">
                      For immediate emergencies, call 112.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmCallOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-bold text-white bg-[#FF1F2D] rounded-xl shadow-[0_4px_12px_rgba(255,31,45,0.35)] hover:bg-[#DC1E2C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" strokeWidth={2.3} />
                  Call 112
                </button>
              </div>
            </div>

            {/* Mobile / Tablet Feathered Healthcare Visual (blended into hero blue, no hard box edge) */}
            <div className="lg:hidden -mx-4 sm:-mx-6 overflow-hidden">
              <div
                className="relative w-full"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.45) 14%, #000 32%, #000 76%, rgba(0,0,0,0.4) 92%, transparent 100%)',
                  maskImage:
                    'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.45) 14%, #000 32%, #000 76%, rgba(0,0,0,0.4) 92%, transparent 100%)',
                }}
              >
                {!heroError ? (
                  <img
                    src={HERO_BP_IMAGE}
                    alt="Doctor checking a patient's blood pressure with a digital blood pressure monitor"
                    onError={() => setHeroError(true)}
                    className="w-full h-auto aspect-[16/10] object-cover object-[50%_46%]"
                  />
                ) : (
                  <div className="w-full aspect-[16/10] bg-gradient-to-br from-[#0B52CC] to-[#38E1FF]/40" />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(6,41,107,0.52) 0%, rgba(9,64,168,0.10) 28%, rgba(9,64,168,0.06) 72%, rgba(7,46,124,0.48) 100%)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Bottom Translucent 4-Feature Strip */}
          <div className="mt-10 lg:mt-16 bg-white/88 backdrop-blur-xl border border-white/85 rounded-2xl shadow-[0_14px_40px_rgba(8,42,102,0.2)] overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#1E3A8A]/12">
              {heroFeatures.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <button
                    key={feat.title}
                    type="button"
                    onClick={feat.action}
                    className={`flex items-center gap-3.5 px-5 py-4 text-left hover:bg-white/75 transition-colors cursor-pointer group ${
                      idx >= 2 ? 'sm:border-t lg:border-t-0 border-[#1E3A8A]/12' : ''
                    } ${idx % 2 === 1 ? 'sm:border-l lg:border-l-0 border-[#1E3A8A]/12' : ''}`}
                  >
                    <span
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${feat.boxClass}`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={2.1} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-bold text-[#0E2A5C] leading-snug">
                        {feat.title}
                      </span>
                      <span className="block text-xs text-[#475569] mt-0.5 leading-snug">
                        {feat.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Prototype Status Strip */}
      <div className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          <span className="font-semibold text-[#123B66]">
            Hackathon Prototype · Demo Mode (Sample Data)
          </span>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              <strong className="font-mono text-[#123B66]">{totalWaiting}</strong> waiting now
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono text-[#16A36A]">{totalCompleted}</strong> completed today
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Avg est. wait <strong className="font-mono text-[#1769E0]">{formatWaitMins(avgWait)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Live Department Queues Table */}
      <section id="departments" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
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

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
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

      {/* Who It Serves & Quick Capabilities (Patient & Staff roles only) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#123B66] mb-5">Platform Highlights</h2>
            <div className="grid sm:grid-cols-2 gap-3.5">
              {[
                { label: 'QR-Based Registration', icon: QrCode, view: 'register' as AppView },
                { label: 'Department-Wise Tokens', icon: Ticket, view: 'register' as AppView },
                { label: 'Live Queue Tracking', icon: Activity, view: 'track' as AppView },
                { label: 'Indoor Hospital Map', icon: MapPin, view: 'find-place' as AppView },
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
            <div className="grid sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="p-6 bg-[#EAF3FF] border border-[#1769E0]/15 rounded-2xl text-left hover:border-[#1769E0]/45 transition-colors cursor-pointer"
              >
                <Users className="w-8 h-8 text-[#1769E0]" />
                <p className="mt-3 font-display font-bold text-lg text-[#123B66]">Patients</p>
                <p className="mt-1 text-sm text-[#64748B]">
                  Get digital tokens, check estimated wait times, and navigate hospital departments easily.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="p-6 bg-[#16A36A]/10 border border-[#16A36A]/20 rounded-2xl text-left hover:border-[#16A36A]/50 transition-colors cursor-pointer"
              >
                <Stethoscope className="w-8 h-8 text-[#16A36A]" />
                <p className="mt-3 font-display font-bold text-lg text-[#123B66]">Hospital Staff</p>
                <p className="mt-1 text-sm text-[#64748B]">
                  Register walk-in patients, call the next token, and keep outpatient queues moving smoothly.
                </p>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Deep Navy Footer */}
      <footer className="bg-[#0A2558] text-white">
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
              Get a Token
            </button>
            <button type="button" onClick={() => onNavigate('track')} className="hover:text-white cursor-pointer">
              Track Token
            </button>
            <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white cursor-pointer">
              Find Place
            </button>
            <button type="button" onClick={() => onNavigate('emergency')} className="hover:text-white cursor-pointer">
              Emergency
            </button>
            <button type="button" onClick={() => onNavigate('login')} className="hover:text-white cursor-pointer">
              Login as Staff
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-white/80">
            <svg width="56" height="20" viewBox="0 0 56 20" fill="none" aria-hidden="true">
              <path
                d="M0 10H18L22 3L27 17L31 7L34 10H56"
                stroke="#38E1FF"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>
              Developed by <strong className="text-[#38E1FF]">API Devs</strong>
            </span>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 text-xs text-white/60 flex flex-col sm:flex-row justify-between gap-2">
            <span>DEMO MODE — Sample Data · OpenVerse &apos;26 Hackathon Prototype · Not connected to live hospital systems.</span>
            <span>City General Hospital — OPD Block · Simulated indoor map &amp; queue messaging</span>
          </div>
        </div>
      </footer>

      {/* Explicit Emergency 112 Call Confirmation Modal */}
      {confirmCallOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2558]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm emergency call to 112"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#DC2626]">
                <PhoneCall className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-lg font-bold text-[#123B66]">
                  Confirm Call to 112
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#172B4D] leading-relaxed">
              This will open your device&apos;s phone dialer to call <strong>112</strong> for immediate emergency assistance. This prototype does not automatically dispatch ambulances.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#123B66] cursor-pointer"
              >
                Cancel
              </button>
              <a
                href="tel:112"
                onClick={() => setConfirmCallOpen(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#FF1F2D] rounded-xl hover:bg-[#DC1E2C] transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                Call 112
              </a>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2558]/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Code Patient Registration"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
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
            <div className="mt-6 flex flex-col items-center justify-center p-6 bg-[#EAF3FF]/50 border border-slate-200 rounded-xl">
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
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0B63F6] rounded-xl hover:bg-[#0852CE] cursor-pointer"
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
