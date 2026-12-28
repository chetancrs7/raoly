import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The PNGs have a near-black background; blending drops it on lighter surfaces. */
export function RaolyLogo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <Image
        src="/brand/raoly-mark.png"
        alt=""
        width={310}
        height={390}
        priority
        className="h-full w-auto mix-blend-lighten"
        sizes="40px"
      />
      <Image
        src="/brand/raoly-wordmark.png"
        alt="Raoly"
        width={570}
        height={240}
        priority
        className="h-full w-auto mix-blend-lighten"
        sizes="110px"
      />
    </span>
  );
}

/** The card of SignIn.html. The logo is in the hero on wide screens, here below 1024px. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-[28px] border border-border bg-surface p-6 sm:p-8">
      <RaolyLogo className="h-[30px] lg:hidden" />
      {children}
    </div>
  );
}

const TABS = [
  { key: 'login', href: '/login', label: 'Sign in' },
  { key: 'register', href: '/register', label: 'Register' },
] as const;

/** Looks like the segmented control, but each side is a page with its own address. */
export function AuthTabs({ current }: { current: (typeof TABS)[number]['key'] }) {
  return (
    <nav
      aria-label="Account"
      className="flex gap-1 rounded-full border border-border bg-canvas p-1"
    >
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            'flex h-10 flex-1 items-center justify-center rounded-full text-sm font-medium transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring',
            t.key === current ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-xs text-ink-faint">
      <span className="h-px flex-1 bg-divider" />
      {children}
      <span className="h-px flex-1 bg-divider" />
    </div>
  );
}
