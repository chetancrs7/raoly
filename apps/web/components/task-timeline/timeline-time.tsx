import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';

/** "5 min ago", with the exact time on hover. */
export function TimelineTime({ iso }: { iso: string }) {
  const date = parseISO(iso);
  return (
    <time
      dateTime={iso}
      title={format(date, 'EEE d MMM yyyy, HH:mm')}
      className="text-xs text-ink-faint"
    >
      {Date.now() - date.getTime() < 60_000
        ? 'just now'
        : formatDistanceToNowStrict(date, { addSuffix: true })}
    </time>
  );
}
