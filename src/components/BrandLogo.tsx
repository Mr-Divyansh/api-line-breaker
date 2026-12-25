interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function BrandLogo({ size = 'md', inverted = false }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 42 : 34;
  const textClass =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
        ? 'text-2xl'
        : 'text-base sm:text-lg';
  const subClass = size === 'sm' ? 'text-[9px]' : 'text-[10px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          fill={inverted ? '#1769E0' : '#123B66'}
        />
        <path
          d="M7 19H12.5L15.5 11.5L19.5 24.5L22.5 16L24.5 19H29"
          stroke={inverted ? '#FFFFFF' : '#38BDF8'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="29" cy="19" r="2.1" fill="#16A36A" />
      </svg>

      <span className="flex flex-col leading-none text-left">
        <span
          className={`font-display font-extrabold tracking-tight whitespace-nowrap ${textClass} ${
            inverted ? 'text-white' : 'text-[#123B66]'
          }`}
        >
          API{' '}
          <span className={inverted ? 'text-[#38BDF8]' : 'text-[#1769E0]'}>
            Line Breaker
          </span>
        </span>
        {size !== 'sm' && (
          <span
            className={`font-medium tracking-wide mt-0.5 whitespace-nowrap ${subClass} ${
              inverted ? 'text-white/70' : 'text-[#64748B]'
            }`}
          >
            Smart OPD Queue &amp; Navigation
          </span>
        )}
      </span>
    </span>
  );
}
