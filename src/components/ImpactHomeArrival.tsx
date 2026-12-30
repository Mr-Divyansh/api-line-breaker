import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Accessibility, Building2, Compass } from 'lucide-react';
import modernHospitalCampus from '../assets/images/modern_hospital_campus_clean_1798400413585.jpg';
import arrivalModernHome from '../assets/images/arrival_modern_home_cutout.png';
import uploadedOmniSide from '../assets/images/uploaded_omni_side.png';
import { computeArrivalProgress } from '../lib/scrollPhysics';
import { createScrollDirectionState, updateScrollDirection } from '../lib/smoothScroll';

/**
 * Combined closing showcase directly above the Final CTA banner:
 * 1) Modern Hospital Campus exterior photograph with subtle scroll parallax.
 * 2) Restored original horizontal road + original house (`arrival_modern_home_cutout.png`)
 *    with the single smooth scroll-driven Maruti Omni ambulance:
 *    - Enters cleanly from the LEFT along the horizontal road.
 *    - Drives smoothly LEFT-to-RIGHT to the original house entrance.
 *    - Reverses smoothly when scrolling back UP.
 *    - Polished asphalt surface, lane markings, curbs, soft shadows & lamps.
 *    - Zero per-frame React re-renders, respects prefers-reduced-motion,
 *      supports Light Mode, Dark Mode, desktop, tablet & mobile.
 */

const OMNI_ASPECT = 258 / 130; // exact native asset ratio
const HOME_ASPECT = 800 / 597; // exact native cutout ratio

interface RoadLayout {
  w: number;
  h: number;
  isMobile: boolean;
  roadTopY: number;
  roadHeight: number;
  roadCenterY: number;
  sidewalkY: number;
  homeW: number;
  homeH: number;
  homeX: number;
  homeY: number;
  ambW: number;
  ambH: number;
  ambStartX: number;
  ambEndX: number;
  lamps: Array<{ x: number; y: number; delay: string }>;
  trees: Array<{ x: number; y: number; r: number; shade: 'bright' | 'rich' | 'deep' }>;
}

function computeRoadLayout(w: number, h: number): RoadLayout {
  const isMobile = w < 640;
  const isTablet = w >= 640 && w < 1024;

  const roadHeight = isMobile ? 42 : isTablet ? 52 : 60;
  const roadTopY = h - roadHeight - (isMobile ? 16 : 22);
  const roadCenterY = roadTopY + roadHeight * 0.5;
  const sidewalkY = roadTopY - (isMobile ? 6 : 8);

  // Original cutout house positioned cleanly on the RIGHT side above the sidewalk.
  // Calibrated with ~14% bottom transparent margin so the stone steps meet the curb
  // naturally while keeping the roof peak cleanly inside the frame at every breakpoint.
  const homeH = isMobile ? 152 : isTablet ? 196 : 236;
  const homeW = homeH * HOME_ASPECT;
  const homeX = w - homeW + (isMobile ? 18 : isTablet ? 12 : 8);
  const homeY = sidewalkY - homeH * 0.86;

  // Original Maruti Omni side-profile ambulance proportioned crisply to the house
  const ambH = isMobile ? 46 : isTablet ? 60 : 72;
  const ambW = ambH * OMNI_ASPECT;

  // Smooth LEFT-to-RIGHT journey ending cleanly outside the original house entrance steps
  const ambStartX = -ambW * 0.58;
  const ambEndX = Math.max(ambW * 0.72, homeX + homeW * 0.22 - ambW * 0.5);

  const lamps: RoadLayout['lamps'] = isMobile
    ? [{ x: Math.round(w * 0.24), y: sidewalkY - 58, delay: '0s' }]
    : [
        { x: Math.round(w * 0.14), y: sidewalkY - 76, delay: '0s' },
        { x: Math.round(w * 0.36), y: sidewalkY - 76, delay: '1.1s' },
        { x: Math.max(220, Math.round(homeX - 42)), y: sidewalkY - 76, delay: '2.1s' },
      ];

  const candidateTrees: RoadLayout['trees'] = isMobile
    ? [
        { x: 26, y: sidewalkY - 18, r: 14, shade: 'rich' },
        { x: 54, y: sidewalkY - 14, r: 11, shade: 'bright' },
      ]
    : [
        { x: 48, y: sidewalkY - 24, r: 20, shade: 'rich' },
        { x: 84, y: sidewalkY - 19, r: 15, shade: 'bright' },
        { x: Math.round(w * 0.2), y: sidewalkY - 22, r: 17, shade: 'deep' },
        { x: Math.round(w * 0.34), y: sidewalkY - 24, r: 19, shade: 'rich' },
        { x: Math.round(w * 0.48), y: sidewalkY - 19, r: 14, shade: 'bright' },
      ];

  const trees = candidateTrees.filter((t) => t.x < homeX + 26);

  return {
    w,
    h,
    isMobile,
    roadTopY,
    roadHeight,
    roadCenterY,
    sidewalkY,
    homeW,
    homeH,
    homeX,
    homeY,
    ambW,
    ambH,
    ambStartX,
    ambEndX,
    lamps,
    trees,
  };
}

export function ImpactHomeArrival() {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const photoRef = useRef<HTMLImageElement | null>(null);
  const roadStageRef = useRef<HTMLDivElement | null>(null);
  const ambGroupRef = useRef<SVGGElement | null>(null);
  const ambBodyRef = useRef<SVGGElement | null>(null);
  const ambHeadlightRef = useRef<SVGPolygonElement | null>(null);
  const ambBrakeGlowRef = useRef<SVGCircleElement | null>(null);
  const ambShadowRef = useRef<SVGEllipseElement | null>(null);

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1280, h: 292 });

  // Measure road container responsively for crisp geometry across desktop, tablet & mobile
  useLayoutEffect(() => {
    const el = roadStageRef.current;
    if (!el) return;

    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth || 1280));
      const h = w < 640 ? 202 : w < 1024 ? 250 : 292;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Unified scroll-driven loop for BOTH campus photo parallax & horizontal road ambulance.
  // Caches document offsets on resize (zero per-scroll getBoundingClientRect / scrollHeight thrash)
  // and applies accumulated direction hysteresis so precision trackpad bounces never flip the sprite.
  useEffect(() => {
    const sectionEl = sectionRef.current;
    const photoEl = photoRef.current;
    const stageEl = roadStageRef.current;
    const ambEl = ambGroupRef.current;
    if (!stageEl || !ambEl) return;

    const layout = computeRoadLayout(size.w, size.h);
    const motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReduced = motionQuery?.matches ?? false;

    let cachedVh = window.innerHeight || 800;
    let cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - cachedVh);
    let cachedStageDocTop = stageEl.getBoundingClientRect().top + (window.scrollY || 0);
    let cachedSectionDocTop = sectionEl
      ? sectionEl.getBoundingClientRect().top + (window.scrollY || 0)
      : cachedStageDocTop;
    let cachedSectionHeight = sectionEl ? sectionEl.offsetHeight : 400;

    const syncCoords = () => {
      const y = window.scrollY || 0;
      cachedVh = window.innerHeight || 800;
      cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - cachedVh);
      cachedStageDocTop = stageEl.getBoundingClientRect().top + y;
      if (sectionEl) {
        cachedSectionDocTop = sectionEl.getBoundingClientRect().top + y;
        cachedSectionHeight = sectionEl.offsetHeight;
      }
    };

    let lastPhotoTransform = '';
    const applyPhotoParallax = (y: number) => {
      if (!photoEl || !sectionEl) return;
      let nextTransform: string;
      if (prefersReduced) {
        nextTransform = 'scale(1.04) translate3d(0, 0, 0)';
      } else {
        const rectTop = cachedSectionDocTop - y;
        const centerRatio =
          (rectTop + cachedSectionHeight * 0.35 - cachedVh * 0.5) /
          (cachedVh * 0.75 + cachedSectionHeight * 0.45);
        const clamped = Math.max(-1, Math.min(1, centerRatio));
        nextTransform = `scale(1.06) translate3d(0, ${(clamped * -16).toFixed(1)}px, 0)`;
      }
      if (nextTransform !== lastPhotoTransform) {
        lastPhotoTransform = nextTransform;
        photoEl.style.transform = nextTransform;
      }
    };

    const computeTargetProgress = (y = window.scrollY || 0): number => {
      if (prefersReduced) return 1;
      const rectTop = cachedStageDocTop - y;
      const topAtMaxScroll = cachedStageDocTop - cachedMaxScroll;
      return computeArrivalProgress(rectTop, cachedVh, topAtMaxScroll, 0.08);
    };

    const dirState = createScrollDirectionState(window.scrollY || 0);
    let currentProgress = computeTargetProgress();
    let targetProgress = currentProgress;
    let currentFacing = 1;
    let targetFacing = 1;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let lastAmbTransform = '';
    let lastBodyTransform = '';
    let lastParked: boolean | null = null;

    const applyPose = (progress: number, facing: number) => {
      const x = layout.ambStartX + (layout.ambEndX - layout.ambStartX) * progress;
      const baseY = layout.roadCenterY + layout.roadHeight * 0.3;
      const topY = baseY - layout.ambH;

      const nextAmb = `translate(${x.toFixed(1)} ${topY.toFixed(1)})`;
      if (nextAmb !== lastAmbTransform) {
        lastAmbTransform = nextAmb;
        ambEl.setAttribute('transform', nextAmb);
      }

      const safeFacing = Math.abs(facing) < 0.08 ? (facing >= 0 ? 0.08 : -0.08) : facing;
      const nextBody = `scale(${safeFacing.toFixed(3)} 1)`;
      if (nextBody !== lastBodyTransform) {
        lastBodyTransform = nextBody;
        ambBodyRef.current?.setAttribute('transform', nextBody);
        ambShadowRef.current?.setAttribute(
          'rx',
          (layout.ambW * 0.44 * Math.max(0.28, Math.abs(safeFacing))).toFixed(1),
        );
      }

      const isParked = progress >= 0.96;
      if (isParked !== lastParked) {
        lastParked = isParked;
        ambHeadlightRef.current?.setAttribute('opacity', isParked ? '0.22' : '0.62');
        ambBrakeGlowRef.current?.setAttribute('opacity', isParked ? '0.88' : '0');
      }
    };

    const step = (ts: number) => {
      if (document.hidden) {
        rafId = null;
        lastTs = null;
        return;
      }

      if (prefersReduced) {
        currentProgress = 1;
        currentFacing = 1;
        applyPose(currentProgress, currentFacing);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const posAlpha = 1 - Math.exp(-14 * dtSec);
      const faceAlpha = 1 - Math.exp(-11 * dtSec);

      const dp = targetProgress - currentProgress;
      currentProgress += dp * posAlpha;

      const df = targetFacing - currentFacing;
      currentFacing += df * faceAlpha;

      applyPose(currentProgress, currentFacing);

      if (Math.abs(dp) < 0.0008 && Math.abs(df) < 0.008) {
        currentProgress = targetProgress;
        currentFacing = targetFacing;
        applyPose(currentProgress, currentFacing);
        rafId = null;
        lastTs = null;
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    const kick = () => {
      if (document.hidden) return;
      if (rafId === null) {
        lastTs = null;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onScroll = () => {
      const y = window.scrollY || 0;
      applyPhotoParallax(y);
      const forward = updateScrollDirection(dirState, y, 16);
      targetFacing = forward ? 1 : -1;

      const nextTarget = computeTargetProgress(y);
      if (nextTarget >= 0.985) {
        targetFacing = 1;
      }
      targetProgress = nextTarget;
      kick();
    };

    const onResize = () => {
      syncCoords();
      const y = window.scrollY || 0;
      applyPhotoParallax(y);
      targetProgress = computeTargetProgress(y);
      kick();
    };

    const onMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
      const y = window.scrollY || 0;
      applyPhotoParallax(y);
      targetProgress = computeTargetProgress(y);
      if (prefersReduced) {
        currentProgress = 1;
        currentFacing = 1;
        applyPose(currentProgress, currentFacing);
      } else {
        kick();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
          lastTs = null;
        }
      } else {
        syncCoords();
        const y = window.scrollY || 0;
        applyPhotoParallax(y);
        targetProgress = computeTargetProgress(y);
        currentProgress = targetProgress;
        applyPose(currentProgress, currentFacing);
      }
    };

    const settleTimer = window.setTimeout(syncCoords, 600);
    applyPhotoParallax(window.scrollY || 0);
    applyPose(currentProgress, currentFacing);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionChange);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [size]);

  const layout = computeRoadLayout(size.w, size.h);
  const curbH = layout.isMobile ? 6 : 8;

  return (
    <div
      ref={sectionRef}
      className="alb-impact-stage relative mt-14 lg:mt-16 select-none transition-colors duration-300"
    >
      {/* Top divider tying the Impact grid into the modern hospital campus view */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-200/80 dark:border-[#2B3B52] text-[12px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-2 font-semibold text-[#0B1428] tracking-[0.01em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1677F2]" />
            Hospital Campus Arrival
          </span>
          <span className="hidden sm:inline text-[#64748B]">
            Level drop-off lanes, clear signage, and calm patient flow.
          </span>
        </div>
      </div>

      {/* BAND 1 — Modern Hospital Campus Showcase */}
      <div className="relative w-full overflow-hidden bg-[#0A1830]">
        <div className="relative w-full h-[228px] sm:h-[400px] lg:h-[460px] overflow-hidden bg-[#0E1E36]">
          <img
            ref={photoRef}
            src={modernHospitalCampus}
            alt="Modern hospital main entrance with glass drop-off canopy, illuminated reception lobby, and level arrival driveway"
            loading="lazy"
            decoding="async"
            className="alb-impact-photo absolute inset-0 w-full h-full object-cover object-[58%_38%] sm:object-[58%_42%] will-change-transform"
          />

          <div aria-hidden="true" className="alb-impact-scrim hidden sm:block absolute inset-0 pointer-events-none" />
          <div aria-hidden="true" className="alb-impact-top-fade absolute inset-x-0 top-0 h-10 sm:h-12 pointer-events-none" />
          <div aria-hidden="true" className="alb-impact-bottom-fade absolute inset-x-0 bottom-0 h-20 sm:h-28 pointer-events-none" />
        </div>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-8 sm:pt-0 sm:pb-10 sm:absolute sm:inset-x-0 sm:bottom-0">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93C5FD]">
              Modern Hospital Environment
            </p>
            <h3 className="mt-2 font-display text-[1.55rem] sm:text-3xl lg:text-[2.05rem] font-bold tracking-[-0.02em] leading-[1.14] text-white text-balance">
              Calm arrivals from the driveway to the consultation desk.
            </h3>
            <p className="mt-2.5 text-sm sm:text-[15px] text-slate-200/92 leading-relaxed max-w-lg">
              Clear entrance signage, organized drop-off access, and digital queue updates help patients move through the campus with less stress.
            </p>

            <div className="mt-5 pt-4 border-t border-white/18 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[12.5px] font-medium text-slate-100/92">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" strokeWidth={2} />
                Main OPD Canopy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Accessibility className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" strokeWidth={2} />
                Level Drop-Off Zone
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" strokeWidth={2} />
                Guided Wayfinding
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BAND 2 — Restored Original Horizontal Road + Original House Scene */}
      <div className="alb-impact-road-band relative w-full transition-colors duration-300">
        <div
          ref={roadStageRef}
          className="alb-impact-road-stage relative w-full h-[202px] sm:h-[250px] lg:h-[292px] overflow-hidden"
        >
          {/* Subtle atmospheric dot texture */}
          <div
            aria-hidden="true"
            className="alb-impact-road-dots absolute inset-0 pointer-events-none"
          />

          <svg
            viewBox={`0 0 ${layout.w} ${layout.h}`}
            aria-hidden="true"
            className="relative z-[3] block w-full h-full pointer-events-none"
          >
            <defs>
              {/* Layered asphalt surface with subtle crown sheen */}
              <linearGradient id="origRoadAsphalt" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#323B4B" />
                <stop offset="18%" stopColor="#272F3D" />
                <stop offset="52%" stopColor="#222936" />
                <stop offset="86%" stopColor="#1D232E" />
                <stop offset="100%" stopColor="#161B24" />
              </linearGradient>

              <linearGradient id="origCurbTop" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EDF2F7" />
                <stop offset="65%" stopColor="#D3DCE8" />
                <stop offset="100%" stopColor="#B6C3D4" />
              </linearGradient>

              <radialGradient id="origPorchGlow" cx="50%" cy="62%" r="58%">
                <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.46" />
                <stop offset="55%" stopColor="#FF9E1F" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="origLampHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.92" />
                <stop offset="40%" stopColor="#FFBC42" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
              </radialGradient>

              <linearGradient id="origHeadBeam" x1="0" y1="0.5" x2="1" y2="0.5">
                <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.58" />
                <stop offset="60%" stopColor="#FFE599" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
              </linearGradient>

              <radialGradient id="origSirenRed" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FF3B4E" stopOpacity="0.88" />
                <stop offset="55%" stopColor="#F52235" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#F52235" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="origSirenBlue" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#4FA3FF" stopOpacity="0.88" />
                <stop offset="55%" stopColor="#1677F2" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#1677F2" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="origTreeBright" cx="35%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#86D84F" />
                <stop offset="58%" stopColor="#469628" />
                <stop offset="100%" stopColor="#214E14" />
              </radialGradient>
              <radialGradient id="origTreeRich" cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#6DC43C" />
                <stop offset="58%" stopColor="#357D1E" />
                <stop offset="100%" stopColor="#1A4210" />
              </radialGradient>
              <radialGradient id="origTreeDeep" cx="36%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#58AA30" />
                <stop offset="60%" stopColor="#296618" />
                <stop offset="100%" stopColor="#14350D" />
              </radialGradient>

              {/* Fine asphalt grain pattern for sharper road texture */}
              <pattern id="origAsphaltGrain" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="4" cy="5" r="0.7" fill="#FFFFFF" opacity="0.05" />
                <circle cx="15" cy="11" r="0.6" fill="#000000" opacity="0.16" />
                <circle cx="9" cy="19" r="0.65" fill="#FFFFFF" opacity="0.04" />
                <circle cx="21" cy="3" r="0.55" fill="#FFFFFF" opacity="0.04" />
                <circle cx="19" cy="20" r="0.75" fill="#000000" opacity="0.14" />
              </pattern>
            </defs>

            {/* Soft green verge strip grounding the trees & sidewalk */}
            <rect
              x="0"
              y={layout.sidewalkY - 12}
              width={layout.w}
              height="16"
              fill="#3E8B22"
              opacity="0.2"
            />

            {/* Background boulevard trees on left stretch */}
            <g className="opacity-88 dark:opacity-92">
              {layout.trees.map((tree, idx) => {
                const fill =
                  tree.shade === 'bright'
                    ? 'url(#origTreeBright)'
                    : tree.shade === 'rich'
                      ? 'url(#origTreeRich)'
                      : 'url(#origTreeDeep)';
                return (
                  <g key={idx}>
                    <rect
                      x={tree.x - 2.2}
                      y={tree.y + tree.r * 0.4}
                      width="4.4"
                      height={layout.sidewalkY - (tree.y + tree.r * 0.4)}
                      rx="2"
                      fill="#5A402A"
                    />
                    <circle cx={tree.x + 2} cy={tree.y + 4} r={tree.r} fill="#081408" opacity="0.2" />
                    <circle cx={tree.x} cy={tree.y} r={tree.r} fill={fill} />
                    <circle
                      cx={tree.x - tree.r * 0.25}
                      cy={tree.y - tree.r * 0.25}
                      r={tree.r * 0.45}
                      fill="#A9F05B"
                      opacity="0.2"
                    />
                  </g>
                );
              })}
            </g>

            {/* Subtle roadside hedge line */}
            <rect
              x="0"
              y={layout.sidewalkY - 5}
              width={layout.w}
              height="5"
              fill="#2F7A1C"
              opacity="0.62"
            />

            {/* Warm streetlamps matching site grammar (glow stronger in Dark Mode) */}
            <g className="alb-impact-lamps">
              {layout.lamps.map((lamp, idx) => (
                <g key={idx}>
                  <rect
                    x={lamp.x - 1.4}
                    y={lamp.y}
                    width="2.8"
                    height={layout.sidewalkY - lamp.y}
                    fill="#334155"
                  />
                  <rect x={lamp.x - 5.5} y={lamp.y - 2} width="11" height="3.2" rx="1.5" fill="#475569" />
                  <circle
                    cx={lamp.x}
                    cy={lamp.y + 3}
                    r="17"
                    fill="url(#origLampHalo)"
                    className="alb-lamp-glow"
                    style={{ animationDelay: lamp.delay }}
                  />
                  <circle cx={lamp.x} cy={lamp.y + 2} r="2.6" fill="#FFF7D6" />
                </g>
              ))}
            </g>

            {/* Concrete sidewalk apron connecting left-to-right road directly to the house */}
            <rect
              x="0"
              y={layout.sidewalkY}
              width={layout.w}
              height={curbH}
              fill="url(#origCurbTop)"
            />
            {Array.from({ length: Math.ceil(layout.w / 40) }).map((_, i) => (
              <rect
                key={`joint-${i}`}
                x={i * 40}
                y={layout.sidewalkY}
                width="1"
                height={curbH}
                fill="#94A3B8"
                opacity="0.48"
              />
            ))}

            {/* Main horizontal asphalt road surface (left-to-right) */}
            <rect
              x="0"
              y={layout.roadTopY}
              width={layout.w}
              height={layout.roadHeight}
              fill="url(#origRoadAsphalt)"
            />
            {/* Crisp fine asphalt texture */}
            <rect
              x="0"
              y={layout.roadTopY}
              width={layout.w}
              height={layout.roadHeight}
              fill="url(#origAsphaltGrain)"
            />
            {/* Soft curb cast shadow onto upper asphalt edge */}
            <rect
              x="0"
              y={layout.roadTopY + 3}
              width={layout.w}
              height="6"
              fill="#071020"
              opacity="0.34"
            />

            {/* Upper amber curb border line */}
            <rect
              x="0"
              y={layout.roadTopY}
              width={layout.w}
              height="3.2"
              fill="#F59E0B"
              opacity="0.95"
            />
            {/* Subtle dark tire lane track along center driving path */}
            <rect
              x="0"
              y={layout.roadCenterY - layout.roadHeight * 0.19}
              width={layout.w}
              height={layout.roadHeight * 0.38}
              fill="#0E131D"
              opacity="0.22"
            />

            {/* Crisp white dashed center lane markings */}
            <line
              x1="0"
              y1={layout.roadCenterY}
              x2={layout.w}
              y2={layout.roadCenterY}
              stroke="#F8FAFC"
              strokeOpacity="0.9"
              strokeWidth={layout.isMobile ? '2.2' : '2.8'}
              strokeDasharray="20 16"
            />

            {/* Lower amber shoulder border */}
            <rect
              x="0"
              y={layout.roadTopY + layout.roadHeight - 3.2}
              width={layout.w}
              height="3.2"
              fill="#F59E0B"
              opacity="0.95"
            />

            {/* Bottom grass verge strip */}
            <rect
              x="0"
              y={layout.roadTopY + layout.roadHeight}
              width={layout.w}
              height={layout.h - (layout.roadTopY + layout.roadHeight)}
              fill="#1E3A1A"
              opacity="0.16"
            />

            {/* Soft warm glow welcoming ambulance to original house doorway */}
            <ellipse
              cx={layout.homeX + layout.homeW * 0.42}
              cy={layout.sidewalkY - 2}
              rx={layout.homeW * 0.34}
              ry={layout.isMobile ? 22 : 34}
              fill="url(#origPorchGlow)"
            />

            {/* Subtle ground contact shadow beneath original house base */}
            <ellipse
              cx={layout.homeX + layout.homeW * 0.5}
              cy={layout.sidewalkY + 2}
              rx={layout.homeW * 0.42}
              ry="7"
              fill="#071020"
              opacity="0.26"
            />

            {/* EXACT ORIGINAL HOUSE ASSET (`arrival_modern_home_cutout.png`) */}
            <image
              href={arrivalModernHome}
              x={layout.homeX.toFixed(2)}
              y={layout.homeY.toFixed(2)}
              width={layout.homeW.toFixed(2)}
              height={layout.homeH.toFixed(2)}
              preserveAspectRatio="xMidYMax meet"
              className="alb-impact-home-cutout"
            />

            {/* Single smooth scroll-driven Maruti Omni ambulance */}
            <g ref={ambGroupRef}>
              <ellipse
                ref={ambShadowRef}
                cx="0"
                cy={layout.ambH - 2}
                rx={layout.ambW * 0.44}
                ry="5"
                fill="#040812"
                opacity="0.46"
              />

              <g ref={ambBodyRef} transform="scale(1 1)">
                {/* Soft forward headlight beam */}
                <polygon
                  ref={ambHeadlightRef}
                  points={`${(layout.ambW * 0.48).toFixed(1)},${(layout.ambH * 0.58).toFixed(1)} ${(layout.ambW * 0.48 + 68).toFixed(1)},${(layout.ambH * 0.42).toFixed(1)} ${(layout.ambW * 0.48 + 68).toFixed(1)},${(layout.ambH * 0.92).toFixed(1)} ${(layout.ambW * 0.48).toFixed(1)},${(layout.ambH * 0.78).toFixed(1)}`}
                  fill="url(#origHeadBeam)"
                  opacity="0.58"
                />

                {/* Subtle red/blue beacon halos aligned on roof lightbar */}
                <circle
                  cx={(-layout.ambW * 0.02).toFixed(1)}
                  cy={(layout.ambH * 0.08).toFixed(1)}
                  r="15"
                  fill="url(#origSirenRed)"
                  className="alb-siren-red"
                />
                <circle
                  cx={(layout.ambW * 0.07).toFixed(1)}
                  cy={(layout.ambH * 0.08).toFixed(1)}
                  r="15"
                  fill="url(#origSirenBlue)"
                  className="alb-siren-blue"
                />

                <image
                  href={uploadedOmniSide}
                  x={(-layout.ambW * 0.5).toFixed(2)}
                  y="0"
                  width={layout.ambW.toFixed(2)}
                  height={layout.ambH.toFixed(2)}
                  preserveAspectRatio="xMidYMax meet"
                />

                {/* Soft brake glow when parked near the house entrance */}
                <circle
                  ref={ambBrakeGlowRef}
                  cx={(-layout.ambW * 0.465).toFixed(1)}
                  cy={(layout.ambH * 0.68).toFixed(1)}
                  r="7"
                  fill="#FF2E43"
                  opacity="0"
                />
              </g>
            </g>
          </svg>

          {/* Clean bottom seam meeting the Final CTA section */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-slate-300/75 dark:bg-[#1E3A5F]/65 z-[5]"
          />
        </div>
      </div>
    </div>
  );
}
