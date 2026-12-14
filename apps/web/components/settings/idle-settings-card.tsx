'use client';

import { DEFAULT_PREFERENCES, IDLE_THRESHOLD_OPTIONS, type IdleThreshold } from '@pm/shared';
import { useId } from 'react';

import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { usePreferences, useSavePreferences } from '@/lib/preferences';
import { cn } from '@/lib/utils';

/**
 * Settings.html card with switch rows: idle detection on/off and after how
 * long. Saved on your account (every device), as soon as it changes.
 */
export function IdleSettingsCard() {
  const prefs = usePreferences();
  const { save } = useSavePreferences();
  const ids = { enabled: useId(), threshold: useId() };
  const settings = prefs.data ?? DEFAULT_PREFERENCES;
  const loading = prefs.isPending;

  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <div>
        <h2 className="font-display text-base font-medium">Idle detection</h2>
        <p className="mt-1 text-[13px] text-ink-muted">
          If a timer runs while you’re away, you’ll be asked what to log. Saved on your account.
        </p>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-3">
        <label htmlFor={ids.enabled} className="flex-1 cursor-pointer">
          <span className="block text-sm">Ask when I’m idle</span>
          <span className="block text-xs text-ink-faint">
            Only while a timer or pomodoro is running
          </span>
        </label>
        {loading ? (
          <Skeleton className="h-6 w-11 rounded-full" />
        ) : (
          <Switch
            id={ids.enabled}
            checked={settings.idleDetectionEnabled}
            disabled={!prefs.data}
            onCheckedChange={(on) => {
              void save(
                { idleDetectionEnabled: on },
                on ? 'Idle detection on' : 'Idle detection off',
              );
            }}
          />
        )}
      </div>

      <div
        className={cn(
          'flex items-center gap-3 border-t border-divider pt-3',
          !settings.idleDetectionEnabled && 'opacity-50',
        )}
      >
        <label htmlFor={ids.threshold} className="flex-1">
          <span className="block text-sm">Consider me idle after</span>
          <span className="block text-xs text-ink-faint">
            No mouse, keyboard or scrolling in any tab
          </span>
        </label>
        <NativeSelect
          id={ids.threshold}
          value={String(settings.idleDetectionThresholdMinutes)}
          disabled={!prefs.data || !settings.idleDetectionEnabled}
          onChange={(e) => {
            const minutes = Number(e.target.value) as IdleThreshold;
            void save(
              { idleDetectionThresholdMinutes: minutes },
              `Idle after ${String(minutes)} minutes`,
            );
          }}
          className="w-36"
        >
          {IDLE_THRESHOLD_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n} minutes
            </option>
          ))}
        </NativeSelect>
      </div>
    </section>
  );
}
