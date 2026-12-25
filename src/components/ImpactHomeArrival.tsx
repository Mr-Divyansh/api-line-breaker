import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import modernPatientResidence from '../assets/images/modern_patient_residence_1798230605466.jpg';

/**
 * Final destination strip at the bottom of `#impact` (directly above the
 * Final CTA & Footer). Completes the home-page ambulance story:
 *
 * - Crisp solid asphalt road enters cleanly from the far-left edge (no fog/fade).
 * - Clean, tree-free highway with subtle concrete curbs and dashed centerline.
 * - As the user scrolls down through `#impact`, the ambulance glides smoothly
 *   left -> right and parks gently right outside the modern villa's stone steps
 *   with zero overlap or dark shadows crossing the house.
 * - Scrolling back UP smoothly rotates the ambulance 180° and drives back left.
 */

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function buildArrivalGeometry(w: number, h: number) {
  const isMobile = w < 640;
  const isTablet = w >= 640 && w < 1024;
  const houseW = isMobile ? 168 : isTablet ? 236 : 292;
  const rightPad = isMobile ? 10 : isTablet ? 24 : Math.max(48, Math.round(w * 0.06));
  const houseRight = rightPad;
  // Road terminates cleanly right beside the front walkway edge of the villa
  const roadEndX = Math.max(120, w - houseRight - houseW + (isMobile ? 4 : 8));
  const laneY = Math.round(h - (isMobile ? 42 : 52));
  const midY = Math.round(laneY - (isMobile ? 14 : 22));

  const pathD = [
    `M -40 ${laneY}`,
    `C ${Math.round(roadEndX * 0.24)} ${laneY}, ${Math.round(roadEndX * 0.34)} ${midY}, ${Math.round(roadEndX * 0.56)} ${midY}`,
    `C ${Math.round(roadEndX * 0.76)} ${midY}, ${Math.round(roadEndX * 0.86)} ${laneY}, ${roadEndX} ${laneY}`,
  ].join(' ');

  return { houseW, houseRight, roadEndX, laneY, pathD, isMobile };
}

export function ImpactHomeArrival() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const routeRef = useRef<SVGPathElement | null>(null);
  const ambRef = useRef<SVGGElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1280, h: 218 });

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const w = Math.max(320, Math.round(el.clientWidth || 1280));
      const h = w < 640 ? 156 : w < 1024 ? 192 : 224;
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

    // Stop cleanly right outside the stone courtyard steps without overlapping the villa
    const parkedOffset = size.w < 640 ? 34 : 46;
    const parkedDist = Math.max(0, totalLen - parkedOffset);

    const samplePose = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);
      const span = 12;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      // uploadedOmniTopdown nose points UP natively -> +90° aligns with path tangent
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    const computeTargetDist = () => {
      if (prefersReduced) return parkedDist;
      const rect = wrapEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      const startTop = vh * 1.02;
      const endTop = vh * 0.44;
      const raw = (startTop - rect.top) / Math.max(1, startTop - endTop);
      const progress = Math.max(0, Math.min(1, raw));

      // Gentle deceleration curve as the ambulance arrives outside the house entrance
      const eased = 1 - Math.pow(1 - progress, 2.15);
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

      const posAlpha = 1 - Math.exp(-11.0 * dtSec);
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

  const { houseW, houseRight, roadEndX, laneY, pathD, isMobile } = buildArrivalGeometry(
    size.w,
    size.h,
  );
  const curbWidth = isMobile ? 38 : 48;
  const asphaltWidth = isMobile ? 30 : 38;
  const ambScale = isMobile ? 0.86 : 1;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="relative mt-14 lg:mt-20 pt-6 bg-white border-t border-slate-200/70 select-none pointer-events-none overflow-hidden"
    >
      {/* Subtle quiet story note connecting Hospital -> Home */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 mb-2 text-[12px] font-medium text-[#64748B]">
        <span className="inline-flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#16A36A]" />
          From Hospital Queue to Home
        </span>
        <span className="hidden sm:inline text-[#475569]">
          Less time waiting. More time where you belong.
        </span>
      </div>

      {/* Distortion-free full-width arrival stage: solid road from left edge straight to modern villa */}
      <div
        ref={stageRef}
        className="relative w-full h-[156px] sm:h-[192px] lg:h-[224px] bg-white"
      >
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="block w-full h-full"
        >
          <defs>
            <linearGradient id="homeRoadAsphalt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1D2430" />
              <stop offset="55%" stopColor="#262F3E" />
              <stop offset="100%" stopColor="#212936" />
            </linearGradient>
            <radialGradient id="homeBeamGrad" cx="50%" cy="100%" r="85%">
              <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.54" />
              <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
            </radialGradient>
            <filter id="homeAmbShadow" x="-45%" y="-45%" width="190%" height="190%">
              <feDropShadow dx="0" dy="3" stdDeviation="3.2" floodColor="#040812" floodOpacity="0.46" />
            </filter>
          </defs>

          {/* Subtle clean curb apron beneath road ending flush before the house */}
          <path
            d={pathD}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth={curbWidth + 4}
            strokeLinecap="butt"
          />

          {/* Crisp light concrete curb */}
          <path
            d={pathD}
            fill="none"
            stroke="#E5EBF3"
            strokeWidth={curbWidth}
            strokeLinecap="butt"
          />

          {/* Crisp dark asphalt highway lane */}
          <path
            d={pathD}
            fill="none"
            stroke="url(#homeRoadAsphalt)"
            strokeWidth={asphaltWidth}
            strokeLinecap="butt"
          />

          {/* Crisp dashed lane divider */}
          <path
            d={pathD}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.72"
            strokeWidth="2.1"
            strokeDasharray="12 14"
            strokeLinecap="round"
          />

          {/* Clean driveway entrance stop strip meeting the villa walkway */}
          <rect
            x={roadEndX - 10}
            y={laneY - asphaltWidth / 2}
            width="10"
            height={asphaltWidth}
            fill="#E5EBF3"
            fillOpacity="0.88"
          />

          {/* Geometry-only centerline sampled by JS */}
          <path ref={routeRef} d={pathD} fill="none" stroke="none" />

          {/* Ambulance gliding cleanly straight from far left edge to outside the villa */}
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

        {/* Clean architectural 3D isometric modern residence sitting seamlessly on pure white beside the road end */}
        <div
          className="absolute bottom-0 pointer-events-none select-none z-10"
          style={{
            right: `${houseRight}px`,
            width: `${houseW}px`,
          }}
        >
          <img
            src={modernPatientResidence}
            alt="Modern patient home with warm glowing windows"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="block w-full h-auto"
          />
        </div>
      </div>
    </div>
  );
}
