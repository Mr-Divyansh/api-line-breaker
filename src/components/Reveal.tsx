import { useEffect, useRef, useState, type ReactNode } from 'react';

interface RevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'up' | 'left' | 'right' | 'scale' | 'fade' | 'image';
}

export function Reveal({
  children,
  className = '',
  delayMs = 0,
  variant = 'up',
}: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setVisible(true);
      return;
    }

    // Reveal items already inside or above the viewport on mount
    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.96) {
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const baseClass =
    variant === 'scale'
      ? 'alb-reveal-scale'
      : variant === 'fade'
        ? 'alb-reveal-fade'
        : variant === 'image'
          ? 'alb-reveal-image'
          : variant === 'left'
            ? 'alb-reveal-left'
            : variant === 'right'
              ? 'alb-reveal-right'
              : 'alb-reveal';

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`${baseClass} ${visible ? 'alb-reveal-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
