import { useEffect, useRef } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import uploadedRoadVertical from '../assets/images/uploaded_road_vertical.png';

/**
 * Scroll-linked top-down Indian white Maruti Omni ambulance driving on the
 * extracted vertical hospital-access road cutout strictly inside the right
 * decorative area of the Hero Section.
 *
 * - Scrolling DOWN: smoothly drives downward (nose rotated 180deg down).
 * - Scrolling UP: smoothly turns & reverses upward (nose rotated 0deg up).
 * - Balanced rAF inertia, subtle road suspension feel, soft red/blue light glow.
 * - Gradually fades to opacity 0 before the bottom boundary of the Hero Section.
 * - Zero React re-renders on scroll; full listener/rAF cleanup; reduced-motion safe.
 */
export function HeroRoadAmbulance() {
  const roadRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const roadEl = roadRef.current;
    const posEl = posRef.current;
    const bodyEl = bodyRef.current;
    const heroSection = roadEl?.closest('section');
    if (!roadEl || !posEl || !bodyEl || !heroSection) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let lastScrollY = window.scrollY || 0;
    let currentProgress = 0;
    let targetProgress = 0;
    // 180 = front facing straight DOWN (driving downward); 0 = facing straight UP (reversing upward)
    let currentAngle = 180;
    let targetAngle = 180;
    let rafId: number | null = null;

    const computeMetrics = () => {
      const roadH = roadEl.clientHeight;
      const ambH = posEl.offsetHeight;
      const startY = 18;
      const endY = Math.max(startY, roadH - ambH - 12);
      return { startY, endY };
    };

    const computeTargetProgress = () => {
      const rect = heroSection.getBoundingClientRect();
      // Balanced full-hero travel span so the vehicle moves at a calm, pleasing pace
      const totalScrollSpan = Math.max(240, heroSection.offsetHeight * 0.92);
      const scrolled = Math.max(0, -rect.top);
      return Math.min(1, scrolled / totalScrollSpan);
    };

    const applyVisuals = (progress: number, angle: number, velocity: number) => {
      const { startY, endY } = computeMetrics();
      const y = startY + (endY - startY) * progress;

      // Subtle living suspension feel only while actively moving
      const movingFactor = Math.min(1, Math.abs(velocity) * 28);
      const bobX = Math.sin(progress * 44) * 0.75 * movingFactor;
      const bobScale = 1 + Math.sin(progress * 88) * 0.012 * movingFactor;

      // Smooth fade-out approaching the bottom of the Hero Section
      let opacity = 1;
      if (progress > 0.64) {
        opacity = Math.max(0, 1 - (progress - 0.64) / 0.30);
      }

      posEl.style.transform = `translate3d(-50%, ${y.toFixed(2)}px, 0)`;
      posEl.style.opacity = opacity.toFixed(3);
      bodyEl.style.transform = `translate3d(${bobX.toFixed(2)}px, 0, 0) rotate(${angle.toFixed(2)}deg) scale(${bobScale.toFixed(4)})`;
    };

    const step = () => {
      const pDiff = targetProgress - currentProgress;
      const aDiff = targetAngle - currentAngle;

      // Gentle damping for natural acceleration & deceleration
      currentProgress += pDiff * 0.085;
      currentAngle += aDiff * 0.12;

      if (Math.abs(pDiff) < 0.0007) currentProgress = targetProgress;
      if (Math.abs(aDiff) < 0.25) currentAngle = targetAngle;

      applyVisuals(currentProgress, currentAngle, pDiff);

      if (currentProgress !== targetProgress || currentAngle !== targetAngle) {
        rafId = window.requestAnimationFrame(step);
      } else {
        // Settle cleanly with zero bob
        applyVisuals(currentProgress, currentAngle, 0);
        rafId = null;
      }
    };

    const scheduleTick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    const handleScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (delta > 1.2) {
        targetAngle = 180; // Driving forward downward
      } else if (delta < -1.2) {
        targetAngle = 0; // Reversing smoothly upward
      }

      // Reset to downward-ready stance right at the very top of the page
      if (y <= 4) {
        targetAngle = 180;
      }

      targetProgress = computeTargetProgress();
      scheduleTick();
    };

    const handleResize = () => {
      if (prefersReduced) {
        applyVisuals(0, 180, 0);
        return;
      }
      targetProgress = computeTargetProgress();
      applyVisuals(currentProgress, currentAngle, 0);
    };

    // Initial render
    targetProgress = prefersReduced ? 0 : computeTargetProgress();
    currentProgress = targetProgress;
    applyVisuals(currentProgress, 180, 0);

    if (prefersReduced) {
      window.addEventListener('resize', handleResize, { passive: true });
      return () => {
        window.removeEventListener('resize', handleResize);
      };
    }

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
      ref={roadRef}
      aria-hidden="true"
      className="absolute top-[74px] sm:top-[80px] lg:top-[86px] bottom-0 right-1 sm:right-2.5 lg:right-4 xl:right-6 w-[44px] sm:w-[68px] lg:w-[88px] xl:w-[100px] pointer-events-none select-none overflow-hidden z-[4]"
      style={{
        WebkitMaskImage:
          'linear-gradient(180deg, transparent 0%, #000 7%, #000 84%, transparent 100%)',
        maskImage:
          'linear-gradient(180deg, transparent 0%, #000 7%, #000 84%, transparent 100%)',
      }}
    >
      {/* Extracted Vertical Road Graphic with orange stripes & miniature green bushes (tiled cleanly to prevent stretching) */}
      <div
        className="absolute inset-0 opacity-95"
        style={{
          backgroundImage: `url(${uploadedRoadVertical})`,
          backgroundRepeat: 'repeat-y',
          backgroundSize: '100% auto',
          backgroundPosition: 'top center',
        }}
      />

      {/* Subtle navy/orange depth vignette blending the road nicely into the hero */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,20,40,0.22) 0%, transparent 18%, transparent 82%, rgba(11,20,40,0.22) 100%)',
        }}
      />

      {/* Positioning & opacity wrapper (centered strictly inside the asphalt lane) */}
      <div
        ref={posRef}
        className="absolute top-0 left-1/2 w-[20px] sm:w-[30px] lg:w-[39px] xl:w-[44px] will-change-transform"
        style={{ transform: 'translate3d(-50%, 18px, 0)' }}
      >
        {/* Rotating & gently bouncing ambulance body */}
        <div
          ref={bodyRef}
          className="relative w-full will-change-transform origin-center"
          style={{ transform: 'rotate(180deg)' }}
        >
          {/* Gentle ambient emergency light halos aligned with the light bar near the nose */}
          <span className="alb-siren-red absolute top-[20%] left-[14%] w-[34%] h-[16%] rounded-full bg-[#F52235]/70 blur-[5px]" />
          <span className="alb-siren-blue absolute top-[20%] right-[14%] w-[34%] h-[16%] rounded-full bg-[#1677F2]/70 blur-[5px]" />

          {/* Subtle forward headlight beams ahead of the nose (top in unrotated asset) */}
          <span
            className="absolute -top-[16px] sm:-top-[22px] left-[16%] w-[28%] h-[16px] sm:h-[22px] rounded-t-full blur-[3px] opacity-45"
            style={{
              background:
                'linear-gradient(0deg, rgba(255,255,255,0.85) 0%, rgba(34,211,238,0.18) 60%, transparent 100%)',
            }}
          />
          <span
            className="absolute -top-[16px] sm:-top-[22px] right-[16%] w-[28%] h-[16px] sm:h-[22px] rounded-t-full blur-[3px] opacity-45"
            style={{
              background:
                'linear-gradient(0deg, rgba(255,255,255,0.85) 0%, rgba(34,211,238,0.18) 60%, transparent 100%)',
            }}
          />

          {/* Extracted Top-Down Indian White Maruti Omni Ambulance Cutout */}
          <img
            src={uploadedOmniTopdown}
            alt=""
            draggable={false}
            className="relative block w-full h-auto drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]"
          />
        </div>
      </div>
    </div>
  );
}
