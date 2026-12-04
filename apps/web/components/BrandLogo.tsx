'use client';

import { useState } from 'react';

type Props = { className?: string; size?: number };

export function BrandLogo({ className = '', size = 36 }: Props) {
  const [src, setSrc] = useState<'/logo.svg' | '/logo.png' | null>('/logo.svg');
  const [failedSvg, setFailedSvg] = useState(false);

  if (src === null) {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gold/60 bg-gold/10 text-gold font-display text-lg">
          ★
        </span>
        <span className="font-display text-lg tracking-wide text-white">
          STAR <span className="text-gold">HINDIS</span>
        </span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt="Star Hindis"
      width={size}
      height={size}
      style={{ height: size, width: 'auto' }}
      className={`object-contain ${className}`}
      onError={() => {
        if (src === '/logo.svg' && !failedSvg) {
          setFailedSvg(true);
          setSrc('/logo.png');
        } else {
          setSrc(null);
        }
      }}
    />
  );
}
