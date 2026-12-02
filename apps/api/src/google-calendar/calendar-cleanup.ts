import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { GoogleConnectionEvents } from '../google';
import { CalendarSyncService } from './calendar-sync.service';

/**
 * Drops the user's calendar mirror when their Google connection goes
 * (Disconnect, or access revoked at Google): no copy of a calendar Raoly can
 * no longer read stays behind.
 */
@Injectable()
export class CalendarCleanup implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void;

  constructor(
    private readonly events: GoogleConnectionEvents,
    private readonly sync: CalendarSyncService,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.events.onDisconnected((userId) => this.sync.forget(userId));
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }
}
