interface AnimatedTechBackdropProps {
  /** Keeps opacity extra restrained behind text-heavy sections. */
  intensity?: 'subtle' | 'medium';
  className?: string;
}

/**
 * Lightweight healthcare-tech ambient background for dark navy sections.
 * Pure CSS + static SVG paths (zero canvas loop or particle storms) using only
 * compositor-friendly transform/opacity motion, disabled under prefers-reduced-motion.
 */
export function AnimatedTechBackdrop({
  intensity = 'subtle',
  className = '',
}: AnimatedTechBackdropProps) {
  const lineOpacity = intensity === 'medium' ? '0.26' : '0.15';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Slow drifting royal-blue and cyan ambient light washes (radial gradients, zero blur pass) */}
      <div
        className="alb-ambient-drift absolute -top-24 left-[14%] w-[460px] h-[280px] rounded-full"
        style={{
          background: 'radial-gradient(ellipse, rgba(22,119,242,0.18) 0%, rgba(22,119,242,0) 70%)',
        }}
      />
      <div
        className="alb-ambient-drift-reverse hidden sm:block absolute -bottom-28 right-[12%] w-[400px] h-[240px] rounded-full"
        style={{
          background: 'radial-gradient(ellipse, rgba(34,211,238,0.13) 0%, rgba(34,211,238,0) 70%)',
        }}
      />

      {/* Crisp low-opacity architectural hairline grid */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #93C5FD 1px, transparent 1px), linear-gradient(to bottom, #93C5FD 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      {/* Subtle flowing circuit paths (hidden on narrow mobile screens for speed) */}
      <svg
        viewBox="0 0 1200 320"
        preserveAspectRatio="none"
        className="hidden sm:block absolute inset-0 w-full h-full"
        style={{ opacity: lineOpacity }}
      >
        <defs>
          <linearGradient id="albTechFlowA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1677F2" stopOpacity="0" />
            <stop offset="45%" stopColor="#22D3EE" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#1677F2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="albTechFlowB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF8A1F" stopOpacity="0" />
            <stop offset="50%" stopColor="#60A5FA" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Faint static track lines */}
        <path
          d="M -40 76 H 260 L 310 126 H 890 L 940 76 H 1240"
          fill="none"
          stroke="#93C5FD"
          strokeOpacity="0.24"
          strokeWidth="1"
        />
        <path
          d="M -40 244 H 210 L 260 198 H 920 L 970 244 H 1240"
          fill="none"
          stroke="#93C5FD"
          strokeOpacity="0.2"
          strokeWidth="1"
        />

        {/* Animated light-trace pulses along the tracks */}
        <path
          d="M -40 76 H 260 L 310 126 H 890 L 940 76 H 1240"
          fill="none"
          stroke="url(#albTechFlowA)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="140 1200"
          className="alb-circuit-flow"
        />
        <path
          d="M -40 244 H 210 L 260 198 H 920 L 970 244 H 1240"
          fill="none"
          stroke="url(#albTechFlowB)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeDasharray="110 1200"
          className="alb-circuit-flow-slow"
        />
      </svg>
    </div>
  );
}
