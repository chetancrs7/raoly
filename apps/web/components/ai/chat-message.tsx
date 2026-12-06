import type { ChatCitation } from '@pm/shared';
import { ArrowUpRight, FileText } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

const driveLink = (c: ChatCitation) =>
  c.webViewLink ?? `https://drive.google.com/file/d/${encodeURIComponent(c.driveFileId)}/view`;

/** "[1]" in the text as a small link to that source; other brackets stay text. */
function withCitations(text: string, citations: ChatCitation[]): ReactNode[] {
  return text.split(/(\[\d{1,2}\])/g).map((part, i) => {
    const n = /^\[(\d{1,2})\]$/.exec(part);
    const source = n ? citations[Number(n[1]) - 1] : undefined;
    if (!source) return <Fragment key={i}>{part}</Fragment>;
    return (
      <a
        key={i}
        href={driveLink(source)}
        target="_blank"
        rel="noreferrer"
        title={source.fileName}
        className="mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-px items-center justify-center rounded-[6px] bg-lilac-tint px-1 align-middle text-[11px] font-medium text-lilac hover:bg-lilac hover:text-canvas"
      >
        {n?.[1]}
      </a>
    );
  });
}

/**
 * One turn. Yours sit right on the raised surface; the assistant's sit left
 * with their sources underneath (only those the text cites, or all of them if
 * it cites none by number).
 */
export function ChatBubble({
  role,
  content,
  citations = [],
  interrupted = false,
  children,
}: {
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
  interrupted?: boolean;
  /** Status under the text (a lookup in progress, an error). */
  children?: ReactNode;
}) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-[18px] rounded-br-[6px] bg-raised px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap">
          {content}
        </p>
      </div>
    );
  }
  const cited = citations.filter((_, i) => content.includes(`[${String(i + 1)}]`));
  const shown =
    cited.length > 0
      ? citations.map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => cited.includes(c))
      : citations.map((c, i) => ({ c, n: i + 1 }));

  return (
    <div className="flex max-w-[92%] flex-col gap-2.5">
      {content && (
        <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-ink">
          {withCitations(content, citations)}
        </p>
      )}
      {interrupted && <p className="text-xs text-ink-faint">Reply cut short.</p>}
      {children}
      {shown.length > 0 && (
        <ul aria-label="Sources" className="flex flex-col gap-1.5">
          {shown.map(({ c, n }) => (
            <li key={c.chunkId}>
              <a
                href={driveLink(c)}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'group flex items-center gap-2 rounded-[12px] border border-border px-3 py-2 text-[13px] transition-colors duration-160 hover:border-border-strong hover:bg-raised',
                )}
              >
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[6px] bg-lilac-tint px-1 text-[11px] font-medium text-lilac">
                  {n}
                </span>
                <FileText
                  className="size-4 shrink-0 text-ink-faint"
                  strokeWidth={1.6}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{c.fileName}</span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-ink-faint group-hover:text-ink"
                  strokeWidth={1.6}
                  aria-hidden
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
