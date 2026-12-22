import { forwardRef, useId } from 'react';
import { cn } from './cn.js';

/** Field-level error line. role="alert" so screen readers announce it when it appears. */
export function FieldError({ children, id, className }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className={cn('mt-1 text-sm text-error', className)}>
      {children}
    </p>
  );
}

/**
 * Labeled text input with an error state. Generates an id so the label and the
 * error line are correctly associated (aria-describedby / aria-invalid).
 */
export const Input = forwardRef(function Input({ label, error, id, className, ...props }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  const errorId = `${inputId}-error`;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'w-full rounded-xl border bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors',
          'focus-visible:ring-2 focus-visible:ring-primary',
          error ? 'border-error' : 'border-primary/30',
          className,
        )}
        {...props}
      />
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
});
