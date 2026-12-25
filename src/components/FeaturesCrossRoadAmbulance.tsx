import { useEffect, useRef, useState } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';

/**
 * Purely decorative, non-interactive sweeping right-to-left road + scroll-driven
 * ambulance for the `id="features"` section.
 *
 * Layering contract (guaranteed zero layout or interaction impact):
 * - BOTH the road AND the ambulance sit strictly on `z-[1]` BEHIND the `#features`
 *   content cards (`z-10`) so the vehicle glides cleanly underneath card edges
 *   and NEVER overlaps text or buttons.
 * - Sweeps in gracefully from the top-right edge under `#how-it-works` (`z-20`),
 *   makes a clear sweeping right-to-left turn in the open band below the section
 *   heading, runs straight down the left margin, and disappears cleanly UNDER
 *   `#experiences` (`z-20`).
 */

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function buildTurningRoadPath(w: number, h: number): string {
  // Hug outer margins closely so the full lane stays visible along desktop gutters
  const rightX = Math.max(w - 50, w * 0.935);
  const leftX = Math.min(50, w * 0.065);
  // Sweeping horizontal bend sits cleanly in the open band between heading and cards
  const turnY = Math.min(278, Math.max(204, h * 0.22));
  const r = Math.min(108, Math.max(66, (rightX - leftX) * 0.12));

  return [
    `M ${rightX.toFixed(1)} -70`,
    `L ${rightX.toFixed(1)} ${(turnY - r).toFixed(1)}`,
    `Q ${rightX.toFixed(1)} ${turnY.toFixed(1)} ${(rightX - r).toFixed(1)} ${turnY.toFixed(1)}`,
    `L ${(leftX + r).toFixed(1)} ${turnY.toFixed(1)}`,
    `Q ${leftX.toFixed(1)} ${turnY.toFixed(1)} ${leftX.toFixed(1)} ${(turnY + r).toFixed(1)}`,
    `L ${leftX.toFixed(1)} ${(h + 80).toFixed(1)}`,
  ].join(' ');
}

export function FeaturesCrossRoadAmbulance() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const routePathRef = useRef<SVGPathElement | null>(null);
  const ambGroupRef = useRef<SVGGElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 1440, h: 1180 });

  useEffect(() => {
    const sectionEl = containerRef.current?.closest('section');
    if (!sectionEl) return;

    const measure = () => {
      const w = Math.max(1024, Math.round(sectionEl.clientWidth || 1440));
      const h = Math.max(600, Math.round(sectionEl.clientHeight || 1180));
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(sectionEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    const routeEl = routePathRef.current;
    const ambEl = ambGroupRef.current;
    const sectionEl = containerRef.current?.closest('section');
    if (!routeEl || !ambEl || !sectionEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();
    if (!totalLen || totalLen < 10) return;

    const samplePoseAtDist = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);
      const span = 14;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    const computeTargetDist = () => {
      if (prefersReduced) {
        return totalLen * 0.36;
      }

      const rect = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      const startTop = vh * 0.88;
      const endTop = -(rect.height - vh * 0.25);
      const raw = (startTop - rect.top) / Math.max(1, startTop - endTop);
      const progress = Math.max(0, Math.min(1, raw));

      return progress * totalLen;
    };

    let lastScrollY = window.scrollY || 0;
    let facingForward = true;
    let targetDist = computeTargetDist();
    let currentDist = targetDist;
    let currentAngle = samplePoseAtDist(currentDist).forwardAngle;
    let rafId: number | null = null;
    let lastTs: number | null = null;

    const applyTransform = (dist: number, angleDeg: number) => {
      const { x, y } = samplePoseAtDist(dist);
      ambEl.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
      );
      ambEl.setAttribute('opacity', '1');
    };

    const step = (ts: number) => {
      if (prefersReduced) {
        currentDist = targetDist;
        currentAngle = samplePoseAtDist(currentDist).forwardAngle;
        applyTransform(currentDist, currentAngle);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const posAlpha = 1 - Math.exp(-10.5 * dtSec);
      const rotAlpha = 1 - Math.exp(-8.0 * dtSec);

      const dd = targetDist - currentDist;
      currentDist += dd * posAlpha;

      const pose = samplePoseAtDist(currentDist);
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
  }, [box.w, box.h]);

  const roadPathD = buildTurningRoadPath(box.w, box.h);

  const rightX = Math.max(box.w - 50, box.w * 0.935);
  const leftX = Math.min(50, box.w * 0.065);
  const turnY = Math.min(278, Math.max(204, box.h * 0.22));

  const trees = [
    { x: rightX - 42, y: Math.max(58, turnY - 122), r: 13 },
    { x: rightX - 40, y: Math.max(116, turnY - 58), r: 11 },
    { x: leftX - 34, y: turnY + 140, r: 12 },
    { x: leftX - 34, y: turnY + 340, r: 14 },
    { x: leftX - 34, y: turnY + 560, r: 12 },
    { x: leftX - 34, y: turnY + 760, r: 13 },
  ].filter((t) => t.x > -18 && t.y < box.h - 20);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden lg:block absolute inset-0 pointer-events-none select-none overflow-hidden z-[1]"
    >
      <svg
        viewBox={`0 0 ${box.w} ${box.h}`}
        className="block w-full h-full"
      >
        <defs>
          <linearGradient id="featRoadAsphalt" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A3342" />
            <stop offset="50%" stopColor="#222A38" />
            <stop offset="100%" stopColor="#1C222E" />
          </linearGradient>
          <radialGradient id="featTreeGrad" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#7FD63D" />
            <stop offset="65%" stopColor="#3B871E" />
            <stop offset="100%" stopColor="#1D4A0F" />
          </radialGradient>
          <radialGradient id="featBeamGrad" cx="50%" cy="100%" r="85%">
            <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.5" />
            <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
          </radialGradient>
          <filter id="featAmbShadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="1.5" dy="3" stdDeviation="3.5" floodColor="#040812" floodOpacity="0.48" />
          </filter>
        </defs>

        {/* Soft shoulder halo */}
        <path
          d={roadPathD}
          fill="none"
          stroke="#CBD5E1"
          strokeOpacity="0.42"
          strokeWidth="68"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ground shadow */}
        <path
          d={roadPathD}
          fill="none"
          stroke="#0F172A"
          strokeOpacity="0.10"
          strokeWidth="50"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Light concrete curb */}
        <path
          d={roadPathD}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="44"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp asphalt lane */}
        <path
          d={roadPathD}
          fill="none"
          stroke="url(#featRoadAsphalt)"
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Dashed lane divider */}
        <path
          d={roadPathD}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.72"
          strokeWidth="2.2"
          strokeDasharray="10 13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Gentle accent greenery */}
        {trees.map((t, i) => (
          <g key={i} opacity="0.88">
            <circle cx={t.x + 2} cy={t.y + 3} r={t.r} fill="#0F172A" fillOpacity="0.14" />
            <circle cx={t.x} cy={t.y} r={t.r} fill="url(#featTreeGrad)" />
          </g>
        ))}

        {/* Geometry-only centerline sampled by JS */}
        <path ref={routePathRef} d={roadPathD} fill="none" stroke="none" />

        {/* Ambulance rendered inside the SAME z-[1] layer so it ALWAYS glides strictly BEHIND cards */}
        <g ref={ambGroupRef} opacity="1" filter="url(#featAmbShadow)">
          <polygon points="-7,-19 -16,-48 0,-48 -1,-19" fill="url(#featBeamGrad)" />
          <polygon points="7,-19 16,-48 0,-48 1,-19" fill="url(#featBeamGrad)" />
          <circle cx="-6" cy="-5" r="8" fill="#F52235" fillOpacity="0.34" />
          <circle cx="6" cy="-5" r="8" fill="#1677F2" fillOpacity="0.34" />
          <image
            href={uploadedOmniTopdown}
            x="-16"
            y="-26"
            width="32"
            height="52"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      </svg>
    </div>
  );
}
