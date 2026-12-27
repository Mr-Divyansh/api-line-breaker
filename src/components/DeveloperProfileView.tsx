import { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Code2,
  Compass,
  ExternalLink,
  GraduationCap,
  Layers,
  MapPin,
  Sparkles,
  Ticket,
  Trophy,
  UserCheck,
} from 'lucide-react';

import { Reveal } from './Reveal';
import { DeveloperPhoto } from './DeveloperPhoto';
import { PublicFooter } from './PublicFooter';
import {
  DEVELOPER_INFO,
  DEVELOPER_PROJECTS,
  DEVELOPER_SKILL_GROUPS,
  PROJECT_LINKS,
} from '../data/projectInfo';
import type { AppView } from '../lib/format';
import developerHeroBg from '../assets/images/developer_hero_bg_1798366427234.jpg';

function GitHubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.95 10.95 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.26 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.14 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

interface DeveloperProfileViewProps {
  onNavigate: (view: AppView) => void;
}

export function DeveloperProfileView({ onNavigate }: DeveloperProfileViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0B1428] overflow-x-clip">
      {/* ===================== PROFILE HERO ===================== */}
      <section className="alb-dev-hero relative overflow-hidden bg-gradient-to-br from-[#071020] via-[#0C1D3A] to-[#0F2A56] text-white pt-12 pb-16 sm:pt-16 sm:pb-20">
        {!heroImgFailed && (
          <img
            src={developerHeroBg}
            alt="Minimalist full-stack software engineering desk workspace at blue hour"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="alb-dev-hero-img pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[72%_52%]"
          />
        )}
        <div
          aria-hidden="true"
          className="alb-dev-hero-scrim pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="alb-dev-hero-bottom pointer-events-none absolute inset-x-0 bottom-0 h-20"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors mb-8 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to About API Line Breaker
          </button>

          <div className="flex flex-col md:flex-row items-center md:items-start gap-8 lg:gap-12 text-center md:text-left">
            <DeveloperPhoto size="xl" shape="rounded" priority />

            <div className="space-y-4 max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#7CC4FF]">
                <Code2 className="w-3.5 h-3.5" />
                {DEVELOPER_INFO.role}
              </p>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[48px] font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
                {DEVELOPER_INFO.name}
              </h1>

              <p className="text-[15px] sm:text-[17px] text-[#CBD5E1] leading-[1.6]">
                {DEVELOPER_INFO.education} at {DEVELOPER_INFO.institution}. Creator behind{' '}
                <strong className="text-white">{DEVELOPER_INFO.creatorIdentity}</strong> and{' '}
                <strong className="text-white">{DEVELOPER_INFO.organization}</strong>, building clean and practical full-stack web experiences.
              </p>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-2 pt-1 text-xs sm:text-[13px] text-[#93C5FD]">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4" />
                  {DEVELOPER_INFO.education}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  {DEVELOPER_INFO.organization}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  {DEVELOPER_INFO.creatorIdentity}
                </span>
              </div>

              <div className="pt-3 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <a
                  href={DEVELOPER_INFO.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alb-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-[#0B1428] hover:bg-[#EAF3FF] shadow-[0_10px_24px_rgba(7,16,32,0.28)]"
                >
                  <GitHubIcon className="w-4 h-4" />
                  GitHub Profile
                  <ArrowUpRight className="w-4 h-4" />
                </a>
                <a
                  href={PROJECT_LINKS.githubRepo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alb-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-white/[0.08] px-6 py-2.5 text-sm font-medium text-white hover:bg-white/[0.15]"
                >
                  API Line Breaker Repo
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== INTRO & ABOUT ME ===================== */}
      <section className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 lg:gap-12">
          <Reveal className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                Developer Introduction
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                Turning everyday problems into usable web software.
              </h2>
            </div>
            <div className="space-y-4 text-[15px] sm:text-[16px] leading-[1.72] text-[#475569]">
              <p>
                Hi, I&rsquo;m Divyansh Kumar—also known online as <strong className="text-[#0B1428]">DG2BOSS</strong>. I am pursuing my Bachelor of Computer Applications (BCA) at Sri Sai University, Palampur, and building web projects under <strong className="text-[#0B1428]">D Web Studio</strong>.
              </p>
              <p>
                I enjoy working across both the interface patients actually see and the backend logic that keeps data structured, fast, and secure. My goal with every build is straightforward: clear design, honest engineering, and smooth usability on both phones and desktops.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200/85 space-y-2.5">
              <h3 className="font-display text-lg font-bold text-[#0B1428]">About Me</h3>
              <p className="text-sm sm:text-[15px] leading-[1.7] text-[#475569]">
                I learn best by building complete end-to-end systems—from designing responsive React interfaces and interactive SVG maps to structuring Express APIs, session security, and database migrations. API Line Breaker is my hackathon prototype for OpenVerse &rsquo;26, focused on improving outpatient queue clarity and indoor hospital wayfinding.
              </p>
            </div>
          </Reveal>

          {/* Education & Background Card */}
          <Reveal delayMs={80} className="lg:col-span-5">
            <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-2.5 text-[#0B1428]">
                <GraduationCap className="w-5 h-5 text-[#1677F2]" />
                <h2 className="font-display text-lg font-bold">Education &amp; Background</h2>
              </div>

              <dl className="divide-y divide-slate-200/80 text-sm">
                <div className="py-3.5 first:pt-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                    Full Name
                  </dt>
                  <dd className="mt-1 font-display font-bold text-[#0B1428]">
                    {DEVELOPER_INFO.name}
                  </dd>
                </div>
                <div className="py-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                    Education
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0B1428]">
                    {DEVELOPER_INFO.education} — {DEVELOPER_INFO.institution}
                  </dd>
                </div>
                <div className="py-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                    Organization &amp; Creator Identity
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0B1428]">
                    {DEVELOPER_INFO.organization} &middot; {DEVELOPER_INFO.creatorIdentity}
                  </dd>
                </div>
                <div className="py-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                    Current Focus
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0B1428]">
                    API Line Breaker ({DEVELOPER_INFO.event})
                  </dd>
                </div>
                <div className="py-3.5 last:pb-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                    Team
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0B1428]">{DEVELOPER_INFO.team}</dd>
                </div>
              </dl>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== CURRENT PROJECT SPOTLIGHT ===================== */}
      <section className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal>
            <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden grid lg:grid-cols-12">
              <div className="lg:col-span-7 p-7 sm:p-9 lg:p-10 space-y-5">
                <p className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#EA580C]">
                  <Trophy className="w-3.5 h-3.5" />
                  Current Project &middot; OpenVerse &rsquo;26
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1428]">
                  API Line Breaker
                </h2>
                <p className="text-[15px] leading-[1.7] text-[#475569]">
                  A smart digital hospital queue management and indoor wayfinding prototype exploring zero-login OPD check-ins, hashed private tracking links, role-scoped staff dashboards, and an interactive three-floor SVG map.
                </p>
                <ul className="space-y-2.5 text-sm text-[#334155]">
                  {DEVELOPER_PROJECTS[0].highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4.5 h-4.5 text-[#16A36A] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="alb-btn-press inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-105 cursor-pointer"
                  >
                    <Ticket className="w-4 h-4" />
                    Try Token Flow
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('find-place')}
                    className="alb-btn-press inline-flex items-center gap-2 rounded-full bg-[#F4F7FC] border border-slate-200 px-5 py-2.5 text-sm font-semibold text-[#0B1428] hover:border-[#1677F2]/50 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-[#1677F2]" />
                    Open Indoor Map
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('about')}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-[#1677F2] hover:underline cursor-pointer"
                  >
                    Read Full About Page
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-gradient-to-br from-[#071020] to-[#0E2244] text-white p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#7CC4FF]">
                    <Activity className="w-4 h-4" />
                    Verified Project Links
                  </span>
                  <div className="space-y-3">
                    <a
                      href={PROJECT_LINKS.liveDemo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.08] border border-white/15 px-4 py-3.5 hover:bg-white/[0.14] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#93C5FD]">Live Demo</p>
                        <p className="text-sm font-medium text-white truncate">
                          api-line-breaker.vercel.app
                        </p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-white/80 shrink-0" />
                    </a>

                    <a
                      href={PROJECT_LINKS.githubRepo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.08] border border-white/15 px-4 py-3.5 hover:bg-white/[0.14] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#93C5FD]">Source Repository</p>
                        <p className="text-sm font-medium text-white truncate">
                          github.com/Mr-Divyansh/api-line-breaker
                        </p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-white/80 shrink-0" />
                    </a>
                  </div>
                </div>

                <p className="text-xs text-white/60 leading-relaxed">
                  Open-source MIT-licensed prototype created by {DEVELOPER_INFO.team} for {DEVELOPER_INFO.event}.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== TECHNICAL SKILLS & INTERESTS ===================== */}
      <section className="bg-white py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              Technical Skills &amp; Interests
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Stack &amp; focus areas applied in this project.
            </h2>
          </Reveal>

          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {DEVELOPER_SKILL_GROUPS.map((group) => (
              <Reveal key={group.group}>
                <div className="h-full rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-6 space-y-3.5">
                  <div className="flex items-center gap-2 text-[#0B1428]">
                    {group.group === 'Frontend & Interface' && <Layers className="w-4 h-4 text-[#1677F2]" />}
                    {group.group === 'Backend & APIs' && <Code2 className="w-4 h-4 text-[#1677F2]" />}
                    {group.group === 'Engineering Practices' && <UserCheck className="w-4 h-4 text-[#1677F2]" />}
                    {group.group === 'Core Interests' && <Compass className="w-4 h-4 text-[#1677F2]" />}
                    <h3 className="font-display text-[15px] font-bold">{group.group}</h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200/85 text-xs font-medium text-[#334155]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== PROJECTS & CONTRIBUTIONS ===================== */}
      <section className="bg-[#F4F7FC] py-16 lg:py-20 border-b border-slate-200/75">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 space-y-10">
          <Reveal className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
              Projects &amp; Contributions
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
              Work &amp; creative initiatives.
            </h2>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-6">
            {DEVELOPER_PROJECTS.map((proj) => (
              <Reveal key={proj.name}>
                <article className="h-full bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[#EAF3FF] text-[#1677F2] text-[11px] font-semibold">
                      {proj.tag}
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#0B1428]">{proj.name}</h3>
                    <p className="text-sm text-[#475569] leading-relaxed">{proj.summary}</p>
                    <ul className="space-y-1.5 pt-1 text-xs sm:text-[13px] text-[#334155]">
                      {proj.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1677F2] shrink-0 mt-1.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-4 pt-3 border-t border-slate-100 text-sm font-semibold">
                    <a
                      href={proj.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#1677F2] hover:text-[#0B1428] transition-colors"
                    >
                      View on GitHub
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    {proj.liveUrl && (
                      <a
                        href={proj.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#0B1428] hover:text-[#1677F2] transition-colors"
                      >
                        Live Site
                        <ArrowUpRight className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== VERIFIED LINKS & CONNECT ===================== */}
      <section className="bg-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <Reveal>
            <div className="rounded-3xl bg-[#F4F7FC] border border-slate-200/90 p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="max-w-xl space-y-2.5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#1677F2]">
                  GitHub &amp; Verified Links
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1428]">
                  Follow development on GitHub.
                </h2>
                <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
                  Only verified public links are listed here. Browse repositories, inspect the API Line Breaker source code, or revisit the live deployment below.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 shrink-0">
                <a
                  href={DEVELOPER_INFO.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alb-btn-press inline-flex items-center justify-center gap-2 rounded-full bg-[#0B1428] hover:bg-[#12264B] px-6 py-3 text-sm font-semibold text-white transition-colors"
                >
                  <GitHubIcon className="w-4 h-4" />
                  github.com/Mr-Divyansh
                  <ArrowUpRight className="w-4 h-4" />
                </a>
                <a
                  href={PROJECT_LINKS.githubRepo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alb-btn-press inline-flex items-center justify-center gap-2 rounded-full bg-white border border-slate-300 hover:border-[#1677F2] px-6 py-3 text-sm font-semibold text-[#0B1428] transition-colors"
                >
                  Source Repository
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <PublicFooter onNavigate={onNavigate} />
    </div>
  );
}
