import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  EyeOff,
  LayoutDashboard,
  MapPin,
  Navigation,
  QrCode,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Reveal } from '../Reveal';
import { AnimatedTechBackdrop } from '../AnimatedTechBackdrop';
import { SolutionSideAmbulance } from '../SolutionSideAmbulance';
import { FeaturesCrossRoadAmbulance } from '../FeaturesCrossRoadAmbulance';
import { ImpactHomeArrival } from '../ImpactHomeArrival';
import type { Department } from '../../types';
import { formatWaitMins, type AppView } from '../../lib/format';

import crowdedWaitingImg from '../../assets/images/crowded_opd_waiting_1798186067349.jpg';
import manualRegImg from '../../assets/images/manual_paper_registration_1798186067476.jpg';
import corridorSignsImg from '../../assets/images/hospital_corridor_wayfinding_1798186086536.jpg';
import queueDisplayImg from '../../assets/images/hospital_queue_display_1798186089751.jpg';
import opdLobbyImg from '../../assets/images/hospital_opd_hero_1798150618109.jpg';
import qrCheckinImg from '../../assets/images/patient_qr_checkin_1798186066246.jpg';
import clinicDeskImg from '../../assets/images/hospital_clinic_desk_1798150617417.jpg';
import calmConsultImg from '../../assets/images/calm_hospital_consultation_1798186069004.jpg';

interface HomeSectionsProps {
  departments: Department[];
  onNavigate: (view: AppView) => void;
  onSelectDeptForRegister: (deptId: string) => void;
  onOpenQrModal: () => void;
}

interface SafePhotoProps {
  src: string;
  alt: string;
  className?: string;
}

function SafePhoto({ src, alt, className = '' }: SafePhotoProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full bg-gradient-to-br from-[#0B162C] via-[#122B56] to-[#1D4ED8] ${className}`}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} transition-opacity duration-500 ease-out ${
        loaded ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

const PROBLEMS = [
  {
    num: '01.',
    title: 'Long Waiting Lines',
    desc: 'Patients crowd outside OPD doors without knowing when they will be seen.',
    image: crowdedWaitingImg,
    alt: 'Crowded hospital outpatient waiting area with seated patients holding paper slips',
    icon: Users,
    objectPos: 'object-center',
  },
  {
    num: '02.',
    title: 'Manual Registration',
    desc: 'Handwritten slips and repeated paperwork slow down the front desk.',
    image: manualRegImg,
    alt: 'Busy hospital reception desk stacked with paper registration clipboards and forms',
    icon: ClipboardList,
    objectPos: 'object-center',
  },
  {
    num: '03.',
    title: 'Department Confusion',
    desc: 'First-time visitors lose time hunting for the right room, lab, or floor.',
    image: corridorSignsImg,
    alt: 'Visitor looking up at overhead directional signs in a large hospital corridor',
    icon: Compass,
    objectPos: 'object-top',
  },
  {
    num: '04.',
    title: 'No Queue Visibility',
    desc: 'No clear way to check how many people are ahead or roughly how long the wait is.',
    image: queueDisplayImg,
    alt: 'Hospital outpatient lobby with waiting area and wall-mounted display screen',
    icon: EyeOff,
    objectPos: 'object-center',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Register or Scan QR',
    desc: 'Scan the code at the entrance or ask the front desk to add you.',
    icon: QrCode,
  },
  {
    num: '02',
    title: 'Get Your Token',
    desc: 'Pick your department and keep the numbered slip on your phone.',
    icon: Ticket,
  },
  {
    num: '03',
    title: 'Track From Your Seat',
    desc: 'Watch the serving number move and see a rough wait estimate.',
    icon: Activity,
  },
  {
    num: '04',
    title: 'Walk In When Called',
    desc: 'Head straight to the right room and floor when your turn comes up.',
    icon: UserCheck,
  },
];

export function HomeSections({
  departments,
  onNavigate,
  onSelectDeptForRegister,
  onOpenQrModal,
}: HomeSectionsProps) {
  const [selectedPreviewDeptIdx, setSelectedPreviewDeptIdx] = useState(0);
  const [timelineVisible, setTimelineVisible] = useState(false);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = timelineRef.current;
    if (!el) return;
    if (
      typeof window === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setTimelineVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setTimelineVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fallbackPreviewDepts: Department[] = [
    {
      id: 'demo-general',
      hospital_id: 'demo-hospital',
      name: 'General Medicine',
      code: 'GEN',
      floor_room: 'Ground Floor · Room 102',
      description: 'General OPD consultations and primary care.',
      avg_consultation_mins: 6,
      is_active: true,
      currently_serving: 'A-014',
      next_token: 'A-015',
      waiting_count: 6,
      estimated_wait_mins: 12,
    },
    {
      id: 'demo-ortho',
      hospital_id: 'demo-hospital',
      name: 'Orthopaedics',
      code: 'ORT',
      floor_room: 'First Floor · Room 204',
      description: 'Bone, joint, and injury consultations.',
      avg_consultation_mins: 8,
      is_active: true,
      currently_serving: 'B-008',
      next_token: 'B-009',
      waiting_count: 5,
      estimated_wait_mins: 20,
    },
    {
      id: 'demo-cardio',
      hospital_id: 'demo-hospital',
      name: 'Cardiology',
      code: 'CRD',
      floor_room: 'Second Floor · Room 301',
      description: 'Heart care and diagnostic consultations.',
      avg_consultation_mins: 10,
      is_active: true,
      currently_serving: 'CD-003',
      next_token: 'CD-004',
      waiting_count: 4,
      estimated_wait_mins: 26,
    },
  ];

  const previewDepts = (departments.length > 0 ? departments : fallbackPreviewDepts).slice(0, 4);
  const activePreviewDept = previewDepts[selectedPreviewDeptIdx] ?? previewDepts[0] ?? null;
  const featuredSolutionDept = departments[0] ?? fallbackPreviewDepts[0];

  return (
    <>
      {/* ================================================================
          SECTION 2 — THE PROBLEM WE ARE SOLVING
          ================================================================ */}
      <section id="problem" className="relative z-20 bg-white py-20 lg:py-24 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="max-w-3xl">
            <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8]">
              The Problem
            </p>
            <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] text-balance">
              Long Queues Shouldn&rsquo;t Be Part of Healthcare.
            </h2>
            <p className="mt-4 text-[15px] sm:text-[17px] text-[#475569] leading-[1.65] max-w-2xl">
              Every day, patients spend valuable time waiting in crowded hospital queues, struggling with registration, finding departments, and wondering when their turn will arrive.
            </p>
          </Reveal>

          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {PROBLEMS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.num} delayMs={idx * 55} className="h-full">
                  <article className="alb-card-lift group h-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col hover:border-slate-300 hover:shadow-[0_14px_30px_rgba(7,16,32,0.07)]">
                    <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                      <SafePhoto
                        src={item.image}
                        alt={item.alt}
                        className={`w-full h-full object-cover ${item.objectPos} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#0B1428]/50 via-transparent to-transparent"
                      />
                      <span className="absolute bottom-3 left-3 w-9 h-9 rounded-lg bg-white/95 backdrop-blur-sm text-[#0B1428] flex items-center justify-center shadow-xs">
                        <Icon className="w-4 h-4" strokeWidth={1.9} />
                      </span>
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <p className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">
                        {item.num}
                      </p>
                      <h3 className="mt-1.5 font-display text-[17px] font-semibold text-[#0B1428] leading-snug">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 3 — INTRODUCING OUR SOLUTION
          ================================================================ */}
      <section
        id="solution"
        className="relative overflow-hidden bg-[#F4F7FC] py-20 lg:py-24 border-b border-slate-200/70"
      >
        {/* Subtle atmospheric hospital photo wash */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none overflow-hidden opacity-[0.07]"
        >
          <SafePhoto
            src={opdLobbyImg}
            alt=""
            className="w-full h-full object-cover object-center"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-white/40 via-transparent to-transparent pointer-events-none"
        />

        {/* Purely decorative right-side road + scroll-driven ambulance (zero layout impact) */}
        <SolutionSideAmbulance />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy & 3 Key Benefits */}
            <Reveal variant="left" className="lg:col-span-6 space-y-6">
              <div>
                <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8]">
                  Our Solution
                </p>
                <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] text-balance">
                  Digital Tokens Instead of Paper Lines.
                </h2>
                <p className="mt-4 text-[15px] sm:text-[17px] text-[#475569] leading-[1.65]">
                  Check in once at the door, keep your token number on your phone, and sit comfortably until your room is ready.
                </p>
              </div>

              <div className="divide-y divide-slate-200/90 border-t border-b border-slate-200/90">
                {[
                  {
                    icon: Ticket,
                    title: 'Digital Token Management',
                    desc: 'Issue department-specific tokens digitally with clear queue positions instead of crowded paper lines.',
                  },
                  {
                    icon: Activity,
                    title: 'Live Queue Visibility',
                    desc: 'Patients follow the currently serving token and approximate wait window right from their phone.',
                  },
                  {
                    icon: MapPin,
                    title: 'Easy Hospital Navigation',
                    desc: 'Interactive multi-floor maps and voice-ready directions guide visitors straight to the right wing.',
                  },
                ].map((benefit) => {
                  const Icon = benefit.icon;
                  return (
                    <div key={benefit.title} className="py-4 flex items-start gap-4">
                      <span className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#1769E0] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-5 h-5" strokeWidth={2} />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-bold text-[#0A2558]">
                          {benefit.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#475569] leading-relaxed">
                          {benefit.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="alb-btn-press inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] hover:brightness-105 rounded-full shadow-[0_8px_22px_rgba(255,138,31,0.32)] transition-all cursor-pointer"
                >
                  Try Patient Token Flow
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-[#64748B]">
                  Prototype preview · Sample queue data
                </span>
              </div>
            </Reveal>

            {/* Right Product Showcase: Realistic Smartphone Mockup + Queue Preview */}
            <Reveal variant="right" delayMs={100} className="lg:col-span-6">
              <div className="relative mx-auto max-w-[460px] flex flex-col sm:flex-row items-center justify-center gap-6">
                {/* Smartphone Mockup (grounded, no endless floating bob) */}
                <div className="w-[276px] sm:w-[288px] rounded-[36px] bg-[#0A2558] p-2.5 shadow-[0_26px_60px_rgba(10,37,88,0.26)] ring-1 ring-white/20 shrink-0">
                  <div className="rounded-[28px] bg-[#F8FAFC] overflow-hidden">
                    {/* Phone Notch / Status Strip */}
                    <div className="bg-[#0A2558] text-white px-5 pt-3 pb-4">
                      <div className="w-20 h-1.5 rounded-full bg-white/20 mx-auto mb-3.5" />
                      <div className="flex items-center justify-between text-[11px] text-white/75">
                        <span>API Line Breaker</span>
                        <span>Sample Token</span>
                      </div>
                      <p className="mt-2 font-display text-sm font-bold text-white">
                        {featuredSolutionDept?.name ?? 'General Medicine'}
                      </p>
                      <p className="text-[11px] text-[#7CC4FF]">
                        {featuredSolutionDept?.floor_room ?? 'Ground Floor · Room 101'}
                      </p>
                    </div>

                    {/* Phone Body */}
                    <div className="p-4 space-y-3.5">
                      <div className="rounded-2xl bg-white border border-slate-200/90 p-4 text-center">
                        <p className="text-[11px] font-semibold text-[#64748B]">
                          Your Digital Token
                        </p>
                        <p className="mt-1 font-mono text-4xl font-extrabold text-[#0A2558] tabular-nums tracking-tight">
                          {featuredSolutionDept?.next_token ?? 'A-016'}
                        </p>
                        <p className="mt-1.5 text-xs font-semibold text-[#16A36A]">
                          Currently Serving:{' '}
                          <span className="font-mono tabular-nums">
                            {featuredSolutionDept?.currently_serving ?? 'A-014'}
                          </span>
                        </p>
                      </div>

                      {/* Wait Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#475569]">
                          <span>Approx. Wait</span>
                          <span className="font-mono font-bold text-[#1769E0] tabular-nums">
                            {formatWaitMins(featuredSolutionDept?.estimated_wait_mins ?? 12)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EAF3FF] overflow-hidden">
                          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#0B63F6] to-[#38E1FF]" />
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#EAF3FF]/80 text-xs text-[#123B66]">
                        <span className="font-medium">Waiting ahead</span>
                        <span className="font-mono font-bold tabular-nums">
                          {Math.max(1, (featuredSolutionDept?.waiting_count ?? 3) - 1)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigate('find-place')}
                        className="w-full py-2.5 rounded-full bg-[#1769E0] hover:bg-[#123B66] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Guide Me to Room
                      </button>
                    </div>
                  </div>
                </div>

                {/* Companion Queue Status Preview Card */}
                <div className="w-full sm:w-[210px] sm:-ml-12 sm:mt-24 bg-white border border-slate-200 rounded-2xl p-4 shadow-[0_18px_40px_rgba(10,37,88,0.14)] space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="font-display text-xs font-bold text-[#0A2558]">
                      Queue Preview
                    </p>
                    <span className="text-[10px] font-medium text-[#64748B]">Demo</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {(departments.slice(0, 3).length > 0
                      ? departments.slice(0, 3)
                      : [
                          { id: 'd1', name: 'General Medicine', currently_serving: 'A-014', estimated_wait_mins: 12 },
                          { id: 'd2', name: 'Orthopaedics', currently_serving: 'B-007', estimated_wait_mins: 18 },
                          { id: 'd3', name: 'Cardiology', currently_serving: 'CD-004', estimated_wait_mins: 20 },
                        ]
                    ).map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 last:border-b-0 last:pb-0"
                      >
                        <span className="text-[#334155] font-medium truncate">
                          {d.name}
                        </span>
                        <span className="font-mono font-bold text-[#16A36A] tabular-nums shrink-0">
                          {d.currently_serving ?? 'Ready'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 4 — HOW IT WORKS (4-STEP TIMELINE)
          ================================================================ */}
      <section id="how-it-works" className="relative z-20 bg-white py-20 lg:py-24 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-2xl mx-auto">
            <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8]">
              Simple Process
            </p>
            <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] text-balance">
              Four Steps From Entry to Consultation.
            </h2>
          </Reveal>

          <div ref={timelineRef} className="relative mt-14">
            {/* Desktop Horizontal Connecting Line */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-9 left-[12.5%] right-[12.5%] h-[2px] bg-slate-200 rounded-full overflow-hidden"
            >
              <div
                className="alb-timeline-progress h-full bg-gradient-to-r from-[#1677F2] via-[#3B82F6] to-[#FF8A1F] rounded-full"
                style={{ transform: timelineVisible ? 'scaleX(1)' : 'scaleX(0)' }}
              />
            </div>

            {/* Mobile/Tablet Vertical Connecting Line */}
            <div
              aria-hidden="true"
              className="lg:hidden absolute top-6 bottom-6 left-7 w-[2px] bg-slate-200 rounded-full overflow-hidden"
            >
              <div
                className="alb-timeline-progress w-full h-full bg-gradient-to-b from-[#1677F2] via-[#3B82F6] to-[#FF8A1F] rounded-full"
                style={{ transform: timelineVisible ? 'scaleY(1)' : 'scaleY(0)' }}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 lg:gap-6">
              {STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <Reveal
                    key={step.num}
                    delayMs={idx * 70}
                    className="relative flex lg:flex-col items-start lg:items-center gap-5 lg:gap-0 lg:text-center"
                  >
                    <div className="relative z-10 w-14 h-14 lg:w-[72px] lg:h-[72px] rounded-2xl bg-white border border-slate-200 shadow-[0_8px_22px_rgba(7,16,32,0.06)] flex items-center justify-center shrink-0 transition-transform duration-300 ease-out hover:-translate-y-0.5">
                      <Icon className="w-6 h-6 lg:w-6.5 lg:h-6.5 text-[#1D4ED8]" strokeWidth={1.85} />
                    </div>
                    <div className="lg:mt-6 max-w-xs">
                      <p className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">
                        {step.num}
                      </p>
                      <h3 className="mt-1 font-display text-[17px] font-semibold text-[#0B1428]">
                        {step.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 5 — KEY FEATURES (VARIED EDITORIAL / BENTO LAYOUT)
          ================================================================ */}
      <section id="features" className="relative overflow-hidden bg-[#F4F7FC] pt-16 pb-20 lg:pt-20 lg:pb-24 border-b border-slate-200/70">
        {/* Instant dark-navy paint behind the desktop header so white text never flashes before SVG measures exact height */}
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-0 inset-x-0 h-[270px] bg-[#0B162C] pointer-events-none z-0"
        />

        {/* Sweeping right->left turning road + ambulance rendered strictly on z-[1] behind white text & cards */}
        <FeaturesCrossRoadAmbulance />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div data-features-header>
            <Reveal className="max-w-4xl">
              <p className="text-[13px] font-semibold tracking-[0.04em] text-[#1D4ED8] lg:text-[#7CC4FF] lg:drop-shadow-[0_1px_6px_rgba(7,16,32,0.9)]">
                Core Capabilities
              </p>
              <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] lg:text-white text-balance lg:drop-shadow-[0_2px_10px_rgba(7,16,32,0.85)]">
                Everything You Need. One Smarter System.
              </h2>
              <p
                data-features-subtitle
                className="mt-4 text-[15px] sm:text-[17px] text-[#475569] lg:text-white lg:font-medium leading-[1.65] max-w-2xl lg:drop-shadow-[0_2px_10px_rgba(4,8,18,0.98)]"
              >
                From registration to queue tracking, every step is designed to make hospital visits calmer and more organized.
              </p>
            </Reveal>
          </div>

          <div data-features-grid className="mt-12 lg:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 01. QR-Based Registration — Wide Photographic Card */}
            <Reveal className="lg:col-span-7">
              <div className="alb-card-lift h-full bg-white border border-slate-200 rounded-2xl overflow-hidden grid sm:grid-cols-12 hover:border-[#1769E0]/45 hover:shadow-[0_14px_34px_rgba(11,52,120,0.08)]">
                <div className="sm:col-span-6 p-7 flex flex-col justify-between gap-6">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#1769E0]">01</span>
                    <h3 className="mt-2 font-display text-xl font-bold text-[#0A2558]">
                      QR-Based Registration
                    </h3>
                    <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                      Visitors scan once at the entrance to pick a department and get a token — no account or app download required.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenQrModal}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#1769E0] hover:text-[#0A2558] transition-colors w-fit cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    Preview Check-In QR
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="sm:col-span-6 relative min-h-[220px] bg-slate-100 overflow-hidden">
                  <SafePhoto
                    src={qrCheckinImg}
                    alt="Patient scanning a digital check-in stand with a smartphone in a bright hospital lobby"
                    className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-105"
                  />
                </div>
              </div>
            </Reveal>

            {/* 02. Digital Token Generation — Token Slip Composition */}
            <Reveal delayMs={60} className="lg:col-span-5">
              <div className="alb-card-lift h-full bg-gradient-to-br from-[#071020] to-[#0E203E] text-white rounded-2xl border border-white/10 p-7 flex flex-col justify-between gap-6 relative overflow-hidden hover:border-white/20 hover:shadow-[0_16px_38px_rgba(7,16,32,0.22)]">
                <div className="relative">
                  <span className="font-mono text-xs font-medium text-[#93C5FD]">02</span>
                  <h3 className="mt-2 font-display text-xl font-semibold text-white">
                    Digital Token Generation
                  </h3>
                  <p className="mt-2 text-sm text-[#CBD5E1] leading-relaxed">
                    Each patient gets a numbered token and a private link to check live progress from any phone.
                  </p>
                </div>

                <div className="relative bg-white/10 backdrop-blur-md border border-white/15 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-[#7CC4FF]">Sample OPD Slip</p>
                    <p className="font-mono text-3xl font-extrabold text-white tabular-nums mt-0.5">
                      {featuredSolutionDept?.next_token ?? 'A-016'}
                    </p>
                    <p className="text-xs text-white/80 mt-0.5">
                      {featuredSolutionDept?.name ?? 'General Medicine'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="alb-btn-press px-5 py-2.5 rounded-full bg-[#FF8A1F] text-white text-xs font-bold hover:bg-[#E8750C] transition-colors whitespace-nowrap cursor-pointer shadow-[0_6px_16px_rgba(255,138,31,0.35)]"
                  >
                    Get Token
                  </button>
                </div>
              </div>
            </Reveal>

            {/* 03. Real-Time Queue Tracking — Interactive Department Selector */}
            <Reveal delayMs={40} className="lg:col-span-6">
              <div className="alb-card-lift h-full bg-white border border-slate-200 rounded-2xl p-7 flex flex-col justify-between gap-6 hover:border-[#1769E0]/45 hover:shadow-[0_14px_34px_rgba(11,52,120,0.08)]">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#1769E0]">03</span>
                  <h3 className="mt-2 font-display text-xl font-bold text-[#0A2558]">
                    Real-Time Queue Tracking
                  </h3>
                  <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                    Monitor your current queue position. Select a sample department below to preview its live prototype queue.
                  </p>
                </div>

                {previewDepts.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
                      {previewDepts.map((d, i) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedPreviewDeptIdx(i)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            i === selectedPreviewDeptIdx
                              ? 'bg-white text-[#0A2558] shadow-xs'
                              : 'text-[#64748B] hover:text-[#0A2558]'
                          }`}
                        >
                          {d.name.split(' ')[0]}
                        </button>
                      ))}
                    </div>

                    {activePreviewDept && (
                      <div className="grid grid-cols-3 gap-3 text-center pt-1">
                        <div className="py-3 px-2 rounded-xl bg-[#EAF3FF]/65">
                          <p className="text-[11px] text-[#64748B]">Serving</p>
                          <p className="mt-1 font-mono text-xl font-bold text-[#16A36A] tabular-nums">
                            {activePreviewDept.currently_serving ?? 'Ready'}
                          </p>
                        </div>
                        <div className="py-3 px-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
                          <p className="text-[11px] text-[#64748B]">Next</p>
                          <p className="mt-1 font-mono text-xl font-bold text-[#0A2558] tabular-nums">
                            {activePreviewDept.next_token ?? '—'}
                          </p>
                        </div>
                        <div className="py-3 px-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
                          <p className="text-[11px] text-[#64748B]">Waiting</p>
                          <p className="mt-1 font-mono text-xl font-bold text-[#1769E0] tabular-nums">
                            {activePreviewDept.waiting_count ?? 0}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-xs text-[#64748B]">Sample prototype queue</span>
                  <button
                    type="button"
                    onClick={() =>
                      activePreviewDept && !activePreviewDept.id.startsWith('demo-')
                        ? onSelectDeptForRegister(activePreviewDept.id)
                        : onNavigate('track')
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1769E0] hover:text-[#0A2558] cursor-pointer"
                  >
                    Open Queue Tracker
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Reveal>

            {/* 04. Estimated Waiting Time — Visual Time Scale */}
            <Reveal delayMs={100} className="lg:col-span-6">
              <div className="alb-card-lift h-full bg-white border border-slate-200 rounded-2xl p-7 flex flex-col justify-between gap-6 hover:border-[#1769E0]/45 hover:shadow-[0_14px_34px_rgba(11,52,120,0.08)]">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#1769E0]">04</span>
                  <h3 className="mt-2 font-display text-xl font-bold text-[#0A2558]">
                    Estimated Waiting Time
                  </h3>
                  <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                    Get an approximate idea of your waiting time calculated from active tokens and average consultation duration per department.
                  </p>
                </div>

                <div className="space-y-3.5">
                  {(previewDepts.slice(0, 3).length > 0
                    ? previewDepts.slice(0, 3)
                    : [
                        { id: 'w1', name: 'General Medicine', estimated_wait_mins: 12 },
                        { id: 'w2', name: 'Orthopaedics', estimated_wait_mins: 20 },
                        { id: 'w3', name: 'Cardiology', estimated_wait_mins: 26 },
                      ]
                  ).map((dept) => {
                    const mins = dept.estimated_wait_mins ?? 0;
                    const widthPct = Math.min(100, Math.max(12, Math.round((mins / 45) * 100)));
                    return (
                      <div key={dept.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0A2558]">{dept.name}</span>
                          <span className="font-mono text-[#1769E0] font-semibold tabular-nums">
                            {formatWaitMins(mins)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EAF3FF] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0B63F6] to-[#38BDF8] transition-all duration-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs text-[#64748B] pt-2 border-t border-slate-100">
                  Estimates are approximate and based on demonstration queue data.
                </p>
              </div>
            </Reveal>

            {/* 05. Staff Dashboard — Desk Management Preview */}
            <Reveal delayMs={40} className="lg:col-span-6">
              <div className="alb-card-lift h-full bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#1769E0]/45 hover:shadow-[0_14px_34px_rgba(11,52,120,0.08)]">
                <div className="p-7 space-y-2">
                  <span className="font-mono text-xs font-semibold text-[#1769E0]">05</span>
                  <h3 className="font-display text-xl font-bold text-[#0A2558]">
                    Staff Dashboard
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Receptionists and doctors register walk-ins, call the next token, and mark visits done from one screen.
                  </p>
                </div>
                <div className="relative h-44 mx-6 mb-6 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <SafePhoto
                    src={clinicDeskImg}
                    alt="Clean modern hospital reception desk prepared for patient check-in"
                    className="w-full h-full object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0A2558]/70 via-[#0A2558]/15 to-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-sm rounded-lg px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#0A2558] hover:bg-white transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LayoutDashboard className="w-4 h-4 text-[#1769E0]" />
                      Open Staff Sign In
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#1769E0]" />
                  </button>
                </div>
              </div>
            </Reveal>

            {/* 06. Department Navigation — Architectural Indoor Route SVG Preview */}
            <Reveal delayMs={100} className="lg:col-span-6">
              <div className="alb-card-lift h-full bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#1769E0]/45 hover:shadow-[0_14px_34px_rgba(11,52,120,0.08)]">
                <div className="p-7 space-y-2">
                  <span className="font-mono text-xs font-semibold text-[#1769E0]">06</span>
                  <h3 className="font-display text-xl font-bold text-[#0A2558]">
                    Department Navigation
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Multi-floor indoor maps with lift-accessible routes and clear step-by-step directions.
                  </p>
                </div>
                <div className="relative h-44 mx-6 mb-6 rounded-xl border border-slate-200 bg-[#EAF3FF]/55 p-4 overflow-hidden">
                  <svg
                    viewBox="0 0 420 140"
                    fill="none"
                    className="w-full h-full"
                    aria-hidden="true"
                  >
                    <rect x="8" y="10" width="110" height="44" rx="8" fill="#FFFFFF" stroke="#CBD5E1" />
                    <text x="63" y="36" textAnchor="middle" fill="#123B66" fontSize="11" fontWeight="700">Main Entry</text>

                    <rect x="155" y="10" width="110" height="44" rx="8" fill="#FFFFFF" stroke="#CBD5E1" />
                    <text x="210" y="36" textAnchor="middle" fill="#123B66" fontSize="11" fontWeight="700">Central Lift</text>

                    <rect x="302" y="10" width="110" height="44" rx="8" fill="#FFFFFF" stroke="#CBD5E1" />
                    <text x="357" y="36" textAnchor="middle" fill="#123B66" fontSize="11" fontWeight="700">Pharmacy</text>

                    <rect x="302" y="84" width="110" height="44" rx="8" fill="#0A2558" />
                    <text x="357" y="110" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">OPD Wing</text>

                    <path
                      d="M63 54 L63 106 L302 106"
                      stroke="#1769E0"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="8 6"
                      className="alb-route-flow"
                    />
                    <circle cx="63" cy="54" r="6" fill="#16A36A" stroke="#FFFFFF" strokeWidth="2" />
                    <circle cx="302" cy="106" r="6" fill="#1769E0" stroke="#FFFFFF" strokeWidth="2" />
                  </svg>
                  <button
                    type="button"
                    onClick={() => onNavigate('find-place')}
                    className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769E0] hover:bg-white cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Open Indoor Map
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 6 — PATIENT AND STAFF EXPERIENCE (NO ADMIN)
          ================================================================ */}
      <section id="experiences" className="relative z-20 bg-white py-20 lg:py-24 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-2xl mx-auto">
            <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8]">
              Built For Everyone
            </p>
            <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] text-balance">
              Two Experiences. One Connected System.
            </h2>
          </Reveal>

          <div className="mt-14 space-y-10">
            {/* PATIENT EXPERIENCE */}
            <Reveal variant="scale" className="rounded-3xl bg-[#EAF3FF]/55 border border-[#1769E0]/15 p-7 sm:p-10 lg:p-12">
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.1em] text-[#1769E0]">
                    <Smartphone className="w-4 h-4" />
                    Patient Experience
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0A2558]">
                    Clear guidance from check-in to consultation.
                  </h3>
                  <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                    See where you stand in the queue and which room to visit without crowding the desk.
                  </p>
                  <ul className="space-y-2.5 pt-1">
                    {[
                      'Register at the entrance and get a token in seconds.',
                      'Follow the live serving number from your seat.',
                      'Check a rough wait estimate before walking over.',
                      'Find rooms, labs, and lifts across every floor.',
                    ].map((point) => (
                      <li key={point} className="flex items-center gap-2.5 text-sm font-medium text-[#123B66]">
                        <CheckCircle2 className="w-4.5 h-4.5 text-[#16A36A] shrink-0" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('register')}
                      className="alb-btn-press px-6 py-2.5 rounded-full bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] hover:brightness-105 text-white text-sm font-semibold shadow-[0_6px_18px_rgba(255,138,31,0.28)] transition-all cursor-pointer"
                    >
                      Get a Token
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('track')}
                      className="alb-btn-press px-6 py-2.5 rounded-full bg-white border border-slate-300 hover:border-[#1769E0] text-[#0A2558] text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Track Token
                    </button>
                  </div>
                </div>

                {/* Realistic Smartphone Preview */}
                <div className="lg:col-span-6 flex justify-center">
                  <div className="w-full max-w-[290px] rounded-[34px] bg-[#0A2558] p-2.5 shadow-[0_22px_50px_rgba(10,37,88,0.2)]">
                    <div className="rounded-[26px] bg-white p-5 space-y-4">
                      <div className="flex items-center justify-between text-xs text-[#64748B]">
                        <span className="font-semibold text-[#0A2558]">My Visit</span>
                        <span>No sign-in</span>
                      </div>
                      <div className="rounded-xl bg-[#F4F8FD] border border-slate-200/80 p-4 text-center">
                        <p className="text-[11px] text-[#64748B]">Department Token</p>
                        <p className="font-mono text-3xl font-extrabold text-[#1769E0] tabular-nums mt-0.5">
                          {activePreviewDept?.next_token ?? 'A-016'}
                        </p>
                        <p className="text-xs font-medium text-[#123B66] mt-1">
                          {activePreviewDept?.name ?? 'General Medicine'}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200/70">
                          <p className="text-[#64748B]">Est. Wait</p>
                          <p className="font-mono font-bold text-[#0A2558] tabular-nums mt-0.5">
                            {formatWaitMins(activePreviewDept?.estimated_wait_mins ?? 12)}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200/70">
                          <p className="text-[#64748B]">Status</p>
                          <p className="font-semibold text-[#16A36A] mt-0.5 inline-flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="alb-live-dot inline-block w-2 h-2 rounded-full bg-[#16A36A] shrink-0"
                            />
                            Waiting
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#475569] pt-1">
                        <Bell className="w-4 h-4 text-[#1769E0] shrink-0" />
                        <span>Updates appear automatically when called.</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* STAFF EXPERIENCE */}
            <Reveal variant="scale" delayMs={60} className="rounded-3xl bg-gradient-to-br from-[#071020] to-[#0E203E] border border-white/10 text-white p-7 sm:p-10 lg:p-12 overflow-hidden relative">
              <div className="relative z-10 grid lg:grid-cols-12 gap-10 items-center">
                {/* Realistic Desktop Dashboard Preview */}
                <div className="lg:col-span-6 order-2 lg:order-1">
                  <div className="rounded-2xl bg-white text-[#0A2558] shadow-[0_24px_60px_rgba(0,0,0,0.28)] overflow-hidden border border-white/15">
                    <div className="bg-[#F1F5F9] border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                      </div>
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Staff Queue Workspace (Preview)
                      </span>
                      <span className="text-[10px] font-mono text-[#64748B]">Demo</span>
                    </div>

                    <div className="p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-bold text-[#0A2558]">
                            {featuredSolutionDept?.name ?? 'General Medicine'} Queue
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Sample department overview
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1769E0] text-white text-[11px] font-semibold">
                          <UserPlus className="w-3.5 h-3.5" />
                          Walk-In Token
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                        {(() => {
                          const servingTok = featuredSolutionDept?.currently_serving ?? 'A-014';
                          const calledTok = featuredSolutionDept?.next_token ?? 'A-015';
                          const match = /^([A-Z]+)-(\d+)$/.exec(calledTok);
                          const waitingTok = match
                            ? `${match[1]}-${String(Number(match[2]) + 1).padStart(match[2].length, '0')}`
                            : 'A-017';
                          return [
                            { id: 'serving', tok: servingTok, label: 'In Consultation', color: 'text-[#16A36A]' },
                            { id: 'called', tok: calledTok, label: 'Called', color: 'text-[#B45309]' },
                            { id: 'waiting', tok: waitingTok, label: 'Waiting', color: 'text-[#1769E0]' },
                          ];
                        })().map((row) => (
                          <div key={row.id} className="px-3.5 py-2.5 flex items-center justify-between bg-white">
                            <span className="font-mono font-bold text-[#0A2558] tabular-nums">
                              {row.tok}
                            </span>
                            <span className={`font-semibold ${row.color}`}>
                              {row.label}
                            </span>
                            <span className="text-[11px] text-[#64748B]">Update</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[#93C5FD]">
                    <Stethoscope className="w-4 h-4" />
                    Staff Experience
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-[-0.02em]">
                    Built to keep outpatient queues calm and coordinated.
                  </h3>
                  <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
                    Manage patient queues and improve everyday hospital workflow through a dedicated staff dashboard.
                  </p>
                  <ul className="space-y-2.5 pt-1">
                    {[
                      'Register walk-in patients.',
                      'Manage patient queues.',
                      'Update token statuses.',
                      'Monitor department queues.',
                    ].map((point) => (
                      <li key={point} className="flex items-center gap-2.5 text-sm font-medium text-white/95">
                        <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('login')}
                      className="alb-btn-press inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white text-[#0A2558] hover:bg-[#EAF3FF] text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Login as Staff
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 7 — A BETTER HOSPITAL EXPERIENCE (OUR IMPACT)
          ================================================================ */}
      <section id="impact" className="relative bg-[#F4F7FC] pt-20 lg:pt-24 pb-0 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <Reveal variant="image" className="lg:col-span-6">
              <div className="rounded-3xl overflow-hidden border border-slate-200/80 shadow-[0_20px_50px_rgba(10,37,88,0.12)] aspect-[4/3] bg-slate-200">
                <SafePhoto
                  src={calmConsultImg}
                  alt="Doctor speaking warmly with a relaxed patient in a bright uncrowded hospital consultation room"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </Reveal>

            <Reveal variant="right" delayMs={100} className="lg:col-span-6 space-y-6">
              <div>
                <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8]">
                  Our Impact
                </p>
                <h2 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.12] text-[#0B1428] text-balance">
                  Less Queue Confusion. More Time for Care.
                </h2>
                <p className="mt-4 text-[15px] sm:text-[17px] text-[#475569] leading-[1.65]">
                  Clear queue updates and room directions mean smaller hallway crowds, calmer reception desks, and more focused visits.
                </p>
              </div>

              <div className="divide-y divide-slate-200/85 border-t border-b border-slate-200/85">
                {[
                  {
                    icon: Users,
                    title: 'Less Physical Queue Dependency',
                    desc: 'Patients can stay informed from seating areas instead of crowding around consultation doors.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Better Queue Coordination',
                    desc: 'Shared digital token visibility helps reception desks and doctors stay aligned on patient order.',
                  },
                  {
                    icon: Clock,
                    title: 'Improved Patient Experience',
                    desc: 'Clear department directions and approximate wait guidance reduce uncertainty during hospital visits.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="py-4 flex items-start gap-4"
                    >
                      <span className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#1769E0] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-5 h-5" strokeWidth={2} />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-bold text-[#0A2558]">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#475569] leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#64748B]">
                Goals of this prototype — sample queue data for demonstration.
              </p>
            </Reveal>
          </div>
        </div>

        {/* Closing architectural view: modern hospital campus entrance leading into the final call to action */}
        <ImpactHomeArrival />
      </section>

      {/* ================================================================
          SECTION 8 — FINAL CALL TO ACTION
          ================================================================ */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0A1830] via-[#071020] to-[#060C18] text-white py-20 lg:py-24 border-t border-[#1E3A5F]/65">
        {/* Soft horizon glow */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#3B82F6]/45 to-transparent pointer-events-none"
        />
        {/* Lightweight animated healthcare-tech backdrop (ambient washes + subtle flowing circuits) */}
        <AnimatedTechBackdrop intensity="medium" />

        <Reveal className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.025em] leading-[1.1] text-balance">
            Your Time Matters. Your Care Comes First.
          </h2>
          <p className="mt-5 text-base sm:text-lg text-[#CBD5E1] leading-relaxed max-w-2xl mx-auto text-balance">
            Experience a calmer, faster way to navigate hospital queues with API Line Breaker.
          </p>

          <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="group alb-btn-press inline-flex items-center justify-center gap-2.5 px-8 py-4 text-[15px] font-semibold text-white bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] hover:brightness-105 hover:shadow-[0_14px_34px_rgba(255,138,31,0.44)] rounded-full shadow-[0_12px_30px_rgba(255,138,31,0.34)] transition-all cursor-pointer"
            >
              <Ticket className="w-4.5 h-4.5 transition-transform duration-200 group-hover:-rotate-6" />
              Get a Token
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="alb-btn-press inline-flex items-center justify-center gap-2.5 px-8 py-4 text-[15px] font-medium text-white bg-white/[0.06] border border-white/25 hover:bg-white/[0.12] hover:border-white/45 rounded-full transition-all cursor-pointer"
            >
              <Stethoscope className="w-4.5 h-4.5 text-[#93C5FD]" />
              Login as Staff
            </button>
          </div>
        </Reveal>
      </section>
    </>
  );
}
