import React, {useEffect, useState} from 'react';
import {Store} from 'lucide-react';

interface BusinessLogoProps {
  src?: string | null;
  alt: string;
  sizeClass?: string;
  roundedClass?: string;
  iconClass?: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function BusinessLogo({
  src,
  alt,
  sizeClass = 'w-12 h-12',
  roundedClass = 'rounded-2xl',
  iconClass = 'w-5 h-5',
  tone = 'light',
  className = '',
}: BusinessLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const cleanedSrc = typeof src === 'string' ? src.trim() : '';
  const showImage = Boolean(cleanedSrc && !failed);

  const fallbackBg =
    tone === 'dark'
      ? 'bg-white/10 border-white/20 text-[#93C5FD]'
      : 'bg-[#EEF4FF] border-slate-200 text-[#1D63ED]';

  return (
    <div
      className={`${sizeClass} ${roundedClass} overflow-hidden border shrink-0 flex items-center justify-center ${
        showImage ? 'bg-white border-slate-200' : fallbackBg
      } ${className}`}
    >
      {showImage ? (
        <img
          src={cleanedSrc}
          alt={alt}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : (
        <Store className={iconClass} strokeWidth={1.8} />
      )}
    </div>
  );
}
