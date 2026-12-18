import { forwardRef } from 'react';
import { cva } from 'class-variance-authority';
import { cn } from './cn.js';
import { Spinner } from './Spinner.jsx';

const buttonVariants = cva(
  // base: layout + a visible focus ring + consistent disabled handling
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white hover:opacity-90',
        secondary: 'bg-secondary text-white hover:opacity-90',
        outline: 'border border-primary text-primary hover:bg-primary hover:text-white',
        ghost: 'text-ink hover:bg-black/5',
        destructive: 'bg-error text-white hover:opacity-90',
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

/**
 * Button with variants/sizes. When `loading` is true it shows a spinner and is
 * disabled, so a slow action cannot be fired twice.
 */
export const Button = forwardRef(function Button(
  { className, variant, size, loading = false, disabled, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  );
});

export { buttonVariants };
