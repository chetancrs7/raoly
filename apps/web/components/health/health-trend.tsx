'use client';

import type { HealthSnapshot } from '@pm/shared';
import { format, parseISO } from 'date-fns';
import { useState } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';

const W = 800;
const H = 200;
const DAY_MS = 86_400_000;
const RANGES = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const;

const y = (score: number) => H - (score / 100) * H;

/**
 * Health.html's "Score trend": one point a day, the healthy (≥80) and watch
 * (60–79) bands shaded, the latest point marked. Plain SVG; the strokes
 * don't stretch with the width.
 */
export function HealthTrend({ history }: { history: HealthSnapshot[] }) {
  const [range, setRange] = useState<'30' | '90'>('90');
  const days = Number(range);
  const end = Date.now();
  const start = end - days * DAY_MS;
  const points = history
    .map((h) => ({ ...h, t: parseISO(h.snapshotAt).getTime() }))
    .filter((p) => p.t >= start);
  const x = (t: number) => ((t - start) / (end - start)) * W;
  const last = points.at(-1);
  const first = points.at(0);

  return (
    <section
      aria-labelledby="health-trend"
      className="flex min-w-0 flex-[3_1_520px] flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="health-trend" className="flex-1 font-display text-lg font-medium">
          Score trend
        </h2>
        <span className="text-xs text-ink-muted">
          Bands: ≥80 healthy · 60–79 watch · &lt;60 at risk
        </span>
        <SegmentedControl
          aria-label="Trend range"
          value={range}
          onValueChange={setRange}
          options={RANGES}
        />
      </div>
      {points.length < 2 ? (
        <p className="py-10 text-center text-sm text-ink-faint">
          {points.length === 0
            ? 'No snapshots in this range yet.'
            : 'One snapshot so far: the trend starts after tonight’s.'}
        </p>
      ) : (
        <div>
          <svg
            viewBox={`0 0 ${String(W)} ${String(H)}`}
            preserveAspectRatio="none"
            className="h-[200px] w-full"
            role="img"
            aria-label={`Health over the last ${String(days)} days: ${String(first?.score)} to ${String(last?.score)}`}
          >
            <rect x="0" y="0" width={W} height={y(80)} fill="var(--color-mint)" opacity=".06" />
            <rect
              x="0"
              y={y(80)}
              width={W}
              height={y(60) - y(80)}
              fill="var(--color-butter)"
              opacity=".06"
            />
            {[80, 60].map((v) => (
              <line
                key={v}
                x1="0"
                x2={W}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--color-border-strong)"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <polyline
              points={points.map((p) => `${String(x(p.t))},${String(y(p.score))}`).join(' ')}
              fill="none"
              stroke="var(--color-ink)"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {points.map((p) => (
              <circle key={p.snapshotAt} cx={x(p.t)} cy={y(p.score)} r="6" fill="transparent">
                <title>{`${String(p.score)} on ${format(p.t, 'd MMM')}`}</title>
              </circle>
            ))}
          </svg>
          {last && (
            // The marker is HTML so it stays round when the SVG stretches.
            <div className="pointer-events-none relative -mt-[200px] h-[200px]" aria-hidden>
              <span
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint"
                style={{
                  left: `${String((x(last.t) / W) * 100)}%`,
                  top: `${String((y(last.score) / H) * 100)}%`,
                }}
              />
            </div>
          )}
          <div className="mt-2 flex justify-between text-xs text-ink-faint">
            <span>{format(start, 'd MMM')}</span>
            <span>{format(start + (end - start) / 2, 'd MMM')}</span>
            <span>Today</span>
          </div>
        </div>
      )}
    </section>
  );
}
