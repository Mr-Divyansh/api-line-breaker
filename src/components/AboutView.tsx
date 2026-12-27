import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Database,
  Eye,
  GraduationCap,
  Layers,
  Lock,
  MapPin,
  Milestone,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Target,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { Reveal } from './Reveal';
import { DeveloperPhoto } from './DeveloperPhoto';
import { PublicFooter } from './PublicFooter';
import {
  ABOUT_PROJECT_FACTS,
  ARCHITECTURE_MODULES,
  DEVELOPER_INFO,
  DEVELOPMENT_JOURNEY,
  KEY_CAPABILITIES,
  PROBLEM_POINTS,
  PROJECT_LINKS,
  ROADMAP_ITEMS,
  SECURITY_PRACTICES,
  SOLUTION_PILLARS,
  SYSTEM_WORKFLOW_STEPS,
  TECH_STACK_LAYERS,
} from '../data/projectInfo';
import { smoothScrollToElement } from '../lib/smoothScroll';
import type { AppView } from '../lib/format';
import aboutHealthcareHero from '../assets/images/about_healthcare_hero_1798366392579.jpg';

interface AboutViewProps {
  onNavigate: (view: AppView) => void;
}

const JUMP_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'mission-vision', label: 'Mission & Vision' },
  { id: 'problem-solution', label: 'Problem & Solution' },
  { id: 'capabilities', label: 'Features' },
  { id: 'how-system-works', label: 'How It Works' },
  { id: 'tech-stack', label: 'Tech Stack' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'security', label: 'Privacy & Security' },
  { id: 'journey-roadmap', label: 'Journey & Roadmap' },
  { id: 'team-developer', label: 'Team & Developer' },
];

const STATUS_BADGE_CLASS = {
  Implemented: 'bg-[#E9F9F1] text-[#0E7A4E] border-[#B6EBD1]',
  'Demo / Simulated': 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  Configurable: 'bg-[#F8FAFC] text-[#334155] border-slate-200',
  Informational: 'bg-[#FFF5EC] text-[#B45309] border-[#FED7AA]',
} as const;

export function AboutView({ onNavigate }: AboutViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0B1428] overflow-x-clip">
      {/* ===================== HERO ===================== */}
      <section className="alb-about-hero relative overflow-hidden bg-gradient-to-br from-[#071020] via-[#0C1D3A] to-[#0F2A56] text-white pt-14 pb-16 sm:pt-16 sm:pb-20">
        {!heroImgFailed && (
          <img
            src={aboutHealthcareHero}
            alt="Sunlit modern smart hospital reception lounge and digital check-in hub"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="alb-about-hero-img pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[68%_48%]"
          />
        )}
        <div
          aria-hidden="true"
          className="alb-about-hero-scrim pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="alb-about-hero-bottom pointer-events-none absolute inset-x-0 bottom-0 h-20"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.08em] uppercase text-[#7CC4FF]">
              <Trophy className="w-3.5 h-3.5" />
              OpenVerse &rsquo;26 Hackathon Prototype
            </p>
            <h1 className="mt-4 font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-[-0.03em] leading-[1.09] text-white text-balance">
              Built to Break the Queue,{' '}
              <span className="text-[#3BA3FF]">Not the Patient&rsquo;s Time.</span>
            </h1>
            <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.68] text-[#CBD5E1] max-w-2xl">
              API Line Breaker is a full-stack outpatient queue management and multi-floor indoor navigation prototype created by Team API Devs to explore calmer, clearer hospital visits.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="alb-btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(255,138,31,0.3)] hover:brightness-105 cursor-pointer"
              >
                <Ticket className="h-4 w-4" />
                Get a Token
              </button>
              <button
                type="button"
                onClick={() => onNavigate('find-place')}
                className="alb-btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/25 bg-white/[0.08] px-6 py-2.5 text-sm font-medium text-white hover:bg-white/[0.15] cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                Explore Indoor Map
              </button>
              <button
                type="button"
                onClick={() => onNavigate('developer')}
                className="alb-btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-medium text-[#CBD5E1] hover:text-white hover:border-white/40 cursor-pointer"
              >
                Developer Profile
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== SECTION JUMP STRIP ===================== */}
      <nav
        aria-label="About page sections"
        className="bg-white border-b border-slate-200/85 overflow-x-auto"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 flex items-center gap-5 sm:gap-7 py-3.5 text-[13px] font-medium text-[#475569] whitespace-nowrap">
          {JUMP_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => smoothScrollToElement(s.id, 92)}
              className="hover:text-[#1677F2] transition-colors cursor-pointer shrink-0"
            >
              {s.label}
            </button>
          ))}
        </div>
      </nav>

      {/* ===================== 1. PROJECT OVERVIEW ===================== */}
      <section id="overview" className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <Reveal className="lg:col-span-7 space-y-4">
              <p className="text-[12.5px] font-semibold tracking-[0.06em] uppercase text-[#1677F2]">
                01 &middot; Project Overview
              </p>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-[-0.025em] leading-[1.15] text-[#0B1428]">
                A practical prototype for calmer outpatient queues.
              </h2>
              <p className="text-[15px] sm:text-[16px] leading-[1.7] text-[#475569]">
                Patients visiting busy outpatient departments often deal with two simultaneous frustrations: uncertain waiting times outside consultation rooms and difficulty finding departments spread across hospital blocks and floors.
              </p>
              <p className="text-[15px] sm:text-[16px] leading-[1.7] text-[#475569]">
                API Line Breaker brings together no-login digital token registration, private live queue tracking, department-aware staff portals, and an interactive three-floor indoor map inside one unified web application. Everything runs with clear demo labeling when no external database is connected.
              </p>
            </Reveal>

            <Reveal delayMs={80} className="lg:col-span-5">
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-px bg-slate-200/80 border border-slate-200/80 rounded-2xl overflow-hidden">
                {ABOUT_PROJECT_FACTS.map((fact) => (
                  <div key={fact.label} className="bg-[#F8FAFC] p-4 sm:p-5">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                      {fact.label}
                    </dt>
                    <dd className="mt-1.5 font-display text-[15px] font-bold text-[#0B1428]">
                      {fact.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ===================== 2. MISSION, 3. VISION & 4. WHY WE BUILT IT ===================== */}
      <section id="mission-vision" className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 space-y-12">
          <div className="grid md:grid-cols-2 gap-6">
            <Reveal>
              <article className="h-full bg-white border border-slate-200/90 rounded-2xl p-7 sm:p-8 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#1677F2] flex items-center justify-center">
                  <Target className="w-5 h-5" />
                </div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                  02 &middot; Our Mission
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0B1428]">
                  Make every clinic visit easier to follow.
                </h2>
                <p className="text-[14.5px] leading-[1.7] text-[#475569]">
                  Reduce unnecessary physical crowding outside OPD doors by giving patients clear queue visibility and straightforward indoor directions, while keeping the front-desk workflow simple for hospital staff.
                </p>
              </article>
            </Reveal>

            <Reveal delayMs={70}>
              <article className="h-full bg-white border border-slate-200/90 rounded-2xl p-7 sm:p-8 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF3E6] text-[#EA580C] flex items-center justify-center">
                  <Eye className="w-5 h-5" />
                </div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#EA580C]">
                  03 &middot; Our Vision
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0B1428]">
                  Respect time and privacy in everyday healthcare.
                </h2>
                <p className="text-[14.5px] leading-[1.7] text-[#475569]">
                  Show how lightweight, mobile-friendly web software can modernize hospital waiting experiences without forcing elderly or first-time visitors to install apps, create accounts, or share private information publicly.
                </p>
              </article>
            </Reveal>
          </div>

          <Reveal>
            <div className="border-t border-slate-200/90 pt-10 grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                  04 &middot; Why We Built API Line Breaker
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#0B1428]">
                  Inspired by real waiting-room friction.
                </h2>
              </div>
              <div className="lg:col-span-8 space-y-3 text-[15px] leading-[1.72] text-[#475569]">
                <p>
                  In many busy outpatient clinics and hospitals, patients still rely on handwritten paper slips, verbal announcements, and asking directions at crowded reception counters. Caregivers often spend hours standing in corridors because they cannot tell whether their turn is five minutes away or an hour away.
                </p>
                <p>
                  For OpenVerse &rsquo;26, Team API Devs wanted to build a grounded, working prototype addressing that everyday gap—focusing on realistic engineering fundamentals like safe queue transitions, privacy-preserving tracking links, accessible route planning, and clean user interfaces.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== 5. PROBLEM & 6. SOLUTION ===================== */}
      <section id="problem-solution" className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 lg:gap-12">
          <Reveal className="space-y-6">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#DC2626]">
                05 &middot; The Problem We Are Solving
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                Where outpatient time gets lost.
              </h2>
            </div>
            <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
              {PROBLEM_POINTS.map((item, idx) => (
                <div key={item.title} className="py-4 flex items-start gap-4">
                  <span className="font-mono text-xs font-semibold text-[#DC2626] mt-1 shrink-0 tabular-nums">
                    0{idx + 1}
                  </span>
                  <div>
                    <h3 className="font-display text-[15.5px] font-bold text-[#0B1428]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delayMs={80} className="space-y-6">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                06 &middot; Our Solution
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                One calm digital flow for patients and staff.
              </h2>
            </div>
            <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
              {SOLUTION_PILLARS.map((item) => (
                <div key={item.title} className="py-4 flex items-start gap-3.5">
                  <CheckCircle2 className="w-5 h-5 text-[#16A36A] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-[15.5px] font-bold text-[#0B1428]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== 7. KEY FEATURES & CAPABILITIES ===================== */}
      <section id="capabilities" className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              07 &middot; Key Features &amp; Capabilities
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Honest breakdown of what is built inside.
            </h2>
            <p className="mt-2.5 text-[15px] text-[#475569] leading-relaxed">
              Each capability below is labeled transparently to distinguish implemented logic from simulated demo features.
            </p>
          </Reveal>

          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {KEY_CAPABILITIES.map((cap, idx) => (
              <Reveal key={cap.title} delayMs={Math.min(idx * 35, 220)}>
                <article className="h-full bg-white border border-slate-200/90 rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE_CLASS[cap.status]}`}
                    >
                      {cap.status}
                    </span>
                    <h3 className="mt-3.5 font-display text-[16.5px] font-bold text-[#0B1428]">
                      {cap.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">{cap.desc}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== 8. HOW THE SYSTEM WORKS ===================== */}
      <section id="how-system-works" className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              08 &middot; How the System Works
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              From check-in to consultation in five clear steps.
            </h2>
          </Reveal>

          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-6">
            {SYSTEM_WORKFLOW_STEPS.map((item, idx) => (
              <Reveal key={item.step} delayMs={idx * 45} className="h-full">
                <li className="h-full flex flex-col justify-between border-t-2 border-[#1677F2]/25 pt-4">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#1677F2] tabular-nums">
                      STEP {item.step}
                    </span>
                    <h3 className="mt-2 font-display text-[16px] font-bold text-[#0B1428] leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ===================== 9. TECHNOLOGY STACK ===================== */}
      <section id="tech-stack" className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              09 &middot; Technology Stack
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Only technologies actually used in this repository.
            </h2>
          </Reveal>

          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {TECH_STACK_LAYERS.map((group) => (
              <Reveal key={group.layer}>
                <div className="h-full bg-white border border-slate-200/90 rounded-2xl p-6 space-y-3">
                  <div className="flex items-center gap-2 text-[#0B1428]">
                    {group.layer === 'Frontend' && <Code2 className="w-4 h-4 text-[#1677F2]" />}
                    {group.layer === 'Styling & Icons' && <Layers className="w-4 h-4 text-[#1677F2]" />}
                    {group.layer === 'Backend Runtime' && <Cpu className="w-4 h-4 text-[#1677F2]" />}
                    {group.layer === 'Database & Migrations' && <Database className="w-4 h-4 text-[#1677F2]" />}
                    {group.layer === 'Validation & Utilities' && <QrCode className="w-4 h-4 text-[#1677F2]" />}
                    {group.layer === 'Automated Testing' && <ShieldCheck className="w-4 h-4 text-[#1677F2]" />}
                    <h3 className="font-display text-[15.5px] font-bold">{group.layer}</h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((tech) => (
                      <span
                        key={tech}
                        className="px-2.5 py-1 rounded-lg bg-[#F4F7FC] border border-slate-200/85 font-mono text-[12px] font-medium text-[#0B1428]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">{group.note}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== 10. SYSTEM ARCHITECTURE ===================== */}
      <section id="architecture" className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-3xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              10 &middot; System Architecture
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Unified TypeScript runtime with separated domain engines.
            </h2>
            <p className="mt-2.5 text-[15px] text-[#475569] leading-relaxed">
              The React frontend and Express API share one TypeScript codebase, while queue state logic, security helpers, routing, and storage stay cleanly isolated in dedicated server modules.
            </p>
          </Reveal>

          {/* Compact Flow Diagram */}
          <Reveal className="mt-8">
            <div className="rounded-2xl bg-[#0B1428] text-white p-5 sm:p-7 overflow-x-auto">
              <div className="min-w-[640px] flex items-center justify-between gap-4 text-center">
                {[
                  { label: 'Patient & Staff UI', sub: 'React 19 · Vite · SVG Map' },
                  { label: 'REST API Layer', sub: 'Express 5 · Zod · Cookies' },
                  { label: 'Domain Engines', sub: 'Queue · Security · Routing' },
                  { label: 'Storage Layer', sub: 'PostgreSQL / Demo Memory' },
                ].map((node, i, arr) => (
                  <div key={node.label} className="flex items-center gap-4 flex-1">
                    <div className="flex-1 rounded-xl bg-white/[0.08] border border-white/15 px-4 py-3.5">
                      <p className="font-display text-sm font-bold text-white">{node.label}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#93C5FD]">{node.sub}</p>
                    </div>
                    {i < arr.length - 1 && (
                      <ArrowRight className="w-4 h-4 text-[#FF8A1F] shrink-0" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ARCHITECTURE_MODULES.map((mod) => (
              <div
                key={mod.path}
                className="rounded-xl border border-slate-200/90 bg-[#F8FAFC] p-4 sm:p-5 space-y-1.5"
              >
                <p className="font-mono text-xs font-semibold text-[#1677F2]">{mod.path}</p>
                <h3 className="font-display text-[15px] font-bold text-[#0B1428]">{mod.role}</h3>
                <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed">{mod.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== 11. PRIVACY & SECURITY ===================== */}
      <section id="security" className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              11 &middot; Privacy &amp; Security
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Security fundamentals built into the prototype.
            </h2>
          </Reveal>

          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SECURITY_PRACTICES.map((item) => (
              <Reveal key={item.title}>
                <div className="h-full bg-white border border-slate-200/90 rounded-2xl p-6 space-y-2.5">
                  <Lock className="w-4.5 h-4.5 text-[#1677F2]" />
                  <h3 className="font-display text-[15.5px] font-bold text-[#0B1428]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Prototype Notice */}
          <div className="mt-8 flex flex-col sm:flex-row sm:items-start gap-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 sm:p-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-1.5 text-sm leading-relaxed text-amber-950/90">
              <p className="font-display font-bold text-amber-950">
                Prototype &amp; Demonstration Notice
              </p>
              <p>
                These safeguards do not make this hackathon prototype ready for real hospital deployment. Sample tokens, doctors, and floor maps are fictional demonstration records. Please use fictional test details only and call India&rsquo;s emergency services (112 / 108) in a real emergency.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== 12. DEVELOPMENT JOURNEY & 13. FUTURE ROADMAP ===================== */}
      <section id="journey-roadmap" className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12">
          <Reveal className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                12 &middot; Development Journey
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                How the prototype evolved.
              </h2>
            </div>

            <ol className="relative border-l border-slate-200 pl-6 space-y-8">
              {DEVELOPMENT_JOURNEY.map((entry) => (
                <li key={entry.phase} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-1 w-2.5 h-2.5 rounded-full bg-[#1677F2] ring-4 ring-white"
                  />
                  <p className="font-mono text-xs font-semibold text-[#1677F2]">{entry.phase}</p>
                  <h3 className="mt-1 font-display text-[17px] font-bold text-[#0B1428]">
                    {entry.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">{entry.desc}</p>
                </li>
              ))}
            </ol>
          </Reveal>

          <Reveal delayMs={80} className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#EA580C]">
                13 &middot; Future Roadmap
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                Next steps toward real-world readiness.
              </h2>
            </div>

            <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
              {ROADMAP_ITEMS.map((item) => (
                <div key={item.title} className="py-4 flex items-start gap-3.5">
                  <Milestone className="w-4.5 h-4.5 text-[#EA580C] shrink-0 mt-1" />
                  <div>
                    <h3 className="font-display text-[15.5px] font-bold text-[#0B1428]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== 14. TEAM INFO & 15. DEVELOPER INTRODUCTION ===================== */}
      <section id="team-developer" className="bg-[#F4F7FC] py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 space-y-8">
          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            {/* 14. Team Information */}
            <Reveal className="lg:col-span-5">
              <div className="h-full bg-white border border-slate-200/90 rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                    14 &middot; Team Information
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-[#EAF3FF] text-[#1677F2] flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#0B1428]">API Devs</h2>
                      <p className="text-xs font-medium text-[#64748B]">OpenVerse &rsquo;26 Hackathon Team</p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    Created at <strong className="text-[#0B1428]">{DEVELOPER_INFO.institution}</strong> as an open-source hackathon submission exploring how thoughtful web engineering can simplify outpatient queues and hospital navigation.
                  </p>
                  <dl className="space-y-2.5 pt-2 border-t border-slate-100 text-sm">
                    <div className="flex items-center gap-2.5 text-[#334155]">
                      <GraduationCap className="w-4 h-4 text-[#1677F2] shrink-0" />
                      <span>{DEVELOPER_INFO.institution}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[#334155]">
                      <Trophy className="w-4 h-4 text-[#EA580C] shrink-0" />
                      <span>{DEVELOPER_INFO.event}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[#334155]">
                      <Compass className="w-4 h-4 text-[#16A36A] shrink-0" />
                      <span>MIT Licensed Open-Source Prototype</span>
                    </div>
                  </dl>
                </div>

                <a
                  href={PROJECT_LINKS.githubRepo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#F4F7FC] border border-slate-200/85 hover:border-[#1677F2]/50 text-sm font-semibold text-[#0B1428] transition-colors"
                >
                  <span>View Repository on GitHub</span>
                  <ArrowUpRight className="w-4 h-4 text-[#1677F2]" />
                </a>
              </div>
            </Reveal>

            {/* 15. Developer Introduction */}
            <Reveal delayMs={70} className="lg:col-span-7">
              <div className="h-full bg-gradient-to-br from-[#071020] to-[#0E2244] text-white rounded-3xl border border-white/10 p-7 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-8">
                <DeveloperPhoto size="lg" shape="rounded" />
                <div className="space-y-3 flex-1 min-w-0">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#7CC4FF]">
                    15 &middot; Developer Introduction
                  </p>
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {DEVELOPER_INFO.name}
                    </h2>
                    <p className="mt-1 text-sm text-[#CBD5E1]">
                      {DEVELOPER_INFO.role} &middot; {DEVELOPER_INFO.creatorIdentity} &middot; {DEVELOPER_INFO.organization}
                    </p>
                  </div>
                  <p className="text-sm leading-relaxed text-[#CBD5E1]">
                    {DEVELOPER_INFO.education} at {DEVELOPER_INFO.institution}, focused on building responsive, privacy-aware full-stack web applications that solve everyday problems with clarity and clean engineering.
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('developer')}
                      className="alb-btn-press inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1428] hover:bg-[#EAF3FF] cursor-pointer"
                    >
                      Open Developer Profile
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <a
                      href={DEVELOPER_INFO.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
                    >
                      GitHub ({DEVELOPER_INFO.githubHandle})
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <PublicFooter onNavigate={onNavigate} />
    </div>
  );
}
