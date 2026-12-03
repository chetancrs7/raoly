import { RELATED_TASKS_LIMIT, type RelatedTask, type TaskPriority } from '@pm/shared';

/**
 * Words that show up in meeting titles all the time without saying what the
 * meeting is about. Without them "Weekly sync with Sam" would match every
 * task with "weekly" in it.
 */
const STOP_WORDS = new Set([
  'about',
  'agenda',
  'call',
  'catch',
  'check',
  'chat',
  'daily',
  'discuss',
  'discussion',
  'from',
  'have',
  'into',
  'meet',
  'meeting',
  'monthly',
  'notes',
  'review',
  'session',
  'standup',
  'stand',
  'sync',
  'team',
  'that',
  'this',
  'weekly',
  'what',
  'when',
  'where',
  'which',
  'with',
  'your',
]);

/**
 * The words of a title that can signal relevance: lowercase, split on
 * anything not a letter or digit, without stop words; 4+ letters, or 2+
 * characters with a digit in them ("q4", "v2", "2026").
 */
export function significantWords(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => (w.length >= 4 || (w.length >= 2 && /\d/.test(w))) && !STOP_WORDS.has(w));
  return new Set(words);
}

/** All the words of a title (for matching a phrase as whole words). */
function allWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Whether `phrase`'s words appear in `words` together, in order. */
function containsPhrase(words: string[], phrase: string[]): boolean {
  if (phrase.length === 0 || phrase.length > words.length) return false;
  for (let i = 0; i + phrase.length <= words.length; i++) {
    if (phrase.every((w, j) => words[i + j] === w)) return true;
  }
  return false;
}

export interface OpenTask {
  id: string;
  title: string;
  status: RelatedTask['status'];
  priority: TaskPriority;
  dueAt: Date | null;
  projectId: string;
  projectName: string;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/**
 * Open tasks that look related to a meeting, best first, at most 5:
 * - the event's title names the task's project, as whole words: `same-project`;
 * - they share significant words (whole words, not substrings): `keyword-match`,
 *   one point per shared word; a task whose whole title is in the event's
 *   title (or the other way round) counts as a strong match.
 * Ties go to higher priority, then the sooner due date. Not AI: a heuristic
 * you can read, kept in code so it's easy to tune.
 */
export function relatedTasks(eventTitle: string, tasks: OpenTask[]): RelatedTask[] {
  const eventWords = allWords(eventTitle);
  const eventSignificant = significantWords(eventTitle);
  if (eventWords.length === 0) return [];

  const scored = tasks
    .map((t) => {
      const taskWords = allWords(t.title);
      const shared = [...significantWords(t.title)].filter((w) => eventSignificant.has(w)).length;
      const whole =
        shared > 0 &&
        (containsPhrase(eventWords, taskWords) || containsPhrase(taskWords, eventWords));
      const keywordScore = shared + (whole ? 10 : 0);
      const projectWords = allWords(t.projectName);
      const namesProject =
        significantWords(t.projectName).size > 0 && containsPhrase(eventWords, projectWords);
      const score = keywordScore + (namesProject ? 3 : 0);
      const reason: RelatedTask['reason'] = keywordScore > 0 ? 'keyword-match' : 'same-project';
      return { t, score, reason };
    })
    .filter((s) => s.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        PRIORITY_RANK[a.t.priority] - PRIORITY_RANK[b.t.priority] ||
        (a.t.dueAt?.getTime() ?? Infinity) - (b.t.dueAt?.getTime() ?? Infinity) ||
        a.t.title.localeCompare(b.t.title),
    );

  return scored.slice(0, RELATED_TASKS_LIMIT).map(({ t, reason }) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    projectId: t.projectId,
    projectName: t.projectName,
    reason,
  }));
}
