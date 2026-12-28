import type { AppView } from './format';

export interface RouteMeta {
  title: string;
  description: string;
  path: string;
}

const VIEW_PATHS: Record<AppView, string> = {
  home: '/',
  register: '/register',
  track: '/track',
  'find-place': '/find-place',
  emergency: '/emergency',
  about: '/about',
  developer: '/developer',
  display: '/display',
  login: '/login',
  patient: '/patient',
  reception: '/reception',
  doctor: '/doctor',
  admin: '/admin',
};

const ROUTE_META: Record<AppView, RouteMeta> = {
  home: {
    title: 'API Line Breaker — Smart Hospital Queue Management',
    description:
      "Break the Queue. Not the Patient's Time. Get digital OPD tokens, track your hospital queue live, and navigate departments easily.",
    path: '/',
  },
  register: {
    title: 'Get a Digital Token — API Line Breaker',
    description:
      'Register without creating an account and receive an OPD queue token with a private live tracking link.',
    path: '/register',
  },
  track: {
    title: 'Track Your Token — API Line Breaker',
    description:
      'Check your live queue position, currently serving number, and estimated waiting window.',
    path: '/track',
  },
  'find-place': {
    title: 'Indoor Hospital Map — API Line Breaker',
    description:
      'Navigate Block A and Block B across three floors with step-free lift routes and guided directions.',
    path: '/find-place',
  },
  emergency: {
    title: 'Emergency Assistance — API Line Breaker',
    description:
      'Quick access to verified emergency guidance (112 / 108) and direct routing to emergency care.',
    path: '/emergency',
  },
  about: {
    title: 'About API Line Breaker — OpenVerse ’26 Project',
    description:
      "Learn about API Line Breaker's mission, architecture, technology stack, privacy safeguards, and roadmap by Team API Devs for OpenVerse '26.",
    path: '/about',
  },
  developer: {
    title: 'Divyansh Kumar (DG2BOSS) — Developer of API Line Breaker',
    description:
      'Developer profile of Divyansh Kumar (DG2BOSS), BCA student at Sri Sai University, Palampur and creator of API Line Breaker at D Web Studio.',
    path: '/developer',
  },
  display: {
    title: 'Live Waiting Display — API Line Breaker',
    description: 'Hospital waiting-room display showing active and upcoming OPD tokens.',
    path: '/display',
  },
  login: {
    title: 'Sign In — API Line Breaker',
    description: 'Sign in portal for patients, reception, doctors, and administrators.',
    path: '/login',
  },
  patient: {
    title: 'Patient Portal — API Line Breaker',
    description: 'View your live OPD tokens, appointments, notifications, and message your assigned doctor.',
    path: '/patient',
  },
  reception: {
    title: 'Reception Workspace — API Line Breaker',
    description: 'Walk-in patient registration and private token slip management.',
    path: '/reception',
  },
  doctor: {
    title: 'Doctor Queue Workspace — API Line Breaker',
    description: 'Manage assigned department consultations and call the next patient token.',
    path: '/doctor',
  },
  admin: {
    title: 'Admin Console — API Line Breaker',
    description: 'Queue settings, department oversight, and system storage status.',
    path: '/admin',
  },
};

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').trim().toLowerCase().replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

/**
 * Resolves a browser pathname (+ optional query string) into the corresponding AppView.
 * Preserves legacy query params (?track=, ?action=) and supports /profile as an alias for /developer.
 */
export function resolveViewFromLocation(pathname: string, search = ''): {
  view: AppView;
  trackingToken: string | null;
  deptId: string | null;
} {
  const params = new URLSearchParams(search);
  const trackQ = params.get('track');
  const actionQ = params.get('action');
  const deptQ = params.get('dept');

  if (trackQ) {
    return { view: 'track', trackingToken: trackQ, deptId: null };
  }
  if (actionQ === 'register') {
    return { view: 'register', trackingToken: null, deptId: deptQ };
  }
  if (actionQ === 'find-place') {
    return { view: 'find-place', trackingToken: null, deptId: null };
  }
  if (actionQ === 'emergency') {
    return { view: 'emergency', trackingToken: null, deptId: null };
  }
  if (actionQ === 'about') {
    return { view: 'about', trackingToken: null, deptId: null };
  }
  if (actionQ === 'developer' || actionQ === 'profile') {
    return { view: 'developer', trackingToken: null, deptId: null };
  }

  const normalized = normalizePathname(pathname);
  const trackSegmentMatch = pathname.trim().match(/^\/track\/([^/?#]+)\/?$/i);
  if (trackSegmentMatch) {
    let decoded = '';
    try {
      decoded = decodeURIComponent(trackSegmentMatch[1]).trim();
    } catch {
      decoded = trackSegmentMatch[1].trim();
    }
    return { view: 'track', trackingToken: decoded || null, deptId: null };
  }

  switch (normalized) {
    case '/about':
      return { view: 'about', trackingToken: null, deptId: null };
    case '/developer':
    case '/profile':
      return { view: 'developer', trackingToken: null, deptId: null };
    case '/register':
      return { view: 'register', trackingToken: null, deptId: deptQ };
    case '/track':
      return { view: 'track', trackingToken: null, deptId: null };
    case '/find-place':
      return { view: 'find-place', trackingToken: null, deptId: null };
    case '/emergency':
      return { view: 'emergency', trackingToken: null, deptId: null };
    case '/login':
      return { view: 'login', trackingToken: null, deptId: null };
    case '/patient':
      return { view: 'patient', trackingToken: null, deptId: null };
    case '/reception':
      return { view: 'reception', trackingToken: null, deptId: null };
    case '/doctor':
      return { view: 'doctor', trackingToken: null, deptId: null };
    case '/admin':
      return { view: 'admin', trackingToken: null, deptId: null };
    case '/display':
      return { view: 'display', trackingToken: null, deptId: null };
    default:
      return { view: 'home', trackingToken: null, deptId: null };
  }
}

export function getTrackingPath(trackingToken: string): string {
  return `/track/${encodeURIComponent(trackingToken.trim())}`;
}

export function getPathForView(view: AppView): string {
  return VIEW_PATHS[view] ?? '/';
}

export function getMetaForView(view: AppView): RouteMeta {
  return ROUTE_META[view] ?? ROUTE_META.home;
}
