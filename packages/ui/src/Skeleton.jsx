import { cn } from './cn.js';

/** Pulsing placeholder for loading states. Size via className (e.g. "h-4 w-32"). */
export function Skeleton({ className }) {
  return (
    <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-gray-200', className)} />
  );
}
