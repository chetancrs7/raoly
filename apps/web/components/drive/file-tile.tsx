import { cn } from '@/lib/utils';

import { fileKind } from './drive-files';

/** The design's file tile: the type ("DOC", "PDF") on its colour. */
export function FileTile({
  mimeType,
  name,
  className,
}: {
  mimeType: string;
  name: string;
  className?: string;
}) {
  const kind = fileKind(mimeType, name);
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-[10px] text-[10px] font-semibold tracking-wide',
        className,
      )}
      style={{ background: kind.tile[0], color: kind.tile[1] }}
    >
      {kind.ext}
    </span>
  );
}
