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
        : 'text-[17px] sm:text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 38 38"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Crisp rounded medical cross silhouette with pulse waveform */}
        <path
          d="M14 5.5C14 4.12 15.12 3 16.5 3H21.5C22.88 3 24 4.12 24 5.5V12.5H31C32.38 12.5 33.5 13.62 33.5 15V20C33.5 21.38 32.38 22.5 31 22.5H24V29.5C24 30.88 22.88 32 21.5 32H16.5C15.12 32 14 30.88 14 29.5V22.5H7C5.62 22.5 4.5 21.38 4.5 20V15C4.5 13.62 5.62 12.5 7 12.5H14V5.5Z"
          fill={inverted ? 'rgba(56,189,248,0.18)' : '#EAF3FF'}
          stroke={inverted ? '#38E1FF' : '#0B63F6'}
          strokeWidth="2.1"
        />
        <path
          d="M8.5 17.5H13.5L16.2 11.8L19.8 23.2L22.5 15.8L24.5 17.5H29.5"
          stroke={inverted ? '#FFFFFF' : '#0B63F6'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="29.5" cy="27.5" r="4.5" fill={inverted ? '#38E1FF' : '#1769E0'} />
        <path
          d="M27.3 29.2C27.3 27.9 28.3 27.1 29.5 27.1C30.7 27.1 31.7 27.9 31.7 29.2"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="29.5" cy="25.8" r="1.1" fill="#FFFFFF" />
      </svg>

      <span className="flex items-baseline gap-1 leading-none text-left whitespace-nowrap">
        <span
          className={`font-display font-extrabold tracking-tight ${textClass} ${
            inverted ? 'text-white' : 'text-[#0E2A5C]'
          }`}
        >
          API
        </span>
        <span
          className={`font-display font-extrabold tracking-tight ${textClass} bg-gradient-to-r ${
            inverted
              ? 'from-[#38E1FF] to-[#7CC4FF]'
              : 'from-[#0B63F6] to-[#00B8E6]'
          } bg-clip-text text-transparent`}
        >
          Line Breaker
        </span>
      </span>
    </span>
  );
}
