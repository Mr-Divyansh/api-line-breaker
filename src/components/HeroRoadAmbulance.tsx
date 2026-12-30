import { useEffect, useRef } from 'react';
import { createScrollDirectionState, updateScrollDirection } from '../lib/smoothScroll';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import heroHospitalBuilding from '../assets/images/hero_hospital_building.webp';

/**
 * Seamless Hospital + U-Shaped Road + Scroll-Driven Ambulance scene.
 *
 * Key behavior:
 * - At scrollY = 0, the ambulance stands DEAD-STRAIGHT (180°) outside the hospital doors.
 * - On scroll DOWN, it smoothly tracks the screen right below the floating navbar,
 *   rounds the U-curve, and drives straight UNDER the white "The Problem" section.
 * - On scroll UP, it smoothly rotates 180° with damped inertia and drives back UP
 *   along the exact road centerline to the hospital entrance.
 * - Zero per-frame React re-renders; dynamically respects prefers-reduced-motion.
 */

const ROAD_PATH_VISUAL =
  'M 130 214 L 130 296 Q 130 364 214 374 Q 298 384 298 456 L 298 1520';

const ROAD_PATH_ROUTE =
  'M 130 246 L 130 296 Q 130 364 214 374 Q 298 384 298 456 L 298 1500';

const SVG_VIEWBOX_W = 400;
const SVG_VIEWBOX_H = 1280;
const HEADER_TOP_OFFSET = 72; // matches container top-[72px]

const TREES: Array<{ x: number; y: number; r: number; shade: 'bright' | 'rich' | 'deep' }> = [
  { x: 52, y: 298, r: 21, shade: 'rich' },
  { x: 46, y: 344, r: 19, shade: 'bright' },
  { x: 64, y: 394, r: 20, shade: 'deep' },
  { x: 108, y: 438, r: 18, shade: 'bright' },
  { x: 160, y: 452, r: 16, shade: 'rich' },
  { x: 206, y: 450, r: 15, shade: 'bright' },
  { x: 208, y: 294, r: 22, shade: 'rich' },
  { x: 244, y: 312, r: 15, shade: 'bright' },
  { x: 228, y: 262, r: 14, shade: 'deep' },
  { x: 236, y: 492, r: 18, shade: 'rich' },
  { x: 234, y: 552, r: 19, shade: 'bright' },
  { x: 236, y: 612, r: 18, shade: 'deep' },
  { x: 234, y: 672, r: 19, shade: 'rich' },
  { x: 236, y: 732, r: 18, shade: 'bright' },
  { x: 234, y: 792, r: 19, shade: 'deep' },
  { x: 236, y: 852, r: 18, shade: 'rich' },
  { x: 234, y: 912, r: 19, shade: 'bright' },
  { x: 236, y: 972, r: 18, shade: 'deep' },
  { x: 234, y: 1032, r: 19, shade: 'rich' },
  { x: 236, y: 1092, r: 18, shade: 'bright' },
  { x: 234, y: 1152, r: 19, shade: 'deep' },
  { x: 236, y: 1212, r: 18, shade: 'rich' },
  { x: 234, y: 1272, r: 19, shade: 'bright' },
  { x: 362, y: 458, r: 17, shade: 'deep' },
  { x: 364, y: 518, r: 18, shade: 'rich' },
  { x: 362, y: 578, r: 17, shade: 'bright' },
  { x: 364, y: 638, r: 18, shade: 'deep' },
  { x: 362, y: 698, r: 17, shade: 'rich' },
  { x: 364, y: 758, r: 18, shade: 'bright' },
  { x: 362, y: 818, r: 17, shade: 'deep' },
  { x: 364, y: 878, r: 18, shade: 'rich' },
  { x: 362, y: 938, r: 17, shade: 'bright' },
  { x: 364, y: 998, r: 18, shade: 'deep' },
  { x: 362, y: 1058, r: 17, shade: 'rich' },
  { x: 364, y: 1118, r: 18, shade: 'bright' },
  { x: 362, y: 1178, r: 17, shade: 'deep' },
  { x: 364, y: 1238, r: 18, shade: 'rich' },
];

const ROAD_LAMPS: Array<{ x: number; y: number; delay: string }> = [
  { x: 174, y: 322, delay: '0s' },
  { x: 248, y: 334, delay: '0.9s' },
  { x: 254, y: 540, delay: '1.8s' },
  { x: 344, y: 660, delay: '2.5s' },
  { x: 254, y: 820, delay: '1.3s' },
  { x: 344, y: 980, delay: '2.1s' },
  { x: 254, y: 1140, delay: '0.6s' },
];

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function HeroRoadAmbulance() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const routePathRef = useRef<SVGPathElement | null>(null);
  const ambGroupRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const containerEl = containerRef.current;
    const routeEl = routePathRef.current;
    const ambEl = ambGroupRef.current;
    const heroSection = containerEl?.closest('section');
    if (!containerEl || !routeEl || !ambEl || !heroSection) return;

    const motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReduced = motionQuery?.matches ?? false;

    const totalLen = routeEl.getTotalLength();

    // Monotonic (y -> dist) lookup table for crisp viewport tracking
    const SAMPLES = 320;
    const lutY = new Float64Array(SAMPLES + 1);
    const lutDist = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      const dist = (i / SAMPLES) * totalLen;
      lutDist[i] = dist;
      lutY[i] = routeEl.getPointAtLength(dist).y;
    }

    const distForSvgY = (targetY: number): number => {
      if (targetY <= lutY[0]) return lutDist[0];
      if (targetY >= lutY[SAMPLES]) return lutDist[SAMPLES];
      let lo = 0;
      let hi = SAMPLES;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (lutY[mid] <= targetY) lo = mid;
        else hi = mid;
      }
      const span = Math.max(0.0001, lutY[hi] - lutY[lo]);
      const frac = (targetY - lutY[lo]) / span;
      return lutDist[lo] + (lutDist[hi] - lutDist[lo]) * frac;
    };

    const parkedY = 280; // Straight vertical lane right outside hospital entrance doors
    const minDist = distForSvgY(parkedY);

    const samplePoseAtDist = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);

      // Guaranteed dead-straight (180°) on both straight vertical sections
      if (p.y <= 296 || p.y >= 456) {
        return { x: p.x, y: p.y, forwardAngle: 180 };
      }

      const span = 12;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    let cachedContW = containerEl.clientWidth || 238;
    let cachedContH = containerEl.clientHeight || 600;
    let cachedHeroH = Math.max(1, heroSection.offsetHeight * 0.85);
    let cachedHeroDocTop = heroSection.getBoundingClientRect().top + (window.scrollY || 0);

    const syncDims = () => {
      cachedContW = containerEl.clientWidth || 238;
      cachedContH = containerEl.clientHeight || 600;
      cachedHeroH = Math.max(1, heroSection.offsetHeight * 0.85);
      cachedHeroDocTop = heroSection.getBoundingClientRect().top + (window.scrollY || 0);
    };

    // Track the ambulance straight down the road using cached document coordinates
    const computeTargetDist = () => {
      if (prefersReduced) return minDist;

      const rectTop = cachedHeroDocTop - (window.scrollY || 0);
      const scale = Math.max(cachedContW / SVG_VIEWBOX_W, cachedContH / SVG_VIEWBOX_H);

      const naturalParkedScreenY = rectTop + HEADER_TOP_OFFSET + parkedY * scale;
      const desiredScreenY = Math.max(naturalParkedScreenY, 248);
      const rawSvgY = (desiredScreenY - (rectTop + HEADER_TOP_OFFSET)) / scale;

      const scrollProgress = Math.max(0, Math.min(1, -rectTop / cachedHeroH));
      const exitBoostSvgY = scrollProgress > 0.72 ? ((scrollProgress - 0.72) / 0.28) * 340 : 0;

      const maxSvgY = 1480;
      const clampedSvgY = Math.max(parkedY, Math.min(maxSvgY, rawSvgY + exitBoostSvgY));
      return distForSvgY(clampedSvgY);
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
        currentDist = minDist;
        currentAngle = 180;
        applyTransform(currentDist, currentAngle);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const posAlpha = 1 - Math.exp(-26 * dtSec);
      const rotAlpha = 1 - Math.exp(-12 * dtSec);

      const dd = targetDist - currentDist;
      currentDist += dd * posAlpha;

      const pose = samplePoseAtDist(currentDist);
      const desiredAngle = facingForward ? pose.forwardAngle : pose.forwardAngle + 180;
      const da = shortestAngleDelta(currentAngle, desiredAngle);
      currentAngle += da * rotAlpha;

      applyTransform(currentDist, currentAngle);

      if (Math.abs(dd) < 0.2 && Math.abs(da) < 0.12) {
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
      syncDims();
      targetDist = computeTargetDist();
      kick();
    };

    const onMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
      targetDist = computeTargetDist();
      if (prefersReduced) {
        currentDist = minDist;
        currentAngle = 180;
        applyTransform(currentDist, currentAngle);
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
        syncDims();
        targetDist = computeTargetDist();
        kick();
      }
    };

    applyTransform(currentDist, currentAngle);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionChange);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden lg:block absolute top-[72px] bottom-0 -left-[18px] xl:-left-[16px] 2xl:-left-[12px] w-[190px] xl:w-[220px] 2xl:w-[244px] pointer-events-none select-none overflow-hidden z-[4] opacity-100"
      style={{
        maskImage:
          'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 90%, rgba(0,0,0,0) 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 90%, rgba(0,0,0,0) 100%)',
      }}
    >
      {/* No bottom fade mask so the road and ambulance visibly pass UNDER the next section */}
      <svg
        viewBox={`0 0 ${SVG_VIEWBOX_W} ${SVG_VIEWBOX_H}`}
        preserveAspectRatio="xMinYMin slice"
        className="block w-full h-full"
        style={{
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 3%, rgba(0,0,0,1) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 3%, rgba(0,0,0,1) 100%)',
        }}
      >
        <defs>
          <linearGradient id="albRoadAsphalt" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#313845" />
            <stop offset="48%" stopColor="#262C37" />
            <stop offset="100%" stopColor="#1E232D" />
          </linearGradient>

          <radialGradient id="albIslandGrass" cx="42%" cy="38%" r="72%">
            <stop offset="0%" stopColor="#58AE2D" />
            <stop offset="65%" stopColor="#37811E" />
            <stop offset="100%" stopColor="#235714" />
          </radialGradient>

          <radialGradient id="albDoorGlow" cx="50%" cy="22%" r="78%">
            <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#FFA93E" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFA93E" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="albLampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#FFBC42" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="albTreeBright" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#8DE043" />
            <stop offset="55%" stopColor="#48A123" />
            <stop offset="100%" stopColor="#225912" />
          </radialGradient>
          <radialGradient id="albTreeRich" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#72C932" />
            <stop offset="58%" stopColor="#37861B" />
            <stop offset="100%" stopColor="#1B480F" />
          </radialGradient>
          <radialGradient id="albTreeDeep" cx="36%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#5CB327" />
            <stop offset="60%" stopColor="#2B7016" />
            <stop offset="100%" stopColor="#153B0C" />
          </radialGradient>

          <radialGradient id="albSceneGlow" cx="32%" cy="34%" r="65%">
            <stop offset="0%" stopColor="#1677F2" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#071020" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="albSirenRed" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FF3B4E" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#F52235" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F52235" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="albSirenBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4FA3FF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#1677F2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1677F2" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="albHeadlight" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#FFF9E6" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="albRightFade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#071020" stopOpacity="0" />
            <stop offset="91%" stopColor="#071020" stopOpacity="0" />
            <stop offset="100%" stopColor="#071020" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        <ellipse cx="170" cy="275" rx="220" ry="260" fill="url(#albSceneGlow)" />

        <path
          d="M 155 215 L 270 215 Q 280 288 268 342 Q 218 352 170 338 Q 152 288 155 215 Z"
          fill="url(#albIslandGrass)"
          opacity="0.96"
        />

        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#040812" strokeWidth="126" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#235714" strokeWidth="108" strokeLinecap="round" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#3E8B22" strokeWidth="98" strokeLinecap="round" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#8FA0B5" strokeWidth="86" strokeLinecap="butt" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#CFD9E6" strokeWidth="82" strokeLinecap="butt" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#191F29" strokeWidth="72" strokeLinecap="butt" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#FFC233" strokeWidth="68" strokeLinecap="butt" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="url(#albRoadAsphalt)" strokeWidth="62" strokeLinecap="butt" strokeLinejoin="round" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#121720" strokeWidth="36" strokeLinecap="butt" strokeLinejoin="round" opacity="0.24" />
        <path d={ROAD_PATH_VISUAL} fill="none" stroke="#F8FAFC" strokeWidth="3.6" strokeDasharray="18 15" strokeLinecap="butt" strokeLinejoin="round" opacity="0.92" />

        <ellipse cx="130" cy="274" rx="46" ry="30" fill="url(#albDoorGlow)" />

        <g>
          {TREES.map((tree, idx) => {
            const fill =
              tree.shade === 'bright'
                ? 'url(#albTreeBright)'
                : tree.shade === 'rich'
                  ? 'url(#albTreeRich)'
                  : 'url(#albTreeDeep)';
            return (
              <g key={idx}>
                <circle cx={tree.x + 3} cy={tree.y + 5} r={tree.r} fill="#0B1F09" opacity="0.38" />
                <circle cx={tree.x} cy={tree.y} r={tree.r} fill={fill} />
                <circle cx={tree.x - tree.r * 0.24} cy={tree.y - tree.r * 0.24} r={tree.r * 0.52} fill="#A9F05B" opacity="0.22" />
              </g>
            );
          })}
        </g>

        <g>
          {ROAD_LAMPS.map((lamp, idx) => (
            <g key={idx}>
              <circle cx={lamp.x} cy={lamp.y} r="15" fill="url(#albLampHalo)" className="alb-lamp-glow" style={{ animationDelay: lamp.delay }} />
              <circle cx={lamp.x} cy={lamp.y} r="3" fill="#FFF7D6" />
            </g>
          ))}
        </g>

        <path ref={routePathRef} d={ROAD_PATH_ROUTE} fill="none" stroke="none" />

        <image href={heroHospitalBuilding} x="0" y="0" width="385" height="285" preserveAspectRatio="xMinYMin meet" />

        <g ref={ambGroupRef} opacity="1" transform="translate(130 280) rotate(180)">
          <ellipse cx="0" cy="4" rx="22" ry="38" fill="#040812" opacity="0.42" />
          <ellipse cx="-9" cy="-48" rx="6.5" ry="20" fill="url(#albHeadlight)" />
          <ellipse cx="9" cy="-48" rx="6.5" ry="20" fill="url(#albHeadlight)" />
          <circle cx="-7" cy="-16" r="14" fill="url(#albSirenRed)" className="alb-siren-red" />
          <circle cx="7" cy="-16" r="14" fill="url(#albSirenBlue)" className="alb-siren-blue" />
          <image href={uploadedOmniTopdown} x="-21" y="-39.375" width="42" height="78.75" />
        </g>

        <rect x="0" y="0" width={SVG_VIEWBOX_W} height={SVG_VIEWBOX_H} fill="url(#albRightFade)" />
      </svg>
    </div>
  );
}
