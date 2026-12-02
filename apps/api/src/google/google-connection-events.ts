import { Injectable, Logger } from '@nestjs/common';

type DisconnectListener = (userId: string) => Promise<void>;

/**
 * "This user's Google connection is gone" (Disconnect, or the grant was
 * revoked at Google), for modules that keep Google data locally (the
 * calendar mirror) and must drop it. GoogleModule knows nothing about them:
 * they subscribe here. A failing listener is logged; the others still run.
 */
@Injectable()
export class GoogleConnectionEvents {
  private readonly logger = new Logger(GoogleConnectionEvents.name);
  private readonly listeners = new Set<DisconnectListener>();

  /** Returns an unsubscribe function. */
  onDisconnected(listener: DisconnectListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async disconnected(userId: string): Promise<void> {
    const results = await Promise.allSettled([...this.listeners].map((l) => l(userId)));
    for (const r of results) {
      if (r.status === 'rejected') {
        this.logger.error(
          `Disconnect cleanup failed for ${userId}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`,
        );
      }
    }
  }
}
