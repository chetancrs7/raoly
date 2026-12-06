'use client';

import {
  getGetMeetingBriefQueryKey,
  useGenerateMeetingBrief,
  useGetAiStatus,
  useGetMeetingBrief,
} from '@pm/api-client';
import type { MeetingBrief } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ArrowUpRight, ChevronRight, FileText, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

function confidence(c: number): { label: string; variant: 'mint' | 'butter' | 'coral' } {
  if (c >= 0.7) return { label: 'Good context', variant: 'mint' };
  if (c >= 0.4) return { label: 'Some context', variant: 'butter' };
  return { label: 'Little context', variant: 'coral' };
}

/**
 * The AI brief at the top of meeting prep: a saved one shows straight away
 * (GET never generates); "Write a brief" or ↻ asks for one. Only when AI is
 * on. Related tasks aren't repeated here: the prep panel lists them below.
 */
export function MeetingBriefSection({
  calendarId,
  eventId,
}: {
  calendarId: string;
  eventId: string;
}) {
  const ai = useGetAiStatus({ query: { staleTime: 5 * 60_000 } });
  const params = { calendarId, eventId };
  const saved = useGetMeetingBrief(params, { query: { enabled: ai.data?.enabled === true } });
  const generate = useGenerateMeetingBrief();
  const qc = useQueryClient();

  if (!ai.data?.enabled) return null;

  async function write(regenerate: boolean) {
    try {
      const brief = await generate.mutateAsync({ data: { calendarId, eventId, regenerate } });
      qc.setQueryData(getGetMeetingBriefQueryKey(params), { brief, stale: false });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const brief = saved.data?.brief ?? null;
  return (
    <section aria-label="AI brief" className="flex flex-col gap-2.5 rounded-[14px] bg-raised p-3.5">
      <div className="flex items-center gap-2">
        <Sparkles className="size-3.5 text-lilac" strokeWidth={1.8} aria-hidden />
        <h3 className="flex-1 text-[13px] font-medium">AI brief</h3>
        {brief && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                aria-label="Write a new brief"
                disabled={generate.isPending}
                onClick={() => void write(true)}
              >
                <RefreshCw
                  className={cn('size-3.5', generate.isPending && 'animate-spin')}
                  strokeWidth={1.8}
                  aria-hidden
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Write a new brief</TooltipContent>
          </Tooltip>
        )}
      </div>

      {saved.isPending ? (
        <Skeleton className="h-16 w-full rounded-[10px]" />
      ) : brief ? (
        <BriefBody
          brief={brief}
          stale={saved.data?.stale === true}
          busy={generate.isPending}
          onRefresh={() => void write(true)}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-ink-muted">
            A summary, questions to ask and an agenda, from the event, your notes, related tasks and
            attached files.
          </p>
          <Button
            size="sm"
            variant="secondary"
            disabled={generate.isPending}
            onClick={() => void write(false)}
          >
            {generate.isPending ? (
              <>
                <Loader2 className="animate-spin" strokeWidth={1.8} aria-hidden /> Writing…
              </>
            ) : (
              <>
                <Sparkles strokeWidth={1.8} aria-hidden /> Write a brief
              </>
            )}
          </Button>
        </div>
      )}
    </section>
  );
}

function BriefBody({
  brief,
  stale,
  busy,
  onRefresh,
}: {
  brief: MeetingBrief;
  stale: boolean;
  busy: boolean;
  onRefresh: () => void;
}) {
  const [docsOpen, setDocsOpen] = useState(false);
  const sure = confidence(brief.confidence);

  return (
    <div className={cn('flex flex-col gap-3 text-[13px]', busy && 'opacity-60')}>
      {stale && (
        <p className="rounded-[10px] bg-butter-tint px-3 py-2 text-xs text-butter">
          Written before the meeting moved, or over a week ago.{' '}
          <button type="button" className="underline underline-offset-2" onClick={onRefresh}>
            Write a new one
          </button>
        </p>
      )}
      <p className="leading-relaxed text-ink">{brief.summary}</p>

      {brief.openQuestions.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-ink-muted">Questions to ask</p>
          <ul className="flex flex-col gap-1">
            {brief.openQuestions.map((q, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="text-ink-faint">
                  ?
                </span>
                <span>{q}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {brief.suggestedAgenda.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-ink-muted">Suggested agenda</p>
          <ol className="flex flex-col gap-1">
            {brief.suggestedAgenda.map((a, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-3 shrink-0 text-ink-faint tabular-nums">{i + 1}.</span>
                <span>{a}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {brief.relatedDocs.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={docsOpen}
            onClick={() => {
              setDocsOpen((v) => !v);
            }}
            className="flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <ChevronRight
              className={cn('size-3.5 transition-transform duration-160', docsOpen && 'rotate-90')}
              strokeWidth={1.8}
              aria-hidden
            />
            From your files ({brief.relatedDocs.length})
          </button>
          {docsOpen && (
            <ul className="mt-1.5 flex flex-col gap-1">
              {brief.relatedDocs.map((d) => (
                <li key={d.chunkId}>
                  <a
                    href={
                      d.webViewLink ??
                      `https://drive.google.com/file/d/${encodeURIComponent(d.driveFileId)}/view`
                    }
                    target="_blank"
                    rel="noreferrer"
                    title={d.snippet}
                    className="group flex items-center gap-2 rounded-[8px] px-1 py-1 text-ink-soft hover:text-ink"
                  >
                    <FileText className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{d.fileName}</span>
                    <ArrowUpRight className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Badge variant={sure.variant}>{sure.label}</Badge>
        <span>
          {format(parseISO(brief.generatedAt), 'd MMM, HH:mm')} · {brief.model}
          {brief.provider === 'vllm' && ' (self-hosted)'}
        </span>
      </div>
    </div>
  );
}
