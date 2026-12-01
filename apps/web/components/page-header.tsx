import type { ReactNode } from 'react';

/** Page title block used by every (app) screen: Outfit 400 / 34 + a muted line. */
export function PageHeader({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <header>
      <h1 className="font-display text-[34px] leading-tight font-normal">{title}</h1>
      {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
    </header>
  );
}

/** Stand-in body for screens that later branches build out. */
export function ComingSoon({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-card border border-border bg-surface p-6 text-sm leading-relaxed text-ink-soft">
      {children}
    </section>
  );
}
