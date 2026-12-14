'use client';

import {
  getGetDigestSettingsQueryKey,
  useGetDigestSettings,
  useSendDigestPreview,
} from '@pm/api-client';
import {
  DEFAULT_PREFERENCES,
  DIGEST_DAY_LABELS,
  digestScheduleLabel,
  type UpdatePreferencesInput,
} from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { Loader2, Send } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useId, useMemo } from 'react';
import { toast } from 'sonner';

import { useGmailAccess } from '@/components/integrations/use-gmail-access';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/api-error';
import { usePreferences, useSavePreferences } from '@/lib/preferences';
import { cn } from '@/lib/utils';

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
/** The zone select's "follow my browser" option (stored as null). */
const AUTO_ZONE = '';

function zoneNames(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

/**
 * Settings.html "Notifications", the ones that exist: the weekly digest
 * (plain numbers, from your Gmail; on, Sundays 18:00, in your browser's zone
 * until you change it) and overdue-task reminders (the switch is saved; the
 * reminders themselves aren't sent yet). Saved on your account as soon as a
 * control changes; Send a preview mails this week's digest now.
 */
export function NotificationsCard() {
  const qc = useQueryClient();
  const ids = { digest: useId(), day: useId(), hour: useId(), zone: useId(), tasks: useId() };
  const gmail = useGmailAccess();
  const prefs = usePreferences();
  const digest = useGetDigestSettings();
  const { save } = useSavePreferences();
  const preview = useSendDigestPreview();
  const zones = useMemo(zoneNames, []);

  const p = prefs.data ?? DEFAULT_PREFERENCES;
  const ready = prefs.data !== undefined;
  const schedule = digestScheduleLabel(p.digestDay, p.digestHour);

  function change(patch: UpdatePreferencesInput, message: string) {
    void save(patch, message);
  }

  async function sendPreview() {
    try {
      const sent = await preview.mutateAsync();
      toast.success(`Digest sent to ${sent.sentTo}`, {
        description: `${sent.week.label} · it should arrive in a few seconds.`,
        duration: 6000,
      });
      await qc.invalidateQueries({ queryKey: getGetDigestSettingsQueryKey() });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const zoneLabel = digest.data
    ? `${digest.data.timeZone}${digest.data.timeZonePinned ? '' : ' (your browser)'}`
    : null;

  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <div>
        <h2 className="font-display text-base font-medium">Notifications</h2>
        <p className="mt-1 text-[13px] text-ink-muted">Saved on your account, for every device.</p>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-3">
        <label htmlFor={ids.digest} className="min-w-0 flex-1 cursor-pointer">
          <span className="block text-sm">Weekly digest (plain numbers)</span>
          <span className="block text-xs text-ink-faint">
            {zoneLabel ? `Gmail · ${schedule} · ${zoneLabel}` : `Gmail · ${schedule}`}
          </span>
        </label>
        <Toggle
          id={ids.digest}
          loading={prefs.isPending}
          checked={p.digestEnabled}
          disabled={!ready}
          onChange={(on) => {
            change({ digestEnabled: on }, on ? 'Weekly digest on' : 'Weekly digest off');
          }}
        />
      </div>

      <div
        className={cn(
          'grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_2fr]',
          !p.digestEnabled && 'opacity-50',
        )}
      >
        <Field id={ids.day} label="Day">
          <NativeSelect
            id={ids.day}
            value={String(p.digestDay)}
            disabled={!ready || !p.digestEnabled}
            onChange={(e) => {
              const day = Number(e.target.value);
              change({ digestDay: day }, `Digest on ${DIGEST_DAY_LABELS[day] ?? ''}s`);
            }}
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {DIGEST_DAY_LABELS[d]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id={ids.hour} label="Time">
          <NativeSelect
            id={ids.hour}
            value={String(p.digestHour)}
            disabled={!ready || !p.digestEnabled}
            onChange={(e) => {
              const hour = Number(e.target.value);
              change({ digestHour: hour }, `Digest at ${String(hour).padStart(2, '0')}:00`);
            }}
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id={ids.zone} label="Time zone">
          <NativeSelect
            id={ids.zone}
            value={p.timezone ?? AUTO_ZONE}
            disabled={!ready || !p.digestEnabled}
            onChange={(e) => {
              const tz = e.target.value === AUTO_ZONE ? null : e.target.value;
              change({ timezone: tz }, tz ? `Digest follows ${tz}` : 'Digest follows your browser');
            }}
          >
            <option value={AUTO_ZONE}>Automatic (your browser’s)</option>
            {p.timezone && !zones.includes(p.timezone) && (
              <option value={p.timezone}>{p.timezone}</option>
            )}
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-faint">
        <span className="min-w-0 flex-1">
          <DigestStatus />
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={gmail !== 'ready' || preview.isPending}
          onClick={() => void sendPreview()}
        >
          {preview.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Send strokeWidth={1.6} aria-hidden />
          )}
          {preview.isPending ? 'Sending…' : 'Send a preview'}
        </Button>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-3">
        <label htmlFor={ids.tasks} className="min-w-0 flex-1 cursor-pointer">
          <span className="block text-sm">Task overdue</span>
          <span className="block text-xs text-ink-faint">Saved for when reminders arrive</span>
        </label>
        <Toggle
          id={ids.tasks}
          loading={prefs.isPending}
          checked={p.taskRemindersEnabled}
          disabled={!ready}
          onChange={(on) => {
            change({ taskRemindersEnabled: on }, on ? 'Task reminders on' : 'Task reminders off');
          }}
        />
      </div>
    </section>
  );
}

function Toggle(props: {
  id: string;
  loading: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  if (props.loading) return <Skeleton className="h-6 w-11 rounded-full" />;
  return (
    <Switch
      id={props.id}
      checked={props.checked}
      disabled={props.disabled}
      onCheckedChange={props.onChange}
    />
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-ink-faint">
        {label}
      </label>
      {children}
    </div>
  );
}

/** The line under the digest row: what happens next, or what's missing. */
function DigestStatus() {
  const gmail = useGmailAccess();
  const settings = useGetDigestSettings();
  const s = settings.data;

  if (settings.isError) return <>Couldn’t load: {getErrorMessage(settings.error)}</>;
  if (!s || gmail === 'loading') return null;
  if (gmail !== 'ready') {
    return (
      <>
        {gmail === 'not_connected' ? 'Connect Google to get the digest · ' : 'Gmail not allowed · '}
        <Link
          href="/settings/integrations"
          className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          {gmail === 'not_connected' ? 'Integrations' : 'Reconnect'}
        </Link>
      </>
    );
  }
  const next = s.nextSendAt
    ? `Next: ${format(parseISO(s.nextSendAt), 'EEE d MMM, HH:mm')}`
    : 'Off. Previews still work.';
  const last = s.lastSentAt
    ? ` · last sent ${formatDistanceToNow(parseISO(s.lastSentAt), { addSuffix: true })}`
    : '';
  return (
    <>
      {next}
      {last}
    </>
  );
}
