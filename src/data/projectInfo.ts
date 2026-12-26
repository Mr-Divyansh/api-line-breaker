/**
 * Single factual source of truth for API Line Breaker's About page and
 * Divyansh Kumar's Developer Profile page. All technologies, metrics, links,
 * and statuses strictly reflect the actual codebase and verified details.
 */

export const DEVELOPER_PHOTO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-26_at_4.58.52_PM_d23d8b22.jpeg';

export const PROJECT_LINKS = {
  liveDemo: 'https://api-line-breaker.vercel.app/',
  githubRepo: 'https://github.com/Mr-Divyansh/api-line-breaker',
  githubProfile: 'https://github.com/Mr-Divyansh',
} as const;

export const DEVELOPER_INFO = {
  name: 'Divyansh Kumar',
  initials: 'DK',
  role: 'Developer of API Line Breaker',
  education: 'BCA Student',
  institution: 'Sri Sai University, Palampur',
  organization: 'D Web Studio',
  creatorIdentity: 'DG2BOSS',
  team: 'API Devs',
  event: "OpenVerse '26 Hackathon",
  githubHandle: '@Mr-Divyansh',
  githubUrl: PROJECT_LINKS.githubProfile,
  repoUrl: PROJECT_LINKS.githubRepo,
  liveUrl: PROJECT_LINKS.liveDemo,
  photoSrc: DEVELOPER_PHOTO_SRC,
} as const;

export const ABOUT_PROJECT_FACTS = [
  { label: 'Project Name', value: 'API Line Breaker' },
  { label: 'Team', value: 'API Devs' },
  { label: 'Primary Developer', value: 'Divyansh Kumar' },
  { label: 'Institution', value: 'Sri Sai University, Palampur' },
  { label: 'Project Type', value: 'Hackathon Prototype' },
  { label: 'Event', value: "OpenVerse '26" },
] as const;

export const PROBLEM_POINTS = [
  {
    title: 'Crowded Waiting Lines',
    desc: 'Outpatient visitors stand outside registration desks and OPD rooms with little visibility into when their turn will arrive.',
  },
  {
    title: 'Manual Paper Slips',
    desc: 'Handwritten tokens and repetitive desk intake slow reception teams and increase record confusion during peak hours.',
  },
  {
    title: 'Confusing Hospital Layouts',
    desc: 'First-time patients and caregivers lose time locating departments, labs, and lifts across separate blocks and floors.',
  },
  {
    title: 'No Private Status Access',
    desc: 'Without a personal status link, patients either stay anchored to the lobby or ask staff repeatedly for updates.',
  },
] as const;

export const SOLUTION_PILLARS = [
  {
    title: 'Zero-Login Digital Tokens',
    desc: 'Patients choose a care category, enter minimal details, and receive a numbered token with a private QR tracking link.',
  },
  {
    title: 'Live Queue Visibility',
    desc: 'Currently serving numbers, queue position, and approximate wait windows update automatically without exposing personal records.',
  },
  {
    title: 'Multi-Floor Wayfinding',
    desc: 'An interactive three-floor SVG map computes corridor-aware routes with step-free lift options and English/Hindi directions.',
  },
  {
    title: 'Coordinated Staff Portals',
    desc: 'Role-specific views for Reception, Doctors, and Admins share a single server-serialized queue state with grace-period controls.',
  },
] as const;

export interface CapabilityItem {
  title: string;
  status: 'Implemented' | 'Demo / Simulated' | 'Informational' | 'Configurable';
  desc: string;
}

export const KEY_CAPABILITIES: CapabilityItem[] = [
  {
    title: 'Patient Token Registration',
    status: 'Implemented',
    desc: 'Account-free check-in flow with category selection, minimal input, and an opaque high-entropy tracking credential.',
  },
  {
    title: 'Private & Public Queue Tracking',
    status: 'Implemented',
    desc: 'Private links unlock status history and simulated messages; public token-number lookups return minimal status without PII.',
  },
  {
    title: 'Queue Engine & Grace Handling',
    status: 'Implemented',
    desc: 'Strict state-transition validation, mutex-serialized issuance, configurable grace timers, and controlled auto-progression.',
  },
  {
    title: 'Interactive Indoor Navigation',
    status: 'Demo / Simulated',
    desc: 'Three-floor SVG blueprint spanning Block A and Block B (24 locations), zoom/pan controls, lift toggle, and voice guidance.',
  },
  {
    title: 'Role-Based Staff Dashboards',
    status: 'Implemented',
    desc: 'Dedicated workspaces for Receptionists, Doctors, and Admins backed by HttpOnly session cookies and department checks.',
  },
  {
    title: 'Queue Analytics & Waiting Display',
    status: 'Implemented',
    desc: 'Admin flow charts powered by Recharts and a full-screen lobby display mode for live OPD token announcements.',
  },
  {
    title: 'In-App Patient–Staff Messaging',
    status: 'Demo / Simulated',
    desc: 'Demonstrates turn reminders and replies in-app; no external SMS or WhatsApp gateway is connected in this prototype.',
  },
  {
    title: 'PostgreSQL / Supabase Adapter',
    status: 'Configurable',
    desc: 'Includes database adapter and SQL migrations with RLS policies; falls back honestly to in-memory demo mode when unconfigured.',
  },
  {
    title: 'Emergency Assistance Guidance',
    status: 'Informational',
    desc: 'Explicit confirmation dialog before opening dialer for India’s 112/108 services, plus routing to emergency care locations.',
  },
];

export const SYSTEM_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Register or Scan QR',
    desc: 'A patient opens the check-in screen via the entrance QR code or registers with minimal details at Reception.',
  },
  {
    step: '02',
    title: 'Receive Token & Private Link',
    desc: 'The Express API serializes issuance, generates a department token number, and returns a unique private tracking link.',
  },
  {
    step: '03',
    title: 'Track From Any Phone',
    desc: 'Patients follow the live serving number, tokens ahead, grace timer, and rough wait range from seating areas.',
  },
  {
    step: '04',
    title: 'Navigate to the Right Wing',
    desc: 'The indoor SVG map guides visitors across corridors, stairs, lifts, and skyway links to their target room.',
  },
  {
    step: '05',
    title: 'Staff Manage the Queue',
    desc: 'Receptionists, doctors, and admins update statuses, extend grace windows when needed, and monitor department load.',
  },
] as const;

export const TECH_STACK_LAYERS = [
  {
    layer: 'Frontend',
    items: ['React 19', 'TypeScript', 'Vite 8'],
    note: 'Modular SPA with reusable UI views, hooks, and responsive SVG visualizations.',
  },
  {
    layer: 'Styling & Icons',
    items: ['Tailwind CSS v4', 'Lucide React'],
    note: 'Consistent navy, royal blue, and orange design system with accessible contrast.',
  },
  {
    layer: 'Backend Runtime',
    items: ['Node.js', 'Express 5', 'tsx'],
    note: 'Unified TypeScript server serving REST endpoints alongside the Vite frontend.',
  },
  {
    layer: 'Database & Migrations',
    items: ['PostgreSQL (pg)', 'Supabase SQL Migrations'],
    note: 'Optional persistent adapter with RLS policies and clear in-memory demo fallback.',
  },
  {
    layer: 'Validation & Utilities',
    items: ['Zod', 'Recharts', 'qrcode.react'],
    note: 'Runtime payload validation, queue flow charts, and scannable QR token slips.',
  },
  {
    layer: 'Automated Testing',
    items: ['node:test', 'tsx --test'],
    note: 'Unit tests covering queue rules, security primitives, indoor routing, and navigation helpers.',
  },
] as const;

export const ARCHITECTURE_MODULES = [
  {
    path: 'src/',
    role: 'React 19 Client',
    desc: 'Patient self-service flows, indoor SVG floor maps, live waiting display, About & Developer views, and role-based dashboards.',
  },
  {
    path: 'server.ts',
    role: 'Unified Express API',
    desc: 'REST API routes under /api/v1, SPA HTML fallback, social metadata injection, and graceful dev/prod hosting.',
  },
  {
    path: 'server/security.ts',
    role: 'Auth & Hardening',
    desc: 'Salted scrypt hashing, opaque credential hashing, HttpOnly cookie sessions, CSRF checks, CORS allowlist, and rate limiters.',
  },
  {
    path: 'server/queueEngine.ts',
    role: 'Queue State Machine',
    desc: 'AsyncMutex serialization, valid status transitions, grace-period expiry sweeps, and controlled auto-advance logic.',
  },
  {
    path: 'server/navigationEngine.ts',
    role: 'Indoor Routing Engine',
    desc: 'Graph-based multi-floor pathfinding across Block A and Block B with step-free lift preference and bilingual instructions.',
  },
  {
    path: 'server/db.ts & store.ts',
    role: 'Storage Adapter & Demo Seed',
    desc: 'Connects to PostgreSQL when DATABASE_URL is configured; otherwise serves labeled fictional demo records in memory.',
  },
  {
    path: 'supabase/migrations/',
    role: 'Schema & RLS Policies',
    desc: 'Versioned SQL migrations defining tables, constraints, and row-level security rules for persistent deployments.',
  },
  {
    path: 'tests/',
    role: 'Unit Test Suite',
    desc: 'Fast deterministic tests verifying queue progression, security helpers, and indoor route calculations.',
  },
] as const;

export const SECURITY_PRACTICES = [
  {
    title: 'Salted scrypt Password Hashing',
    desc: 'Staff credentials are stored using Node’s salted scrypt hashing with constant-time comparison and a 12-character minimum policy.',
  },
  {
    title: 'Hashed Opaque Tracking Links',
    desc: 'Private patient tracking links use high-entropy random credentials stored only as SHA-256 hashes on the server.',
  },
  {
    title: 'HttpOnly Session Cookies & CSRF',
    desc: 'Staff sessions avoid localStorage tokens, using HttpOnly cookies paired with origin verification for state-changing requests.',
  },
  {
    title: 'Role & Department Scoping',
    desc: 'Backend middleware restricts settings to Admins and confines doctors to actions inside their assigned OPD department.',
  },
  {
    title: 'Minimal Public Lookup',
    desc: 'Public token-number status endpoints intentionally omit names, phone numbers, messages, and internal staff notes.',
  },
  {
    title: 'Rate Limiting & Honest Demo Mode',
    desc: 'Per-route rate limits protect auth and lookup endpoints, and the UI openly discloses when temporary demo storage is active.',
  },
] as const;

export const DEVELOPMENT_JOURNEY = [
  {
    phase: 'Phase 01 · v0.1.0',
    title: 'Initial Prototype MVP',
    desc: 'Built the first end-to-end React, Express, and TypeScript demo featuring digital tokens, QR check-in, role dashboards, emergency dialog, and an initial floor map.',
  },
  {
    phase: 'Phase 02 · v0.2.0',
    title: 'Hardening, Multi-Floor Map & Database Adapter',
    desc: 'Added opaque SHA-256 tracking links, HttpOnly cookie auth, AsyncMutex queue safety, 14 demo OPD departments, PostgreSQL/Supabase migrations, the 3-floor SVG wayfinding blueprint with Hindi/English steps, and unit tests.',
  },
  {
    phase: 'Phase 03 · Current',
    title: 'Visual Polish, Smooth Motion & Documentation',
    desc: 'Refined the landing experience, scroll-linked animations, unified brand logo and favicons, expanded the About page, and launched a dedicated Developer Profile for Divyansh Kumar.',
  },
] as const;

export const ROADMAP_ITEMS = [
  {
    title: 'Production Database Validation',
    desc: 'Connect and verify persistent PostgreSQL/Supabase storage end-to-end in the live deployed environment.',
  },
  {
    title: 'Real Patient Notifications',
    desc: 'Replace simulated in-app messages with an opt-in SMS or WhatsApp gateway for turn reminders.',
  },
  {
    title: 'Verified Hospital Floor Plans',
    desc: 'Collaborate with real clinics to swap sample Block A/B blueprints with surveyed architectural layouts.',
  },
  {
    title: 'Indoor Positioning Exploration',
    desc: 'Evaluate BLE beacons or QR floor checkpoints where hospital infrastructure supports live positioning.',
  },
  {
    title: 'Security, Accessibility & Pilot Review',
    desc: 'Complete formal privacy compliance, infrastructure hardening, and WCAG audits before any real clinical pilot.',
  },
] as const;

export const DEVELOPER_SKILL_GROUPS = [
  {
    group: 'Frontend & Interface',
    skills: ['React 19', 'TypeScript', 'Tailwind CSS v4', 'Vite', 'Responsive UI Design', 'Interactive SVG'],
  },
  {
    group: 'Backend & APIs',
    skills: ['Node.js', 'Express 5', 'REST API Design', 'Zod Validation', 'Session & Cookie Auth', 'PostgreSQL (pg)'],
  },
  {
    group: 'Engineering Practices',
    skills: ['Modular Architecture', 'Git & GitHub', 'Unit Testing (node:test)', 'Security Fundamentals', 'Accessibility Basics'],
  },
  {
    group: 'Core Interests',
    skills: ['Full-Stack Web Systems', 'Civic & Healthcare Tech', 'Interactive Motion & UX', 'Developer Tooling'],
  },
] as const;

export const DEVELOPER_PROJECTS = [
  {
    name: 'API Line Breaker',
    tag: 'Current · Featured Project',
    summary:
      'A full-stack digital OPD queue management and multi-floor indoor navigation prototype built with React 19, TypeScript, Express 5, and PostgreSQL/Supabase migrations for OpenVerse ’26.',
    highlights: [
      'Zero-login token generation with hashed private tracking links',
      'Role-scoped Reception, Doctor, and Admin portals with HttpOnly sessions',
      '3-floor interactive SVG indoor map with step-free lift routing',
    ],
    repoUrl: PROJECT_LINKS.githubRepo,
    liveUrl: PROJECT_LINKS.liveDemo,
  },
  {
    name: 'D Web Studio',
    tag: 'Creator Organization',
    summary:
      'Independent web creation banner under which Divyansh Kumar experiments with modern responsive interfaces, full-stack web prototypes, and clean product engineering.',
    highlights: [
      'Focus on practical, mobile-first web experiences',
      'Emphasis on readable typography, clean layouts, and smooth interaction',
    ],
    repoUrl: PROJECT_LINKS.githubProfile,
    liveUrl: null,
  },
] as const;
