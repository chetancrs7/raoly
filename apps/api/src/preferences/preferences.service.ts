import { Injectable } from '@nestjs/common';
import type { UserPreferencesRow } from '@pm/db';
import {
  DEFAULT_PREFERENCES,
  IDLE_THRESHOLD_OPTIONS,
  type IdleThreshold,
  type UpdatePreferencesInput,
  type UserPreferences,
} from '@pm/shared';

import { UserTimeZoneService } from '../time-zone';
import { PreferencesRepository } from './preferences.repository';

function toThreshold(minutes: number): IdleThreshold {
  return (IDLE_THRESHOLD_OPTIONS as readonly number[]).includes(minutes)
    ? (minutes as IdleThreshold)
    : DEFAULT_PREFERENCES.idleDetectionThresholdMinutes;
}

function toDto(userId: string, row: UserPreferencesRow | null): UserPreferences {
  if (!row) return { userId, ...DEFAULT_PREFERENCES, configuredAt: null, updatedAt: null };
  return {
    userId,
    timezone: row.timezone,
    digestEnabled: row.digestEnabled,
    digestDay: row.digestDay,
    digestHour: row.digestHour,
    taskRemindersEnabled: row.taskRemindersEnabled,
    idleDetectionEnabled: row.idleDetectionEnabled,
    idleDetectionThresholdMinutes: toThreshold(row.idleDetectionThresholdMinutes),
    configuredAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Per-user preferences. No row means DEFAULT_PREFERENCES (reads never
 * write); the first PATCH creates it.
 */
@Injectable()
export class PreferencesService {
  constructor(
    private readonly repo: PreferencesRepository,
    private readonly timeZones: UserTimeZoneService,
  ) {}

  async get(userId: string): Promise<UserPreferences> {
    return toDto(userId, await this.repo.find(userId));
  }

  async update(userId: string, patch: UpdatePreferencesInput): Promise<UserPreferences> {
    return toDto(userId, await this.repo.upsert(userId, patch));
  }

  /** The digest's zone: the pinned one, else the browser's last report (UTC before any). */
  async digestTimeZone(prefs: UserPreferences): Promise<{ timeZone: string; pinned: boolean }> {
    if (prefs.timezone) return { timeZone: prefs.timezone, pinned: true };
    return { timeZone: await this.timeZones.get(prefs.userId), pinned: false };
  }
}
