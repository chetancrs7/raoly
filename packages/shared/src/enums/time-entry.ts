import { z } from 'zod';

export const TIME_ENTRY_SOURCES = ['manual', 'timer', 'pomodoro'] as const;
export const zTimeEntrySource = z.enum(TIME_ENTRY_SOURCES);
export type TimeEntrySource = z.infer<typeof zTimeEntrySource>;
