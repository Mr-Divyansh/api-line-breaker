import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowRight,
  Building2,
  Compass,
  Crosshair,
  Footprints,
  LocateFixed,
  Maximize2,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  HospitalFloor,
  HospitalLocation,
  NavigationRouteResult,
} from '../../types';
import {
  buildPolylineMetrics,
  buildRoundedPolylinePath,
  getCategoryStyle,
  getFloorArchitecture,
  getFloorRouteSegments,
  getFloorTransitionForFloor,
  samplePolylineAt,
  type MapPoint,
} from './hospitalMapUtils';

interface HospitalFloorCanvasProps {
  floors: HospitalFloor[];
  activeFloor: number;
  onFloorChange: (floor: number) => void;
  locations: HospitalLocation[];
  edges: {
    from_code: string;
    to_code: string;
    weight: number;
    is_vertical?: boolean;
    corridor_label?: string;
  }[];
  fromCode: string;
  toCode: string;
  route: NavigationRouteResult | null;
  routeVersion: number;
  activeStepCode?: string | null;
  accessibleOnly: boolean;
  onSelectDestination: (code: string) => void;
  onSelectStart: (code: string) => void;
  selectedPopupCode: string | null;
  onSelectPopup: (code: string | null) => void;
  onReplayReady?: (replayFn: () => void) => void;
}

const VIEW_W = 960;
const VIEW_H = 560;

/** Crisp small SVG vector icon inside neutral/active department markers */
function MarkerGlyph({
  category,
  color,
  size = 10,
}: {
  category: HospitalLocation['category'];
  color: string;
  size?: number;
}) {
  const half = size / 2;
  switch (category) {
    case 'Emergency':
      return (
        <g stroke={color} strokeWidth="2.1" strokeLinecap="round">
          <line x1="0" y1={-half + 1} x2="0" y2={half - 1} />
          <line x1={-half + 1} y1="0" x2={half - 1} y2="0" />
        </g>
      );
    case 'Transit':
      return (
        <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x={-half + 1} y={-half + 1} width={size - 2} height={size - 2} rx="1.5" />
          <path d={`M -2 -1 L 0 -3 L 2 -1 M -2 1 L 0 3 L 2 1`} strokeWidth="1.2" />
        </g>
      );
    case 'Diagnostics':
      return (
        <path
          d={`M ${-half} 0 L -2.2 0 L -1 -3.2 L 1.2 3.2 L 2.4 0 L ${half} 0`}
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'Entrance':
      return (
        <path
          d={`M -3 0 L 2.8 0 M 0.4 -2.8 L 3.2 0 L 0.4 2.8`}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    default:
      return <circle cx="0" cy="0" r="2.8" fill={color} />;
  }
}

export function HospitalFloorCanvas({
  floors,
  activeFloor,
  onFloorChange,
  locations,
  edges,
  fromCode,
  toCode,
  route,
  routeVersion,
  activeStepCode,
  accessibleOnly,
  onSelectDestination,
  onSelectStart,
  selectedPopupCode,
  onSelectPopup,
  onReplayReady,
}: HospitalFloorCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  // Progressive route-drawing & moving arrow animation state (0 -> 1)
  const [animProgress, setAnimProgress] = useState(1);
  const [isPlaying, setIsPlaying] = useState(true);
  const [replayNonce, setReplayNonce] = useState(0);
  const rafRef = useRef<number | null>(null);

  const prefersReduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    [],
  );

  // Floor-specific geometry
  const floorLocations = useMemo(
    () => locations.filter((l) => l.floor_number === activeFloor),
    [locations, activeFloor],
  );
  const locByCode = useMemo(() => {
    const map = new Map<string, HospitalLocation>();
    for (const l of floorLocations) map.set(l.code, l);
    return map;
  }, [floorLocations]);

  const floorEdges = useMemo(
    () =>
      edges.filter((e) => !e.is_vertical && locByCode.has(e.from_code) && locByCode.has(e.to_code)),
    [edges, locByCode],
  );

  const arch = useMemo(() => getFloorArchitecture(activeFloor), [activeFloor]);
  const floorSegments = useMemo(
    () => getFloorRouteSegments(route, activeFloor),
    [route, activeFloor],
  );
  const floorTransition = useMemo(
    () => getFloorTransitionForFloor(route, activeFloor),
    [route, activeFloor],
  );
  const traversedFloors = route?.floors_traversed ?? [];

  // Combine floor route segment metrics for seamless arrow travel along actual corridor path
  const primarySegment: MapPoint[] = useMemo(() => {
    if (floorSegments.length === 0) return [];
    // Choose longest contiguous segment on this floor (or first)
    return [...floorSegments].sort((a, b) => b.length - a.length)[0];
  }, [floorSegments]);

  const routeMetrics = useMemo(
    () => buildPolylineMetrics(primarySegment),
    [primarySegment],
  );

  const primaryPathD = useMemo(
    () => buildRoundedPolylinePath(primarySegment, 18),
    [primarySegment],
  );

  const allSegmentPaths = useMemo(
    () =>
      floorSegments.map((seg) => ({
        pts: seg,
        d: buildRoundedPolylinePath(seg, 18),
        metrics: buildPolylineMetrics(seg),
      })),
    [floorSegments],
  );

  // Trigger clean replay when route changes, floor changes, or user hits Replay
  useEffect(() => {
    if (onReplayReady) {
      onReplayReady(() => {
        setIsPlaying(true);
        setAnimProgress(0);
        setReplayNonce((n) => n + 1);
      });
    }
  }, [onReplayReady]);

  // Smooth rAF route-drawing + directional arrow animation along actual arc length
  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (!route || routeMetrics.totalLength <= 1) {
      setAnimProgress(1);
      return;
    }

    if (prefersReduced) {
      setAnimProgress(1);
      return;
    }

    if (!isPlaying) return;

    // Gentle pacing scaled by real corridor length (~4.0s to 6.5s per floor segment)
    const durationMs = Math.max(3600, Math.min(6800, routeMetrics.totalLength * 7.8));
    let startTs: number | null = null;
    const pauseHoldMs = 1300;
    const startOffset = animProgress >= 0.995 ? 0 : animProgress;

    const tick = (ts: number) => {
      if (startTs === null) startTs = ts;
      const elapsed = ts - startTs;
      const raw = startOffset + elapsed / durationMs;

      if (raw <= 1) {
        // Gentle ease-in-out feel along the corridor
        setAnimProgress(Math.min(1, raw));
        rafRef.current = requestAnimationFrame(tick);
      } else if (elapsed - (1 - startOffset) * durationMs < pauseHoldMs) {
        // Briefly rest at destination / lift badge so patient sees the completed path clearly
        setAnimProgress(1);
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // Loop smoothly from the start
        startTs = ts;
        setAnimProgress(0);
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // Restart animation cleanly whenever route, floor, replay trigger, or play state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeVersion, activeFloor, replayNonce, isPlaying, routeMetrics.totalLength, prefersReduced]);

  // Reset animation progress when changing route or floor
  useEffect(() => {
    if (prefersReduced) {
      setAnimProgress(1);
      return;
    }
    setAnimProgress(0);
    setIsPlaying(true);
  }, [routeVersion, activeFloor, prefersReduced]);

  // Gentle auto-pan to keep active route segment / voice step centered when zoomed in
  const focusOnCoords = (cx: number, cy: number, targetZoom?: number) => {
    const z = targetZoom ?? zoom;
    if (targetZoom !== undefined) setZoom(z);
    if (z <= 1.02) {
      setPan({ x: 0, y: 0 });
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const scaleX = rect.width / VIEW_W;
    const scaleY = rect.height / VIEW_H;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (VIEW_W / 2 - cx) * scale * z;
    const offsetY = (VIEW_H / 2 - cy) * scale * z;
    setPan({
      x: Math.max(-280, Math.min(280, offsetX)),
      y: Math.max(-190, Math.min(190, offsetY)),
    });
  };

  useEffect(() => {
    if (!activeStepCode || zoom <= 1.02) return;
    const loc = locByCode.get(activeStepCode);
    if (loc) focusOnCoords(loc.x, loc.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStepCode]);

  const handleCenterOnRoute = () => {
    if (primarySegment.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const xs = primarySegment.map((p) => p.x);
    const ys = primarySegment.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const spanX = Math.max(180, Math.max(...xs) - Math.min(...xs) + 180);
    const spanY = Math.max(140, Math.max(...ys) - Math.min(...ys) + 160);
    const idealZoom = Math.min(1.65, Math.max(1, Math.min(VIEW_W / spanX, VIEW_H / spanY) * 0.92));
    focusOnCoords(cx, cy, Number(idealZoom.toFixed(2)));
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Drag-to-pan handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-map-ui="true"]') || target.closest('g[data-node="true"]')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: Math.max(-300, Math.min(300, dragStartRef.current.panX + dx)),
      y: Math.max(-210, Math.min(210, dragStartRef.current.panY + dy)),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  // Compute exact moving arrow sample on the primary segment of the active floor
  const arrowSample = useMemo(() => {
    if (routeMetrics.totalLength <= 1) return null;
    // Smooth eased travel (subtle acceleration/deceleration at ends)
    const eased =
      animProgress < 0.5
        ? 2 * animProgress * animProgress
        : 1 - Math.pow(-2 * animProgress + 2, 2) / 2;
    return samplePolylineAt(routeMetrics, eased);
  }, [routeMetrics, animProgress]);

  const routeNodeCodes = useMemo(
    () => new Set((route?.node_path ?? []).map((n) => n.code)),
    [route],
  );

  // Popup location & smart corner anchor so it doesn't sit directly on top of the clicked marker
  const popupLoc = useMemo(
    () => (selectedPopupCode ? locations.find((l) => l.code === selectedPopupCode) ?? null : null),
    [selectedPopupCode, locations],
  );
  const popupSideClass = useMemo(() => {
    if (!popupLoc) return 'right-4 bottom-16';
    // Place popup opposite the selected marker side
    if (popupLoc.x > VIEW_W * 0.55) {
      return 'left-4 bottom-16';
    }
    return 'right-4 bottom-16';
  }, [popupLoc]);

  // Exact dash-offset progress (normalized pathLength="1000") for buttery GPU stroke reveal
  const normalizedEased = useMemo(() => {
    return animProgress < 0.5
      ? 2 * animProgress * animProgress
      : 1 - Math.pow(-2 * animProgress + 2, 2) / 2;
  }, [animProgress]);

  return (
    <div className="relative bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_14px_38px_rgba(11,20,40,0.08)]">
      {/* Top Floating Bar: Floor Selector + Accessible Indicator + Replay */}
      <div className="relative z-20 px-3.5 sm:px-5 py-3 bg-white/96 backdrop-blur-md border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Hospital floor selector"
            className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl border border-slate-200/80"
          >
            {floors.map((fl) => {
              const hasRoute = traversedFloors.includes(fl.floor_number);
              const active = activeFloor === fl.floor_number;
              return (
                <button
                  key={fl.floor_number}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onFloorChange(fl.floor_number);
                    onSelectPopup(null);
                  }}
                  className={`relative px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0B1428] text-white shadow-[0_4px_12px_rgba(11,20,40,0.22)]'
                      : 'text-[#475569] hover:text-[#0B1428] hover:bg-white/70'
                  }`}
                >
                  {fl.label}
                  {hasRoute && (
                    <span
                      aria-label="Route passes through this floor"
                      className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                        active ? 'bg-[#22D3EE]' : 'bg-[#FF8A1F]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {accessibleOnly && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF4FF] text-[#1677F2] text-[11px] font-bold">
              <Accessibility className="w-3.5 h-3.5" strokeWidth={2.2} />
              Lift-only
            </span>
          )}
        </div>

        {/* Route Animation Playback + Floor Journey Jump */}
        <div className="flex flex-wrap items-center gap-2">
          {traversedFloors.length > 1 && (
            <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F7FC] border border-slate-200 text-[11px] font-semibold text-[#102B56]">
              <Building2 className="w-3.5 h-3.5 text-[#1677F2]" />
              {traversedFloors.map((fn, idx) => (
                <span key={fn} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onFloorChange(fn)}
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                      activeFloor === fn
                        ? 'bg-[#1677F2] text-white'
                        : 'text-[#102B56] hover:bg-white'
                    }`}
                  >
                    {fn === 0 ? 'G' : `${fn}F`}
                  </button>
                  {idx < traversedFloors.length - 1 && (
                    <ArrowRight className="w-2.5 h-2.5 text-[#94A3B8]" />
                  )}
                </span>
              ))}
            </div>
          )}

          {route && routeMetrics.totalLength > 1 && !prefersReduced && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (animProgress >= 0.99 && !isPlaying) setAnimProgress(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Pause route animation' : 'Play route animation'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#102B56] bg-white border border-slate-200 rounded-lg hover:bg-[#F4F7FC] cursor-pointer transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 text-[#1677F2]" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#1677F2]" />
                )}
                <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnimProgress(0);
                  setIsPlaying(true);
                  setReplayNonce((n) => n + 1);
                }}
                title="Replay animated route"
                aria-label="Replay route animation"
                className="p-1.5 text-[#102B56] bg-white border border-slate-200 rounded-lg hover:bg-[#F4F7FC] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Floor Subtitle Bar */}
      <div className="px-4 sm:px-5 py-2 bg-[#F8FAFC] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#64748B]">
        <span className="truncate">
          {floors.find((f) => f.floor_number === activeFloor)?.wing_summary}
        </span>
        <span className="hidden md:inline-flex items-center gap-1 text-[#475569] font-medium shrink-0">
          <Compass className="w-3.5 h-3.5 text-[#1677F2]" />
          Tap any marker for details · Drag to pan
        </span>
      </div>

      {/* Interactive Architectural Map Stage */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative w-full h-[430px] sm:h-[520px] lg:h-[580px] bg-[#EEF2F7] overflow-hidden select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Subtle radial architectural ambient sheen */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.6) 0%, rgba(226,232,240,0.45) 100%)',
          }}
        />

        {/* Panned & Zoomed SVG Floor Plan */}
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isDragging
              ? 'none'
              : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative z-[1] w-full h-full flex items-center justify-center p-2 sm:p-4"
        >
          <svg
            key={`floor-svg-${activeFloor}`}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="alb-floor-enter w-full h-full max-w-[960px]"
            role="img"
            aria-label={`Interactive indoor floor map for ${
              floors.find((f) => f.floor_number === activeFloor)?.label ?? 'hospital floor'
            }`}
          >
            <defs>
              {/* Soft subtle architectural grid */}
              <pattern
                id="alb-arch-grid"
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 28 0 L 0 0 0 28"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="0.65"
                  strokeOpacity="0.6"
                />
              </pattern>

              {/* Soft elevation shadows for Google-Maps-like crisp depth */}
              <filter id="alb-shell-shadow" x="-4%" y="-4%" width="108%" height="112%">
                <feDropShadow
                  dx="0"
                  dy="8"
                  stdDeviation="12"
                  floodColor="#0B1428"
                  floodOpacity="0.1"
                />
              </filter>

              <filter id="alb-room-shadow" x="-8%" y="-8%" width="116%" height="122%">
                <feDropShadow
                  dx="0"
                  dy="2.5"
                  stdDeviation="3"
                  floodColor="#0B1428"
                  floodOpacity="0.065"
                />
              </filter>

              <filter id="alb-route-glow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="3.5"
                  floodColor="#1677F2"
                  floodOpacity="0.42"
                />
              </filter>

              <linearGradient id="alb-route-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1677F2" />
                <stop offset="55%" stopColor="#1677F2" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>

              <linearGradient id="alb-courtyard-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#E6F4F1" />
                <stop offset="100%" stopColor="#DCF0EA" />
              </linearGradient>
            </defs>

            {/* Outer Hospital Building Shell */}
            <rect
              x="22"
              y="22"
              width="916"
              height="516"
              rx="22"
              fill="#FFFFFF"
              stroke="#B8C7D9"
              strokeWidth="2.5"
              filter="url(#alb-shell-shadow)"
            />
            <rect
              x="28"
              y="28"
              width="904"
              height="504"
              rx="18"
              fill="url(#alb-arch-grid)"
            />

            {/* Architectural Wing Zones & Department Room Blocks */}
            {arch.rooms.map((rm, idx) => {
              const isZone = rm.kind === 'zone' || (rm.kind === 'emergency' && !rm.code) || rm.kind === 'entrance';
              const isClickable = Boolean(rm.code && locByCode.has(rm.code));
              const isSelected = rm.code === selectedPopupCode;
              const isDestRoom = rm.code === toCode;
              const isStartRoom = rm.code === fromCode;

              return (
                <g
                  key={rm.code ?? `zone-${idx}`}
                  data-node={isClickable ? 'true' : undefined}
                  onClick={
                    isClickable && rm.code
                      ? () => onSelectPopup(rm.code === selectedPopupCode ? null : rm.code!)
                      : undefined
                  }
                  className={isClickable ? 'cursor-pointer' : undefined}
                >
                  <rect
                    x={rm.x}
                    y={rm.y}
                    width={rm.w}
                    height={rm.h}
                    rx={rm.rx ?? 10}
                    fill={
                      isDestRoom
                        ? rm.kind === 'emergency'
                          ? '#FEF2F2'
                          : '#FFF8F1'
                        : isStartRoom
                          ? '#F0FCFE'
                          : rm.fill
                    }
                    stroke={
                      isDestRoom
                        ? rm.kind === 'emergency'
                          ? '#F52235'
                          : '#FF8A1F'
                        : isStartRoom
                          ? '#0891B2'
                          : isSelected
                            ? '#1677F2'
                            : rm.stroke
                    }
                    strokeWidth={isDestRoom || isStartRoom || isSelected ? 2 : isZone ? 1.15 : 1.3}
                    strokeDasharray={isZone ? '5 4' : undefined}
                    filter={isZone ? undefined : 'url(#alb-room-shadow)'}
                    style={{ transition: 'stroke 200ms ease, fill 200ms ease' }}
                  />
                  {/* Thin architectural top accent strip on rooms */}
                  {!isZone && rm.accentBar && (
                    <rect
                      x={rm.x + 10}
                      y={rm.y + 0.5}
                      width={Math.max(24, rm.w - 20)}
                      height="3.2"
                      rx="1.6"
                      fill={
                        isDestRoom
                          ? rm.kind === 'emergency'
                            ? '#F52235'
                            : '#FF8A1F'
                          : isStartRoom
                            ? '#0891B2'
                            : rm.accentBar
                      }
                      opacity={isDestRoom || isStartRoom ? 0.95 : 0.72}
                    />
                  )}
                </g>
              );
            })}

            {/* Optional Skylight / Courtyard Features (Floors 1 & 2) */}
            {arch.courtyards.map((cy) => (
              <g key={cy.label} opacity="0.9">
                <rect
                  x={cy.x}
                  y={cy.y}
                  width={cy.w}
                  height={cy.h}
                  rx="14"
                  fill="url(#alb-courtyard-grad)"
                  stroke="#B6DDD2"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <circle cx={cy.x + 36} cy={cy.y + 60} r="14" fill="#B6DEC9" opacity="0.6" />
                <circle cx={cy.x + 160} cy={cy.y + 60} r="12" fill="#B6DEC9" opacity="0.55" />
                <text
                  x={cy.x + cy.w / 2}
                  y={cy.y + cy.h / 2 + 4}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  fill="#0F766E"
                  opacity="0.72"
                >
                  {cy.label}
                </text>
              </g>
            ))}

            {/* Wing Zone Labels */}
            {arch.wingLabels.map((wl) => (
              <text
                key={wl.text}
                x={wl.x}
                y={wl.y}
                textAnchor={wl.align ?? 'start'}
                fontSize="9.5"
                fontWeight="800"
                letterSpacing="0.08em"
                fill={wl.color}
                opacity="0.82"
              >
                {wl.text}
              </text>
            ))}

            {/* Subtle Compass Rose */}
            <g transform="translate(894, 502)" opacity="0.72">
              <circle r="15" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.1" />
              <path d="M 0 -9.5 L 3.4 2.5 L 0 0 L -3.4 2.5 Z" fill="#0B1428" />
              <path d="M 0 9.5 L 3.4 -2.5 L 0 0 L -3.4 -2.5 Z" fill="#CBD5E1" />
              <text
                y="-19"
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="800"
                fill="#102B56"
              >
                N
              </text>
            </g>

            {/* Double-Walled Architectural Hospital Corridors */}
            {floorEdges.map((edge) => {
              const a = locByCode.get(edge.from_code)!;
              const b = locByCode.get(edge.to_code)!;
              return (
                <g key={`cor-${edge.from_code}-${edge.to_code}`}>
                  {/* Soft corridor border walls */}
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#CBD5E1"
                    strokeWidth="20"
                    strokeLinecap="round"
                  />
                  {/* Clean walkable indoor pathway */}
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#F8FAFC"
                    strokeWidth="15"
                    strokeLinecap="round"
                  />
                  {/* Subtle centerline guide */}
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#DCE4EF"
                    strokeWidth="1.4"
                    strokeDasharray="4 6"
                  />
                </g>
              );
            })}

            {/* Highlighted Connected Navigation Route (Progressive Illumination + Glow) */}
            {allSegmentPaths.map((seg, sIdx) => {
              const isPrimary = seg.pts === primarySegment;
              const dashOffset = isPrimary ? 1000 * (1 - normalizedEased) : 0;
              return (
                <g key={`route-seg-${routeVersion}-${activeFloor}-${sIdx}`}>
                  {/* Soft full-path preview track so user sees destination path immediately */}
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="#1677F2"
                    strokeWidth="12"
                    strokeOpacity="0.14"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Subtle faint guide beneath illuminated portion */}
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="#93C5FD"
                    strokeWidth="5"
                    strokeOpacity="0.55"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="5 7"
                  />

                  {/* Progressive illuminated bright blue route line drawn right behind the arrow */}
                  <path
                    d={isPrimary ? primaryPathD : seg.d}
                    fill="none"
                    stroke="url(#alb-route-grad)"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1000}
                    strokeDasharray="1000"
                    strokeDashoffset={prefersReduced ? 0 : dashOffset}
                    filter="url(#alb-route-glow)"
                  />

                  {/* Crisp animated inner cyan flow dash inside illuminated route */}
                  <path
                    d={isPrimary ? primaryPathD : seg.d}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.1"
                    strokeOpacity="0.88"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1000}
                    strokeDasharray={isPrimary && !prefersReduced ? `${Math.max(0, 1000 * normalizedEased)} 1000` : undefined}
                  />
                </g>
              );
            })}

            {/* Moving Directional Chevron Arrow following actual corridor coordinates */}
            {arrowSample && routeMetrics.totalLength > 1 && (
              <g
                transform={`translate(${arrowSample.x.toFixed(1)}, ${arrowSample.y.toFixed(1)}) rotate(${arrowSample.angleDeg.toFixed(1)})`}
                className="pointer-events-none"
              >
                {/* Soft cyan glow halo around active navigation arrow */}
                <circle r="16" fill="#1677F2" fillOpacity="0.18" />
                <circle
                  r="11.5"
                  fill="#0B1428"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  filter="url(#alb-room-shadow)"
                />
                {/* Crisp forward-pointing navigation chevron */}
                <path
                  d="M -4.2 -4.6 L 5.2 0 L -4.2 4.6 L -1.8 0 Z"
                  fill="#22D3EE"
                />
              </g>
            )}

            {/* Department & Landmark Interactive Markers */}
            {floorLocations.map((loc) => {
              const isStart = loc.code === fromCode;
              const isDest = loc.code === toCode;
              const onPath = routeNodeCodes.has(loc.code);
              const isVoiceStep = loc.code === activeStepCode;
              const isPopupOpen = loc.code === selectedPopupCode;
              const catStyle = getCategoryStyle(loc.category);

              // Color roles: Start = Cyan/Blue, Dest = Orange (Red strictly for Emergency), Other = Neutral/Cat
              const markerColor = isStart
                ? '#0891B2'
                : isDest
                  ? loc.category === 'Emergency'
                    ? '#F52235'
                    : '#FF8A1F'
                  : onPath
                    ? '#1677F2'
                    : catStyle.color;

              // Compact smart label positioning strictly inside the blueprint frame
              const hasTransitionBadgeHere = floorTransition?.fromNode.code === loc.code;
              const placeAbove =
                !hasTransitionBadgeHere &&
                (loc.y > 390 || loc.code === 'EMG-02' || loc.code === 'LFT-01' || loc.code === 'STR-01');
              const labelY = placeAbove ? loc.y - 46 : loc.y + 18;
              const labelW = Math.min(138, Math.max(96, loc.name.length * 6.8 + 24));

              return (
                <g
                  key={loc.code}
                  data-node="true"
                  onClick={() => onSelectPopup(loc.code === selectedPopupCode ? null : loc.code)}
                  className="cursor-pointer group"
                >
                  {/* Animated Beacon Rings on Start / Active Voice Step */}
                  {(isStart || isVoiceStep) && (
                    <>
                      <circle
                        cx={loc.x}
                        cy={loc.y}
                        r="14"
                        fill={isStart ? '#22D3EE' : '#1677F2'}
                        fillOpacity="0.32"
                        className="alb-beacon-ring"
                      />
                      <circle
                        cx={loc.x}
                        cy={loc.y}
                        r="19"
                        fill={isStart ? '#0891B2' : '#1677F2'}
                        fillOpacity="0.14"
                      />
                    </>
                  )}

                  {/* Selected / Hover Focus Halo */}
                  {isPopupOpen && (
                    <circle
                      cx={loc.x}
                      cy={loc.y}
                      r="20"
                      fill="none"
                      stroke="#1677F2"
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Base Marker Pin */}
                  {isDest ? (
                    <g transform={`translate(${loc.x}, ${loc.y})`}>
                      {/* Ground anchor shadow */}
                      <ellipse cx="0" cy="2" rx="9" ry="3.5" fill="#0B1428" opacity="0.22" />
                      {/* Animated Teardrop Destination Pin */}
                      <g className="alb-dest-float">
                        <path
                          d="M 0 1 C -2 -4, -13 -12, -13 -21 A 13 13 0 1 1 13 -21 C 13 -12, 2 -4, 0 1 Z"
                          fill={markerColor}
                          stroke="#FFFFFF"
                          strokeWidth="2.6"
                          filter="url(#alb-room-shadow)"
                        />
                        <circle cx="0" cy="-21" r="5" fill="#FFFFFF" />
                      </g>
                    </g>
                  ) : isStart ? (
                    <g transform={`translate(${loc.x}, ${loc.y})`}>
                      <circle
                        r="11.5"
                        fill="#1677F2"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        filter="url(#alb-room-shadow)"
                      />
                      <circle r="4.5" fill="#22D3EE" />
                    </g>
                  ) : (
                    <g transform={`translate(${loc.x}, ${loc.y})`}>
                      <circle
                        r={onPath ? 11.5 : 10.5}
                        fill="#FFFFFF"
                        stroke={markerColor}
                        strokeWidth={onPath ? 2.5 : 1.9}
                        filter="url(#alb-room-shadow)"
                      />
                      <MarkerGlyph
                        category={loc.category}
                        color={markerColor}
                        size={10}
                      />
                    </g>
                  )}

                  {/* Clean Compact Location Label Pill */}
                  <g className="pointer-events-none">
                    <rect
                      x={loc.x - labelW / 2}
                      y={isDest ? labelY + 8 : labelY}
                      width={labelW}
                      height="24"
                      rx="12"
                      fill={isDest ? '#0B1428' : isStart ? '#0B1428' : '#FFFFFF'}
                      fillOpacity={isDest || isStart ? 0.94 : 0.95}
                      stroke={
                        isDest
                          ? markerColor
                          : isStart
                            ? '#22D3EE'
                            : onPath
                              ? '#1677F2'
                              : '#CBD5E1'
                      }
                      strokeWidth={isDest || isStart || onPath ? 1.5 : 1}
                      filter="url(#alb-room-shadow)"
                    />
                    <text
                      x={loc.x}
                      y={(isDest ? labelY + 8 : labelY) + 15.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={isDest || isStart ? '#FFFFFF' : '#102B56'}
                    >
                      {loc.name}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Elevated Floor-Change Callout Badge (e.g. "Take Lift up to First Floor") */}
            {floorTransition && (
              <g
                data-node="true"
                transform={`translate(${floorTransition.fromNode.x}, ${Math.max(54, floorTransition.fromNode.y - 48)})`}
                onClick={() => onFloorChange(floorTransition.toFloor)}
                className="cursor-pointer"
              >
                <rect
                  x="-82"
                  y="-15"
                  width="164"
                  height="30"
                  rx="15"
                  fill="#0B1428"
                  stroke="#FF8A1F"
                  strokeWidth="2"
                  filter="url(#alb-room-shadow)"
                />
                <circle cx="-63" cy="0" r="8" fill="#FF8A1F" />
                <path
                  d={
                    floorTransition.direction === 'up'
                      ? 'M -63 4 L -63 -3.5 M -66 -1 L -63 -4 L -60 -1'
                      : 'M -63 -4 L -63 3.5 M -66 1 L -63 4 L -60 1'
                  }
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="8"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#FFFFFF"
                >
                  {floorTransition.mode === 'lift' ? 'Lift' : 'Stairs'} to{' '}
                  {floorTransition.toFloorLabel} →
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Floating Zoom & Camera Controls (bottom-right) */}
        <div
          data-map-ui="true"
          className="absolute right-3.5 bottom-3.5 z-20 flex flex-col items-center gap-1.5 bg-white/96 backdrop-blur-md border border-slate-200/90 rounded-2xl p-1.5 shadow-[0_10px_26px_rgba(11,20,40,0.12)]"
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
            aria-label="Zoom in"
            title="Zoom in"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#0B1428] hover:bg-[#EBF4FF] hover:text-[#1677F2] transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" strokeWidth={2} />
          </button>
          <span className="font-mono text-[10px] font-bold text-[#64748B] tabular-nums select-none">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.2).toFixed(2))))}
            aria-label="Zoom out"
            title="Zoom out"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#0B1428] hover:bg-[#EBF4FF] hover:text-[#1677F2] transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" strokeWidth={2} />
          </button>
          <div className="w-5 h-px bg-slate-200 my-0.5" />
          <button
            type="button"
            onClick={handleCenterOnRoute}
            aria-label="Focus on active route"
            title="Focus on route"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#1677F2] hover:bg-[#EBF4FF] transition-colors cursor-pointer"
          >
            <Crosshair className="w-4 h-4" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset map view"
            title="Reset view"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#F4F7FC] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>

        {/* Floating Interactive Department Info Popup Card */}
        {popupLoc && (
          <div
            data-map-ui="true"
            role="dialog"
            aria-label={`${popupLoc.name} location details`}
            className={`alb-popup-enter absolute ${popupSideClass} z-30 w-[calc(100%-5rem)] max-w-[300px] bg-white/98 backdrop-blur-xl border border-slate-200 rounded-2xl p-4 shadow-[0_18px_44px_rgba(11,20,40,0.18)] space-y-3`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: getCategoryStyle(popupLoc.category).color }}
                  />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {popupLoc.category} · {popupLoc.code}
                  </span>
                </div>
                <h3 className="font-display text-base font-extrabold text-[#0B1428] leading-snug mt-0.5">
                  {popupLoc.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectPopup(null)}
                aria-label="Close department details"
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#0B1428] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              {popupLoc.description}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded-md bg-[#F4F7FC] text-[#102B56] border border-slate-200">
                {popupLoc.floor_label}
              </span>
              {popupLoc.is_accessible ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EBF4FF] text-[#1677F2]">
                  <Accessibility className="w-3 h-3" />
                  Step-free
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF2E6] text-[#C2410C]">
                  <Footprints className="w-3 h-3" />
                  Stairs only
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onSelectDestination(popupLoc.code);
                  onSelectPopup(null);
                }}
                className="alb-btn-press inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#FF8A1F] hover:bg-[#E8750C] rounded-xl shadow-[0_6px_16px_rgba(255,138,31,0.3)] cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Get Directions
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectStart(popupLoc.code);
                  onSelectPopup(null);
                }}
                className="alb-btn-press inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#102B56] bg-[#F4F7FC] hover:bg-[#EBF4FF] border border-slate-200 rounded-xl cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#0891B2]" />
                Set as Start
              </button>
            </div>
          </div>
        )}

        {/* Compact Floating Legend Pill (bottom-left) */}
        <div
          data-map-ui="true"
          className="hidden sm:flex absolute left-3.5 bottom-3.5 z-10 items-center gap-3.5 px-3.5 py-2 rounded-xl bg-white/94 backdrop-blur-md border border-slate-200/80 shadow-xs text-[11px] font-semibold text-[#334155]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1677F2] ring-2 ring-[#22D3EE]/50" />
            Start
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF8A1F]" />
            Destination
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F52235]" />
            Emergency
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-1 rounded-full bg-[#1677F2]" />
            Route
          </span>
        </div>
      </div>

      {/* Multi-floor continuation hint bar (when route spans floors) */}
      {floorTransition && (
        <div className="px-4 sm:px-5 py-2.5 bg-[#FFF7ED] border-t border-[#FED7AA] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#9A3412]">
            Route continues via{' '}
            <strong>{floorTransition.mode === 'lift' ? 'Main Lift' : 'Central Stairs'}</strong>{' '}
            {floorTransition.direction} to <strong>{floorTransition.toFloorLabel}</strong>.
          </span>
          <button
            type="button"
            onClick={() => onFloorChange(floorTransition.toFloor)}
            className="alb-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF8A1F] hover:bg-[#E8750C] text-white font-bold cursor-pointer"
          >
            View {floorTransition.toFloorLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
