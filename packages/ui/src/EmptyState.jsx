import { cn } from './cn.js';

/**
 * Empty-state block: an optional icon (pass a lucide component, not an element),
 * a title, a message, and an optional action node (e.g. a Button).
 */
export function EmptyState({ icon: Icon, title, message, action, className }) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center py-12 text-center', className)}
    >
      {Icon && <Icon className="mb-3 h-10 w-10 text-ink opacity-40" aria-hidden="true" />}
      {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
      {message && <p className="mt-1 max-w-sm text-sm text-ink opacity-70">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
