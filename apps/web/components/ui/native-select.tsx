import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

/**
 * A styled native <select>: keyboard, screen-reader and mobile pickers come
 * from the browser. Sized like Input (44px, 12px radius, canvas fill).
 */
export function NativeSelect({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <div className={cn('relative', className)}>
      <select
        data-slot="native-select"
        className={cn(
          'h-11 w-full min-w-0 appearance-none rounded-[12px] border border-input bg-canvas pr-9 pl-3 text-sm text-ink transition-colors outline-none',
          'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        strokeWidth={1.6}
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-faint"
      />
    </div>
  );
}
