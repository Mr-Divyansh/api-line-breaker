import { useEffect, useRef } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import cozyPatientHome from '../assets/images/cozy_patient_home_1798210868039.jpg';

/**
 * Final destination strip at the bottom of `#impact` (directly above the
 * Final CTA & Footer). Completes the home-page ambulance story:
 *
 * - Road enters softly from the left edge with a gentle sweeping curve.
 * - As the user scrolls down through `#impact`, the ambulance smoothly glides
 *   across the lane and gently comes to a calm stop right outside the glowing
 *   doorway of the patient's cozy 3D home.
 * - Scrolling back UP smoothly rotates the ambulance 180° and drives it back
 *   toward the left side.
 * - Strictly non-interactive (`pointer-events-none select-none`) and responsive
 *   across desktop and mobile viewports.
 */

const ROAD_D =
  'M -24 128 C 180 128, 290 104, 480 104 C 660 104, 760 122, 920 122 L 990 122';

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function ImpactHomeArrival() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const routeRef = useRef<SVGPathElement | null>(null);
  const ambRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const wrapEl = wrapRef.current;
    const routeEl = routeRef.current;
    const ambEl = ambRef.current;
    if (!wrapEl || !routeEl || !ambEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const totalLen = routeEl.getTotalLength();
    const parkedDist = totalLen * 0.905; // Gently parked outside the stone walkway of the house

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

      // Begins entering gently from the left as the arrival strip approaches the viewport,
      // and glides to a smooth parked stop right as the user settles near the bottom of `#impact`.
      const startTop = vh * 1.02;
      const endTop = vh * 0.42;
      const raw = (startTop - rect.top) / Math.max(1, startTop - endTop);
      const progress = Math.max(0, Math.min(1, raw));

      // Gentle deceleration curve near the house doorway so the stop feels natural & human
      const eased = 1 - Math.pow(1 - progress, 2.2);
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
        currentAngle = 90;
        applyTransform(currentDist, currentAngle);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const posAlpha = 1 - Math.exp(-9.0 * dtSec);
      const rotAlpha = 1 - Math.exp(-8.5 * dtSec);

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
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="relative mt-14 lg:mt-20 pt-2 select-none pointer-events-none overflow-hidden"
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

      {/* Scenic arrival lane leading right up to the patient's cozy 3D home */}
      <div className="relative max-w-[1440px] mx-auto h-[155px] sm:h-[185px] lg:h-[210px]">
        <svg
          viewBox="0 0 1200 185"
          preserveAspectRatio="xMidYMax slice"
          className="block w-full h-full"
          style={{
            maskImage:
              'linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 6%, rgba(0,0,0,1) 96%, rgba(0,0,0,0) 100%)',
            WebkitMaskImage:
              'linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 6%, rgba(0,0,0,1) 96%, rgba(0,0,0,0) 100%)',
          }}
        >
          <defs>
            <linearGradient id="homeRoadAsphalt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1E2532" />
              <stop offset="50%" stopColor="#2A3342" />
              <stop offset="100%" stopColor="#222A38" />
            </linearGradient>
            <radialGradient id="homeTreeGrad" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#8DE043" />
              <stop offset="65%" stopColor="#3B871E" />
              <stop offset="100%" stopColor="#1D4A0F" />
            </radialGradient>
            <radialGradient id="homeBeamGrad" cx="50%" cy="100%" r="85%">
              <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.54" />
              <stop offset="55%" stopColor="#FFE599" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="homeArrivalHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFD27D" stopOpacity="0.48" />
              <stop offset="65%" stopColor="#FF9E1F" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
            </radialGradient>
            <filter id="homeAmbShadow" x="-45%" y="-45%" width="190%" height="190%">
              <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#040812" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Warm sunlit welcome halo near the house entrance */}
          <ellipse cx="980" cy="122" rx="70" ry="30" fill="url(#homeArrivalHalo)" />

          {/* Soft shoulder lawn verge */}
          <path
            d={ROAD_D}
            fill="none"
            stroke="#CBD5E1"
            strokeOpacity="0.45"
            strokeWidth="74"
            strokeLinecap="round"
          />

          {/* Road shadow */}
          <path
            d={ROAD_D}
            fill="none"
            stroke="#0F172A"
            strokeOpacity="0.12"
            strokeWidth="52"
            strokeLinecap="round"
          />

          {/* Concrete curb */}
          <path
            d={ROAD_D}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="44"
            strokeLinecap="round"
          />

          {/* Crisp asphalt lane */}
          <path
            d={ROAD_D}
            fill="none"
            stroke="url(#homeRoadAsphalt)"
            strokeWidth="36"
            strokeLinecap="round"
          />

          {/* Dashed center lane divider */}
          <path
            d={ROAD_D}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.72"
            strokeWidth="2.2"
            strokeDasharray="11 13"
            strokeLinecap="round"
          />

          {/* Gentle rounded roadside trees along the driveway */}
          {[
            { x: 165, y: 74, r: 14 },
            { x: 320, y: 58, r: 12 },
            { x: 520, y: 56, r: 15 },
            { x: 690, y: 66, r: 13 },
            { x: 830, y: 74, r: 14 },
            { x: 255, y: 162, r: 13 },
            { x: 610, y: 160, r: 12 },
          ].map((t, i) => (
            <g key={i} opacity="0.9">
              <circle cx={t.x + 2} cy={t.y + 3} r={t.r} fill="#0F172A" fillOpacity="0.14" />
              <circle cx={t.x} cy={t.y} r={t.r} fill="url(#homeTreeGrad)" />
              <circle cx={t.x - t.r * 0.25} cy={t.y - t.r * 0.25} r={t.r * 0.35} fill="#B8F272" fillOpacity="0.22" />
            </g>
          ))}

          {/* Geometry-only centerline sampled by JS */}
          <path ref={routeRef} d={ROAD_D} fill="none" stroke="none" />

          {/* Ambulance gliding smoothly left -> right and parking outside home */}
          <g ref={ambRef} filter="url(#homeAmbShadow)">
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
        </svg>

        {/* Cozy 3D isometric patient home seamlessly blended into the #F4F7FC sky-gray section */}
        <div className="absolute right-[2%] sm:right-[4%] lg:right-[6%] bottom-0 w-[170px] sm:w-[220px] lg:w-[260px] pointer-events-none select-none">
          <img
            src={cozyPatientHome}
            alt="Cozy patient home with glowing warm doorway"
            loading="lazy"
            decoding="async"
            className="block w-full h-auto mix-blend-multiply"
            style={{
              maskImage:
                'radial-gradient(ellipse 84% 84% at 50% 52%, rgba(0,0,0,1) 62%, rgba(0,0,0,0) 100%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 84% 84% at 50% 52%, rgba(0,0,0,1) 62%, rgba(0,0,0,0) 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
