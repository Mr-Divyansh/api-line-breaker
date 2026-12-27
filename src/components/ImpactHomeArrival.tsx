import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import arrivalModernHome from '../assets/images/arrival_modern_home_1798231204214.jpg';
import { computeArrivalProgress } from '../lib/scrollPhysics';

/**
 * Final destination strip at the bottom of `#impact` (directly above the
 * Final CTA & Footer), mirroring the Hero Hospital scene on the opposite edge:
 *
 * - Hero (top-left): Hospital flush left-edge -> road exits downward from its glowing door.
 * - Impact (bottom-right): Crisp solid asphalt road enters straight from the left edge,
 *   sweeps gracefully downward, and curves smoothly UP right into the glowing amber
 *   entrance of the modern family home flush against the right edge.
 */

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function buildHomeSceneGeometry(w: number, h: number) {
  const isMobile = w < 640;
  const isTablet = w >= 640 && w < 1024;

  // Mirror the Hero Hospital proportion: grounded miniature building flush on the right edge
  const houseW = isMobile ? 216 : isTablet ? 308 : 386;
  const houseH = Math.round(houseW * 0.75); // exact 4:3 asset aspect ratio
  const houseRight = isMobile ? -18 : isTablet ? -22 : -26;
  const houseTop = Math.round(h - houseH + (isMobile ? 8 : 12));
  const houseLeft = w - houseRight - houseW;

  // Exact stone threshold center of arrival_modern_home_1798231204214.jpg (~41.5% x, ~86% y)
  const doorX = Math.round(houseLeft + houseW * 0.415);
  const doorY = Math.round(houseTop + houseH * 0.86);

  // Road enters solid from far-left edge, sweeps cleanly downward, then curves UP directly to the glowing door
  const startY = Math.round(isMobile ? 54 : 68);
  const dipY = Math.round(h - (isMobile ? 42 : 58));
  const curveStartX = Math.round(Math.max(120, doorX - (isMobile ? 96 : 168)));
  const entryEndX = Math.round(Math.max(90, curveStartX - (isMobile ? 60 : 128)));

  const roadPathD = [
    `M -40 ${startY}`,
    `C ${Math.round(entryEndX * 0.34)} ${startY}, ${Math.round(entryEndX * 0.56)} ${dipY}, ${entryEndX} ${dipY}`,
    `L ${curveStartX} ${dipY}`,
    `Q ${doorX} ${dipY} ${doorX} ${Math.min(dipY - 8, doorY + (isMobile ? 10 : 14))}`,
    `L ${doorX} ${doorY - (isMobile ? 6 : 8)}`,
  ].join(' ');

  return {
    isMobile,
    houseW,
    houseH,
    houseRight,
    houseTop,
    doorX,
    doorY,
    dipY,
    roadPathD,
  };
}

export function ImpactHomeArrival() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const routeRef = useRef<SVGPathElement | null>(null);
  const ambRef = useRef<SVGGElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1280, h: 324 });

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth || 1280));
      const h = w < 640 ? 232 : w < 1024 ? 280 : 324;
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

  useEffect(() => {
    const wrapEl = wrapRef.current;
    const routeEl = routeRef.current;
    const ambEl = ambRef.current;
    if (!wrapEl || !routeEl || !ambEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();
    if (!totalLen || totalLen < 20) return;

    // Park cleanly outside the warm glowing front steps (mirroring the Hero hospital ambulance)
    const parkedDist = Math.max(0, totalLen - (size.w < 640 ? 28 : 42));

    const samplePose = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);
      const span = 12;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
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

      // Starts visibly entering from the left side as soon as the band appears in view,
      // travels steadily across the road curve, and settles right at the glowing doorway.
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

      // High-response frame-rate-independent tracking synchronized with smooth scroll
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
  } = buildHomeSceneGeometry(size.w, size.h);

  const outerCurbW = isMobile ? 42 : 58;
  const curbW = isMobile ? 36 : 50;
  const shoulderRimW = isMobile ? 30 : 42;
  const asphaltW = isMobile ? 27 : 38;
  const ambScale = isMobile ? 0.88 : 1.06;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="alb-impact-stage relative mt-14 lg:mt-16 pt-5 bg-gradient-to-b from-[#F4F7FC] via-[#FAFCFE] to-[#F1F5FA] select-none pointer-events-none overflow-hidden transition-colors duration-300"
    >
      {/* Subtle architectural top divider tying the Impact grid into the arrival journey */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200/75 dark:border-[#2B3B52] text-[12px] font-medium text-[#475569]">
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

      {/* Full-width distortion-free arrival stage mirroring HeroRoadAmbulance on the right edge */}
      <div
        ref={stageRef}
        className="relative w-full h-[232px] sm:h-[280px] lg:h-[324px] overflow-hidden dark:bg-gradient-to-b dark:from-[#E5ECF5] dark:via-[#F4F7FC] dark:to-[#E2EBF6] dark:border-y dark:border-[#2B3B52]"
      >
        {/* Subtle horizon dot matrix texture fading smoothly upward */}
        <div
          className="absolute inset-0 opacity-[0.28]"
          style={{
            backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.85) 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.85) 100%)',
          }}
        />

        {/* Warm ambient porch light halo anchored softly behind the home entrance */}
        <div
          className="absolute rounded-full blur-2xl opacity-55 z-[1]"
          style={{
            right: `${Math.max(18, houseRight + houseW * 0.34)}px`,
            top: `${Math.max(24, houseTop + houseH * 0.42)}px`,
            width: `${isMobile ? 120 : 185}px`,
            height: `${isMobile ? 110 : 165}px`,
            background:
              'radial-gradient(circle, rgba(255, 194, 102, 0.48) 0%, rgba(255, 138, 31, 0.14) 55%, transparent 78%)',
          }}
        />

        {/* Clean modern residence blended seamlessly via mix-blend-multiply in both Light and Dark modes */}
        <img
          src={arrivalModernHome}
          alt="Modern family home with glowing amber entrance"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute pointer-events-none select-none z-[2] mix-blend-multiply"
          style={{
            right: `${houseRight}px`,
            top: `${houseTop}px`,
            width: `${houseW}px`,
            height: `${houseH}px`,
            maskImage:
              'linear-gradient(to right, transparent 0%, black 14%, black 100%), linear-gradient(to bottom, transparent 0%, black 12%, black 100%)',
            maskComposite: 'intersect',
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 14%, black 100%), linear-gradient(to bottom, transparent 0%, black 12%, black 100%)',
            WebkitMaskComposite: 'source-in',
          }}
        />

        {/* Road & ambulance SVG overlay cleanly plugging straight into the glowing doorway steps */}
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="relative z-[4] block w-full h-full"
        >
          <defs>
            <linearGradient id="homeRoadAsphalt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1A2230" />
              <stop offset="52%" stopColor="#273142" />
              <stop offset="100%" stopColor="#1B2433" />
            </linearGradient>

            <radialGradient id="homeDoorGlow" cx="50%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.52" />
              <stop offset="55%" stopColor="#FF9F2E" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FF9F2E" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="homeBeamGrad" cx="50%" cy="100%" r="85%">
              <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.58" />
              <stop offset="55%" stopColor="#FFE599" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
            </radialGradient>

          </defs>

          {/* Soft ambient ground shadow beneath the curb */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#0F172A"
            strokeOpacity="0.09"
            strokeWidth={outerCurbW + 14}
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Outer subtle slate apron (matches Hero road grammar) */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#BCC9DA"
            strokeWidth={outerCurbW}
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Crisp light concrete curb */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#E8EEF6"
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

          {/* Crisp dark asphalt lane starting solid straight from left edge */}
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
            strokeOpacity="0.82"
            strokeWidth="2.4"
            strokeDasharray="13 14"
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Soft warm amber glow right at the stone doorway threshold */}
          <ellipse
            cx={doorX}
            cy={doorY - 2}
            rx={isMobile ? 30 : 46}
            ry={isMobile ? 17 : 26}
            fill="url(#homeDoorGlow)"
          />

          {/* Geometry-only centerline sampled by JS */}
          <path ref={routeRef} d={roadPathD} fill="none" stroke="none" />

          {/* Ambulance entering visibly from far left and gliding smoothly to the glowing doorway */}
          <g ref={ambRef}>
            <g transform={`scale(${ambScale})`}>
              <ellipse cx="0" cy="2" rx="15" ry="26" fill="#040812" opacity="0.34" />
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

        {/* Crisp hairline bottom edge meeting the dark navy CTA seamlessly */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-slate-300/75 z-[5]" />
      </div>
    </div>
  );
}
