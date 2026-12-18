import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge class names with Tailwind-aware de-duplication (last wins on conflicts). */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
