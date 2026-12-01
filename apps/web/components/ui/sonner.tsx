'use client';

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

// Raoly is dark only in v1, so the theme is fixed instead of read from
// next-themes. Toasts use the raised surface; status shows in the icon colour.
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-mint" />,
        info: <InfoIcon className="size-4 text-sky" />,
        warning: <TriangleAlertIcon className="size-4 text-butter" />,
        error: <OctagonXIcon className="size-4 text-coral" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--raoly-raised)',
          '--normal-text': 'var(--raoly-ink)',
          '--normal-border': 'var(--raoly-border-strong)',
          '--border-radius': 'var(--raoly-r-control)',
          // richColors: signal text on a tint of the same hue (docs/design).
          '--success-bg': 'var(--raoly-mint-tint)',
          '--success-text': 'var(--raoly-mint)',
          '--success-border': 'var(--raoly-mint-tint)',
          '--error-bg': 'var(--raoly-coral-tint)',
          '--error-text': 'var(--raoly-coral)',
          '--error-border': 'var(--raoly-coral-tint)',
          '--warning-bg': 'var(--raoly-butter-tint)',
          '--warning-text': 'var(--raoly-butter)',
          '--warning-border': 'var(--raoly-butter-tint)',
          '--info-bg': 'var(--raoly-sky-tint)',
          '--info-text': 'var(--raoly-sky)',
          '--info-border': 'var(--raoly-sky-tint)',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'cn-toast font-sans',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
