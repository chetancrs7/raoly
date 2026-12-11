'use client';

import {
  getGetDigestSettingsQueryKey,
  useGetDigestSettings,
  useSendDigestPreview,
  useUpdateDigestSettings,
} from '@pm/api-client';
import { DIGEST_SCHEDULE } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { Loader2, Send } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { toast } from 'sonner';

import { useGmailAccess } from '@/components/integrations/use-gmail-access';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/api-error';

/**
 * Settings.html "Notifications", with the one that exists so far: the
 * weekly digest (plain numbers, from your Gmail, Sunday 18:00 in your time
 * zone). The switch is saved on your account; Send a preview mails this
 * week's digest now.
 */
export function NotificationsCard() {
  const qc = useQueryClient();
  const id = useId();
  const gmail = useGmailAccess();
  const settings = useGetDigestSettings();
  const update = useUpdateDigestSettings();
  const preview = useSendDigestPreview();

  async function toggle(on: boolean) {
    try {
      const next = await update.mutateAsync({ data: { weeklyDigest: on } });
      qc.setQueryData(getGetDigestSettingsQueryKey(), next);
      toast.success(on ? 'Weekly digest on' : 'Weekly digest off');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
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

  const s = settings.data;
  const canSend = gmail === 'ready';
  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <div>
        <h2 className="font-display text-base font-medium">Notifications</h2>
        <p className="mt-1 text-[13px] text-ink-muted">Saved on your account, for every device.</p>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-3">
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
          <span className="block text-sm">Weekly digest (plain numbers)</span>
          <span className="block text-xs text-ink-faint">
            {s
              ? `Gmail · ${DIGEST_SCHEDULE.label} · ${s.timeZone}`
              : `Gmail · ${DIGEST_SCHEDULE.label}`}
          </span>
        </label>
        {settings.isPending ? (
          <Skeleton className="h-6 w-11 rounded-full" />
        ) : (
          <Switch
            id={id}
            checked={s?.weeklyDigest ?? false}
            disabled={!s || update.isPending}
            onCheckedChange={(on) => void toggle(on)}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-faint">
        <span className="min-w-0 flex-1">
          <DigestStatus />
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canSend || preview.isPending}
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
    </section>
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
  const next =
    s.weeklyDigest && s.nextSendAt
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
