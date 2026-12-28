import { ArrowLeft } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The Figma file's buttons on these pages: taller and bolder than the app's. */
export const authButton = 'h-[52px] w-full text-[15px] font-semibold';
export const authInput = 'h-[50px] rounded-control px-4 text-[15px]';
export const authLabel = 'text-[15px] leading-[22px] font-semibold';

const backClass =
  'inline-flex w-fit items-center gap-2 rounded-control py-1 pr-2 text-[13px] font-medium text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring';

/** The R mark and the name, in the display font. */
export function RaolyLogo({ size = 'lg' }: { size?: 'lg' | 'sm' }) {
  const large = size === 'lg';
  return (
    <span className={cn('flex items-center', large ? 'gap-4' : 'gap-3')}>
      <Image
        src="/brand/raoly-mark.svg"
        alt=""
        width={28}
        height={38}
        priority
        className={large ? 'h-[38px] w-7' : 'h-[27px] w-5'}
      />
      <span
        className={cn(
          'font-display font-light tracking-[-0.5px]',
          large ? 'text-[40px] leading-[46px]' : 'text-[28px] leading-8',
        )}
      >
        Raoly
      </span>
    </span>
  );
}

/** The card on the right. The logo is in the panel on wide screens, here below 1024px. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-[28px] border border-border-strong bg-surface p-6 sm:p-8">
      <div className="lg:hidden">
        <RaolyLogo size="sm" />
      </div>
      {children}
    </div>
  );
}

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1
        tabIndex={-1}
        className="font-display text-[28px] leading-9 tracking-[-0.4px] text-balance outline-none"
      >
        {title}
      </h1>
      {children && <p className="text-[15px] leading-[23px] text-ink-muted">{children}</p>}
    </div>
  );
}

/** A rounded square with an icon, above the heading of a card that reports something. */
export function AuthBadge({ tone, children }: { tone: 'mint' | 'butter'; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-[52px] items-center justify-center rounded-[16px] [&_svg]:size-6',
        tone === 'mint' ? 'bg-mint-tint text-mint' : 'bg-butter-tint text-butter',
      )}
    >
      {children}
    </span>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={backClass}>
      <ArrowLeft className="size-[18px]" strokeWidth={1.6} aria-hidden />
      {children}
    </Link>
  );
}

export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={backClass}>
      <ArrowLeft className="size-[18px]" strokeWidth={1.6} aria-hidden />
      {children}
    </button>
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
      className="flex rounded-full border border-border-strong bg-canvas p-1"
    >
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            'flex h-10 flex-1 items-center justify-center rounded-full text-[15px] font-semibold transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
    <div className="flex items-center gap-3.5 text-[13px] text-ink-faint">
      <span className="h-px flex-1 bg-border-strong" />
      {children}
      <span className="h-px flex-1 bg-border-strong" />
    </div>
  );
}
