import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { RaolyLogo } from './auth-card';

/**
 * The left half of the sign-in and setup pages, from 1024px: the logo, a
 * headline and a picture of the app. `children` sits at the bottom.
 */
export function SidePanel({
  eyebrow,
  title,
  description,
  size = 'lg',
  children,
}: {
  eyebrow?: ReactNode;
  title: string;
  description: string;
  size?: 'lg' | 'md';
  children: ReactNode;
}) {
  return (
    <aside
      aria-label="About Raoly"
      className="sticky top-0 hidden h-screen flex-col overflow-hidden border-r border-border-strong bg-surface/60 px-[52px] pt-10 pb-11 lg:flex"
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(var(--raoly-border)_1px,transparent_1px)] [background-size:22px_22px]"
      />
      <div
        aria-hidden
        className="absolute top-[114px] -right-[180px] size-[520px] rounded-full border border-border-strong"
      />
      <div
        aria-hidden
        className="absolute top-[184px] -right-[110px] size-[380px] rounded-full border border-border-strong"
      />
      <div className="relative">
        <RaolyLogo />
      </div>
      <div
        className={cn(
          'relative flex max-w-[590px] flex-col gap-3.5',
          size === 'lg' ? 'mt-10 xl:mt-16' : 'mt-10',
        )}
      >
        {eyebrow}
        <p
          className={cn(
            'font-display font-light',
            size === 'lg'
              ? 'text-[40px] leading-[46px] tracking-[-0.8px] xl:text-[50px] xl:leading-[56px] xl:tracking-[-1px]'
              : 'text-[36px] leading-[44px] tracking-[-0.7px] xl:text-[40px] xl:leading-[48px] xl:tracking-[-0.8px]',
          )}
        >
          {title}
        </p>
        <p className="max-w-[520px] text-[15px] leading-[23px] text-ink-muted">{description}</p>
      </div>
      {children}
    </aside>
  );
}
