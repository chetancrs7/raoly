'use client';

import {
  getGetDigestSettingsQueryKey,
  getGetPreferencesQueryKey,
  updatePreferences,
  useGetPreferences,
} from '@pm/api-client';
import {
  DEFAULT_PREFERENCES,
  IDLE_THRESHOLD_OPTIONS,
  type UpdatePreferencesInput,
  type UserPreferences,
} from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';

/**
 * The signed-in user's preferences (GET /preferences), one cached query for
 * Settings and the idle detection in the layout. Rarely changes, so it's
 * fresh for a minute and refetched on focus after that (another tab or
 * device may have changed it).
 */
export function usePreferences() {
  return useGetPreferences({ query: { staleTime: 60_000 } });
}

/**
 * Saves a change at once (the switches and selects show it before the
 * request returns) and puts it back if the request fails.
 */
export function useSavePreferences() {
  const qc = useQueryClient();
  const [pending, setPending] = useState(0);

  async function save(patch: UpdatePreferencesInput, message: string) {
    const key = getGetPreferencesQueryKey();
    const before = qc.getQueryData<UserPreferences>(key);
    if (before) qc.setQueryData<UserPreferences>(key, { ...before, ...patch });
    setPending((n) => n + 1);
    try {
      qc.setQueryData(key, await updatePreferences(patch));
      toast.success(message);
      // The digest's next send depends on the switch, day, hour and zone.
      await qc.invalidateQueries({ queryKey: getGetDigestSettingsQueryKey() });
    } catch (err) {
      if (before) qc.setQueryData(key, before);
      toast.error(getErrorMessage(err));
    } finally {
      setPending((n) => n - 1);
    }
  }

  return { save, saving: pending > 0 };
}

/** Where idle settings lived per device before they moved to the account. */
const LEGACY_IDLE_KEY = 'raoly:timer-settings';

function readLegacyIdle(): UpdatePreferencesInput | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(LEGACY_IDLE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as { idleDetectionEnabled?: unknown; idleThresholdMinutes?: unknown };
    const patch: UpdatePreferencesInput = {};
    if (typeof v.idleDetectionEnabled === 'boolean') {
      patch.idleDetectionEnabled = v.idleDetectionEnabled;
    }
    const minutes = IDLE_THRESHOLD_OPTIONS.find((n) => n === v.idleThresholdMinutes);
    if (minutes !== undefined) patch.idleDetectionThresholdMinutes = minutes;
    return patch;
  } catch {
    return {}; // Not JSON: nothing to keep.
  }
}

function forgetLegacyIdle() {
  try {
    window.localStorage.removeItem(LEGACY_IDLE_KEY);
  } catch {
    // Storage blocked: nothing was readable either.
  }
}

/**
 * Once per device: idle settings used to be saved in this browser only. If
 * it has some that differ from the defaults, and the account's are still the
 * defaults (no other device got there first), they move to the account.
 * Either way the local copy is then removed, so this never runs again here.
 * If saving fails (offline), the local copy stays and the next load retries.
 */
export function useMigrateLegacyIdleSettings(prefs: UserPreferences | undefined) {
  const qc = useQueryClient();
  const done = useRef(false);

  useEffect(() => {
    if (!prefs || done.current) return;
    done.current = true;
    const legacy = readLegacyIdle();
    if (legacy === null) return;

    const accountUntouched =
      prefs.idleDetectionEnabled === DEFAULT_PREFERENCES.idleDetectionEnabled &&
      prefs.idleDetectionThresholdMinutes === DEFAULT_PREFERENCES.idleDetectionThresholdMinutes;
    const patch = Object.fromEntries(
      Object.entries(legacy).filter(
        ([k, v]) => DEFAULT_PREFERENCES[k as keyof typeof DEFAULT_PREFERENCES] !== v,
      ),
    ) as UpdatePreferencesInput;
    if (!accountUntouched || Object.keys(patch).length === 0) {
      forgetLegacyIdle();
      return;
    }
    updatePreferences(patch)
      .then((next) => {
        qc.setQueryData(getGetPreferencesQueryKey(), next);
        forgetLegacyIdle();
      })
      .catch(() => {
        done.current = false; // keep the local copy; try again on the next load
      });
  }, [prefs, qc]);
}
