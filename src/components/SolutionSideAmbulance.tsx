import { useEffect, useRef } from 'react';
import { createScrollDirectionState, updateScrollDirection } from '../lib/smoothScroll';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';

/**
 * Purely decorative, non-interactive right-side road + scroll-driven ambulance
 * overlay for the "Our Solution" section.
 *
 * - Strictly `position: absolute`, `pointer-events-none`, low `z-[2]` behind the
 *   section's `z-10` UI so it NEVER moves, blocks, or alters the phone mockup,
 *   Queue Preview card, or any existing layout element.
 * - Sweeps gracefully in from the top-right edge as you scroll into `#solution`,
 *   tracks smoothly down the open right margin, and drives straight UNDER the
 *   white `#how-it-works` section below.
 * - Smoothly rotates 180° with damped inertia when scrolling back UP.
 */

const ROAD_PATH_VISUAL =
  'M 218 -140 L 218 40 Q 218 135 168 188 Q 128 230 128 310 L 128 1180';

const ROAD_PATH_ROUTE =
  'M 218 -90 L 218 40 Q 218 135 168 188 Q 128 230 128 310 L 128 1120';

const SVG_VIEWBOX_W = 240;
const SVG_VIEWBOX_H = 920;

const ROAD_LAMPS: Array<{ x: number; y: number }> = [
  { x: 186, y: 120 },
  { x: 84, y: 262 },
  { x: 172, y: 464 },
  { x: 84, y: 668 },
  { x: 172, y: 800 },
];

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function SolutionSideAmbulance() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const routePathRef = useRef<SVGPathElement | null>(null);
  const ambGroupRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const containerEl = containerRef.current;
    const routeEl = routePathRef.current;
    const ambEl = ambGroupRef.current;
    const sectionEl = containerEl?.closest('section');
    if (!containerEl || !routeEl || !ambEl || !sectionEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();

    const samplePoseAtDist = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);

      // Guaranteed dead-straight alignment on the long straight right-edge lane
      if (p.y >= 310) {
        return { x: p.x, y: p.y, forwardAngle: 180 };
      }

      const span = 12;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    let cachedDocTop = sectionEl.getBoundingClientRect().top + (window.scrollY || 0);
    let cachedHeight = Math.max(1, sectionEl.offsetHeight);
    let cachedVh = window.innerHeight || 800;

    const syncCoords = () => {
      cachedDocTop = sectionEl.getBoundingClientRect().top + (window.scrollY || 0);
      cachedHeight = Math.max(1, sectionEl.offsetHeight);
      cachedVh = window.innerHeight || 800;
    };

    const computeTargetDist = () => {
      if (prefersReduced) {
        return totalLen * 0.42;
      }

      const rectTop = cachedDocTop - (window.scrollY || 0);
      const startTop = cachedVh * 0.96;
      const endTop = -Math.max(240, cachedHeight * 0.56);
      const raw = (startTop - rectTop) / Math.max(1, startTop - endTop);
      const progress = Math.max(0, Math.min(1, raw));

      return (0.11 + progress * 0.89) * totalLen;
    };

    const dirState = createScrollDirectionState(window.scrollY || 0);
    let facingForward = true;
    let targetDist = computeTargetDist();
    let currentDist = targetDist;
    let currentAngle = samplePoseAtDist(currentDist).forwardAngle;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let lastTransformAttr = '';

    const applyTransform = (dist: number, angleDeg: number) => {
      const { x, y } = samplePoseAtDist(dist);
      const nextAttr = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`;
      if (nextAttr !== lastTransformAttr) {
        lastTransformAttr = nextAttr;
        ambEl.setAttribute('transform', nextAttr);
      }
    };

    const step = (ts: number) => {
      if (document.hidden) {
        rafId = null;
        lastTs = null;
        return;
      }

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

      // High-response frame-rate-independent tracking aligned with smooth scroll
      const posAlpha = 1 - Math.exp(-23 * dtSec);
      const rotAlpha = 1 - Math.exp(-11.5 * dtSec);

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
      if (document.hidden) return;
      if (rafId === null) {
        lastTs = null;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onScroll = () => {
      const y = window.scrollY || 0;
      facingForward = updateScrollDirection(dirState, y, 16);
      targetDist = computeTargetDist();
      kick();
    };

    const onResize = () => {
      syncCoords();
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
        syncCoords();
        targetDist = computeTargetDist();
        kick();
      }
    };

    const settleTimer = window.setTimeout(syncCoords, 600);
    applyTransform(currentDist, currentAngle);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden lg:block absolute top-0 bottom-0 right-0 w-[132px] xl:w-[162px] 2xl:w-[216px] pointer-events-none select-none overflow-hidden z-[2]"
    >
      {/* No bottom or side fade mask so the road and ambulance visibly enter cleanly and pass UNDER "#how-it-works" */}
      <svg
        viewBox={`0 0 ${SVG_VIEWBOX_W} ${SVG_VIEWBOX_H}`}
        preserveAspectRatio="xMaxYMin slice"
        className="block w-full h-full"
      >
        <defs>
          <linearGradient id="solRoadAsphalt" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1F2632" />
            <stop offset="50%" stopColor="#2A3240" />
            <stop offset="100%" stopColor="#1C222D" />
          </linearGradient>

          <radialGradient id="solLampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.8" />
            <stop offset="40%" stopColor="#FFBC42" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="solBeamGrad" cx="50%" cy="100%" r="85%">
            <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.5" />
            <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
          </radialGradient>

        </defs>

        {/* Subtle road shadow */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#0F172A"
          strokeOpacity="0.12"
          strokeWidth="76"
          strokeLinecap="round"
        />

        {/* Light concrete outer curb */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="68"
          strokeLinecap="round"
        />

        {/* Crisp asphalt road surface */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="url(#solRoadAsphalt)"
          strokeWidth="58"
          strokeLinecap="round"
        />

        {/* Inner lane edge markings */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="50"
          strokeLinecap="round"
        />
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="url(#solRoadAsphalt)"
          strokeWidth="47"
          strokeLinecap="round"
        />

        {/* Dashed center lane divider */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.72"
          strokeWidth="2.8"
          strokeDasharray="12 14"
          strokeLinecap="round"
        />

        {/* Warm roadside lamp halos */}
        {ROAD_LAMPS.map((lamp, idx) => (
          <g key={idx} className="alb-lamp-glow" style={{ animationDelay: `${idx * 0.45}s` }}>
            <circle cx={lamp.x} cy={lamp.y} r="13" fill="url(#solLampHalo)" />
            <circle cx={lamp.x} cy={lamp.y} r="2.6" fill="#FFF8DC" />
          </g>
        ))}

        {/* Hidden geometry path sampled by JS for exact tangent & smooth curves */}
        <path ref={routePathRef} d={ROAD_PATH_ROUTE} fill="none" stroke="none" />

        {/* Scroll-driven top-down Maruti Omni ambulance (no interaction) */}
        <g ref={ambGroupRef} opacity="1">
          <ellipse cx="0" cy="3" rx="20" ry="33" fill="#040812" opacity="0.38" />
          {/* Soft headlights pointing straight ahead */}
          <polygon points="-10,-24 -22,-60 0,-60 -2,-24" fill="url(#solBeamGrad)" />
          <polygon points="10,-24 22,-60 0,-60 2,-24" fill="url(#solBeamGrad)" />

          {/* Subtle emergency beacon glow */}
          <circle cx="-7" cy="-6" r="10" fill="#F52235" className="alb-siren-red" />
          <circle cx="7" cy="-6" r="10" fill="#1677F2" className="alb-siren-blue" />

          <image
            href={uploadedOmniTopdown}
            x="-21"
            y="-34"
            width="42"
            height="68"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      </svg>
    </div>
  );
}
