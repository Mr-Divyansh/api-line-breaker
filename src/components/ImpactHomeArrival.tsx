import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import arrivalModernHome from '../assets/images/arrival_modern_home_1798231204214.jpg';

/**
 * Final destination strip at the bottom of `#impact` (directly above the
 * Final CTA & Footer), mirroring the Hero Hospital scene on the opposite edge:
 *
 * - Hero (top-left): Hospital flush left-edge -> road exits downward from its glowing door.
 * - Impact (bottom-right): Crisp solid asphalt road enters straight from the left edge
 *   (no fog/fade), sweeps gracefully downward, and curves smoothly UP right into the
 *   glowing amber double-door entrance of the modern family home flush against the right edge.
 * - Zero floating green sphere trees, zero shadow boxes, zero dark overlap on the house.
 */

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function buildHomeSceneGeometry(w: number, h: number) {
  const isMobile = w < 640;
  const isTablet = w >= 640 && w < 1024;

  // Mirror the Hero Hospital proportion: bold, grounded miniature building flush on the right edge
  const houseW = isMobile ? 210 : isTablet ? 300 : 376;
  const houseH = Math.round(houseW * 0.75); // exact 4:3 asset aspect ratio
  const houseRight = isMobile ? -18 : isTablet ? -22 : -26;
  const houseTop = Math.round(h - houseH + (isMobile ? 16 : 24));
  const houseLeft = w - houseRight - houseW;

  // Exact stone threshold center of arrival_modern_home_1798231204214.jpg (~41% x, ~84% y)
  const doorX = Math.round(houseLeft + houseW * 0.415);
  const doorY = Math.round(houseTop + houseH * 0.86);

  // Road enters solid from far-left edge, sweeps cleanly downward, then curves UP directly to the glowing door
  const startY = Math.round(isMobile ? 54 : 66);
  const dipY = Math.round(h - (isMobile ? 34 : 44));
  const curveStartX = Math.round(Math.max(120, doorX - (isMobile ? 96 : 165)));
  const entryEndX = Math.round(Math.max(90, curveStartX - (isMobile ? 60 : 120)));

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
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1280, h: 318 });

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth || 1280));
      const h = w < 640 ? 228 : w < 1024 ? 276 : 318;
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

    // Park cleanly outside the warm glowing front steps (just like the hero hospital ambulance)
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

    const computeTargetDist = () => {
      if (prefersReduced) return parkedDist;
      const rect = wrapEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      const startTop = vh * 1.02;
      const endTop = vh * 0.36;
      const raw = (startTop - rect.top) / Math.max(1, startTop - endTop);
      const progress = Math.max(0, Math.min(1, raw));

      // Smooth natural deceleration settling calmly outside the front doorway
      const eased = 1 - Math.pow(1 - progress, 2.05);
      return eased * parkedDist;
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

      const posAlpha = 1 - Math.exp(-11.5 * dtSec);
      const rotAlpha = 1 - Math.exp(-9.0 * dtSec);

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
      targetDist = computeTargetDist();
      kick();
    };

    applyTransform(currentDist, currentAngle);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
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
  const yellowRimW = isMobile ? 30 : 42;
  const asphaltW = isMobile ? 27 : 38;
  const ambScale = isMobile ? 0.86 : 1.04;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="relative mt-16 lg:mt-20 pt-5 bg-white border-t border-slate-200/70 select-none pointer-events-none overflow-hidden"
    >
      {/* Quiet editorial caption tying the journey together */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 text-[12px] font-medium text-[#64748B]">
        <span>Hospital to Home</span>
        <span className="hidden sm:inline text-[#475569]">
          Less time waiting. More time where you belong.
        </span>
      </div>

      {/* Full-width distortion-free arrival stage mirroring HeroRoadAmbulance on the right edge */}
      <div
        ref={stageRef}
        className="relative w-full h-[228px] sm:h-[276px] lg:h-[318px] bg-white overflow-hidden"
      >
        {/* Clean modern residence anchored flush right (pure white seamless blend, zero shadow box) */}
        <img
          src={arrivalModernHome}
          alt="Modern family home with glowing amber entrance"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute pointer-events-none select-none z-[2]"
          style={{
            right: `${houseRight}px`,
            top: `${houseTop}px`,
            width: `${houseW}px`,
            height: `${houseH}px`,
          }}
        />

        {/* Road & ambulance SVG overlay cleanly plugging straight into the glowing doorway steps */}
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="relative z-[4] block w-full h-full"
        >
          <defs>
            <linearGradient id="homeRoadAsphalt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1D2430" />
              <stop offset="52%" stopColor="#2A3342" />
              <stop offset="100%" stopColor="#1F2734" />
            </linearGradient>

            <radialGradient id="homeDoorGlow" cx="50%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.46" />
              <stop offset="55%" stopColor="#FFA93E" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFA93E" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="homeBeamGrad" cx="50%" cy="100%" r="85%">
              <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.54" />
              <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
            </radialGradient>

            <filter id="homeAmbShadow" x="-45%" y="-45%" width="190%" height="190%">
              <feDropShadow dx="0" dy="3" stdDeviation="3.4" floodColor="#040812" floodOpacity="0.46" />
            </filter>
          </defs>

          {/* Soft contact shadow beneath the curb */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#0F172A"
            strokeOpacity="0.10"
            strokeWidth={outerCurbW + 8}
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Outer subtle slate apron (matches Hero road grammar) */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#B6C3D4"
            strokeWidth={outerCurbW}
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Crisp light concrete curb */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#E3EAF2"
            strokeWidth={curbW}
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Warm subtle shoulder trim mirroring Hero road */}
          <path
            d={roadPathD}
            fill="none"
            stroke="#FFC233"
            strokeWidth={yellowRimW}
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
            stroke="#121720"
            strokeWidth={Math.round(asphaltW * 0.54)}
            strokeLinecap="butt"
            strokeLinejoin="round"
            opacity="0.22"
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
            rx={isMobile ? 28 : 42}
            ry={isMobile ? 16 : 24}
            fill="url(#homeDoorGlow)"
          />

          {/* Geometry-only centerline sampled by JS */}
          <path ref={routeRef} d={roadPathD} fill="none" stroke="none" />

          {/* Ambulance entering cleanly from far left and stopping outside the glowing doorway */}
          <g ref={ambRef} filter="url(#homeAmbShadow)">
            <g transform={`scale(${ambScale})`}>
              <polygon points="-7,-19 -16,-48 0,-48 -1,-19" fill="url(#homeBeamGrad)" />
              <polygon points="7,-19 16,-48 0,-48 1,-19" fill="url(#homeBeamGrad)" />
              <circle cx="-6" cy="-5" r="7.5" fill="#F52235" fillOpacity="0.32" />
              <circle cx="6" cy="-5" r="7.5" fill="#1677F2" fillOpacity="0.32" />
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
      </div>
    </div>
  );
}
