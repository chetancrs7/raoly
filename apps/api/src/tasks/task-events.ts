import { Injectable, Logger } from '@nestjs/common';

export interface TaskSaved {
  userId: string;
  taskId: string;
}

type Listener = (event: TaskSaved) => void;

/**
 * "A task was created or changed", for modules that mirror tasks elsewhere
 * (Google Tasks). TasksModule knows nothing about them: they subscribe here.
 * Listeners run synchronously and must not throw or block; one that does is
 * logged and skipped, and the save that triggered it still succeeds.
 */
@Injectable()
export class TaskEvents {
  private readonly logger = new Logger(TaskEvents.name);
  private readonly listeners = new Set<Listener>();

  /** Returns an unsubscribe function. */
  onSaved(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  saved(event: TaskSaved): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        this.logger.error(
          `Task listener failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
}
