import { useEffect, useRef } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import heroHospitalBuilding from '../assets/images/hero_hospital_building.webp';

/**
 * Unified, seamless Hospital + U-Shaped Road + Scroll-Driven Ambulance scene.
 *
 * - Uses the spotless feathered 3D isometric HOSPITAL building (hero_hospital_building.webp)
 *   layered directly over a single mathematically continuous SVG U-shaped road
 *   emerging straight out of the glowing glass entrance doors and continuing
 *   unbroken past the bottom edge of the Hero Section.
 * - Zero stitched road tiles, zero seams, zero box edges, zero abrupt cutoffs.
 * - The miniature top-down Indian Maruti Omni ambulance sits inside the exact
 *   same SVG coordinate system and tracks the road centerline via getPointAtLength()
 *   with smooth damped requestAnimationFrame inertia and tangent-aligned rotation.
 */

// Single continuous U-shaped road centerline emerging beneath the hospital doors (x=130)
// and continuing past the bottom edge of the Hero (y=1180) so it never looks cut off.
const ROAD_PATH_VISUAL =
  'M 130 214 L 130 296 Q 130 374 208 374 L 220 374 Q 298 374 298 452 L 298 1180';

// Matching centerline path used strictly to compute ambulance travel progress & tangents.
const ROAD_PATH_ROUTE =
  'M 130 250 L 130 296 Q 130 374 208 374 L 220 374 Q 298 374 298 452 L 298 890';

// Lush top-down isometric trees & shrubs placed cleanly along the green verge (outside sidewalk curbs)
const TREES: Array<{ x: number; y: number; r: number; shade: 'bright' | 'rich' | 'deep' }> = [
  // Left outer curve framing
  { x: 52, y: 298, r: 21, shade: 'rich' },
  { x: 46, y: 344, r: 19, shade: 'bright' },
  { x: 64, y: 394, r: 20, shade: 'deep' },
  { x: 108, y: 438, r: 18, shade: 'bright' },
  { x: 160, y: 452, r: 16, shade: 'rich' },
  { x: 206, y: 450, r: 15, shade: 'bright' },
  // Inner rounded green park island (below hospital entrance)
  { x: 208, y: 294, r: 22, shade: 'rich' },
  { x: 244, y: 312, r: 15, shade: 'bright' },
  { x: 228, y: 262, r: 14, shade: 'deep' },
  // Lower vertical road left verge
  { x: 236, y: 492, r: 18, shade: 'rich' },
  { x: 234, y: 550, r: 19, shade: 'bright' },
  { x: 236, y: 608, r: 18, shade: 'deep' },
  { x: 234, y: 668, r: 19, shade: 'rich' },
  { x: 236, y: 728, r: 18, shade: 'bright' },
  { x: 234, y: 788, r: 19, shade: 'deep' },
  { x: 236, y: 848, r: 18, shade: 'rich' },
  { x: 234, y: 908, r: 19, shade: 'bright' },
  // Lower vertical road right verge (fits comfortably inside viewBox width 400)
  { x: 362, y: 458, r: 17, shade: 'deep' },
  { x: 364, y: 518, r: 18, shade: 'rich' },
  { x: 362, y: 578, r: 17, shade: 'bright' },
  { x: 364, y: 638, r: 18, shade: 'deep' },
  { x: 362, y: 698, r: 17, shade: 'rich' },
  { x: 364, y: 758, r: 18, shade: 'bright' },
  { x: 362, y: 818, r: 17, shade: 'deep' },
  { x: 364, y: 878, r: 18, shade: 'rich' },
];

// Subtle warm street lamps hugging the sidewalk curb edge
const ROAD_LAMPS: Array<{ x: number; y: number; delay: string }> = [
  { x: 174, y: 322, delay: '0s' },
  { x: 248, y: 334, delay: '0.9s' },
  { x: 254, y: 540, delay: '1.8s' },
  { x: 344, y: 640, delay: '2.5s' },
  { x: 254, y: 790, delay: '1.3s' },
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

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();
    // Start slightly emerged outside the glowing glass entrance doors so the full Omni van is clearly visible
    const startT = 0.14;
    const endT = 0.99;

    const samplePose = (t: number) => {
      const clampedT = Math.max(0, Math.min(1, t));
      const dist = clampedT * totalLen;
      const p = routeEl.getPointAtLength(dist);
      const pPrev = routeEl.getPointAtLength(Math.max(0, dist - 3));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, dist + 3));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      // Ambulance artwork nose points UP (-90deg in SVG coords), so +90 aligns nose along tangent
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    const computeScrollProgress = () => {
      if (prefersReduced) return startT;
      const rect = heroSection.getBoundingClientRect();
      const scrollSpan = Math.max(260, heroSection.offsetHeight * 0.92);
      const raw = Math.max(0, Math.min(1, Math.max(0, -rect.top) / scrollSpan));
      return startT + (endT - startT) * raw;
    };

    let lastScrollY = window.scrollY || 0;
    let facingForward = true;
    let targetT = computeScrollProgress();
    let currentT = targetT;
    let currentAngle = samplePose(currentT).forwardAngle;
    let rafId: number | null = null;

    const applyTransform = (t: number, angleDeg: number) => {
      const { x, y } = samplePose(t);
      // Gentle opacity fade-out right near bottom edge of the Hero scroll span
      let opacity = 1;
      if (t > 0.86) {
        opacity = Math.max(0, 1 - (t - 0.86) / 0.14);
      }
      ambEl.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
      );
      ambEl.setAttribute('opacity', opacity.toFixed(3));
    };

    const step = () => {
      if (prefersReduced) {
        const pose = samplePose(startT);
        currentT = startT;
        currentAngle = pose.forwardAngle;
        applyTransform(currentT, currentAngle);
        rafId = null;
        return;
      }

      const dt = targetT - currentT;
      currentT += dt * 0.09;

      const pose = samplePose(currentT);
      const desiredAngle = facingForward
        ? pose.forwardAngle
        : pose.forwardAngle + 180;
      const da = shortestAngleDelta(currentAngle, desiredAngle);
      currentAngle += da * 0.14;

      applyTransform(currentT, currentAngle);

      if (Math.abs(dt) < 0.0004 && Math.abs(da) < 0.15) {
        currentT = targetT;
        currentAngle = desiredAngle;
        applyTransform(currentT, currentAngle);
        rafId = null;
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    const kick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    const handleScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (delta > 0.5) {
        facingForward = true;
      } else if (delta < -0.5) {
        facingForward = false;
      }
      if (y <= 2) {
        facingForward = true;
      }

      targetT = computeScrollProgress();
      kick();
    };

    const handleResize = () => {
      targetT = computeScrollProgress();
      kick();
    };

    applyTransform(currentT, currentAngle);

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden sm:block absolute top-[80px] lg:top-[82px] bottom-0 left-0 w-[104px] md:w-[152px] lg:w-[228px] xl:w-[258px] 2xl:w-[298px] pointer-events-none select-none overflow-hidden z-[4] opacity-75 md:opacity-90 lg:opacity-100"
    >
      <svg
        viewBox="0 0 400 920"
        preserveAspectRatio="xMinYMin slice"
        className="block w-full h-full"
      >
        <defs>
          {/* Smooth asphalt gradient */}
          <linearGradient id="albRoadAsphalt" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#313845" />
            <stop offset="48%" stopColor="#262C37" />
            <stop offset="100%" stopColor="#1E232D" />
          </linearGradient>

          {/* Subtle rounded inner park lawn */}
          <radialGradient id="albIslandGrass" cx="42%" cy="38%" r="72%">
            <stop offset="0%" stopColor="#58AE2D" />
            <stop offset="65%" stopColor="#37811E" />
            <stop offset="100%" stopColor="#235714" />
          </radialGradient>

          {/* Warm golden hospital entrance porch glow onto the asphalt */}
          <radialGradient id="albDoorGlow" cx="50%" cy="22%" r="78%">
            <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#FFA93E" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFA93E" stopOpacity="0" />
          </radialGradient>

          {/* Soft street lamp radial glow */}
          <radialGradient id="albLampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#FFBC42" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
          </radialGradient>

          {/* Three lush foliage gradients matching the 3D isometric hospital trees */}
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

          {/* Soft ambient edge glow behind the hospital & curve */}
          <radialGradient id="albSceneGlow" cx="32%" cy="34%" r="65%">
            <stop offset="0%" stopColor="#1677F2" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0B1428" stopOpacity="0" />
          </radialGradient>

          {/* Soft red & blue emergency lightbar halos */}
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

          {/* Gentle ambulance headlight beams */}
          <linearGradient id="albHeadlight" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#FFF9E6" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>

          {/* Soft ground drop shadow filter for top-down ambulance */}
          <filter id="albAmbShadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="4" stdDeviation="4.5" floodColor="#040812" floodOpacity="0.6" />
          </filter>

          {/* Subtle right-edge fade mask past the right trees so the road and ambulance stay 100% vivid */}
          <linearGradient id="albRightFade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0B1428" stopOpacity="0" />
            <stop offset="89%" stopColor="#0B1428" stopOpacity="0" />
            <stop offset="100%" stopColor="#0B1428" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {/* Subtle blue ambient depth glow behind the hospital & U-curve */}
        <ellipse cx="170" cy="275" rx="220" ry="260" fill="url(#albSceneGlow)" />

        {/* Lush inner green landscaped park island nested cleanly inside the U-curve */}
        <path
          d="M 155 215 L 270 215 Q 280 288 268 342 Q 218 352 170 338 Q 152 288 155 215 Z"
          fill="url(#albIslandGrass)"
          opacity="0.96"
        />

        {/* Soft continuous drop shadow beneath the entire landscaped road structure */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#040812"
          strokeWidth="126"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.5"
        />

        {/* Outer deep green landscaped embankment hugging the road seamlessly */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#235714"
          strokeWidth="108"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Bright inner grass verge */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#3E8B22"
          strokeWidth="98"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Raised light-slate concrete sidewalk outer rim */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#8FA0B5"
          strokeWidth="86"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />

        {/* Concrete sidewalk bright top surface */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#CFD9E6"
          strokeWidth="82"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />

        {/* Dark curb shadow gutter framing the golden-yellow lane edges */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#191F29"
          strokeWidth="72"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />

        {/* Continuous unbroken golden-yellow left & right road curb stripes */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#FFC233"
          strokeWidth="68"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />

        {/* Single continuous dark charcoal asphalt lane — zero breaks or seams */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="url(#albRoadAsphalt)"
          strokeWidth="62"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />

        {/* Subtle worn center tire sheen for realistic road depth */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#121720"
          strokeWidth="36"
          strokeLinecap="butt"
          strokeLinejoin="round"
          opacity="0.24"
        />

        {/* Single continuous white dashed centerline wrapping smoothly around the U-turn */}
        <path
          d={ROAD_PATH_VISUAL}
          fill="none"
          stroke="#F8FAFC"
          strokeWidth="3.6"
          strokeDasharray="18 15"
          strokeLinecap="butt"
          strokeLinejoin="round"
          opacity="0.92"
        />

        {/* Warm golden porch light spilling out from the hospital entrance doors onto the road */}
        <ellipse cx="130" cy="274" rx="46" ry="30" fill="url(#albDoorGlow)" />

        {/* Lush top-down trees & soft ground shadows along the road verge */}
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
                <circle
                  cx={tree.x + 3}
                  cy={tree.y + 5}
                  r={tree.r}
                  fill="#0B1F09"
                  opacity="0.38"
                />
                <circle cx={tree.x} cy={tree.y} r={tree.r} fill={fill} />
                {/* Subtle sunlit leaf crown highlight */}
                <circle
                  cx={tree.x - tree.r * 0.24}
                  cy={tree.y - tree.r * 0.24}
                  r={tree.r * 0.52}
                  fill="#A9F05B"
                  opacity="0.22"
                />
              </g>
            );
          })}
        </g>

        {/* Subtle warm glowing street lamps lining the curb edge */}
        <g>
          {ROAD_LAMPS.map((lamp, idx) => (
            <g key={idx}>
              <circle
                cx={lamp.x}
                cy={lamp.y}
                r="15"
                fill="url(#albLampHalo)"
                className="alb-lamp-glow"
                style={{ animationDelay: lamp.delay }}
              />
              <circle cx={lamp.x} cy={lamp.y} r="3" fill="#FFF7D6" />
            </g>
          ))}
        </g>

        {/* Hidden geometry path for smooth tangent-aligned ambulance tracking */}
        <path
          ref={routePathRef}
          d={ROAD_PATH_ROUTE}
          fill="none"
          stroke="none"
        />

        {/* Feathered 3D isometric HOSPITAL building + glowing right-facing entrance doors */}
        <image
          href={heroHospitalBuilding}
          x="0"
          y="0"
          width="385"
          height="285"
          preserveAspectRatio="xMinYMin meet"
        />

        {/* Scroll-synchronized top-down Indian Maruti Omni ambulance locked inside the SVG road centerline */}
        <g ref={ambGroupRef} opacity="1" transform="translate(130 300) rotate(180)">
          {/* Soft forward headlight beams */}
          <ellipse cx="-9" cy="-48" rx="6.5" ry="20" fill="url(#albHeadlight)" />
          <ellipse cx="9" cy="-48" rx="6.5" ry="20" fill="url(#albHeadlight)" />

          {/* Soft alternating emergency lightbar glow halos */}
          <circle
            cx="-7"
            cy="-16"
            r="14"
            fill="url(#albSirenRed)"
            className="alb-siren-red"
          />
          <circle
            cx="7"
            cy="-16"
            r="14"
            fill="url(#albSirenBlue)"
            className="alb-siren-blue"
          />

          {/* Extracted authentic Indian white Maruti Omni top-down cutout */}
          <image
            href={uploadedOmniTopdown}
            x="-21"
            y="-39.375"
            width="42"
            height="78.75"
            filter="url(#albAmbShadow)"
          />
        </g>

        {/* Ultra-soft right-edge vignette so the scene melts seamlessly into the deep navy Hero panel */}
        <rect x="0" y="0" width="400" height="920" fill="url(#albRightFade)" />
      </svg>
    </div>
  );
}
