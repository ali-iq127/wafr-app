import {useEffect, useState} from 'react';
import {Gift, Store} from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackIcon?: 'store' | 'gift';
  compact?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackIcon = 'store',
  compact = false,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const trimmed = src?.trim() || '';

  if (!trimmed || failed) {
    const Icon = fallbackIcon === 'gift' ? Gift : Store;
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#071022] via-[#0F244A] to-[#1D4ED8] text-white/90 text-center ${
          compact ? 'p-1.5' : 'p-3'
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon
          className={compact ? 'w-5 h-5 opacity-90 text-[#7EA9FB]' : 'w-7 h-7 mb-1.5 opacity-85 text-[#7EA9FB]'}
          strokeWidth={1.7}
        />
        {!compact && fallbackLabel && (
          <span className="text-xs font-medium opacity-85 leading-snug line-clamp-2">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={trimmed}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
