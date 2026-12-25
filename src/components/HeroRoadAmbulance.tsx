import { useEffect, useRef } from 'react';
import omniTopdownImg from '../assets/images/omni_topdown.png';

/**
 * Scroll-linked top-down Indian Maruti Omni ambulance driving straight down
 * a miniature hospital-access road strictly inside the right edge of the Hero Section.
 *
 * - Positioned over the right-side decorative dotted pattern area.
 * - Directly synchronized with hero scroll progress via rAF smoothing (zero re-renders).
 * - Gradually fades out to opacity 0 before reaching the bottom of the Hero Section.
 * - Respects prefers-reduced-motion.
 */
export function HeroRoadAmbulance() {
  const roadRef = useRef<HTMLDivElement | null>(null);
  const ambulanceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const roadEl = roadRef.current;
    const ambEl = ambulanceRef.current;
    const heroSection = roadEl?.closest('section');
    if (!roadEl || !ambEl || !heroSection) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let currentProgress = 0;
    let targetProgress = 0;
    let rafId: number | null = null;

    const computeMetrics = () => {
      const roadH = roadEl.clientHeight;
      const ambH = ambEl.offsetHeight;
      const startY = 14;
      const endY = Math.max(startY, roadH - ambH - 8);
      return { startY, endY };
    };

    const computeTargetProgress = () => {
      const rect = heroSection.getBoundingClientRect();
      // 0 when hero top is at viewport top; 1 when hero has nearly exited viewport top
      const totalScrollSpan = Math.max(180, heroSection.offsetHeight * 0.82);
      const scrolled = Math.max(0, -rect.top);
      return Math.min(1, scrolled / totalScrollSpan);
    };

    const applyTransform = (progress: number) => {
      const { startY, endY } = computeMetrics();
      const y = startY + (endY - startY) * progress;

      // Stay fully visible through most of the drive, then smoothly fade to 0 by hero end
      let opacity = 1;
      if (progress > 0.68) {
        opacity = Math.max(0, 1 - (progress - 0.68) / 0.30);
      }

      ambEl.style.transform = `translate3d(-50%, ${y.toFixed(2)}px, 0)`;
      ambEl.style.opacity = opacity.toFixed(3);
    };

    const step = () => {
      const diff = targetProgress - currentProgress;
      currentProgress += diff * 0.14;
      if (Math.abs(diff) < 0.001) {
        currentProgress = targetProgress;
      }
      applyTransform(currentProgress);
      if (currentProgress !== targetProgress) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = null;
      }
    };

    const scheduleTick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    const handleScroll = () => {
      targetProgress = computeTargetProgress();
      scheduleTick();
    };

    const handleResize = () => {
      if (prefersReduced) {
        applyTransform(0);
        return;
      }
      targetProgress = computeTargetProgress();
      applyTransform(currentProgress);
    };

    // Initial render
    targetProgress = prefersReduced ? 0 : computeTargetProgress();
    currentProgress = targetProgress;
    applyTransform(currentProgress);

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
      className="absolute top-[74px] sm:top-[82px] lg:top-[88px] bottom-0 right-1.5 sm:right-3 lg:right-4 xl:right-6 w-[30px] sm:w-[46px] lg:w-[60px] xl:w-[66px] pointer-events-none select-none overflow-hidden z-[4]"
      style={{
        WebkitMaskImage:
          'linear-gradient(180deg, transparent 0%, #000 7%, #000 84%, transparent 100%)',
        maskImage:
          'linear-gradient(180deg, transparent 0%, #000 7%, #000 84%, transparent 100%)',
      }}
    >
      {/* Realistic Miniature Hospital-Access Asphalt Road Surface */}
      <div
        className="absolute inset-0 rounded-t-sm"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,20,40,0.88) 0%, rgba(20,33,58,0.92) 16%, rgba(29,44,72,0.94) 50%, rgba(20,33,58,0.92) 84%, rgba(11,20,40,0.88) 100%)',
          boxShadow: 'inset 0 0 12px rgba(0,0,0,0.45)',
        }}
      />

      {/* Subtle Healthcare-Blue Outer Road Curbs */}
      <span className="absolute inset-y-0 left-0 w-[1.5px] bg-gradient-to-b from-[#1677F2]/20 via-[#1677F2]/55 to-[#1677F2]/15" />
      <span className="absolute inset-y-0 right-0 w-[1.5px] bg-gradient-to-b from-[#1677F2]/20 via-[#1677F2]/55 to-[#1677F2]/15" />

      {/* Crisp Subtle Orange Inner Edge Hairlines (brand theme tie-in) */}
      <span className="hidden sm:block absolute inset-y-0 left-[3.5px] w-[1px] bg-[#FF8A1F]/40" />
      <span className="hidden sm:block absolute inset-y-0 right-[3.5px] w-[1px] bg-[#FF8A1F]/40" />

      {/* Subtle Dashed White Center Lane Marking */}
      <span
        className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] opacity-65"
        style={{
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(255,255,255,0.75) 0px, rgba(255,255,255,0.75) 11px, transparent 11px, transparent 24px)',
        }}
      />

      {/* Top Entry Subtle Crossing Bar */}
      <span
        className="hidden sm:block absolute top-[6px] inset-x-[6px] h-[3px] opacity-30"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, #FFFFFF 0px, #FFFFFF 4px, transparent 4px, transparent 7px)',
        }}
      />

      {/* Top-Down Indian Maruti Omni Ambulance centered strictly inside the lane */}
      <div
        ref={ambulanceRef}
        className="absolute top-0 left-1/2 w-[20px] sm:w-[30px] lg:w-[38px] xl:w-[42px] will-change-transform"
        style={{ transform: 'translate3d(-50%, 14px, 0)' }}
      >
        {/* Subtle Headlight Illumination Cones Ahead (bottom / downward) */}
        <span
          className="absolute -bottom-[14px] sm:-bottom-[22px] left-[12%] w-[32%] h-[16px] sm:h-[26px] rounded-b-full blur-[3px] opacity-55"
          style={{
            background:
              'linear-gradient(180deg, rgba(226,245,255,0.85) 0%, rgba(34,211,238,0.22) 55%, transparent 100%)',
          }}
        />
        <span
          className="absolute -bottom-[14px] sm:-bottom-[22px] right-[12%] w-[32%] h-[16px] sm:h-[26px] rounded-b-full blur-[3px] opacity-55"
          style={{
            background:
              'linear-gradient(180deg, rgba(226,245,255,0.85) 0%, rgba(34,211,238,0.22) 55%, transparent 100%)',
          }}
        />

        {/* Calm Subtle Roof Emergency Light Bar Glows */}
        <span className="alb-siren-red absolute top-[55%] left-[12%] w-[36%] h-[12%] rounded-full bg-[#F52235]/80 blur-[5px]" />
        <span className="alb-siren-blue absolute top-[55%] right-[12%] w-[36%] h-[12%] rounded-full bg-[#1677F2]/80 blur-[5px]" />

        {/* Photorealistic Transparent Top-Down Maruti Omni Asset */}
        <img
          src={omniTopdownImg}
          alt=""
          draggable={false}
          className="relative block w-full h-auto drop-shadow-[0_4px_7px_rgba(0,0,0,0.62)]"
        />
      </div>
    </div>
  );
}
