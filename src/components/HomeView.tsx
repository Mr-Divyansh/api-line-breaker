import { useEffect, useRef, useState } from 'react';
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
import { useI18n } from '../i18n/I18nContext';
import type { Department } from '../types';
import type { AppView } from '../lib/format';

import heroSmartQueueImg from '../assets/images/hero_smart_hospital_queue_1798738906784.jpg';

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
  const { t, dir } = useI18n();
  const [qrOpen, setQrOpen] = useState(false);
  const [confirmCallOpen, setConfirmCallOpen] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const heroPhotoRef = useRef<HTMLImageElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);

  // Subtle compositor-only parallax on the hero photograph for silky scrolling depth
  useEffect(() => {
    const imgEl = heroPhotoRef.current;
    const sectionEl = heroSectionRef.current;
    if (!imgEl || !sectionEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId: number | null = null;
    let cachedDocTop = 0;
    let cachedHeight = 1;
    let lastOffset = '';

    const measure = () => {
      const rect = sectionEl.getBoundingClientRect();
      cachedDocTop = rect.top + (window.scrollY || 0);
      cachedHeight = Math.max(1, sectionEl.offsetHeight);
    };

    const update = () => {
      rafId = null;
      const y = window.scrollY || 0;
      const rectTop = cachedDocTop - y;
      const progress = Math.max(0, Math.min(1, -rectTop / cachedHeight));
      const yOffset = (progress * 24).toFixed(1);
      if (yOffset !== lastOffset) {
        lastOffset = yOffset;
        imgEl.style.transform = `translate3d(0, ${yOffset}px, 0) scale(1.03)`;
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    const onResize = () => {
      measure();
      onScroll();
    };

    measure();
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [heroError]);

  useEffect(() => {
    if (!qrOpen && !confirmCallOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setQrOpen(false);
        setConfirmCallOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrOpen, confirmCallOpen]);

  const qrUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?action=register`
      : 'https://api-line-breaker.local/register';

  const heroFeatures = [
    {
      title: t('home.featQrTitle'),
      desc: t('home.featQrDesc'),
      icon: QrCode,
      boxClass: 'bg-[#EBF4FF] text-[#1677F2]',
      action: () => setQrOpen(true),
    },
    {
      title: t('home.featTrackTitle'),
      desc: t('home.featTrackDesc'),
      icon: Clock,
      boxClass: 'bg-[#EBF4FF] text-[#1677F2]',
      action: () => onNavigate('track'),
    },
    {
      title: t('home.featUpdatesTitle'),
      desc: t('home.featUpdatesDesc'),
      icon: Bell,
      boxClass: 'bg-[#EBF4FF] text-[#1D74F5]',
      action: () => onNavigate('track'),
    },
    {
      title: t('home.featNavTitle'),
      desc: t('home.featNavDesc'),
      icon: MapPin,
      boxClass: 'bg-[#FFF2E5] text-[#FF8A1F]',
      action: () => onNavigate('find-place'),
    },
  ];

  return (
    <div className="bg-[#F4F7FC] dark:bg-[#0B1220] overflow-x-clip">
      {/* ================================================================
          CLEAN, HUMANIZED HEALTHCARE HERO
          Generous dark navy reading canvas · Subtle left-edge road accent · Clean curved split
          ================================================================ */}
      <section
        ref={heroSectionRef}
        className="relative overflow-hidden text-white bg-[#071020]"
      >
        {/* Mobile Deep Navy Gradient Base */}
        <div
          aria-hidden="true"
          className="lg:hidden absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(168deg, #071020 0%, #0D1E3D 62%, #102850 100%)',
          }}
        />

        {/* Desktop Right-Side Photograph — modern smart hospital reception & digital check-in kiosk */}
        {!heroError && (
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-0 right-0 bottom-0 w-[68%] xl:w-[66%] 2xl:w-[64%] pointer-events-none select-none overflow-hidden z-[1] bg-[#0C1930]"
          >
            <img
              ref={heroPhotoRef}
              src={heroSmartQueueImg}
              alt="Modern hospital outpatient reception with a patient using a digital self-check-in kiosk beneath a live queue display board"
              loading="eager"
              decoding="async"
              onLoad={() => setHeroLoaded(true)}
              onError={() => setHeroError(true)}
              className={`alb-home-hero-photo block w-full h-full object-cover object-[66%_46%] will-change-transform transition-opacity duration-500 ease-out ${
                heroLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ transform: 'translate3d(0, 0, 0) scale(1.03)' }}
            />
            {/* Gentle edge scrim so the floating navbar and copy boundary read cleanly */}
            <div
              aria-hidden="true"
              className="alb-home-hero-wash absolute inset-0 bg-gradient-to-b from-[#071020]/20 via-transparent to-[#071020]/18"
            />
            {/* Delicate floating medical plus accents + layered corner dot matrix */}
            <svg
              aria-hidden="true"
              viewBox="0 0 680 680"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <linearGradient id="albCornerOrange" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor="#F96B07" />
                  <stop offset="55%" stopColor="#FF8A1F" />
                  <stop offset="100%" stopColor="#FFB65C" />
                </linearGradient>
                <linearGradient id="albCornerBlue" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor="#0D3275" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.06" />
                </linearGradient>
              </defs>

              <g fill="#3B82F6" fillOpacity="0.32">
                <path d="M 442 138 h 10 v 10 h 10 v 10 h -10 v 10 h -10 v -10 h -10 v -10 h 10 z" />
                <path d="M 594 294 h 13 v 13 h 13 v 13 h -13 v 13 h -13 v -13 h -13 v -13 h 13 z" />
              </g>
              <g fill="#60A5FA" fillOpacity="0.24">
                <path d="M 538 196 h 6 v 6 h 6 v 6 h -6 v 6 h -6 v -6 h -6 v -6 h 6 z" />
              </g>

              {/* Soft fading dot grid at bottom right */}
              <g fill="#475569">
                {Array.from({ length: 4 }).map((_, r) =>
                  Array.from({ length: 6 }).map((__, c) => {
                    const opacity = (0.08 + (c / 5) * 0.24) * (0.65 + (r / 3) * 0.35);
                    return (
                      <circle
                        key={`${r}-${c}`}
                        cx={566 + c * 15}
                        cy={536 + r * 15}
                        r="2"
                        fillOpacity={opacity.toFixed(2)}
                      />
                    );
                  }),
                )}
              </g>

              {/* Sculpted layered dual-arc corner ornament (replaces plain circle) */}
              <path
                d="M 548 680 C 578 606, 628 564, 680 546 L 680 680 Z"
                fill="url(#albCornerBlue)"
              />
              <path
                d="M 578 680 C 600 622, 638 588, 680 572 L 680 680 Z"
                fill="url(#albCornerOrange)"
              />
              <path
                d="M 578 680 C 600 622, 638 588, 680 572"
                fill="none"
                stroke="#FFD8A8"
                strokeOpacity="0.7"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        {/* Desktop Sleeker Curved Split — pulled left to showcase the BP photograph clearly */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 680"
          preserveAspectRatio="none"
          className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-[2]"
        >
          <defs>
            <linearGradient id="albHeroNavy" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#071020" />
              <stop offset="56%" stopColor="#0C1930" />
              <stop offset="100%" stopColor="#132A4F" />
            </linearGradient>
            <linearGradient id="albHeroSweep" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#475569" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#1E3A5F" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0.04" />
            </linearGradient>
            <linearGradient id="albHeroArcRibbon" x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stopColor="#FFB65C" stopOpacity="0.98" />
              <stop offset="48%" stopColor="#FF8A1F" stopOpacity="1" />
              <stop offset="100%" stopColor="#F46605" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="albHeroInnerRim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.08" />
              <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.12" />
            </linearGradient>
          </defs>

          {/* Soft translucent trailing glass sweep kept light so the reception kiosk scene stays crisp */}
          <path
            d="M 838 0 C 760 152, 748 318, 800 478 C 836 576, 896 638, 968 680 L 0 680 L 0 0 Z"
            fill="url(#albHeroSweep)"
          />

          {/* Main deep navy hero panel shaped compactly so the patient, kiosk & queue display board all shine */}
          <path
            d="M 0 0 L 795 0 C 724 148, 706 300, 732 452 C 756 558, 808 626, 874 680 L 0 680 Z"
            fill="url(#albHeroNavy)"
          />

          {/* Subtle cool sky-blue inner edge rim for crisp optical depth */}
          <path
            d="M 783 0 C 712 148, 694 300, 720 452 C 744 558, 796 626, 862 680"
            fill="none"
            stroke="url(#albHeroInnerRim)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Subtle soft halo behind the orange curved separator (no expensive SVG drop-shadow filter) */}
          <path
            d="M 793 0 C 722 148, 704 300, 730 452 C 754 558, 806 626, 872 680 L 896 680 C 826 624, 772 554, 748 448 C 724 298, 742 148, 817 0 Z"
            fill="#FF8A1F"
            fillOpacity="0.18"
          />

          {/* Sculpted tapered crescent orange dividing ribbon */}
          <path
            d="M 793 0 C 722 148, 704 300, 730 452 C 754 558, 806 626, 872 680 L 890 680 C 820 624, 766 554, 742 448 C 718 298, 736 148, 811 0 Z"
            fill="url(#albHeroArcRibbon)"
          />
        </svg>

        {/* Quiet ambient radial wash behind copy for depth (zero GPU blur filter) */}
        <div
          aria-hidden="true"
          className="alb-ambient-drift absolute -left-24 top-1/4 w-[460px] h-[460px] rounded-full pointer-events-none z-[3]"
          style={{
            background: 'radial-gradient(circle, rgba(22,119,242,0.18) 0%, rgba(22,119,242,0) 70%)',
          }}
        />

        {/* Subtle left-edge miniature hospital + scroll-linked ambulance (desktop ambient accent) */}
        <HeroRoadAmbulance />

        {/* Hero Main Content — keep split layout anchored LTR over dark navy scrim while text follows active dir */}
        <div
          dir="ltr"
          className="relative z-10 w-full px-5 sm:px-6 lg:pl-[190px] lg:pr-8 xl:pl-[228px] 2xl:pl-[256px] pt-[122px] sm:pt-[132px] lg:pt-[134px] pb-6 sm:pb-8 lg:pb-8"
        >
          {/* Copy column safely framed between the visible road and the slimmer navy curve */}
          <div dir={dir} className="max-w-[540px] lg:max-w-[310px] xl:max-w-[400px] 2xl:max-w-[505px]">
            {/* Classic Pill Badge + Glowing ECG Heartbeat Pulse Line */}
            <div className="alb-hero-rise flex flex-wrap items-center gap-3 mb-5">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.1] border border-white/15 px-3.5 py-1.5 text-[11px] font-medium tracking-[0.02em] text-[#E2E8F0]">
                {t('home.badge')}
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 112 32"
                className="hidden sm:block lg:hidden xl:block w-[82px] h-[24px] shrink-0 overflow-visible"
              >
                <path
                  d="M0 16 H26 L34 16 L40 9 L47 24 L54 4 L61 27 L67 13 L73 16 H112"
                  fill="none"
                  stroke="#38BDF8"
                  strokeOpacity="0.22"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M0 16 H26 L34 16 L40 9 L47 24 L54 4 L61 27 L67 13 L73 16 H112"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="alb-ecg-draw"
                />
                <circle cx="112" cy="16" r="2.2" fill="#22D3EE" opacity="0.85" />
              </svg>
            </div>

            {/* Classic Stacked Display Headline with Vibrant Blue Accents */}
            <h1
              className="alb-hero-rise font-display text-[36px] sm:text-[46px] lg:text-[34px] xl:text-[43px] 2xl:text-[54px] font-extrabold tracking-[-0.03em] leading-[1.06] text-white text-balance"
              style={{ animationDelay: '60ms' }}
            >
              {t('home.headlineBreak')} <span className="text-[#2D9CFF]">{t('home.headlineQueue')}</span>
              <br />
              {t('home.headlineNot')}
              <br />
              <span className="text-[#2D9CFF]">{t('home.headlineTime')}</span>
            </h1>

            {/* Supporting Copy */}
            <p
              className="alb-hero-rise mt-4 sm:mt-5 text-[15px] sm:text-[16px] lg:text-[14.5px] xl:text-[15.5px] 2xl:text-[16.5px] text-[#CBD5E1] leading-[1.6] max-w-[420px] xl:max-w-[410px] 2xl:max-w-[455px]"
              style={{ animationDelay: '120ms' }}
            >
              {t('home.subtitle')}
            </p>

            {/* Classic Pill Action Buttons */}
            <div
              className="alb-hero-rise mt-6 sm:mt-7 flex flex-col sm:flex-row sm:items-center gap-3.5"
              style={{ animationDelay: '175ms' }}
            >
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="group alb-btn-press inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[48px] text-[15px] font-semibold text-white bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] rounded-full shadow-[0_10px_28px_rgba(255,138,31,0.38)] hover:brightness-105 hover:shadow-[0_14px_34px_rgba(255,138,31,0.46)] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF8A1F]"
              >
                <Ticket className="w-4.5 h-4.5 shrink-0 transition-transform duration-200 group-hover:-rotate-6" strokeWidth={2.2} />
                {t('home.getToken')}
                <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('find-place')}
                className="group alb-btn-press inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-[15px] font-medium text-white bg-[#0B162C]/55 border border-white/25 rounded-full hover:bg-white/[0.12] hover:border-white/40 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <MapPin className="w-4 h-4 shrink-0 text-white/90 transition-transform duration-200 group-hover:scale-110" strokeWidth={2} />
                {t('home.findPlace')}
              </button>
            </div>

            {/* Emergency Assistance Card — adapts cleanly in Dark Mode */}
            <div
              className="alb-hero-rise mt-6 sm:mt-7 max-w-[430px] xl:max-w-[450px] flex items-center justify-between gap-4 rounded-2xl bg-white dark:bg-[#111C2E] shadow-[0_14px_34px_rgba(7,16,32,0.28)] border border-white/80 dark:border-[#3A2733] px-4 py-3"
              style={{ animationDelay: '225ms' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[#F02632] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(240,38,50,0.34)]">
                  <Siren className="w-4.5 h-4.5" strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#DC2626] dark:text-[#FF7777] leading-tight">
                    {t('home.emergencyTitle')}
                  </p>
                  <p className="text-[12px] text-[#334155] dark:text-[#B7C4D8] mt-0.5 leading-snug">
                    {t('home.emergencyDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCallOpen(true)}
                className="alb-btn-press inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-[12.5px] font-semibold text-white bg-[#EF232E] rounded-xl hover:bg-[#D41A24] shadow-[0_6px_14px_rgba(239,35,46,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" strokeWidth={2.2} />
                {t('home.call112')}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet: Clean Seamless Photo Card with subtle orange curve */}
          {!heroError && (
            <div className="relative z-20 lg:hidden mt-8 -mx-5 sm:-mx-6 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3rem)] overflow-hidden bg-[#071020]">
              <svg
                aria-hidden="true"
                viewBox="0 0 600 28"
                preserveAspectRatio="none"
                className="relative z-10 block w-full h-5 -mb-[2px]"
              >
                <path d="M0 0 L600 0 L600 6 Q300 28 0 6 Z" fill="#0D1E3D" />
                <path d="M0 6 Q300 28 600 6" fill="none" stroke="#FF8A1F" strokeWidth="3.5" />
              </svg>
              <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden -mt-2 bg-[#0D1E3D]">
                <img
                  src={heroSmartQueueImg}
                  alt="Modern hospital outpatient reception with a patient using a digital self-check-in kiosk beneath a live queue display board"
                  loading="eager"
                  decoding="async"
                  onLoad={() => setHeroLoaded(true)}
                  onError={() => setHeroError(true)}
                  className={`alb-home-hero-photo block w-full h-full object-cover object-[62%_38%] transition-opacity duration-500 ${
                    heroLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Classic 4-Column White Feature Strip — centered independently on z-20 so the road & ambulance smoothly pass underneath */}
        <div className="relative z-20 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 pb-8 sm:pb-10 lg:pb-9">
          <div
            className="alb-hero-rise bg-white dark:bg-[#111C2E] border border-slate-200/80 dark:border-[#2B3B52] rounded-[24px] sm:rounded-[28px] shadow-[0_18px_42px_rgba(7,16,32,0.16)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.42)] overflow-hidden"
            style={{ animationDelay: '280ms' }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-slate-200/75 dark:divide-[#2B3B52]">
              {heroFeatures.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <button
                    key={feat.title}
                    type="button"
                    onClick={feat.action}
                    className={`alb-feature-tile flex items-center gap-3.5 px-5 py-4 min-h-[70px] text-left hover:bg-[#F8FAFC] dark:hover:bg-[#16243A] cursor-pointer group ${
                      idx >= 2 ? 'sm:border-t lg:border-t-0 border-slate-200/75 dark:border-[#2B3B52]' : ''
                    } ${idx % 2 === 1 ? 'sm:border-l lg:border-l-0 border-slate-200/75 dark:border-[#2B3B52]' : ''}`}
                  >
                    <span
                      className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 ${feat.boxClass}`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-bold text-[#0B1428] dark:text-[#F3F6FC] leading-snug">
                        {feat.title}
                      </span>
                      <span className="block text-[12px] text-[#64748B] dark:text-[#8B9BB2] mt-0.5 leading-snug">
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

      {/* Section 9 — Clean Footer */}
      <footer className="bg-[#071020] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-14">
          <Reveal variant="fade">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
              {/* Brand Column */}
              <div className="md:col-span-5 space-y-4">
                <BrandLogo size="md" inverted />
                <p className="text-sm font-medium text-[#93C5FD]">
                  {t('footer.tagline')}
                </p>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed max-w-sm">
                  {t('footer.descHome')}
                </p>
              </div>

              {/* Quick Links */}
              <div className="md:col-span-3 space-y-3">
                <h3 className="font-display text-sm font-semibold text-white">{t('footer.quickLinks')}</h3>
                <ul className="space-y-2.5 text-sm text-white/70">
                  <li>
                    <button type="button" onClick={() => onNavigate('home')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.home')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.findPlace')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('track')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.trackToken')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('login')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.patientLogin')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('about')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.about')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('developer')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.developerProfile')}
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => onNavigate('login')} className="hover:text-white transition-colors cursor-pointer">
                      {t('nav.staffLogin')}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Emergency & Prototype Notice */}
              <div className="md:col-span-4 space-y-4">
                <div className="space-y-2">
                  <h3 className="font-display text-sm font-semibold text-white">{t('nav.emergency')}</h3>
                  <p className="text-sm text-white/75">
                    {t('footer.emergencyLine')}{' '}
                    <button
                      type="button"
                      onClick={() => setConfirmCallOpen(true)}
                      className="font-mono font-semibold text-[#FCA5A5] hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      112
                    </button>
                    .
                  </p>
                </div>

                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-[#FDBA74]">{t('footer.demoNoticeTitle')}</p>
                  <p className="text-xs text-white/65 leading-relaxed">
                    {t('footer.demoNoticeBody')}
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-4 text-xs text-white/55 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <span>&copy; {new Date().getFullYear()} {t('footer.copyright')}</span>
            <span>{t('footer.prototypeHome')}</span>
          </div>
        </div>
      </footer>

      {/* Explicit Emergency 112 Call Confirmation Modal */}
      {confirmCallOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071020]/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('modal.callTitle')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCallOpen(false);
          }}
        >
          <div className="alb-popup-enter bg-white dark:bg-[#1C2D45] border border-slate-200 dark:border-[#2B3B52] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#DC2626] dark:text-[#FF7777]">
                <PhoneCall className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-lg font-semibold text-[#0B1428] dark:text-[#F3F6FC]">
                  {t('modal.callTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-lg text-[#64748B] dark:text-[#8B9BB2] hover:bg-slate-100 dark:hover:bg-[#16243A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#334155] dark:text-[#B7C4D8] leading-relaxed">
              {t('modal.callBody')}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] dark:text-[#8B9BB2] hover:text-[#0B1428] dark:hover:text-[#F3F6FC] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <a
                href="tel:112"
                onClick={() => setConfirmCallOpen(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] rounded-xl hover:bg-[#B91C1C] transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                {t('home.call112')}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071020]/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('modal.qrTitle')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrOpen(false);
          }}
        >
          <div className="alb-popup-enter bg-white dark:bg-[#1C2D45] border border-slate-200 dark:border-[#2B3B52] rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0B1428] dark:text-[#F3F6FC]">
                  {t('modal.qrTitle')}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#8B9BB2] mt-1">
                  {t('modal.qrDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-lg text-[#64748B] dark:text-[#8B9BB2] hover:bg-slate-100 dark:hover:bg-[#16243A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-6 flex flex-col items-center justify-center p-6 bg-white border border-slate-200 rounded-xl alb-qr-plate">
              <QRCodeSVG value={qrUrl} size={184} fgColor="#0B1428" bgColor="#FFFFFF" />
              <p className="mt-4 text-xs text-slate-600 text-center">
                {t('modal.qrScanHint')}
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] dark:text-[#8B9BB2] hover:text-[#0B1428] dark:hover:text-[#F3F6FC] cursor-pointer"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrOpen(false);
                  onNavigate('register');
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#FF8A1F] rounded-xl hover:bg-[#E8750C] transition-colors cursor-pointer"
              >
                {t('modal.openRegistration')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
