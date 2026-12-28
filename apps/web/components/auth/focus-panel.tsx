import { SidePanel } from './side-panel';

/** 38% of the session gone, as drawn in the Figma file: 18:24 left of 50. */
const RADIUS = 166.2;
const LENGTH = 2 * Math.PI * RADIUS;

export function FocusPanel() {
  return (
    <SidePanel
      title="One task, one countdown."
      description="Focus sessions keep the task you picked in front of you and everything else out of sight."
    >
      <div
        aria-hidden
        className="relative mx-auto mt-auto mb-14 size-[min(340px,40vh)] xl:mb-24 [@media(max-height:560px)]:hidden"
      >
        <svg viewBox="0 0 340 340" fill="none" strokeWidth="7.65" className="size-full">
          <circle cx="170" cy="170" r={RADIUS} className="stroke-accent" />
          <circle
            cx="170"
            cy="170"
            r={RADIUS}
            className="stroke-mint"
            strokeDasharray={`${String(LENGTH * 0.62)} ${String(LENGTH)}`}
            transform="rotate(-90 170 170)"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[13px]">
          <span className="text-ink-muted">Fix OAuth redirect on Safari</span>
          <span className="font-display text-[min(72px,9vh)] leading-[1.08] font-light tracking-[-1.5px]">
            18:24
          </span>
          <span className="text-ink-faint">left of 50 minutes</span>
        </div>
      </div>
    </SidePanel>
  );
}
