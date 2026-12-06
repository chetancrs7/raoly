import { Injectable, Logger } from '@nestjs/common';
import { generateText } from 'ai';

import { describeAiError } from './ai-errors';
import { AiProviderService } from './ai-provider.service';

export interface RetroContext {
  weekLabel: string;
  totalMinutes: number;
  billableMinutes: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  upcomingMeetingCount: number;
  topProject: { name: string; minutes: number } | null;
}

const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

/**
 * The weekly digest's "reflection": three or four plain sentences from the
 * week's numbers. Best-effort: null when AI is off, the call fails or takes
 * over 20 seconds, and the digest goes out without it.
 */
@Injectable()
export class RetroSummaryService {
  private readonly logger = new Logger(RetroSummaryService.name);

  constructor(private readonly ai: AiProviderService) {}

  async generate(ctx: RetroContext): Promise<string | null> {
    if (!this.ai.isEnabled()) return null;
    try {
      const { text } = await generateText({
        model: this.ai.model(),
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(20_000),
        instructions: `You write a short weekly reflection for a personal productivity app.
Second person ("you tracked…"), plain and even: no cheerleading, no scolding.
Exactly three or four short sentences of plain text: no markdown, lists or headings.
Finish with one concrete suggestion for next week.`,
        prompt: `My week (${ctx.weekLabel}):
- Time tracked: ${String(hours(ctx.totalMinutes))} h (${String(hours(ctx.billableMinutes))} h billable)
- Tasks completed: ${String(ctx.completedTaskCount)}
- Tasks overdue now: ${String(ctx.overdueTaskCount)}
- Meetings in the next 7 days: ${String(ctx.upcomingMeetingCount)}
- Most time on: ${ctx.topProject ? `${ctx.topProject.name} (${String(hours(ctx.topProject.minutes))} h)` : 'no project'}`,
      });
      const summary = text.replace(/\s+\n/g, '\n').trim();
      return summary ? summary.slice(0, 1200) : null;
    } catch (err) {
      this.logger.warn(`Weekly reflection skipped: ${describeAiError(err)}`);
      return null;
    }
  }
}
