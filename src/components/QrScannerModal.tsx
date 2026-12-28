import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Keyboard,
  Loader2,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import { extractTrackingRefFromQr, type ParsedQrTicket } from '../lib/qrTicket';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (result: ParsedQrTicket) => void;
}

type CamState = 'starting' | 'active' | 'denied' | 'unsupported' | 'error';

export function QrScannerModal({ open, onClose, onDetected }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const handledRef = useRef(false);
  const lastInvalidQrRef = useRef<string | null>(null);
  const onCloseRef = useRef(onClose);
  const onDetectedRef = useRef(onDetected);
  onCloseRef.current = onClose;
  onDetectedRef.current = onDetected;

  const [camState, setCamState] = useState<CamState>('starting');
  const [camMessage, setCamMessage] = useState<string>('');
  const [retryCount, setRetryCount] = useState(0);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    lastInvalidQrRef.current = null;
    setManualError(null);
    setCamMessage('');

    const stopCamera = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCamState('unsupported');
      setCamMessage(
        'Camera scanning is not available in this browser or device. Enter your token number or tracking link manually below.',
      );
      return stopCamera;
    }

    let cancelled = false;
    setCamState('starting');

    const MAX_SCAN_DIM = 640;

    const scanLoop = () => {
      if (cancelled || handledRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0) {
          const scale = Math.min(1, MAX_SCAN_DIM / Math.max(vw, vh));
          const w = Math.max(1, Math.round(vw * scale));
          const h = Math.max(1, Math.round(vh * scale));
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
            if (code?.data) {
              const parsed = extractTrackingRefFromQr(code.data);
              if (parsed) {
                handledRef.current = true;
                stopCamera();
                onDetectedRef.current(parsed);
                onCloseRef.current();
                return;
              }
              if (lastInvalidQrRef.current !== code.data) {
                lastInvalidQrRef.current = code.data;
                setManualError(
                  'That QR code is not a valid API Line Breaker ticket. Please scan the hospital token QR or enter the code below.',
                );
              }
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanLoop);
    };

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setCamState('active');
        rafRef.current = requestAnimationFrame(scanLoop);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCamState('denied');
          setCamMessage(
            'Camera permission was denied. Enable camera access in browser settings or enter your token number below.',
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCamState('unsupported');
          setCamMessage(
            'No camera device was detected. Enter your token number or tracking link manually below.',
          );
        } else {
          setCamState('error');
          setCamMessage(
            'Unable to start the camera right now. Please use manual token entry below.',
          );
        }
      });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelled = true;
        stopCamera();
        onCloseRef.current();
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      } else if (!cancelled && !handledRef.current && streamRef.current && rafRef.current === null) {
        rafRef.current = requestAnimationFrame(scanLoop);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopCamera();
    };
  }, [open, retryCount]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const parsed = extractTrackingRefFromQr(manualInput);
    if (!parsed) {
      setManualError(
        'Enter a valid token number (e.g., A-015), tracking code, or API Line Breaker tracking URL.',
      );
      return;
    }
    onDetected(parsed);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-[#2B3B52] dark:bg-[#111C2E]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-[#24344C]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-blue-600 dark:bg-[#183B68] dark:text-[#60A5FA]">
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="qr-scanner-title"
                className="text-[16px] font-extrabold text-[#0F2B5B] dark:text-[#F3F6FC]"
              >
                Scan Ticket QR Code
              </h2>
              <p className="text-[11.5px] text-slate-500 dark:text-[#9FB0C7]">
                Hold your digital or printed slip inside the frame
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-[#1B2B45] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Camera Viewfinder */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#071D44] dark:border-[#2B3B52]">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover ${camState === 'active' ? 'opacity-100' : 'opacity-0'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {camState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-cyan-300 shadow-[0_0_0_9999px_rgba(7,29,68,0.45)]" />
                <span className="absolute bottom-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-semibold text-white">
                  <Camera className="h-3.5 w-3.5 text-cyan-300" />
                  Scanning…
                </span>
              </div>
            )}

            {camState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sky-100">
                <Loader2 className="h-7 w-7 animate-spin text-cyan-300" />
                <p className="text-xs font-medium">Requesting camera access…</p>
              </div>
            )}

            {(camState === 'denied' || camState === 'unsupported' || camState === 'error') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-5 text-center text-sky-100">
                <CameraOff className="h-8 w-8 text-amber-300" />
                <p className="text-xs leading-relaxed text-sky-100/90">{camMessage}</p>
                {(camState === 'denied' || camState === 'error') && (
                  <button
                    type="button"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-sky-300/40 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Camera
                  </button>
                )}
              </div>
            )}
          </div>

          {manualError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{manualError}</span>
            </div>
          )}

          {/* Manual Fallback */}
          <form onSubmit={handleManualSubmit} className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-[#24344C]">
            <label
              htmlFor="qr-manual-ref"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0F2B5B] dark:text-[#E2EEFF]"
            >
              <Keyboard className="h-3.5 w-3.5 text-blue-600 dark:text-[#60A5FA]" />
              Manual Token or Tracking Code Fallback
            </label>
            <div className="flex gap-2">
              <input
                id="qr-manual-ref"
                type="text"
                value={manualInput}
                onChange={(e) => {
                  setManualInput(e.target.value);
                  setManualError(null);
                }}
                placeholder="A-015 or paste /track/... link"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F2B5B] placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-[#2B3B52] dark:bg-[#0E192A] dark:text-white"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[#0F2B5B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#173d80] dark:bg-[#1677F2] cursor-pointer"
              >
                Open
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#9FB0C7]">
              QR codes store only a secure ticket reference — never your phone number or private details.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
