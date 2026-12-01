/**
 * The project a task was last added to, so the next quick add or "New task"
 * starts there. A per-browser convenience: missing or blocked storage just
 * means no default.
 */
const KEY = 'raoly:last-task-project';

export function rememberedProject(): string | undefined {
  try {
    return window.localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function rememberProject(projectId: string) {
  try {
    window.localStorage.setItem(KEY, projectId);
  } catch {
    // Not remembered; nothing else depends on it.
  }
}
