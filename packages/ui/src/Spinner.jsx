import { cn } from './cn.js';

const sizes = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-6 w-6' };

/** Accessible loading spinner: role="status" + an sr-only label for screen readers. */
export function Spinner({ size = 'md', className, label = 'Loading' }) {
  return (
    <span role="status" className={cn('inline-block', className)}>
      <svg
        className={cn('animate-spin text-current', sizes[size] ?? sizes.md)}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
