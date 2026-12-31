import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createScrollDirectionState, updateScrollDirection } from '../lib/smoothScroll';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';

/**
 * Purely decorative, non-interactive sweeping right-to-left road + scroll-driven
 * ambulance for the `id="features"` section.
 *
 * Design & layering contract:
 * - Renders a sleek deep-navy header backdrop behind the white heading/subtitle,
 *   ending cleanly in the open gap above the bento cards.
 * - Both the road AND the ambulance sit strictly on `z-[1]` behind the `z-10`
 *   white subtitle text and cards so the vehicle passes cleanly behind the
 *   readable white text across the horizontal stretch, then turns downward along
 *   the manicured left garden verge alongside cards 01, 03, and 05.
 * - Uses piecewise scroll mapping: fast zip across the top horizontal stretch
 *   followed by smooth 1:1 viewport-Y tracking down the left gutter straight
 *   under `#experiences`.
 */

interface SceneMetrics {
  w: number;
  h: number;
  turnY: number;
  bandBottomY: number;
}

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function computeRoadGeometry(w: number, h: number, turnY: number) {
  const rightX = Math.max(w - 46, w * 0.942);
  const leftX = Math.min(48, w * 0.056);
  const r = Math.min(82, Math.max(54, (rightX - leftX) * 0.085));
  const safeTurnY = Math.max(150, Math.min(h - 320, turnY));

  const pathD = [
    `M ${rightX.toFixed(1)} -72`,
    `L ${rightX.toFixed(1)} ${(safeTurnY - r).toFixed(1)}`,
    `Q ${rightX.toFixed(1)} ${safeTurnY.toFixed(1)} ${(rightX - r).toFixed(1)} ${safeTurnY.toFixed(1)}`,
    `L ${(leftX + r).toFixed(1)} ${safeTurnY.toFixed(1)}`,
    `Q ${leftX.toFixed(1)} ${safeTurnY.toFixed(1)} ${leftX.toFixed(1)} ${(safeTurnY + r).toFixed(1)}`,
    `L ${leftX.toFixed(1)} ${(h + 110).toFixed(1)}`,
  ].join(' ');

  return { rightX, leftX, r, safeTurnY, horizEndY: safeTurnY + r, pathD };
}

export function FeaturesCrossRoadAmbulance() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const routePathRef = useRef<SVGPathElement | null>(null);
  const ambGroupRef = useRef<SVGGElement | null>(null);
  const [metrics, setMetrics] = useState<SceneMetrics>({
    w: 1440,
    h: 1240,
    turnY: 212,
    bandBottomY: 286,
  });

  useLayoutEffect(() => {
    const sectionEl = containerRef.current?.closest('section');
    if (!sectionEl) return;

    const measure = () => {
      const sRect = sectionEl.getBoundingClientRect();
      const w = Math.max(1024, Math.round(sectionEl.clientWidth || 1440));
      const h = Math.max(640, Math.round(sectionEl.clientHeight || 1240));

      const subtitleEl = sectionEl.querySelector<HTMLElement>('[data-features-subtitle]');
      const headerEl = sectionEl.querySelector<HTMLElement>('[data-features-header]');
      const gridEl = sectionEl.querySelector<HTMLElement>('[data-features-grid]');

      let turnY = 278;
      let bandBottomY = 338;
      if (headerEl && gridEl) {
        const hRect = headerEl.getBoundingClientRect();
        const gRect = gridEl.getBoundingClientRect();
        const headerBottom = hRect.bottom - sRect.top;
        const gridTop = gRect.top - sRect.top;
        turnY = Math.round(headerBottom + (gridTop - headerBottom) * 0.44);
        bandBottomY = Math.round(gridTop - 20);
      } else if (subtitleEl) {
        const subRect = subtitleEl.getBoundingClientRect();
        turnY = Math.round(subRect.bottom - sRect.top + 54);
        bandBottomY = turnY + 56;
      } else if (headerEl) {
        const hRect = headerEl.getBoundingClientRect();
        turnY = Math.round(hRect.bottom - sRect.top + 54);
        bandBottomY = turnY + 56;
      }

      // Guarantee the horizontal road lane always has clean dark navy clearance below the subtitle and above cards
      bandBottomY = Math.max(turnY + 38, Math.min(h - 240, bandBottomY));

      setMetrics((prev) =>
        prev.w === w &&
        prev.h === h &&
        prev.turnY === turnY &&
        prev.bandBottomY === bandBottomY
          ? prev
          : { w, h, turnY, bandBottomY },
      );
    };

    measure();
    const rafMeasure = window.requestAnimationFrame(measure);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(sectionEl);
      return () => {
        window.cancelAnimationFrame(rafMeasure);
        ro.disconnect();
      };
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafMeasure);
      window.removeEventListener('resize', measure);
    };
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

    const { leftX, horizEndY } = computeRoadGeometry(metrics.w, metrics.h, metrics.turnY);

    // Pre-sample the route so we can locate the exact arc-length where the vertical left lane begins
    // and build a monotonic (y -> dist) LUT along the left vertical drop.
    const SAMPLES = 360;
    const lutX = new Float64Array(SAMPLES + 1);
    const lutY = new Float64Array(SAMPLES + 1);
    const lutDist = new Float64Array(SAMPLES + 1);
    let horizEndIdx = SAMPLES;

    for (let i = 0; i <= SAMPLES; i++) {
      const dist = (i / SAMPLES) * totalLen;
      const pt = routeEl.getPointAtLength(dist);
      lutDist[i] = dist;
      lutX[i] = pt.x;
      lutY[i] = pt.y;
      if (horizEndIdx === SAMPLES && pt.x <= leftX + 2 && pt.y >= horizEndY - 2) {
        horizEndIdx = i;
      }
    }

    const horizEndDist = lutDist[horizEndIdx];

    const distForVerticalY = (targetY: number): number => {
      if (targetY <= lutY[horizEndIdx]) return horizEndDist;
      if (targetY >= lutY[SAMPLES]) return totalLen;
      let lo = horizEndIdx;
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

    const samplePoseAtDist = (dist: number) => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      const p = routeEl.getPointAtLength(clamped);

      // Guaranteed dead-straight downward orientation on the left vertical gutter
      if (clamped >= horizEndDist) {
        return { x: p.x, y: p.y, forwardAngle: 180 };
      }

      const span = 14;
      const pPrev = routeEl.getPointAtLength(Math.max(0, clamped - span));
      const pNext = routeEl.getPointAtLength(Math.min(totalLen, clamped + span));
      const tangentDeg =
        Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
      return { x: p.x, y: p.y, forwardAngle: tangentDeg + 90 };
    };

    // Piecewise scroll mapping:
    // 1) Fast brisk run across the top horizontal white-text lane as the header enters view.
    // 2) Seamless 1:1 viewport-Y tracking straight down the left lane beside cards 01 -> 03 -> 05
    //    and exiting cleanly UNDER `#experiences`.
    let cachedDocTop = sectionEl.getBoundingClientRect().top + (window.scrollY || 0);
    let cachedVh = window.innerHeight || 800;

    const syncCoords = () => {
      cachedDocTop = sectionEl.getBoundingClientRect().top + (window.scrollY || 0);
      cachedVh = window.innerHeight || 800;
    };

    const computeTargetDist = () => {
      if (prefersReduced) {
        return horizEndDist * 0.56;
      }

      const rectTop = cachedDocTop - (window.scrollY || 0);
      const vh = cachedVh;

      // Viewport focal line the ambulance stays aligned with once on the left vertical road
      const focalScreenY = vh * 0.52;
      const handoffRectTop = focalScreenY - horizEndY - 38;
      const enterRectTop = vh * 0.96;

      if (rectTop >= handoffRectTop) {
        const t = (enterRectTop - rectTop) / Math.max(1, enterRectTop - handoffRectTop);
        const clampedT = Math.max(0, Math.min(1, t));
        return (0.08 + clampedT * 0.92) * horizEndDist;
      }

      const desiredLocalY = focalScreenY - rectTop;
      const bottomExitProgress = Math.max(
        0,
        Math.min(1, (desiredLocalY - (metrics.h - 260)) / 260),
      );
      const exitBoostY = bottomExitProgress * 120;
      return distForVerticalY(desiredLocalY + exitBoostY);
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

      // High-response frame-rate-independent tracking synchronized with smooth scroll
      const posAlpha = 1 - Math.exp(-23 * dtSec);
      const rotAlpha = 1 - Math.exp(-12 * dtSec);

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
  }, [metrics]);

  const { leftX, safeTurnY, pathD } = computeRoadGeometry(
    metrics.w,
    metrics.h,
    metrics.turnY,
  );

  const lamps = [
    { x: Math.round(metrics.w * 0.72), y: safeTurnY - 28 },
    { x: Math.round(metrics.w * 0.42), y: safeTurnY - 28 },
    { x: Math.round(metrics.w * 0.16), y: safeTurnY - 28 },
  ].filter(() => leftX >= 0);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="hidden lg:block absolute inset-0 pointer-events-none select-none overflow-hidden z-[1]"
    >
      <svg
        viewBox={`0 0 ${metrics.w} ${metrics.h}`}
        className="block w-full h-full"
      >
        <defs>
          <linearGradient id="featHeaderBandGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#071020" />
            <stop offset="55%" stopColor="#0B162C" />
            <stop offset="100%" stopColor="#0E203E" />
          </linearGradient>

          <linearGradient id="featRoadAsphalt" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2E3746" />
            <stop offset="50%" stopColor="#232B38" />
            <stop offset="100%" stopColor="#1B222E" />
          </linearGradient>

          <radialGradient id="featLampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF0B8" stopOpacity="0.52" />
            <stop offset="40%" stopColor="#FFBC42" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FF9E1F" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="featBeamGrad" cx="50%" cy="100%" r="85%">
            <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.52" />
            <stop offset="55%" stopColor="#FFE599" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFE599" stopOpacity="0" />
          </radialGradient>

        </defs>

        {/* Full-width dark-navy header band behind road + white title/subtitle */}
        <rect
          x="0"
          y="0"
          width={metrics.w}
          height={metrics.bandBottomY}
          fill="url(#featHeaderBandGrad)"
        />
        <line
          x1="0"
          y1={metrics.bandBottomY}
          x2={metrics.w}
          y2={metrics.bandBottomY}
          stroke="#1E3A5F"
          strokeWidth="1.5"
        />

        {/* Outer soft shoulder glow */}
        <path
          d={pathD}
          fill="none"
          stroke="#94A3B8"
          strokeOpacity="0.24"
          strokeWidth="62"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ground contact shadow */}
        <path
          d={pathD}
          fill="none"
          stroke="#050B16"
          strokeOpacity="0.22"
          strokeWidth="52"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp curb edge */}
        <path
          d={pathD}
          fill="none"
          stroke="#DCE4EF"
          strokeWidth="46"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Dark asphalt highway lane */}
        <path
          d={pathD}
          fill="none"
          stroke="url(#featRoadAsphalt)"
          strokeWidth="38"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle dashed centerline so white text stays effortlessly readable */}
        <path
          d={pathD}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.48"
          strokeWidth="2.1"
          strokeDasharray="11 15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle warm streetlamp halos across the dark navy header road */}
        {lamps.map((lamp, idx) => (
          <g key={`lamp-${idx}`} className="alb-lamp-glow" style={{ animationDelay: `${idx * 0.5}s` }}>
            <circle cx={lamp.x} cy={lamp.y} r="30" fill="url(#featLampHalo)" />
            <circle cx={lamp.x} cy={lamp.y} r="2.6" fill="#FFE6A3" fillOpacity="0.92" />
          </g>
        ))}

        {/* Geometry-only centerline sampled by JS */}
        <path ref={routePathRef} d={pathD} fill="none" stroke="none" />

        {/* Ambulance stays inside z-[1] so it ALWAYS passes strictly BEHIND white text & cards */}
        <g ref={ambGroupRef} opacity="1">
          <ellipse cx="0" cy="2" rx="15" ry="26" fill="#040812" opacity="0.38" />
          <polygon points="-7,-19 -16,-48 0,-48 -1,-19" fill="url(#featBeamGrad)" />
          <polygon points="7,-19 16,-48 0,-48 1,-19" fill="url(#featBeamGrad)" />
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
      </svg>
    </div>
  );
}
