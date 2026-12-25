import { useEffect, useRef } from 'react';
import uploadedOmniTopdown from '../assets/images/uploaded_omni_topdown.png';
import uploadedRoadVertical from '../assets/images/uploaded_road_vertical.png';

/**
 * Scroll-synchronized top-down Indian white Maruti Omni ambulance driving
 * perfectly straight and centered on the continuous vertical hospital-access
 * road cutout on the LEFT side of the Hero Section.
 *
 * - Perfectly vertical (180deg front pointing straight DOWN, rear straight UP).
 * - Dead-center on the asphalt lane with zero tilt, skew, or drift.
 * - Seamless opaque vertical road with zero transparent gaps.
 * - Moves strictly in sync with scroll position; reverses straight up when scrolling UP.
 * - Gradually fades out cleanly before the bottom boundary of the Hero Section.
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
    let facingDown = true;
    let rafId: number | null = null;

    const applyFrame = () => {
      rafId = null;
      const roadH = roadEl.clientHeight;
      const ambH = posEl.offsetHeight;
      const startY = Math.max(46, Math.round(roadH * 0.1));
      const endY = Math.max(startY, roadH - ambH - 22);

      const rect = heroSection.getBoundingClientRect();
      const totalScrollSpan = Math.max(240, heroSection.offsetHeight * 0.9);
      const progress = prefersReduced
        ? 0
        : Math.max(0, Math.min(1, Math.max(0, -rect.top) / totalScrollSpan));

      const y = startY + (endY - startY) * progress;

      // Smooth fade-out approaching the bottom of the Hero Section / 4-feature strip
      let opacity = 1;
      if (progress > 0.64) {
        opacity = Math.max(0, 1 - (progress - 0.64) / 0.28);
      }

      posEl.style.transform = `translate3d(-50%, ${y.toFixed(2)}px, 0)`;
      posEl.style.opacity = opacity.toFixed(3);
      // Perfectly straight vertical orientation: 180deg down, 0deg up
      bodyEl.style.transform = `rotate(${facingDown ? 180 : 0}deg)`;
    };

    const handleScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (delta > 0.5) {
        facingDown = true;
      } else if (delta < -0.5) {
        facingDown = false;
      }
      if (y <= 2) {
        facingDown = true;
      }

      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    const handleResize = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    applyFrame();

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
      className="absolute top-[86px] sm:top-[96px] lg:top-[102px] bottom-0 left-1 sm:left-2.5 lg:left-4 xl:left-[max(1rem,calc(50%-640px))] w-[34px] sm:w-[58px] lg:w-[74px] xl:w-[82px] pointer-events-none select-none overflow-hidden z-[4] opacity-90 sm:opacity-100"
      style={{
        WebkitMaskImage:
          'linear-gradient(180deg, transparent 0%, #000 5%, #000 88%, transparent 100%)',
        maskImage:
          'linear-gradient(180deg, transparent 0%, #000 5%, #000 88%, transparent 100%)',
      }}
    >
      {/* Solid asphalt underlay prevents any subpixel hairline gaps at any zoom/DPI */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#333741',
          backgroundImage: `url(${uploadedRoadVertical})`,
          backgroundRepeat: 'repeat-y',
          backgroundSize: '100% auto',
          backgroundPosition: 'top center',
        }}
      />

      {/* Subtle edge vignette blending the road cleanly into the deep navy hero side */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,20,40,0.22) 0%, transparent 14%, transparent 86%, rgba(11,20,40,0.22) 100%)',
        }}
      />

      {/* Positioning & opacity wrapper (dead-center on the asphalt lane) */}
      <div
        ref={posRef}
        className="absolute top-0 left-1/2 w-[21px] sm:w-[34px] lg:w-[44px] xl:w-[49px] will-change-transform"
        style={{ transform: 'translate3d(-50%, 60px, 0)' }}
      >
        {/* Perfectly straight rotating ambulance body (180deg down / 0deg up) */}
        <div
          ref={bodyRef}
          className="relative w-full origin-center transition-transform duration-200 ease-out"
          style={{ transform: 'rotate(180deg)' }}
        >
          {/* Soft ambient emergency light halos aligned with the light bar near the nose */}
          <span className="alb-siren-red absolute top-[20%] left-[12%] w-[36%] h-[17%] rounded-full bg-[#F52235]/65 blur-[5px]" />
          <span className="alb-siren-blue absolute top-[20%] right-[12%] w-[36%] h-[17%] rounded-full bg-[#1677F2]/65 blur-[5px]" />

          {/* Subtle forward headlight beams ahead of the nose */}
          <span
            className="absolute -top-[14px] sm:-top-[22px] left-[16%] w-[28%] h-[14px] sm:h-[22px] rounded-t-full blur-[3px] opacity-45"
            style={{
              background:
                'linear-gradient(0deg, rgba(255,255,255,0.88) 0%, rgba(34,211,238,0.2) 60%, transparent 100%)',
            }}
          />
          <span
            className="absolute -top-[14px] sm:-top-[22px] right-[16%] w-[28%] h-[14px] sm:h-[22px] rounded-t-full blur-[3px] opacity-45"
            style={{
              background:
                'linear-gradient(0deg, rgba(255,255,255,0.88) 0%, rgba(34,211,238,0.2) 60%, transparent 100%)',
            }}
          />

          {/* Extracted Top-Down Indian White Maruti Omni Ambulance Cutout */}
          <img
            src={uploadedOmniTopdown}
            alt=""
            draggable={false}
            className="relative block w-full h-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]"
          />
        </div>
      </div>
    </div>
  );
}
