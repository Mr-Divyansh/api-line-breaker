import { useEffect, useRef } from 'react';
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

const VERGE_TREES: Array<{ x: number; y: number; r: number; shade: 'bright' | 'rich' | 'deep' }> = [
  { x: 184, y: 264, r: 14, shade: 'rich' },
  { x: 188, y: 342, r: 15, shade: 'bright' },
  { x: 186, y: 422, r: 14, shade: 'deep' },
  { x: 188, y: 506, r: 15, shade: 'rich' },
  { x: 186, y: 588, r: 14, shade: 'bright' },
  { x: 188, y: 672, r: 15, shade: 'deep' },
  { x: 186, y: 754, r: 14, shade: 'rich' },
  { x: 188, y: 838, r: 15, shade: 'bright' },
  { x: 72, y: 320, r: 13, shade: 'deep' },
  { x: 70, y: 418, r: 14, shade: 'rich' },
  { x: 72, y: 520, r: 13, shade: 'bright' },
  { x: 70, y: 622, r: 14, shade: 'deep' },
  { x: 72, y: 724, r: 13, shade: 'rich' },
  { x: 70, y: 826, r: 14, shade: 'bright' },
];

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

    const computeTargetDist = () => {
      if (prefersReduced) {
        return totalLen * 0.42;
      }

      const rect = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      // Progress runs smoothly from 0 (right as #solution enters the bottom of viewport)
      // through 0.55 (mid-section beside the phone mockup) to 1.0 (driving cleanly UNDER #how-it-works).
      const startTop = vh * 0.92;
      const endTop = -Math.max(260, rect.height * 0.52);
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

      // Frame-rate-independent velvety damping matching the hero ambulance
      const posAlpha = 1 - Math.exp(-11.5 * dtSec);
      const rotAlpha = 1 - Math.exp(-8.5 * dtSec);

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
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden lg:block absolute top-0 bottom-0 right-0 w-[132px] xl:w-[162px] 2xl:w-[216px] pointer-events-none select-none overflow-hidden z-[2]"
      style={{
        maskImage:
          'linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 82%, rgba(0,0,0,0) 100%)',
        WebkitMaskImage:
          'linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 82%, rgba(0,0,0,0) 100%)',
      }}
    >
      {/* No bottom fade mask so the road and ambulance visibly pass UNDER "#how-it-works" */}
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
            <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.9" />
            <stop offset="40%" stopColor="#FFBC42" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="solTreeBright" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#8DE043" />
            <stop offset="60%" stopColor="#489C21" />
            <stop offset="100%" stopColor="#235714" />
          </radialGradient>
          <radialGradient id="solTreeRich" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#65BE30" />
            <stop offset="65%" stopColor="#357A1A" />
            <stop offset="100%" stopColor="#1D4710" />
          </radialGradient>
          <radialGradient id="solTreeDeep" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#4E9E25" />
            <stop offset="65%" stopColor="#296114" />
            <stop offset="100%" stopColor="#16390C" />
          </radialGradient>

          <radialGradient id="solBeamGrad" cx="50%" cy="100%" r="85%">
            <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.5" />
            <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
          </radialGradient>

          <filter id="solAmbShadow" x="-45%" y="-45%" width="190%" height="190%">
            <feDropShadow dx="1.5" dy="3" stdDeviation="3.5" floodColor="#040812" floodOpacity="0.55" />
          </filter>
        </defs>

        {/* Soft verge base behind the right-edge asphalt lane */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#CBD5E1"
          strokeOpacity="0.45"
          strokeWidth="112"
          strokeLinecap="round"
        />

        {/* Subtle road shadow */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#0F172A"
          strokeOpacity="0.14"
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

        {/* Roadside trees matching hero aesthetic */}
        {VERGE_TREES.map((t, idx) => {
          const fill =
            t.shade === 'bright'
              ? 'url(#solTreeBright)'
              : t.shade === 'rich'
              ? 'url(#solTreeRich)'
              : 'url(#solTreeDeep)';
          return (
            <g key={idx}>
              <circle cx={t.x + 2} cy={t.y + 3} r={t.r} fill="#0F172A" fillOpacity="0.18" />
              <circle cx={t.x} cy={t.y} r={t.r} fill={fill} />
              <circle cx={t.x - t.r * 0.25} cy={t.y - t.r * 0.25} r={t.r * 0.38} fill="#B8F272" fillOpacity="0.22" />
            </g>
          );
        })}

        {/* Warm roadside lamp halos */}
        {ROAD_LAMPS.map((lamp, idx) => (
          <g key={idx}>
            <circle cx={lamp.x} cy={lamp.y} r="13" fill="url(#solLampHalo)" />
            <circle cx={lamp.x} cy={lamp.y} r="2.6" fill="#FFF8DC" />
          </g>
        ))}

        {/* Hidden geometry path sampled by JS for exact tangent & smooth curves */}
        <path ref={routePathRef} d={ROAD_PATH_ROUTE} fill="none" stroke="none" />

        {/* Scroll-driven top-down Maruti Omni ambulance (no interaction) */}
        <g ref={ambGroupRef} opacity="1" filter="url(#solAmbShadow)">
          {/* Soft headlights pointing straight ahead */}
          <polygon points="-10,-24 -22,-60 0,-60 -2,-24" fill="url(#solBeamGrad)" />
          <polygon points="10,-24 22,-60 0,-60 2,-24" fill="url(#solBeamGrad)" />

          {/* Subtle emergency beacon glow */}
          <circle cx="-7" cy="-6" r="10" fill="#F52235" fillOpacity="0.34" />
          <circle cx="7" cy="-6" r="10" fill="#1677F2" fillOpacity="0.34" />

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
