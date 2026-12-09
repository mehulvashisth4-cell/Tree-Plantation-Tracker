import { useEffect, useState } from 'react';
import { Trees } from 'lucide-react';
import type { PlacePhotoAttribution } from '../types/models';

interface TreeImageProps {
  src?: string | null;
  alt: string;
  label?: string;
  className?: string;
  attribution?: PlacePhotoAttribution | null;
  showAttribution?: boolean;
}

/**
 * Resilient photograph container displaying user-uploaded field photos or
 * live Google Maps place photographs (with required Google Maps author attribution).
 */
export function TreeImage({
  src,
  alt,
  label,
  className = 'w-full h-full object-cover',
  attribution,
  showAttribution = false,
}: TreeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1B4332] via-[#23533E] to-[#2D6A4F] text-[#DCE8E0] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Trees className="h-8 w-8 opacity-80 mb-1.5" aria-hidden="true" />
        <span className="text-xs font-medium text-white/90 text-center">
          {label || 'GLA University Campus'}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
      {showAttribution && attribution?.displayName && (
        <div className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded bg-black/55 backdrop-blur-[2px] text-[10px] text-white/90 max-w-[85%] truncate">
          {attribution.uri ? (
            <a
              href={attribution.uri}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="hover:underline"
            >
              Photo: {attribution.displayName}
            </a>
          ) : (
            <span>Photo: {attribution.displayName}</span>
          )}
        </div>
      )}
    </div>
  );
}
