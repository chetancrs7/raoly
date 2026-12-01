/**
 * What the user changes while a timer runs. The API takes the project, task
 * and description at start and can't edit a running timer, and a timer entry
 * is always saved billable. So the description and billable flag edited during
 * the run are kept here (per timer, keyed by its startedAt) and applied to the
 * saved entry right after Stop, from whichever control stops it.
 */
export interface TimerDraft {
  startedAt: string;
  description: string;
  isBillable: boolean;
}

const KEY = 'raoly:timer-draft';

export function readDraft(startedAt: string): TimerDraft | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Partial<TimerDraft>;
    return draft.startedAt === startedAt &&
      typeof draft.description === 'string' &&
      typeof draft.isBillable === 'boolean'
      ? (draft as TimerDraft)
      : null;
  } catch {
    return null;
  }
}

export function writeDraft(draft: TimerDraft) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage blocked: the edits apply only if stopped from this page.
  }
}

export function clearDraft() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}
