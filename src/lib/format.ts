import type { TokenStatus } from '../types';

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatCountdown(expiresIso: string | null | undefined, nowMs: number): string | null {
  if (!expiresIso) return null;
  const diffSec = Math.ceil((new Date(expiresIso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return '00:00';
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatWaitMins(mins: number | undefined): string {
  if (mins === undefined || mins === null) return '—';
  if (mins <= 0) return 'Now';
  if (mins < 60) return `~${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

export function statusTextClass(status: TokenStatus): string {
  switch (status) {
    case 'Waiting':
      return 'text-[#1769E0]';
    case 'Called':
      return 'text-[#B45309]';
    case 'In Consultation':
      return 'text-[#123B66]';
    case 'Completed':
      return 'text-[#16A36A]';
    case 'Skipped':
      return 'text-[#7C3AED]';
    case 'Cancelled':
      return 'text-[#DC4545]';
    case 'No Show':
      return 'text-[#64748B]';
    default:
      return 'text-[#172B4D]';
  }
}

export function statusBarClass(status: TokenStatus): string {
  switch (status) {
    case 'Waiting':
      return 'bg-[#1769E0]';
    case 'Called':
      return 'bg-[#F59E0B]';
    case 'In Consultation':
      return 'bg-[#123B66]';
    case 'Completed':
      return 'bg-[#16A36A]';
    case 'Skipped':
      return 'bg-[#7C3AED]';
    case 'Cancelled':
      return 'bg-[#DC4545]';
    case 'No Show':
      return 'bg-[#94A3B8]';
    default:
      return 'bg-[#64748B]';
  }
}

export type AppView =
  | 'home'
  | 'register'
  | 'track'
  | 'find-place'
  | 'emergency'
  | 'about'
  | 'developer'
  | 'display'
  | 'login'
  | 'patient'
  | 'reception'
  | 'doctor'
  | 'admin';
