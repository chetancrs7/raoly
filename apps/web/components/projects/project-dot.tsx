import { cn } from '@/lib/utils';

/** The design's project marker: a ring in the project colour, not a filled dot. */
export function ProjectDot({
  color,
  size = 'sm',
  className,
}: {
  color: string | null;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block shrink-0 rounded-full',
        size === 'sm' ? 'size-2.5 border-2' : 'size-[18px] border-[3px]',
        !color && 'border-ink-faint',
        className,
      )}
      style={color ? { borderColor: color } : undefined}
    />
  );
}

/** The design's signal colours, offered as project colours. */
export const PROJECT_COLORS = [
  { name: 'Lilac', value: '#A99BE6' },
  { name: 'Sky', value: '#7FB2E8' },
  { name: 'Mint', value: '#8FD4A8' },
  { name: 'Butter', value: '#E8C468' },
  { name: 'Orange', value: '#E8A868' },
  { name: 'Coral', value: '#E58A80' },
] as const;

export const DEFAULT_PROJECT_COLOR = PROJECT_COLORS[0].value;

/** Minutes → "12h" / "7.5h". */
export function formatBudget(minutes: number): string {
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? String(hours) : hours.toFixed(1)}h`;
}
