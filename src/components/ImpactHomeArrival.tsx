import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Accessibility, Building2, Compass } from 'lucide-react';
import modernHospitalCampus from '../assets/images/modern_hospital_campus_clean_1798400413585.jpg';
import arrivalModernHomeCutout from '../assets/images/arrival_modern_home_cutout.png';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import { computeArrivalProgress } from '../lib/scrollPhysics';

/**
 * Combined closing arrival showcase directly above the Final CTA banner:
 * 1) Modern Hospital Campus exterior photograph with subtle scroll parallax.
 * 2) Restored original LEFT-to-RIGHT horizontal asphalt road connected to the
 *    original building (transparent cutout so it renders cleanly in both Light
 *    and Dark Mode) with the scroll-driven Omni ambulance gliding along it.
 */

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function buildHomeSceneGeometry(w: number, h: number) {
  const isMobile = w < 640;
  const isTablet = w >= 640 && w < 1024;

  // Preserve the original building proportion flush against the right edge
  const houseW = isMobile ? 204 : isTablet ? 296 : 368;
  const houseH = Math.round(houseW * 0.746); // exact asset aspect ratio (800x597)
  const houseRight = isMobile ? -16 : isTablet ? -20 : -24;
  const houseTop = Math.round(h - houseH + (isMobile ? 10 : 14));
  const houseLeft = w - houseRight - houseW;

  // Exact stone threshold center of arrival_modern_home (~41.5% x, ~86% y)
  const doorX = Math.round(houseLeft + houseW * 0.415);
  const doorY = Math.round(houseTop + houseH * 0.86);

  // Horizontal road entering cleanly from the left edge with a gentle, level approach
  // (avoids a steep dip/hole effect while keeping the original curved arrival into the doorway)
  const laneY = Math.round(isMobile ? h - 56 : isTablet ? h - 66 : h - 72);
  const startY = laneY - (isMobile ? 34 : 52);
  const flattenX = Math.round(Math.max(96, doorX - (isMobile ? 120 : 270)));
  const curveStartX = Math.round(Math.max(120, doorX - (isMobile ? 64 : 116)));

  const roadPathD = [
    `M -40 ${startY}`,
    `C ${Math.round(flattenX * 0.38)} ${startY}, ${Math.round(flattenX * 0.62)} ${laneY}, ${flattenX} ${laneY}`,
    `L ${curveStartX} ${laneY}`,
    `Q ${doorX} ${laneY} ${doorX} ${Math.min(laneY - 8, doorY + (isMobile ? 8 : 12))}`,
    `L ${doorX} ${doorY - (isMobile ? 4 : 6)}`,
  ].join(' ');

  // Soft landscaped tree dots positioned naturally behind the road verge (never blocking the road)
  const trees: Array<{ x: number; y: number; r: number; shade: 'bright' | 'rich' | 'deep' }> = isMobile
    ? [
        { x: 26, y: startY - 38, r: 12, shade: 'rich' },
        { x: 64, y: laneY + 34, r: 11, shade: 'bright' },
      ]
    : [
        { x: 54, y: startY - 42, r: 15, shade: 'rich' },
        { x: 96, y: startY - 36, r: 12, shade: 'bright' },
        { x: Math.round(w * 0.24), y: laneY - 46, r: 13, shade: 'deep' },
        { x: Math.round(w * 0.38), y: laneY - 48, r: 15, shade: 'rich' },
        { x: Math.round(w * 0.52), y: laneY - 44, r: 12, shade: 'bright' },
        { x: Math.max(160, curveStartX - 88), y: laneY + 42, r: 13, shade: 'deep' },
      ];

  // Subtle boulevard lamps glowing softly in Dark Mode along the upper curb
  const lamps: Array<{ x: number; y: number; delay: string }> = isMobile
    ? [{ x: Math.max(88, Math.round(w * 0.3)), y: laneY - 29, delay: '0s' }]
    : [
        { x: Math.round(w * 0.14), y: startY + 26, delay: '0s' },
        { x: Math.round(w * 0.36), y: laneY - 36, delay: '1.1s' },
        { x: Math.round(w * 0.58), y: laneY - 36, delay: '2.0s' },
      ];

  return {
    isMobile,
    houseW,
    houseH,
    houseRight,
    houseTop,
    doorX,
    doorY,
    laneY,
    roadPathD,
    trees,
    lamps,
  };
}

export function ImpactHomeArrival() {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const photoRef = useRef<HTMLImageElement | null>(null);
  const roadWrapRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const routeRef = useRef<SVGPathElement | null>(null);
  const ambRef = useRef<SVGGElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1280, h: 320 });

  // Subtle GPU-composited vertical parallax on the modern hospital campus photograph
  useEffect(() => {
    const sectionEl = sectionRef.current;
    const photoEl = photoRef.current;
    if (!sectionEl || !photoEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      photoEl.style.transform = 'scale(1.04) translate3d(0, 0, 0)';
      return;
    }

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const rect = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const centerRatio = (rect.top + rect.height * 0.35 - vh * 0.5) / (vh * 0.75 + rect.height * 0.45);
      const clamped = Math.max(-1, Math.min(1, centerRatio));
      const offsetPx = clamped * -16;
      photoEl.style.transform = `scale(1.06) translate3d(0, ${offsetPx.toFixed(2)}px, 0)`;
    };

    const schedule = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Measure the road stage responsively so road geometry stays distortion-free
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth || 1280));
      const h = w < 640 ? 228 : w < 1024 ? 276 : 320;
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

  // Restored scroll-driven ambulance gliding left-to-right along the road into the glowing doorway
  useEffect(() => {
    const wrapEl = roadWrapRef.current;
    const routeEl = routeRef.current;
    const ambEl = ambRef.current;
    if (!wrapEl || !routeEl || !ambEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();
    if (!totalLen || totalLen < 20) return;

    const parkedDist = Math.max(0, totalLen - (size.w < 640 ? 26 : 42));

    const samplePose = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);
      const span = 12;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      // uploadedOmniTopdown nose points UP natively -> +90° aligns forward along path tangent
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    let cachedMaxScrollY = Math.max(
      0,
      document.documentElement.scrollHeight - (window.innerHeight || 800),
    );

    const syncMaxScroll = () => {
      cachedMaxScrollY = Math.max(
        0,
        document.documentElement.scrollHeight - (window.innerHeight || 800),
      );
    };

    const computeTargetDist = () => {
      if (prefersReduced) return parkedDist;
      const rect = wrapEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const topAtMaxScroll = rect.top - (cachedMaxScrollY - (window.scrollY || 0));
      const progress = computeArrivalProgress(rect.top, vh, topAtMaxScroll, 0.09);
      return progress * parkedDist;
    };

    let lastScrollY = window.scrollY || 0;
    let facingForward = true;
    let targetDist = computeTargetDist();
    let currentDist = targetDist;
    let currentAngle = samplePose(currentDist).forwardAngle;
    let rafId: number | null = null;
    let lastTs: number | null = null;

    const applyTransform = (dist: number, angleDeg: number) => {
      const { x, y } = samplePose(dist);
      ambEl.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
      );
    };

    const step = (ts: number) => {
      if (document.hidden) {
        rafId = null;
        lastTs = null;
        return;
      }

      if (prefersReduced) {
        currentDist = parkedDist;
        currentAngle = samplePose(parkedDist).forwardAngle;
        applyTransform(currentDist, currentAngle);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const posAlpha = 1 - Math.exp(-22 * dtSec);
      const rotAlpha = 1 - Math.exp(-11.5 * dtSec);

      const dd = targetDist - currentDist;
      currentDist += dd * posAlpha;

      const pose = samplePose(currentDist);
      const desiredAngle = facingForward ? pose.forwardAngle : pose.forwardAngle + 180;
      const da = shortestAngleDelta(currentAngle, desiredAngle);
      currentAngle += da * rotAlpha;

      applyTransform(currentDist, currentAngle);

      if (Math.abs(dd) < 0.15 && Math.abs(da) < 0.08) {
        currentDist = targetDist;
        currentAngle = desiredAngle;
        applyTransform(currentDist, currentAngle);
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
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (delta > 1.2) {
        facingForward = true;
      } else if (delta < -1.2) {
        facingForward = false;
      }

      targetDist = computeTargetDist();
      kick();
    };

    const onResize = () => {
      syncMaxScroll();
      targetDist = computeTargetDist();
      kick();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
          lastTs = null;
        }
      } else {
        syncMaxScroll();
        targetDist = computeTargetDist();
        kick();
      }
    };

    applyTransform(currentDist, currentAngle);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [size]);

  const {
    isMobile,
    houseW,
    houseH,
    houseRight,
    houseTop,
    doorX,
    doorY,
    roadPathD,
    trees,
    lamps,
  } = buildHomeSceneGeometry(size.w, size.h);

  const grassVergeW = isMobile ? 54 : 74;
  const outerCurbW = isMobile ? 42 : 58;
  const curbW = isMobile ? 36 : 50;
  const shoulderRimW = isMobile ? 30 : 42;
  const asphaltW = isMobile ? 27 : 38;
  const ambScale = isMobile ? 0.84 : 1.04;

  return (
    <div
      ref={sectionRef}
      className="alb-impact-stage relative mt-14 lg:mt-16 overflow-hidden select-none transition-colors duration-300"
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

      {/* BAND 1 — Modern Hospital Campus Showcase (preserved from redesign) */}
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

      {/* BAND 2 — Restored Original Left-to-Right Horizontal Road + Original Building + Ambulance */}
      <div
        ref={roadWrapRef}
        className="alb-impact-road-band relative w-full pt-4 transition-colors duration-300"
      >
        {/* Subtle Hospital -> Home route label bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200/80 dark:border-[#2B3B52] text-[12px] font-medium text-[#475569]">
            <span className="inline-flex items-center gap-2 font-semibold text-[#0B1428] tracking-[0.01em]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1677F2]" />
              Hospital
              <span className="text-slate-400">→</span>
              Home
            </span>
            <span className="hidden sm:inline text-[#64748B]">
              Less time waiting. More time where you belong.
            </span>
          </div>
        </div>

        {/* Full-width road + original building + scroll-driven ambulance stage */}
        <div
          ref={stageRef}
          className="alb-impact-road-stage relative w-full h-[228px] sm:h-[276px] lg:h-[320px] overflow-hidden"
        >
          {/* Subtle atmospheric horizon dot texture */}
          <div
            aria-hidden="true"
            className="alb-impact-road-dots absolute inset-0 pointer-events-none"
          />

          {/* Warm ambient porch light halo softly behind the building entrance */}
          <div
            aria-hidden="true"
            className="absolute rounded-full blur-2xl pointer-events-none z-[1] opacity-65 dark:opacity-85"
            style={{
              right: `${Math.max(12, houseRight + houseW * 0.34)}px`,
              top: `${Math.max(20, houseTop + houseH * 0.44)}px`,
              width: `${isMobile ? 128 : 200}px`,
              height: `${isMobile ? 112 : 175}px`,
              background:
                'radial-gradient(circle, rgba(255, 194, 102, 0.46) 0%, rgba(255, 138, 31, 0.16) 52%, transparent 78%)',
            }}
          />

          {/* Original building restored via transparent PNG cutout — zero white box in Light or Dark Mode */}
          <img
            src={arrivalModernHomeCutout}
            alt="Original modern residence with illuminated amber entrance connected directly to the arrival road"
            loading="lazy"
            decoding="async"
            className="alb-impact-home-cutout absolute pointer-events-none select-none z-[3]"
            style={{
              right: `${houseRight}px`,
              top: `${houseTop}px`,
              width: `${houseW}px`,
              height: `${houseH}px`,
            }}
          />

          {/* Horizontal road, landscaping, street lamps & scroll-driven Omni ambulance */}
          <svg
            viewBox={`0 0 ${size.w} ${size.h}`}
            aria-hidden="true"
            className="relative z-[4] block w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="homeRoadAsphalt" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1B2433" />
                <stop offset="50%" stopColor="#2A3447" />
                <stop offset="100%" stopColor="#1B2433" />
              </linearGradient>

              <radialGradient id="homeDoorGlow" cx="50%" cy="35%" r="75%">
                <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.58" />
                <stop offset="55%" stopColor="#FF9F2E" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#FF9F2E" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="homeBeamGrad" cx="50%" cy="100%" r="85%">
                <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.62" />
                <stop offset="55%" stopColor="#FFE599" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="homeLampHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.92" />
                <stop offset="38%" stopColor="#FFBC42" stopOpacity="0.40" />
                <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="homeTreeBright" cx="35%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#7FD34A" />
                <stop offset="58%" stopColor="#459326" />
                <stop offset="100%" stopColor="#214E14" />
              </radialGradient>
              <radialGradient id="homeTreeRich" cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#66BD38" />
                <stop offset="58%" stopColor="#347A1E" />
                <stop offset="100%" stopColor="#193F10" />
              </radialGradient>
              <radialGradient id="homeTreeDeep" cx="36%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#52A52C" />
                <stop offset="60%" stopColor="#286418" />
                <stop offset="100%" stopColor="#13330D" />
              </radialGradient>
            </defs>

            {/* Grounded soft drop shadow beneath the road verge */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#040812"
              strokeOpacity="0.16"
              strokeWidth={grassVergeW + 14}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Soft green landscaped grass verge grounding the road naturally */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#2C681B"
              strokeOpacity="0.34"
              strokeWidth={grassVergeW}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Outer slate apron (matches Hero road grammar) */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#B4C2D4"
              strokeWidth={outerCurbW}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Crisp light concrete curb */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#E6EDF6"
              strokeWidth={curbW}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Cohesive warm amber shoulder trim */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={shoulderRimW}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Crisp dark asphalt lane extending solid from far left */}
            <path
              d={roadPathD}
              fill="none"
              stroke="url(#homeRoadAsphalt)"
              strokeWidth={asphaltW}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Subtle center tire track sheen */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#0F1520"
              strokeWidth={Math.round(asphaltW * 0.54)}
              strokeLinecap="butt"
              strokeLinejoin="round"
              opacity="0.26"
            />

            {/* Crisp white dashed lane divider */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#F8FAFC"
              strokeOpacity="0.86"
              strokeWidth="2.4"
              strokeDasharray="13 14"
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Landscaped verge trees grounding the road corridor */}
            <g className="opacity-85 dark:opacity-90">
              {trees.map((tree, idx) => {
                const fill =
                  tree.shade === 'bright'
                    ? 'url(#homeTreeBright)'
                    : tree.shade === 'rich'
                      ? 'url(#homeTreeRich)'
                      : 'url(#homeTreeDeep)';
                return (
                  <g key={idx}>
                    <circle cx={tree.x + 2} cy={tree.y + 4} r={tree.r} fill="#081408" opacity="0.28" />
                    <circle cx={tree.x} cy={tree.y} r={tree.r} fill={fill} />
                    <circle
                      cx={tree.x - tree.r * 0.24}
                      cy={tree.y - tree.r * 0.24}
                      r={tree.r * 0.48}
                      fill="#A9F05B"
                      opacity="0.20"
                    />
                  </g>
                );
              })}
            </g>

            {/* Subtle boulevard lamps along the road edge */}
            <g className="alb-impact-lamps">
              {lamps.map((lamp, idx) => (
                <g key={idx}>
                  <circle
                    cx={lamp.x}
                    cy={lamp.y}
                    r="14"
                    fill="url(#homeLampHalo)"
                    className="alb-lamp-glow"
                    style={{ animationDelay: lamp.delay }}
                  />
                  <circle cx={lamp.x} cy={lamp.y} r="2.6" fill="#FFF7D6" />
                </g>
              ))}
            </g>

            {/* Warm amber glow at the stone doorway threshold */}
            <ellipse
              cx={doorX}
              cy={doorY - 2}
              rx={isMobile ? 30 : 48}
              ry={isMobile ? 16 : 26}
              fill="url(#homeDoorGlow)"
            />

            {/* Geometry-only centerline sampled by JS for ambulance motion */}
            <path ref={routeRef} d={roadPathD} fill="none" stroke="none" />

            {/* Original scroll-driven Omni ambulance gliding left-to-right to the glowing entrance */}
            <g ref={ambRef}>
              <g transform={`scale(${ambScale})`}>
                <ellipse cx="0" cy="2" rx="15" ry="26" fill="#040812" opacity="0.38" />
                <polygon points="-7,-19 -16,-48 0,-48 -1,-19" fill="url(#homeBeamGrad)" />
                <polygon points="7,-19 16,-48 0,-48 1,-19" fill="url(#homeBeamGrad)" />
                <circle cx="-6" cy="-5" r="8" fill="#F52235" className="alb-siren-red" />
                <circle cx="6" cy="-5" r="8" fill="#1677F2" className="alb-siren-blue" />
                <image
                  href={uploadedOmniTopdown}
                  x="-16"
                  y="-26"
                  width="32"
                  height="52"
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>
            </g>
          </svg>

          {/* Subtle bottom edge meeting the Final CTA navy section cleanly */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-slate-300/75 dark:bg-[#1E3A5F]/65 z-[5]"
          />
        </div>
      </div>
    </div>
  );
}
