import type { QueueToken, TokenStatus } from '../../types';

export interface TokenStatusMeta {
  key: 'waiting' | 'serving' | 'completed' | 'cancelled' | 'attention';
  shortLabel: string;
  headline: string;
  message: string;
  badgeClass: string;
  dotClass: string;
  cardAccentClass: string;
  bannerClass: string;
  textClass: string;
}

export function getTokenStatusMeta(
  status: TokenStatus,
  roomText?: string | null,
): TokenStatusMeta {
  const roomHint = roomText ? ` to ${roomText}` : ' to your assigned room';

  switch (status) {
    case 'Waiting':
      return {
        key: 'waiting',
        shortLabel: 'WAITING',
        headline: 'Waiting in Queue',
        message: 'Your token is active in the department queue. Please watch this screen for updates.',
        badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
        dotClass: 'bg-blue-600',
        cardAccentClass: 'from-blue-600 via-sky-500 to-cyan-400',
        bannerClass: 'bg-sky-50 border-sky-200 text-sky-900',
        textClass: 'text-blue-700',
      };
    case 'Called':
      return {
        key: 'serving',
        shortLabel: 'NOW SERVING',
        headline: 'Your Token Is Being Called',
        message: `Please proceed${roomHint} right away so the staff can attend to you.`,
        badgeClass: 'bg-cyan-50 text-cyan-800 border border-cyan-300',
        dotClass: 'bg-cyan-500',
        cardAccentClass: 'from-cyan-500 via-teal-500 to-emerald-500',
        bannerClass: 'bg-amber-50 border-amber-300 text-amber-950',
        textClass: 'text-cyan-700',
      };
    case 'In Consultation':
      return {
        key: 'serving',
        shortLabel: 'NOW SERVING',
        headline: 'Consultation in Progress',
        message: `Your token is currently being served${roomHint}.`,
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        dotClass: 'bg-emerald-500',
        cardAccentClass: 'from-emerald-500 via-teal-500 to-cyan-500',
        bannerClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
        textClass: 'text-emerald-700',
      };
    case 'Completed':
      return {
        key: 'completed',
        shortLabel: 'COMPLETED',
        headline: 'This token has already been completed.',
        message: 'Your consultation or service has been marked as completed.',
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        dotClass: 'bg-emerald-600',
        cardAccentClass: 'from-emerald-600 via-green-500 to-teal-400',
        bannerClass: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        textClass: 'text-emerald-700',
      };
    case 'Cancelled':
      return {
        key: 'cancelled',
        shortLabel: 'CANCELLED',
        headline: 'This token is no longer active.',
        message: 'This token has been cancelled and does not hold an active queue position.',
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
        dotClass: 'bg-rose-500',
        cardAccentClass: 'from-rose-500 via-red-400 to-slate-400',
        bannerClass: 'bg-rose-50 border-rose-200 text-rose-900',
        textClass: 'text-rose-700',
      };
    case 'Skipped':
      return {
        key: 'attention',
        shortLabel: 'SKIPPED',
        headline: 'Token Currently Skipped',
        message: 'Please check with Reception or department staff to rejoin the active queue.',
        badgeClass: 'bg-violet-50 text-violet-700 border border-violet-200',
        dotClass: 'bg-violet-500',
        cardAccentClass: 'from-violet-500 via-indigo-500 to-blue-400',
        bannerClass: 'bg-violet-50 border-violet-200 text-violet-900',
        textClass: 'text-violet-700',
      };
    case 'No Show':
    default:
      return {
        key: 'cancelled',
        shortLabel: 'NO SHOW',
        headline: 'This token is no longer active.',
        message: 'The arrival window passed before check-in. Please visit Reception to re-queue.',
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300',
        dotClass: 'bg-slate-500',
        cardAccentClass: 'from-slate-500 via-slate-400 to-slate-300',
        bannerClass: 'bg-slate-100 border-slate-300 text-slate-800',
        textClass: 'text-slate-700',
      };
  }
}

export function isTerminalStatus(status: TokenStatus): boolean {
  return status === 'Completed' || status === 'Cancelled' || status === 'No Show';
}

export function formatWaitRange(token: QueueToken): {
  headline: string;
  detail: string;
  available: boolean;
} {
  if (token.queue_status === 'Completed') {
    return { headline: 'Completed', detail: 'Visit finished', available: true };
  }
  if (token.queue_status === 'Cancelled' || token.queue_status === 'No Show') {
    return { headline: 'Not Active', detail: 'No wait estimate for inactive tokens', available: false };
  }
  if (token.queue_status === 'In Consultation') {
    return { headline: 'In Room', detail: 'Currently being served', available: true };
  }
  if (token.queue_status === 'Called') {
    return { headline: 'Proceed Now', detail: 'Your token has been called', available: true };
  }
  if (token.queue_status === 'Skipped') {
    return { headline: 'Paused', detail: 'Speak with Reception to resume', available: false };
  }

  const est = token.estimated_wait_mins;
  if (typeof est !== 'number' || Number.isNaN(est)) {
    return {
      headline: 'Unavailable',
      detail: 'Waiting time currently unavailable.',
      available: false,
    };
  }
  if (est <= 2) {
    return {
      headline: 'Up shortly',
      detail: 'Approximately 1–5 minutes',
      available: true,
    };
  }
  const spread = Math.max(4, Math.round(est * 0.2));
  const low = Math.max(2, Math.round((est - spread / 2) / 1));
  const high = Math.max(low + 4, Math.round(est + spread / 2));
  return {
    headline: `~${low}–${high} min`,
    detail: `Approximately ${low}–${high} minutes`,
    available: true,
  };
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeWithSeconds(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Maps department codes from the live queue backend directly to the matching room
 * code inside our interactive Find Place floor map.
 */
const DEPT_CODE_TO_MAP_CODE: Record<string, string> = {
  A: 'GM-01',
  GM: 'GM-01',
  B: 'OR-01',
  OR: 'OR-01',
  CD: 'CD-01',
  C: 'RAD-01',
  RAD: 'RAD-01',
  PD: 'PD-01',
  LB: 'LAB-01',
  LAB: 'LAB-01',
  EYE: 'OPH-01',
  OPH: 'OPH-01',
  ENT: 'ENT-D1',
  DER: 'DER-01',
  DERM: 'DER-01',
  DENT: 'DEN-01',
  DEN: 'DEN-01',
  GYN: 'GYN-01',
  NEU: 'NEU-01',
  NEURO: 'NEU-01',
  SUR: 'SUR-01',
  ER: 'EMG-01',
  EMG: 'EMG-01',
};

export function getFindPlaceCodeForToken(token: QueueToken): string {
  const deptUpper = (token.department_code || '').trim().toUpperCase();
  if (DEPT_CODE_TO_MAP_CODE[deptUpper]) return DEPT_CODE_TO_MAP_CODE[deptUpper];

  const nameLower = (token.department_name || '').toLowerCase();
  if (nameLower.includes('cardio')) return 'CD-01';
  if (nameLower.includes('ortho')) return 'OR-01';
  if (nameLower.includes('pediat')) return 'PD-01';
  if (nameLower.includes('neuro')) return 'NEU-01';
  if (nameLower.includes('radio') || nameLower.includes('imaging')) return 'RAD-01';
  if (nameLower.includes('lab') || nameLower.includes('patho')) return 'LAB-01';
  if (nameLower.includes('eye') || nameLower.includes('ophthalm')) return 'OPH-01';
  if (nameLower.includes('ent')) return 'ENT-D1';
  if (nameLower.includes('derma')) return 'DER-01';
  if (nameLower.includes('dent')) return 'DEN-01';
  if (nameLower.includes('gynec')) return 'GYN-01';
  if (nameLower.includes('surg')) return 'SUR-01';
  if (nameLower.includes('emerg')) return 'EMG-01';
  if (nameLower.includes('general')) return 'GM-01';

  return token.location_code || 'REC-01';
}
