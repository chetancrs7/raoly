import { BadGatewayException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { type ApiError, type ParsedTask, TASK_PRIORITIES } from '@pm/shared';
import { generateText, Output } from 'ai';
import { z } from 'zod';

import { ProjectsService } from '../projects';
import { UserTimeZoneService } from '../time-zone';
import { formatIn } from '../weekly-digest/zoned-time';
import { aiErrorStatus, describeAiError } from './ai-errors';
import { AiProviderService } from './ai-provider.service';

/**
 * What the model fills in. Kept loose (plain strings, no formats) so Gemini's
 * structured output accepts it; everything is checked again below.
 */
const zModelTask = z.object({
  title: z.string(),
  description: z.string().nullable(),
  projectId: z.string().nullable(),
  dueAt: z.string().nullable(),
  priority: z.enum(TASK_PRIORITIES).nullable(),
  estimatedMinutes: z.number().nullable(),
  confidence: z.number(),
  rationale: z.string(),
});

/**
 * Plain English → a task *proposal*. Nothing is written: the client shows it
 * for review and creates it through POST /tasks. Dates are read in the user's
 * own time zone; a project id the model makes up, or one that isn't yours,
 * is dropped.
 */
@Injectable()
export class NlTaskService {
  private readonly logger = new Logger(NlTaskService.name);

  constructor(
    private readonly ai: AiProviderService,
    private readonly projects: ProjectsService,
    private readonly zones: UserTimeZoneService,
  ) {}

  async parse(userId: string, text: string, now = new Date()): Promise<ParsedTask> {
    this.ai.assertEnabled();
    const [{ items: projects }, timeZone] = await Promise.all([
      this.projects.list(userId, { status: 'active' }, 1, 100),
      this.zones.get(userId),
    ]);
    const local = formatIn(now, timeZone, {
      weekday: 'long',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'longOffset',
    });
    const projectList =
      projects.map((p) => `- ${p.name} (id: ${p.id})`).join('\n') || '(no projects yet)';

    let output: z.infer<typeof zModelTask>;
    try {
      const result = await generateText({
        model: this.ai.model(),
        output: Output.object({ schema: zModelTask }),
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(30_000),
        instructions: `You turn one sentence into a task for a personal project management app.
The user's local time now: ${local} (${timeZone}).

The user's active projects (pick the best match, or null if none clearly fits):
${projectList}

Rules:
- title: a short imperative phrase ("Finish the API docs", not "I need to finish the API docs"), without the date, priority or project words.
- description: extra detail from the sentence worth keeping, else null.
- dueAt: ISO 8601 with the user's UTC offset shown above, or null if no date or time is mentioned. "Friday" means the next Friday at 17:00; "tomorrow" means tomorrow at 17:00; "next week" means next Monday at 09:00; a stated time wins.
- priority: "urgent", "asap" or "critical" → urgent; "important" or "high priority" → high; "low priority" or "whenever" → low; otherwise null.
- estimatedMinutes: only if a duration is stated ("2 hours" → 120), else null.
- projectId: the id of the matching project above, or null.
- confidence: 0 to 1, how sure you are the whole reading is right.
- rationale: one short sentence on how you read it, e.g. "Read 'Friday' as Fri 12 Dec, 17:00".`,
        prompt: text,
      });
      output = result.output;
    } catch (err) {
      this.logger.warn(`Task parse failed: ${describeAiError(err)}`);
      if (aiErrorStatus(err) === 429) {
        throw new HttpException(
          {
            error: {
              code: 'RATE_LIMITED',
              message: 'Gemini is rate limiting requests. Try again in a minute.',
            },
          } satisfies ApiError,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new BadGatewayException({
        error: { code: 'INTERNAL', message: 'The AI couldn’t read that. Try rewording it.' },
      } satisfies ApiError);
    }

    const project = projects.find((p) => p.id === output.projectId) ?? null;
    const due = output.dueAt ? new Date(output.dueAt) : null;
    const minutes =
      output.estimatedMinutes !== null && Number.isFinite(output.estimatedMinutes)
        ? Math.round(output.estimatedMinutes)
        : null;
    return {
      title: (output.title.trim() || text.trim()).slice(0, 300),
      description: output.description?.trim().slice(0, 5000) || null,
      projectId: project?.id ?? null,
      projectName: project?.name ?? null,
      dueAt: due && !Number.isNaN(due.getTime()) ? due.toISOString() : null,
      priority: output.priority,
      estimatedMinutes: minutes !== null && minutes >= 1 && minutes <= 10_000 ? minutes : null,
      confidence: Math.min(1, Math.max(0, output.confidence)),
      rationale: output.rationale.trim().slice(0, 400),
    };
  }
}
