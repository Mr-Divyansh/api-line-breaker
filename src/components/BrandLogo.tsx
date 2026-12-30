interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function BrandLogo({ size = 'md', inverted = false }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const textClass =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
        ? 'text-2xl'
        : 'text-[17px] sm:text-lg';
  const gradId = `albLogoGrad-${size}-${inverted ? 'inv' : 'std'}`;
  const rimId = `albLogoRim-${size}-${inverted ? 'inv' : 'std'}`;

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_2px_6px_rgba(10,35,88,0.18)]"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={inverted ? '#113A8C' : '#0A2358'} />
            <stop offset="52%" stopColor={inverted ? '#1460D4' : '#0F4CB0'} />
            <stop offset="100%" stopColor="#1677F2" />
          </linearGradient>
          <linearGradient id={rimId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={inverted ? '#BAE6FD' : '#93C5FD'} stopOpacity={inverted ? '0.68' : '0.52'} />
            <stop offset="100%" stopColor="#071020" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${gradId})`} />
        <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="14.25" stroke={`url(#${rimId})`} strokeWidth="1.5" />

        <path
          d="M25.5 11.5C25.5 9.84 26.84 8.5 28.5 8.5H35.5C37.16 8.5 38.5 9.84 38.5 11.5V25.5H52.5C54.16 25.5 55.5 26.84 55.5 28.5V35.5C55.5 37.16 54.16 38.5 52.5 38.5H38.5V52.5C38.5 54.16 37.16 55.5 35.5 55.5H28.5C26.84 55.5 25.5 54.16 25.5 52.5V38.5H11.5C9.84 38.5 8.5 37.16 8.5 35.5V28.5C8.5 26.84 9.84 25.5 11.5 25.5H25.5V11.5Z"
          transform="translate(32 32) scale(0.86) translate(-32 -32)"
          fill="#FFFFFF"
        />
        <path
          d="M15 32H23.2L27.2 22.8L32.8 41.2L37 28.8L40.4 32H49"
          stroke="#0C3D99"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="49" cy="49" r="5.6" fill="#FF8A1F" stroke="#0C3378" strokeWidth="2.2" />
      </svg>

      <span dir="ltr" className="flex items-baseline gap-1 leading-none text-left whitespace-nowrap">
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
