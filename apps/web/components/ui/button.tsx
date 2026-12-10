import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import * as React from 'react';

// Restyled to docs/design (Foundations.html): 44px controls, 14px radius,
// Inter 500 14px. primary = off-white fill / dark text, secondary = raised,
// dashed = add. Pressing scales it to 98% over 160ms ease-out (docs/design's
// press timing), unless the OS asks for reduced motion.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-control border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,scale] duration-160 ease-raoly outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
        secondary:
          'border-border-strong bg-raised text-ink hover:bg-inner-card aria-expanded:bg-inner-card',
        outline:
          'border-border-strong bg-transparent text-ink hover:bg-raised aria-expanded:bg-raised',
        dashed: 'border-dashed border-border-strong bg-transparent text-ink hover:bg-raised',
        ghost:
          'text-ink-muted hover:bg-raised hover:text-ink aria-expanded:bg-raised aria-expanded:text-ink',
        destructive:
          'bg-coral-tint text-coral hover:bg-coral-tint/80 focus-visible:border-destructive/40 focus-visible:ring-destructive/40',
        link: 'text-ink underline-offset-4 hover:underline',
      },
      size: {
        default:
          'h-11 gap-2 px-[18px] has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4',
        sm: "h-9 gap-1.5 rounded-[12px] px-3 text-[13px] [&_svg:not([class*='size-'])]:size-4",
        icon: 'size-11',
        'icon-sm': "size-9 rounded-[12px] [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
