'use client';

import { cn } from 'cn';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Pill group with one selected item (docs/design: "Segmented control, selected
 * = off-white"). Radix ToggleGroup gives arrow-key navigation; the empty value
 * a second click would produce is ignored so one option always stays selected.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  className,
  'aria-label': ariaLabel,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  className?: string;
  'aria-label': string;
}) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      onValueChange={(v) => {
        if (v) onValueChange(v as T);
      }}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex h-11 items-center gap-1 rounded-full border border-border bg-surface p-1',
        className,
      )}
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={o.value}
          className={cn(
            'h-full rounded-full px-4 text-[13px] font-medium whitespace-nowrap text-ink-muted transition-colors duration-160 ease-raoly outline-none',
            'hover:text-ink focus-visible:ring-2 focus-visible:ring-ring',
            'data-[state=on]:bg-ink data-[state=on]:text-canvas',
          )}
        >
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}
