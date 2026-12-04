import { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SalonImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SalonImage({ src, alt, className = '', fallbackLabel }: SalonImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 via-stone-100 to-zinc-200 text-zinc-500 p-6 text-center ${className}`}
      >
        <Sparkles className="w-5 h-5 text-zinc-400 mb-2" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-display text-lg text-zinc-700">{fallbackLabel || 'Royal Beauty Salon'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
