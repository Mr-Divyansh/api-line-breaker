import {
  Activity,
  ArrowRight,
  Building2,
  Clock,
  GraduationCap,
  MapPin,
  QrCode,
  ShieldAlert,
  Siren,
  Ticket,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { AppView } from '../lib/format';

interface AboutViewProps {
  onNavigate: (view: AppView) => void;
}

const PROJECT_FACTS = [
  { label: 'Project Name', value: 'API Line Breaker', icon: Activity },
  { label: 'Team', value: 'API Devs', icon: Users },
  { label: 'Developer', value: 'Divyansh Kumar', icon: User },
  { label: 'Institution', value: 'Sri Sai University, Palampur', icon: GraduationCap },
  { label: 'Project Type', value: 'Hackathon Prototype', icon: Building2 },
  { label: 'Event', value: "OpenVerse '26", icon: Trophy },
];

const CAPABILITIES = [
  {
    icon: QrCode,
    title: 'Zero-Login Check-In & Digital Tokens',
    body: 'Patients pick a care category, enter minimal details, and receive a digital token slip with a private QR tracking link — no account required.',
  },
  {
    icon: Clock,
    title: 'Privacy-First Live Queue Tracking',
    body: 'Track queue position, currently serving token, and approximate wait ranges without exposing phone numbers or personal records on public endpoints.',
  },
  {
    icon: MapPin,
    title: 'Interactive Indoor Hospital Map',
    body: 'Explore Block A and Block B across Ground, 1st, and 2nd floors with corridor-based routes, lift/stair options, and skyway connections.',
  },
  {
    icon: Siren,
    title: 'Immediate Emergency Guidance',
    body: 'Dedicated Emergency Assistance page with verified national numbers (112 / 108), explicit call confirmation, and direct routing to Emergency care.',
  },
];

export function AboutView({ onNavigate }: AboutViewProps) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EAF3FF] via-[#F7FAFF] to-[#EEF4FC] text-slate-800 overflow-x-clip">
      {/* ===================== HERO ===================== */}
      <section className="relative overflow-hidden border-b border-sky-200/60 bg-gradient-to-br from-[#071D44] via-[#0F2B5B] to-[#0B4DA2] pb-14 pt-10 text-white sm:pb-16 sm:pt-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-16 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative z-10 mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-cyan-200 backdrop-blur-sm">
              <Activity className="h-3.5 w-3.5 text-cyan-300" />
              About the Project
            </span>
            <h1 className="mt-3.5 text-[30px] font-extrabold leading-[1.1] tracking-tight text-white sm:text-[42px]">
              Built to Break the Queue,{' '}
              <span className="text-cyan-300">Not the Patient&rsquo;s Time.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-sky-100/90 sm:text-[16px]">
              API Line Breaker is a smart outpatient hospital queue management and indoor wayfinding prototype created by Team API Devs for OpenVerse &rsquo;26.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-[13.5px] font-bold text-[#0A2558] shadow-sm transition-colors hover:bg-sky-50 cursor-pointer"
              >
                <Ticket className="h-4 w-4" />
                Get a Token
              </button>
              <button
                type="button"
                onClick={() => onNavigate('find-place')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-2.5 text-[13.5px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                Explore Hospital Map
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== PROBLEM & SOLUTION ===================== */}
      <section className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,43,91,0.05)] sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-rose-600">
              The Problem
            </p>
            <h2 className="mt-1.5 text-[22px] font-extrabold text-[#0F2B5B]">
              Crowded Waiting Rooms &amp; Confusing Corridors
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
              Outpatient visitors often stand in long physical lines just to get registered, wait without knowing how many patients are ahead, and struggle to find departments spread across multiple hospital blocks and floors.
            </p>
          </article>

          <article className="rounded-3xl border border-sky-200 bg-white p-6 shadow-[0_8px_28px_rgba(15,43,91,0.06)] sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
              Our Approach
            </p>
            <h2 className="mt-1.5 text-[22px] font-extrabold text-[#0F2B5B]">
              Calm, Self-Service Digital Flow
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
              API Line Breaker unifies QR-friendly token generation, live privacy-first queue status, staff queue controls, and an interactive multi-floor map into one clean web experience built for both phones and hospital screens.
            </p>
          </article>
        </div>
      </section>

      {/* ===================== CORE CAPABILITIES ===================== */}
      <section className="mx-auto max-w-[1160px] px-4 pb-12 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
            What&rsquo;s Inside
          </p>
          <h2 className="mt-1 text-[24px] font-extrabold text-[#0F2B5B] sm:text-[28px]">
            Core Prototype Capabilities
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_22px_rgba(15,43,91,0.04)]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                  <Icon className="h-5 w-5" strokeWidth={2} />
                </div>
                <h3 className="mt-4 text-[17px] font-bold text-[#0F2B5B]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================== PROJECT INFORMATION ===================== */}
      <section className="mx-auto max-w-[1160px] px-4 pb-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_rgba(15,43,91,0.06)] sm:p-8">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
                Project Information
              </p>
              <h2 className="mt-1 text-[24px] font-extrabold text-[#0F2B5B]">
                Team &amp; Event Details
              </h2>
            </div>
            <span className="inline-flex w-fit items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11.5px] font-bold text-[#0B4DA2]">
              OpenVerse &rsquo;26 Hackathon Prototype
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PROJECT_FACTS.map((fact) => {
              const Icon = fact.icon;
              return (
                <div
                  key={fact.label}
                  className="rounded-2xl border border-slate-200/80 bg-[#F8FAFF] p-4"
                >
                  <dt className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
                    <Icon className="h-3.5 w-3.5 text-blue-600" />
                    {fact.label}
                  </dt>
                  <dd className="mt-1.5 text-[15.5px] font-bold text-[#0F2B5B]">
                    {fact.value}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      {/* ===================== PROTOTYPE DISCLAIMER ===================== */}
      <section className="mx-auto max-w-[1160px] px-4 pb-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 rounded-3xl border border-amber-200 bg-amber-50/75 p-6 sm:flex-row sm:items-start sm:p-7">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h2 className="text-[18px] font-extrabold text-amber-950">
              Prototype &amp; Demonstration Notice
            </h2>
            <p className="text-[13.5px] leading-relaxed text-amber-900/90">
              API Line Breaker is a hackathon demonstration project, not a certified clinical, diagnostic, or live emergency dispatch system. When no external database is configured, the app runs in local in-memory demo mode (sample tokens, doctors, floor layouts, and queue timings reset whenever the server restarts).
            </p>
            <p className="text-[13px] font-medium text-amber-900">
              Please enter fictional test details only when trying the registration flow, and always follow real hospital signage and call local emergency services (112 / 108 in India) in an actual emergency.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-bold text-[#0B4DA2] hover:underline cursor-pointer"
              >
                Try Live Token Tracking
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('emergency')}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-bold text-rose-700 hover:underline cursor-pointer"
              >
                Open Emergency Assistance
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== FOOTER ===================== */}
      <footer className="bg-[#06183A] py-10 text-slate-300">
        <div className="mx-auto flex max-w-[1160px] flex-col justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 text-white">
              <Activity className="h-5 w-5 text-cyan-400" />
              <span className="text-[16px] font-bold">API Line Breaker</span>
            </div>
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-slate-400">
              Smart Hospital Queue Management and indoor navigation prototype built by Team API Devs at Sri Sai University, Palampur for OpenVerse &rsquo;26.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-[12.5px] sm:grid-cols-3">
            <div>
              <p className="font-bold text-white">Navigation</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => onNavigate('home')} className="hover:text-white cursor-pointer">
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white cursor-pointer">
                    Find Place
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('track')} className="hover:text-white cursor-pointer">
                    Track Token
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-white">Support</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => onNavigate('register')} className="hover:text-white cursor-pointer">
                    Get a Token
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('emergency')} className="hover:text-white cursor-pointer">
                    Emergency
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('login')} className="hover:text-white cursor-pointer">
                    Staff Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-bold text-white">Prototype</p>
              <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">
                Sample data shown for demonstration only.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-[1160px] border-t border-white/10 px-4 pt-5 text-center text-[11.5px] text-slate-500 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} API Line Breaker · API Devs · OpenVerse &rsquo;26
        </div>
      </footer>
    </div>
  );
}
