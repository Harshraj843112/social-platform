import { useState } from 'react';
import { cn } from './cn.js';

/** Initials from a name, e.g. "Asha Rao" -> "AR". */
function initialsOf(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Avatar with an image plus an initials fallback (used on missing src or load error). */
export function Avatar({ src, name = '', size = 40, className }) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed;
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center overflow-hidden rounded-full bg-primary text-white',
        className,
      )}
      style={{ width: size, height: size }}
      role={showImage ? undefined : 'img'}
      aria-label={showImage ? undefined : name || 'avatar'}
    >
      {showImage ? (
        <img
          src={src}
          alt={name || 'avatar'}
          width={size}
          height={size}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="text-sm font-medium" aria-hidden="true">
          {initialsOf(name)}
        </span>
      )}
    </span>
  );
}
