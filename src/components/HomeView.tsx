import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  MapPin,
  PhoneCall,
  QrCode,
  Siren,
  Ticket,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BrandLogo } from './BrandLogo';
import { Reveal } from './Reveal';
import { HeroRoadAmbulance } from './HeroRoadAmbulance';
import { HomeSections } from './home/HomeSections';
import type { Department } from '../types';
import type { AppView } from '../lib/format';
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

  const qrUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?action=register`
      : 'https://api-line-breaker.local/register';

  const heroFeatures = [
    {
      title: 'QR-Based Registration',
      desc: 'Quick and hassle-free check-in',
      icon: QrCode,
      boxClass: 'bg-[#EBF4FF] text-[#1677F2]',
      action: () => setQrOpen(true),
    },
    {
      title: 'Real-Time Tracking',
      desc: 'Track your queue live',
      icon: Clock,
      boxClass: 'bg-[#E6FAFD] text-[#0891B2]',
      action: () => onNavigate('track'),
    },
    {
      title: 'Smart Notifications',
      desc: 'Get updates on your turn',
      icon: Bell,
      boxClass: 'bg-[#EEF2FF] text-[#1677F2]',
      action: () => onNavigate('track'),
    },
    {
      title: 'Department Navigation',
      desc: 'Find your way easily',
      icon: MapPin,
      boxClass: 'bg-[#FFF2E6] text-[#FF8A1F]',
      action: () => onNavigate('find-place'),
    },
  ];

  return (
    <div className="bg-[#F4F7FC] overflow-x-clip">
      {/* ================================================================
          PREMIUM HEALTHCARE SAAS HERO SECTION
          Deep Navy (#0B1428 / #102B56) + Orange (#FF8A1F) + Healthcare Blue (#1677F2)
          ================================================================ */}
      <section className="relative overflow-hidden text-white bg-[#0B1428]">
        {/* Mobile Deep Navy Gradient Base */}
        <div
          aria-hidden="true"
          className="lg:hidden absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(170deg, #0B1428 0%, #102B56 58%, #0E2347 100%)',
          }}
        />

        {/* Desktop Right-Side Healthcare Photograph (Extends cleanly behind curved navy panel — zero gap) */}
        {!heroError && (
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-0 right-0 bottom-0 w-[66%] xl:w-[65%] 2xl:w-[64%] pointer-events-none select-none overflow-hidden z-[1] bg-[#0B1428]"
          >
            <img
              src={HERO_BP_IMAGE}
              alt="Doctor checking a patient's blood pressure with a digital blood pressure monitor"
              loading="eager"
              decoding="async"
              onError={() => setHeroError(true)}
              className="block w-full h-full object-cover object-[34%_46%]"
            />
          </div>
        )}

        {/* Desktop Curved Navy Transition + Seamless Overlapping Orange Accent Arc */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 620"
          preserveAspectRatio="none"
          className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-[2]"
        >
          <defs>
            <linearGradient id="albHeroNavy" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#081022" />
              <stop offset="52%" stopColor="#0B1428" />
              <stop offset="100%" stopColor="#102B56" />
            </linearGradient>
            <linearGradient id="albHeroOrangeArc" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF9B38" />
              <stop offset="68%" stopColor="#FF8A1F" />
              <stop offset="100%" stopColor="#FF8A1F" stopOpacity="0.85" />
            </linearGradient>
          </defs>

          {/* Tapered orange curved accent placed UNDER the navy edge so zero seam or white gap can ever appear */}
          <path
            d="M 0 0 L 892 0 C 804 112, 778 226, 804 356 C 830 468, 902 555, 998 620 L 0 620 Z"
            fill="url(#albHeroOrangeArc)"
          />

          {/* Main deep navy left panel overlapping the orange band cleanly, creating one continuous flush border */}
          <path
            d="M 0 0 L 874 0 C 788 112, 762 226, 788 356 C 814 468, 888 555, 984 620 L 0 620 Z"
            fill="url(#albHeroNavy)"
          />

          {/* Subtle bottom-left healthcare-blue wave accent */}
          <path
            d="M 0 438 C 72 478, 128 548, 152 620 L 0 620 Z"
            fill="#1677F2"
            fillOpacity="0.34"
          />
          <path
            d="M 0 492 C 52 526, 88 572, 108 620 L 0 620 Z"
            fill="#102B56"
            fillOpacity="0.55"
          />

          {/* Tiny tasteful bottom-right orange corner curve */}
          <path
            d="M 1318 620 C 1352 574, 1396 556, 1440 554 L 1440 620 Z"
            fill="#FF8A1F"
            fillOpacity="0.92"
          />
        </svg>

        {/* Subtle Ambient Glow & Minimal Dot Matrix */}
        <div
          aria-hidden="true"
          className="alb-float-slow absolute -left-24 top-1/4 w-[380px] h-[380px] rounded-full bg-[#1677F2]/16 blur-3xl pointer-events-none z-[3]"
        />
        {/* Quiet bottom-left radial dot accent below the curved road */}
        <div
          aria-hidden="true"
          className="absolute left-0 bottom-0 w-40 h-56 opacity-20 pointer-events-none hidden lg:block z-[3]"
          style={{
            backgroundImage: 'radial-gradient(rgba(147,197,253,0.75) 1.35px, transparent 1.35px)',
            backgroundSize: '14px 14px',
            maskImage: 'radial-gradient(ellipse at 20% 85%, black 15%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 20% 85%, black 15%, transparent 75%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute right-3 bottom-2 w-24 h-14 opacity-25 pointer-events-none hidden lg:block z-[3]"
          style={{
            backgroundImage: 'radial-gradient(rgba(11,20,40,0.45) 1.4px, transparent 1.4px)',
            backgroundSize: '12px 12px',
          }}
        />

        {/* Scroll-linked vertical miniature hospital-access road & top-down Omni ambulance */}
        <HeroRoadAmbulance />

        {/* Hero Main Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 sm:pt-36 lg:pt-[122px] pb-7 sm:pb-9 lg:pb-8">
          <div className="sm:pl-[86px] md:pl-[134px] lg:pl-[214px] xl:pl-[246px] 2xl:pl-[228px] lg:max-w-[675px] xl:max-w-[735px] 2xl:max-w-[760px]">
            {/* Left Column: Copy, CTAs & Emergency Card */}
            <div className="relative z-10">
              {/* Introductory Pill + Subtle Cyan ECG Accent */}
              <div className="alb-hero-pop flex flex-wrap items-center gap-3 mb-4 lg:mb-5">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#102B56]/90 backdrop-blur-md border border-white/15 text-[11px] font-bold tracking-[0.09em] text-white/95 shadow-[0_6px_18px_rgba(0,0,0,0.22)]">
                  <span className="w-2 h-2 rounded-full bg-[#22D3EE] shadow-[0_0_8px_#22D3EE]" />
                  SMART HOSPITAL QUEUE MANAGEMENT
                </span>
                <svg
                  width="88"
                  height="28"
                  viewBox="0 0 88 28"
                  fill="none"
                  aria-hidden="true"
                  className="hidden sm:block opacity-90 drop-shadow-[0_0_6px_rgba(34,211,238,0.65)]"
                >
                  <path
                    d="M2 15H24L29 10L34 20L39 4L45 24L50 11L54 15H86"
                    stroke="#22D3EE"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* Hero Headline */}
              <h1
                className="alb-hero-rise font-display text-[36px] sm:text-5xl lg:text-[40px] xl:text-[46px] 2xl:text-[52px] font-extrabold tracking-[-0.025em] leading-[1.08] text-white max-w-[390px] xl:max-w-[440px] 2xl:max-w-[485px]"
                style={{ animationDelay: '70ms' }}
              >
                Break the{' '}
                <span className="text-[#1677F2]">Queue.</span>
                <br />
                Not the{' '}
                <span className="bg-gradient-to-r from-[#1677F2] to-[#22D3EE] bg-clip-text text-transparent">
                  Patient’s Time.
                </span>
              </h1>

              {/* Supporting Copy */}
              <p
                className="alb-hero-rise mt-4 lg:mt-5 text-[15px] sm:text-[16px] xl:text-[17px] text-[#CBD5E1] leading-relaxed max-w-[455px] font-normal"
                style={{ animationDelay: '130ms' }}
              >
                Skip the long waiting lines. Get digital tokens, track your queue in real time and navigate hospital departments with ease.
              </p>

              {/* Main CTA Buttons */}
              <div
                className="alb-hero-rise mt-6 lg:mt-7 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5"
                style={{ animationDelay: '190ms' }}
              >
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="alb-btn-press inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-bold text-white bg-[#FF8A1F] rounded-xl shadow-[0_10px_26px_rgba(255,138,31,0.38)] hover:bg-[#E8750C] hover:shadow-[0_12px_30px_rgba(255,138,31,0.48)] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF8A1F]"
                >
                  <Ticket className="w-4.5 h-4.5 shrink-0" strokeWidth={2.2} />
                  Get a Token
                  <ArrowRight className="w-4.5 h-4.5 shrink-0" strokeWidth={2.2} />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('find-place')}
                  className="alb-btn-press inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-semibold text-white bg-[#0B1428]/55 backdrop-blur-sm border border-white/35 rounded-xl hover:bg-white/12 hover:border-white/70 transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <MapPin className="w-4.5 h-4.5 shrink-0" strokeWidth={2.1} />
                  Find a Place
                </button>
              </div>

              {/* Compact Emergency Assistance Card — Strictly Red (#F52235) */}
              <div
                className="alb-hero-pop mt-6 lg:mt-7 max-w-[440px] bg-white/98 border border-red-100 rounded-2xl px-4 py-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.28)] flex items-center justify-between gap-3 transition-transform duration-300 hover:-translate-y-0.5"
                style={{ animationDelay: '250ms' }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#F52235] text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(245,34,53,0.38)]">
                    <Siren className="w-5 h-5" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold text-[#F52235] leading-tight">
                      Emergency Assistance
                    </p>
                    <p className="text-xs sm:text-[13px] font-medium text-[#475569] mt-0.5 truncate">
                      For immediate emergencies, call 112.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmCallOpen(true)}
                  className="alb-btn-press inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-bold text-white bg-[#F52235] rounded-xl shadow-[0_4px_12px_rgba(245,34,53,0.32)] hover:bg-[#D91629] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" strokeWidth={2.3} />
                  Call 112
                </button>
              </div>
            </div>
          </div>

          {/* Mobile / Tablet: Seamless Orange Curved Divider Directly Joining Navy Hero & Healthcare Photograph */}
          {!heroError && (
            <div className="relative z-20 lg:hidden mt-7 -mx-4 sm:-mx-6 w-[calc(100%+2rem)] sm:w-[calc(100%+3rem)] overflow-hidden bg-[#0B1428]">
              <svg
                aria-hidden="true"
                viewBox="0 0 600 32"
                preserveAspectRatio="none"
                className="relative z-10 block w-full h-6 -mb-[2px]"
              >
                <path
                  d="M0 0 L600 0 L600 6 Q300 32 0 6 Z"
                  fill="#0B1428"
                />
                <path
                  d="M0 6 Q300 32 600 6"
                  fill="none"
                  stroke="#FF8A1F"
                  strokeWidth="4.5"
                />
              </svg>
              <img
                src={HERO_BP_IMAGE}
                alt="Doctor checking a patient's blood pressure with a digital blood pressure monitor"
                loading="eager"
                decoding="async"
                onError={() => setHeroError(true)}
                className="block w-full h-auto -mt-[14px] object-cover object-center select-none"
              />
            </div>
          )}

          {/* Bottom Clean White 4-Feature Strip (Aligned right of the vertical road on desktop so the road stays 100% visible) */}
          <div
            className="alb-hero-rise relative z-20 mt-6 lg:mt-9 lg:ml-[214px] xl:ml-[246px] 2xl:ml-[228px] bg-white/98 backdrop-blur-md border border-slate-200/80 rounded-2xl shadow-[0_16px_42px_rgba(11,20,40,0.16)] overflow-hidden"
            style={{ animationDelay: '300ms' }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-slate-200/80">
              {heroFeatures.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <button
                    key={feat.title}
                    type="button"
                    onClick={feat.action}
                    className={`alb-feature-tile flex items-center gap-3 px-4 xl:px-4.5 py-3.5 xl:py-4 text-left hover:bg-[#F4F7FC] cursor-pointer group ${
                      idx >= 2 ? 'sm:border-t lg:border-t-0 border-slate-200/80' : ''
                    } ${idx % 2 === 1 ? 'sm:border-l lg:border-l-0 border-slate-200/80' : ''}`}
                  >
                    <span
                      className={`w-10 h-10 xl:w-11 xl:h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${feat.boxClass}`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={2.1} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] xl:text-[13.5px] font-bold text-[#0B1428] leading-snug">
                        {feat.title}
                      </span>
                      <span className="block text-[11.5px] xl:text-xs text-[#64748B] mt-0.5 leading-snug">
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

      {/* Sections 2 through 8: Problem → Solution → How It Works → Features → Patient & Staff → Impact → Final CTA */}
      <HomeSections
        departments={departments}
        onNavigate={onNavigate}
        onSelectDeptForRegister={onSelectDeptForRegister}
        onOpenQrModal={() => setQrOpen(true)}
      />

      {/* Section 9 — Professional Footer */}
      <footer className="bg-[#0B1428] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <Reveal variant="fade">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            {/* Brand Column */}
            <div className="md:col-span-5 space-y-4">
              <BrandLogo size="md" inverted />
              <p className="text-sm font-medium italic text-[#22D3EE]">
                Break the Queue. Not the Patient&apos;s Time.
              </p>
              <p className="text-xs sm:text-sm text-white/70 leading-relaxed max-w-sm">
                A Smart Digital Hospital Queue Management System for digital tokens, QR-based check-in, live queue tracking, and department navigation.
              </p>
            </div>

            {/* Quick Links */}
            <div className="md:col-span-3 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">Quick Links</h3>
              <ul className="space-y-2.5 text-sm text-white/75">
                <li>
                  <button type="button" onClick={() => onNavigate('home')} className="hover:text-white transition-colors cursor-pointer">
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white transition-colors cursor-pointer">
                    Find Place
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('track')} className="hover:text-white transition-colors cursor-pointer">
                    Track Token
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('track')} className="hover:text-white transition-colors cursor-pointer">
                    Patient Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('login')} className="hover:text-white transition-colors cursor-pointer">
                    Staff Login
                  </button>
                </li>
              </ul>
            </div>

            {/* Emergency & Prototype Notice */}
            <div className="md:col-span-4 space-y-4">
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold text-white">Emergency</h3>
                <p className="text-sm text-white/80">
                  For immediate emergencies, call{' '}
                  <button
                    type="button"
                    onClick={() => setConfirmCallOpen(true)}
                    className="font-mono font-bold text-[#FCA5A5] hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    112
                  </button>
                  .
                </p>
              </div>

              <div className="rounded-xl bg-white/6 border border-white/12 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#FF8A1F]">Prototype Notice</p>
                <p className="text-xs text-white/70 leading-relaxed">
                  This platform is currently a hackathon prototype and may use demonstration data. It is not connected to live hospital operations.
                </p>
              </div>
            </div>
          </div>
          </Reveal>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-white/60 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} API Line Breaker · Developed by API Devs. All rights reserved.</span>
            <span>OpenVerse &apos;26 Hackathon Prototype</span>
          </div>
        </div>
      </footer>

      {/* Explicit Emergency 112 Call Confirmation Modal */}
      {confirmCallOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1428]/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm emergency call to 112"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#F52235]">
                <PhoneCall className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-lg font-bold text-[#0B1428]">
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
            <p className="text-sm text-[#334155] leading-relaxed">
              This will open your device&apos;s phone dialer to call <strong>112</strong> for immediate emergency assistance. This prototype does not automatically dispatch ambulances.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#0B1428] cursor-pointer"
              >
                Cancel
              </button>
              <a
                href="tel:112"
                onClick={() => setConfirmCallOpen(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#F52235] rounded-xl hover:bg-[#D91629] transition-colors"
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
                className="px-4 py-2 text-sm font-semibold text-white bg-[#FF8A1F] rounded-xl hover:bg-[#E8750C] transition-colors cursor-pointer"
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
