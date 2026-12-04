import { Injectable, Logger } from '@nestjs/common';

export interface DriveAttachmentChanged {
  userId: string;
  driveFileId: string;
  change: 'attached' | 'detached';
}

type Listener = (event: DriveAttachmentChanged) => void;

/**
 * "A Drive file was attached to (or removed from) one of a user's projects
 * or tasks", for modules that act on attached files (Drive RAG indexes
 * them). This module knows nothing about them: they subscribe here.
 * Listeners run synchronously and must not throw or block; one that does is
 * logged and skipped, and the attach that triggered it still succeeds.
 */
@Injectable()
export class DriveAttachmentEvents {
  private readonly logger = new Logger(DriveAttachmentEvents.name);
  private readonly listeners = new Set<Listener>();

  /** Returns an unsubscribe function. */
  onChange(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  changed(event: DriveAttachmentChanged): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        this.logger.error(
          `Drive attachment listener failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
}
