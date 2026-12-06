import {
  BadGatewayException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  type ApiError,
  type GenerateMeetingBriefInput,
  MEETING_BRIEF_TTL_DAYS,
  type MeetingBrief,
  type MeetingBriefLookup,
  type MeetingPrep,
  type RagSearchChunk,
} from '@pm/shared';
import { generateText, Output } from 'ai';
import { z } from 'zod';

import { AiProviderService } from '../ai';
import { aiErrorStatus, describeAiError } from '../ai/ai-errors';
import { GoogleCalendarRepository } from '../google-calendar';
import { RagSearchService } from '../google-drive/rag/rag-search.service';
import { UserTimeZoneService } from '../time-zone';
import { formatIn } from '../weekly-digest/zoned-time';
import { MeetingBriefRepository, type MeetingBriefRow } from './meeting-brief.repository';
import { MeetingPrepService } from './meeting-prep.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const PASSAGES = 5;
const MIN_SCORE = 0.45;
const TASKS_SHOWN = 5;

const REASON_TEXT: Record<string, string> = {
  'same-project': 'Its project is named in the meeting',
  'keyword-match': 'Shares a word with the meeting title',
  'recent-activity': 'Recently active',
};

/**
 * What the model fills in. Loose on purpose (no length or count limits) so
 * every provider's structured output accepts it; trimmed and capped below.
 */
const zModelBrief = z.object({
  summary: z.string(),
  openQuestions: z.array(z.string()),
  suggestedAgenda: z.array(z.string()),
  relatedDocNumbers: z.array(z.number()),
  confidence: z.number(),
});

/**
 * AI meeting briefs: a short summary, questions to ask and an agenda, from
 * the event (as synced: title, time, attendees), your prep notes, related
 * open tasks (meeting prep's own matching) and the closest passages in your
 * attached Drive files. Saved per event and reused for a week unless the
 * meeting moves. Uses whichever model AI_PROVIDER selects; nothing is written
 * anywhere but the brief itself.
 */
@Injectable()
export class MeetingBriefService {
  private readonly logger = new Logger(MeetingBriefService.name);

  constructor(
    private readonly ai: AiProviderService,
    private readonly prep: MeetingPrepService,
    private readonly calendar: GoogleCalendarRepository,
    private readonly rag: RagSearchService,
    private readonly briefs: MeetingBriefRepository,
    private readonly zones: UserTimeZoneService,
  ) {}

  /** The saved brief for an event (or null), and whether it's out of date. 404 for an unknown event. */
  async lookup(userId: string, calendarId: string, eventId: string): Promise<MeetingBriefLookup> {
    const prep = await this.prep.getPrep(userId, calendarId, eventId);
    const row = await this.briefs.find(userId, prep.calendarId, eventId);
    if (!row) return { brief: null, stale: false };
    return { brief: toBrief(row), stale: isStale(row, prep) };
  }

  /**
   * The saved brief while it's still good (under a week old, meeting not
   * moved), unless `regenerate`; otherwise a new one.
   * - 503 when AI is off, 404 for an unknown event
   * - 409 for an all-day event or one with nobody else on it (no meeting to prep)
   * - 429 / 502 when the model is rate limiting or fails
   */
  async getOrGenerate(userId: string, input: GenerateMeetingBriefInput): Promise<MeetingBrief> {
    this.ai.assertEnabled();
    const prep = await this.prep.getPrep(userId, input.calendarId, input.eventId);
    const event = await this.calendar.findEvent(userId, prep.calendarId, input.eventId);
    if (event?.isAllDay || prep.attendees.length === 0) {
      throw new ConflictException({
        error: {
          code: 'CONFLICT',
          message: 'Briefs are for timed meetings with other people on them',
        },
      } satisfies ApiError);
    }

    const saved = await this.briefs.find(userId, prep.calendarId, input.eventId);
    if (saved && !input.regenerate && !isStale(saved, prep)) return toBrief(saved);
    return this.generate(userId, prep);
  }

  private async generate(userId: string, prep: MeetingPrep): Promise<MeetingBrief> {
    const timeZone = await this.zones.get(userId);
    const people = prep.attendees.map((a) => a.displayName ?? a.email.split('@')[0]);
    // Title plus people: passages about *this* meeting, not just the topic.
    const query = `${prep.eventTitle} ${people.join(' ')}`.trim().slice(0, 500);
    const docs = await this.passages(userId, query);
    const tasks = prep.relatedTasks.slice(0, TASKS_SHOWN);

    const when = formatIn(new Date(prep.eventStartAt), timeZone, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });
    const attendeeLines = prep.attendees
      .map((a) => (a.displayName ? `${a.displayName} <${a.email}>` : a.email))
      .join(', ');
    const taskLines = tasks.length
      ? tasks
          .map((t) => `- ${t.title} (${t.projectName}; ${t.status}, ${t.priority} priority)`)
          .join('\n')
      : '(none found)';
    const docLines = docs.length
      ? docs
          .map((c, i) => `[${String(i + 1)}] ${c.fileName}\n${c.content.slice(0, 400)}`)
          .join('\n\n')
      : '(none found)';

    let out: z.infer<typeof zModelBrief>;
    try {
      const result = await generateText({
        model: this.ai.model(),
        output: Output.object({ schema: zModelBrief }),
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(60_000),
        instructions: `You prepare short meeting briefs for a personal project management app.
You get the meeting's title, time and attendees, the user's own prep notes, related open tasks from the app, and numbered passages from the user's Drive files.

Rules:
- summary: two or three plain sentences on what this meeting is most likely about, using the attendees and context. Don't invent facts the inputs don't support.
- openQuestions: three to five sharp, concrete questions to ask ("When does Lumen need the invoice?", not "What are the goals?").
- suggestedAgenda: three to five short agenda items, imperative, at most ten words each.
- relatedDocNumbers: the passage numbers that actually bear on this meeting, e.g. [1, 3]; [] if none do.
- confidence: 0 to 1, how much real context you had: about 0.9 with relevant passages and tasks, about 0.3 with only a title.
- Plain text only: no markdown, bullets or numbering inside the strings.`,
        prompt: `Meeting: ${prep.eventTitle}
When: ${when} (${timeZone})
Attendees: ${attendeeLines}

The user's prep notes:
${prep.notes.trim() || '(none yet)'}

Related open tasks:
${taskLines}

Passages from the user's Drive files:
${docLines}`,
      });
      out = result.output;
    } catch (err) {
      this.logger.warn(`Meeting brief failed: ${describeAiError(err)}`);
      if (aiErrorStatus(err) === 429) {
        throw new HttpException(
          {
            error: {
              code: 'RATE_LIMITED',
              message: 'The AI is rate limiting requests. Try again in a minute.',
            },
          } satisfies ApiError,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new BadGatewayException({
        error: { code: 'INTERNAL', message: 'The AI couldn’t write a brief just now. Try again.' },
      } satisfies ApiError);
    }

    const cited = [...new Set(out.relatedDocNumbers.map((n) => Math.trunc(n)))]
      .filter((n) => n >= 1 && n <= docs.length)
      .map((n) => docs[n - 1]);
    const row = await this.briefs.upsert({
      userId,
      calendarId: prep.calendarId,
      eventId: prep.eventId,
      eventTitle: prep.eventTitle,
      eventStartAt: new Date(prep.eventStartAt),
      payload: {
        summary: clean(out.summary, 800) || 'No summary.',
        openQuestions: list(out.openQuestions, 200),
        suggestedAgenda: list(out.suggestedAgenda, 150),
        relatedDocs: cited.map((c) => ({
          fileName: c.fileName,
          driveFileId: c.driveFileId,
          webViewLink: c.webViewLink,
          chunkId: c.chunkId,
          snippet: c.content.slice(0, 200),
          score: c.score,
        })),
        topRelatedTasks: tasks.map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          reason: REASON_TEXT[t.reason] ?? 'Related',
        })),
        confidence: Math.min(1, Math.max(0, Number.isFinite(out.confidence) ? out.confidence : 0)),
      },
      model: this.ai.modelName(),
      provider: this.ai.provider(),
    });
    this.logger.log(`Brief for an event written by ${row.provider}/${row.model}`);
    return toBrief(row);
  }

  /** The closest passages; none when RAG is off or fails (the brief goes on without them). */
  private async passages(userId: string, query: string): Promise<RagSearchChunk[]> {
    try {
      return (await this.rag.search(userId, { query, limit: PASSAGES, minScore: MIN_SCORE }))
        .chunks;
    } catch (err) {
      this.logger.warn(`Brief without documents: ${describeAiError(err)}`);
      return [];
    }
  }
}

/** Over a week old, or made for a different start time (the meeting moved). */
function isStale(row: MeetingBriefRow, prep: MeetingPrep): boolean {
  const old = Date.now() - row.generatedAt.getTime() > MEETING_BRIEF_TTL_DAYS * DAY_MS;
  const moved = row.eventStartAt.getTime() !== new Date(prep.eventStartAt).getTime();
  return old || moved;
}

const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** At most five non-empty items, without list markers the model may add anyway. */
function list(items: string[], max: number): string[] {
  return items
    .map((s) => clean(s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''), max))
    .filter(Boolean)
    .slice(0, 5);
}

function toBrief(row: MeetingBriefRow): MeetingBrief {
  const p = row.payload;
  return {
    eventId: row.eventId,
    calendarId: row.calendarId,
    eventTitle: row.eventTitle,
    eventStartAt: row.eventStartAt.toISOString(),
    summary: p.summary,
    openQuestions: p.openQuestions,
    suggestedAgenda: p.suggestedAgenda,
    relatedDocs: p.relatedDocs,
    topRelatedTasks: p.topRelatedTasks,
    confidence: p.confidence,
    model: row.model,
    provider: row.provider,
    generatedAt: row.generatedAt.toISOString(),
  };
}
