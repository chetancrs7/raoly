import type { Ref } from 'react';

import { cn } from '@/lib/utils';

export const CODE_LENGTH = 6;

/**
 * One real input over six drawn boxes, so pasting, autofill (from an SMS or
 * the Passwords app) and screen readers all work as with any text field.
 */
export function CodeInput({
  value,
  onChange,
  invalid = false,
  describedBy,
  ref,
}: {
  value: string;
  onChange: (code: string) => void;
  invalid?: boolean;
  describedBy?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <div className="group relative">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="6-digit code"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => {
          onChange(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
        }}
        className="absolute inset-0 z-10 w-full cursor-text opacity-0"
      />
      <div aria-hidden className="grid grid-cols-6 gap-2 sm:gap-2.5">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span
            key={i}
            className={cn(
              'flex h-[60px] items-center justify-center rounded-control border bg-canvas font-display text-[28px] transition-colors duration-160',
              invalid ? 'border-coral text-coral' : 'border-border-strong',
              !invalid && value[i] && 'border-ink-faint/60',
              !invalid &&
                i === Math.min(value.length, CODE_LENGTH - 1) &&
                'group-focus-within:border-ink',
            )}
          >
            {value[i] ??
              (i === value.length && (
                <span className="hidden h-6 w-0.5 rounded-full bg-mint group-focus-within:block motion-safe:animate-pulse" />
              ))}
          </span>
        ))}
      </div>
    </div>
  );
}
