interface BrandMarkProps {
  tone?: 'light' | 'dark';
  onClick?: () => void;
  className?: string;
}

/**
 * Strict WAFR | وفر brand mark.
 * Contains ONLY the exact brand name without any extra words, subtitles, or badges.
 */
export function BrandMark({tone = 'light', onClick, className = ''}: BrandMarkProps) {
  const textColor = tone === 'light' ? 'text-white' : 'text-[#071022]';
  const dividerColor = tone === 'light' ? 'text-white/30' : 'text-[#071022]/25';

  const content = (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none ${textColor} ${className}`}
    >
      <span className="font-display font-extrabold tracking-tight text-lg sm:text-xl leading-none">
        WAFR
      </span>
      <span aria-hidden="true" className={`font-light text-base leading-none ${dividerColor}`}>
        |
      </span>
      <span className="font-sans font-bold text-lg sm:text-xl leading-none">وفر</span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D63ED] rounded-md"
        aria-label="WAFR | وفر"
      >
        {content}
      </button>
    );
  }

  return content;
}
