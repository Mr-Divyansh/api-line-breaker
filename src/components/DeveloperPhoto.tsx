import { useState } from 'react';
import { DEVELOPER_INFO } from '../data/projectInfo';

interface DeveloperPhotoProps {
  /** Override image URL to swap the developer photograph easily at any time. */
  src?: string | null;
  alt?: string;
  /** Portrait crop shape: rounded rectangle (editorial) or circle (avatar). */
  shape?: 'rounded' | 'circle';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  priority?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DeveloperPhotoProps['size']>, string> = {
  sm: 'w-14 h-14 text-lg',
  md: 'w-24 h-24 text-2xl',
  lg: 'w-36 h-36 sm:w-40 sm:h-40 text-3xl',
  xl: 'w-44 h-44 sm:w-52 sm:h-52 lg:w-60 lg:h-60 text-4xl',
};

/**
 * Reusable portrait component for Divyansh Kumar.
 * Uses the attached crisp portrait by default and gracefully renders a clean
 * monogram placeholder if `src` is empty or fails to load, making future
 * photo swaps a single-line update in `src/data/projectInfo.ts`.
 */
export function DeveloperPhoto({
  src = DEVELOPER_INFO.photoSrc,
  alt = `${DEVELOPER_INFO.name} — ${DEVELOPER_INFO.role}`,
  shape = 'rounded',
  size = 'lg',
  priority = false,
  className = '',
}: DeveloperPhotoProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-3xl';
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-[#0E264E] via-[#123A78] to-[#1677F2] ring-1 ring-white/25 shadow-[0_18px_42px_rgba(7,16,32,0.28)] select-none ${shapeClass} ${SIZE_CLASSES[size]} ${className}`}
    >
      {/* Clean monogram placeholder shown while loading or when no photo is set */}
      <div
        aria-hidden={showImage && loaded ? 'true' : undefined}
        className={`absolute inset-0 flex flex-col items-center justify-center text-white transition-opacity duration-300 ${
          showImage && loaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <span className="font-display font-extrabold tracking-tight leading-none">
          {DEVELOPER_INFO.initials}
        </span>
        {(size === 'lg' || size === 'xl') && (
          <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-200/90">
            {DEVELOPER_INFO.creatorIdentity}
          </span>
        )}
      </div>

      {showImage && (
        <img
          src={src!}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`relative block w-full h-full object-cover object-top transition-opacity duration-500 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
