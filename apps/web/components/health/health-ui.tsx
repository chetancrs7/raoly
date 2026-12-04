import type { HealthLabel } from '@pm/shared';

import { Badge } from '@/components/ui/badge';

/** How each band looks: the design's mint / butter / orange / coral. */
export const HEALTH_LOOK: Record<
  HealthLabel,
  { text: string; badge: 'mint' | 'butter' | 'orange' | 'coral'; color: string; textClass: string }
> = {
  healthy: { text: 'Healthy', badge: 'mint', color: 'var(--color-mint)', textClass: 'text-mint' },
  watch: { text: 'Watch', badge: 'butter', color: 'var(--color-butter)', textClass: 'text-butter' },
  'at-risk': {
    text: 'At risk',
    badge: 'orange',
    color: 'var(--color-orange)',
    textClass: 'text-orange',
  },
  critical: {
    text: 'Critical',
    badge: 'coral',
    color: 'var(--color-coral)',
    textClass: 'text-coral',
  },
};

export function HealthBadge({ label }: { label: HealthLabel }) {
  return <Badge variant={HEALTH_LOOK[label].badge}>{HEALTH_LOOK[label].text}</Badge>;
}

/** Health.html's gauge: a ring filled to the score, the number in the middle. */
export function HealthGauge({ score, label }: { score: number; label: HealthLabel }) {
  const r = 96;
  const circumference = 2 * Math.PI * r;
  return (
    <div
      className="relative size-[220px]"
      role="img"
      aria-label={`Health ${String(score)} of 100: ${HEALTH_LOOK[label].text}`}
    >
      <svg viewBox="0 0 220 220" className="size-full -rotate-90" aria-hidden>
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="14" />
        <circle
          cx="110"
          cy="110"
          r={r}
          fill="none"
          stroke={HEALTH_LOOK[label].color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${String((circumference * score) / 100)} ${String(circumference)}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-display text-[72px] leading-none font-extralight tabular-nums">
          {score}
        </span>
        <span className={`mt-1 text-[13px] ${HEALTH_LOOK[label].textClass}`}>
          {HEALTH_LOOK[label].text}
        </span>
      </div>
    </div>
  );
}
