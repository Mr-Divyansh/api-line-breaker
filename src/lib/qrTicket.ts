/**
 * Safe QR ticket reference helpers for API Line Breaker.
 * Encodes only opaque tracking credentials or non-PII token numbers — never patient personal data.
 */

export type ParsedQrTicket =
  | { kind: 'credential'; value: string }
  | { kind: 'token-number'; value: string };

const OPAQUE_CRED_RE = /^[A-Za-z0-9_-]{16,64}$/;
const TOKEN_NUMBER_RE = /^[A-Za-z]{1,6}-\d{1,5}$/;
const OPD_SEQ_RE = /^OPD-\d{4}-\d{1,5}$/i;

export function buildTrackingUrl(trackingToken: string): string {
  const safe = encodeURIComponent(trackingToken.trim());
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/track/${safe}`;
  }
  return `/track/${safe}`;
}

/**
 * Extracts and validates a tracking reference from a scanned QR payload or pasted URL/code.
 * Strictly blocks javascript:, data:, and unrelated external URLs.
 */
export function extractTrackingRefFromQr(raw: string): ParsedQrTicket | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;

  // Reject dangerous URI schemes immediately
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;

  // Try parsing as a full URL or relative path
  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/track') ||
    trimmed.startsWith('/?track=') ||
    trimmed.startsWith('?track=');

  if (looksLikeUrl) {
    try {
      const base =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : 'https://api-line-breaker.local';
      const parsed = new URL(trimmed, base);

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

      // Require same origin for full http(s) URLs so unrelated QR links are rejected
      if (/^https?:\/\//i.test(trimmed) && typeof window !== 'undefined' && window.location?.origin) {
        if (parsed.origin !== window.location.origin) {
          // Allow our own known live deployment path only if path clearly matches /track/<token>
          const knownHost = parsed.hostname === 'api-line-breaker.vercel.app';
          if (!knownHost) return null;
        }
      }

      const queryTrack = parsed.searchParams.get('track');
      if (queryTrack) {
        const val = queryTrack.trim();
        if (OPAQUE_CRED_RE.test(val)) return { kind: 'credential', value: val };
        if (TOKEN_NUMBER_RE.test(val) || OPD_SEQ_RE.test(val)) {
          return { kind: 'token-number', value: val.toUpperCase() };
        }
        return null;
      }

      const pathMatch = parsed.pathname.match(/^\/track\/([^/]+)\/?$/i);
      if (pathMatch) {
        const val = decodeURIComponent(pathMatch[1]).trim();
        if (OPAQUE_CRED_RE.test(val)) return { kind: 'credential', value: val };
        if (TOKEN_NUMBER_RE.test(val) || OPD_SEQ_RE.test(val)) {
          return { kind: 'token-number', value: val.toUpperCase() };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  // Raw token number (e.g., A-015, B-008, OPD-2026-001)
  if (TOKEN_NUMBER_RE.test(trimmed) || OPD_SEQ_RE.test(trimmed)) {
    return { kind: 'token-number', value: trimmed.toUpperCase() };
  }

  // Raw opaque tracking credential
  if (OPAQUE_CRED_RE.test(trimmed)) {
    return { kind: 'credential', value: trimmed };
  }

  return null;
}

export interface TicketDownloadData {
  tokenNumber: string;
  departmentName: string;
  floorRoom: string;
  doctorName?: string | null;
  status?: string;
  issuedLabel?: string;
  queueHint?: string;
  qrContainerEl: HTMLElement | null;
}

/**
 * Exports a crisp, high-DPI PNG digital hospital ticket directly from the rendered QR SVG.
 * Runs 100% client-side with zero external requests and zero personal patient info.
 */
export async function downloadTicketPng(data: TicketDownloadData): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const svgEl = data.qrContainerEl?.querySelector('svg');
  if (!svgEl) return false;

  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // White card backdrop
  ctx.fillStyle = '#F4F7FC';
  ctx.fillRect(0, 0, width, height);

  // Outer card
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.fillRect(36, 36, width - 72, height - 72);
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Brand top header band
  const grad = ctx.createLinearGradient(36, 36, width - 36, 170);
  grad.addColorStop(0, '#071D44');
  grad.addColorStop(1, '#0B4DA2');
  ctx.fillStyle = grad;
  ctx.fillRect(36, 36, width - 72, 134);

  ctx.fillStyle = '#7DD3FC';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIGITAL HOSPITAL QUEUE TICKET', width / 2, 82);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('API Line Breaker', width / 2, 128);

  // Token number
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('YOUR TOKEN NUMBER', width / 2, 224);

  ctx.fillStyle = '#0B1D3D';
  ctx.font = 'bold 88px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(data.tokenNumber, width / 2, 314);

  if (data.status) {
    ctx.fillStyle = '#0B4DA2';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Status: ${data.status}`, width / 2, 354);
  }

  // Render QR SVG into canvas
  const serialized = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('QR image decode failed'));
      el.src = blobUrl;
    });

    const qrBox = 300;
    const qrX = (width - qrBox) / 2;
    const qrY = 388;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.fillRect(qrX - 18, qrY - 18, qrBox + 36, qrBox + 36);
    ctx.strokeRect(qrX - 18, qrY - 18, qrBox + 36, qrBox + 36);
    ctx.drawImage(img, qrX, qrY, qrBox, qrBox);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }

  // Details block
  ctx.fillStyle = '#0F2B5B';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.departmentName, width / 2, 756);

  ctx.fillStyle = '#475569';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.floorRoom, width / 2, 792);

  if (data.doctorName) {
    ctx.fillStyle = '#334155';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(data.doctorName, width / 2, 826);
  }

  if (data.issuedLabel || data.queueHint) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 17px system-ui, -apple-system, sans-serif';
    const metaLine = [data.issuedLabel, data.queueHint].filter(Boolean).join('  ·  ');
    ctx.fillText(metaLine, width / 2, 864);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan QR to track live queue status. No personal info stored in QR.', width / 2, 912);

  const link = document.createElement('a');
  const safeName = data.tokenNumber.replace(/[^A-Za-z0-9_-]/g, '');
  link.download = `API-Line-Breaker-Ticket-${safeName || 'OPD'}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
