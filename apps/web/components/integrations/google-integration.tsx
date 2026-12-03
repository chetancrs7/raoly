'use client';

import {
  getGetGoogleStatusQueryKey,
  useDisconnectGoogle,
  useGetGoogleStatus,
  useStartGoogleConnect,
} from '@pm/api-client';
import { GOOGLE_CONNECT_ERRORS, type GoogleConnectionStatus } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ExternalLink, Loader2 } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { SyncAllTasksButton } from '@/components/google-tasks/google-tasks-indicators';
import { SendTestEmailButton } from '@/components/integrations/send-test-email-button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

import { CONNECT_ERROR_MESSAGES, GOOGLE_SERVICES, type GoogleService } from './google-services';

const RETURN_TO = '/settings/integrations';

/**
 * Settings.html Integrations, for Google: the account card (connect,
 * reconnect, disconnect), then one card per Google service with whether its
 * access was granted. One consent screen covers them all.
 */
export function GoogleIntegration() {
  const status = useGetGoogleStatus();
  useConnectResult();

  if (status.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy aria-label="Loading integrations">
        <Skeleton className="h-[148px] rounded-card" />
        <div className="grid gap-4 md:grid-cols-2">
          {GOOGLE_SERVICES.map((s) => (
            <Skeleton key={s.key} className="h-[200px] rounded-card" />
          ))}
        </div>
      </div>
    );
  }
  if (status.isError && !status.data) {
    return (
      <section
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-5"
      >
        <p className="min-w-0 flex-1 text-[13px] text-ink-muted">
          Couldn’t load the Google connection. {getErrorMessage(status.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          disabled={status.isRefetching}
          onClick={() => void status.refetch()}
        >
          {status.isRefetching ? 'Retrying…' : 'Retry'}
        </Button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <GoogleAccountCard status={status.data} />
      <div className="grid gap-4 md:grid-cols-2">
        {GOOGLE_SERVICES.map((s) => (
          <ServiceCard key={s.key} service={s} status={status.data} />
        ))}
      </div>
    </div>
  );
}

/** After Google: `?connected=1` or `?error=…` → a toast, then a clean URL. */
function useConnectResult() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const connected = sp.get('connected');
    const error = sp.get('error');
    if (!connected && !error) return;
    const key = sp.toString();
    if (handled.current === key) return; // once, also under Strict Mode's double effect
    handled.current = key;

    if (connected === '1') {
      toast.success('Google connected');
      void qc.invalidateQueries({ queryKey: getGetGoogleStatusQueryKey() });
    } else if (error) {
      const known = GOOGLE_CONNECT_ERRORS.find((e) => e === error);
      toast.error(known ? CONNECT_ERROR_MESSAGES[known] : 'Couldn’t connect Google. Try again.');
    }
    router.replace(pathname, { scroll: false });
  }, [sp, router, pathname, qc]);
}

function GoogleAccountCard({ status }: { status: GoogleConnectionStatus }) {
  const qc = useQueryClient();
  const start = useStartGoogleConnect();
  const disconnect = useDisconnectGoogle();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  async function connect() {
    try {
      const { authUrl } = await start.mutateAsync({ data: { returnTo: RETURN_TO } });
      setRedirecting(true);
      // Google's consent screen is another site: a full page navigation.
      window.location.assign(authUrl);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function onDisconnect() {
    try {
      await disconnect.mutateAsync();
      toast.success('Google disconnected', { description: 'Access was revoked at Google.' });
      setConfirmOpen(false);
      await qc.invalidateQueries({ queryKey: getGetGoogleStatusQueryKey() });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const busy = start.isPending || redirecting;

  return (
    <section
      aria-labelledby="google-account-heading"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-raised text-[15px] font-semibold"
        >
          G
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="google-account-heading" className="font-display text-base font-medium">
            Google account
          </h2>
          <p className="truncate text-xs text-ink-muted">
            {status.connected
              ? `${status.email ?? ''}${status.connectedAt ? ` · since ${format(parseISO(status.connectedAt), 'd MMM yyyy')}` : ''}`
              : 'Separate from Google sign-in · revoke any time'}
          </p>
        </div>
        <Badge variant={status.connected ? 'mint' : 'default'}>
          {status.connected ? 'Connected' : 'Not connected'}
        </Badge>
      </div>

      <p className="text-[13px] text-ink-soft">
        {status.connected
          ? 'Calendar, Tasks, Gmail and Drive use this account, with the access you granted below.'
          : 'One consent screen covers Calendar, Tasks, Gmail and Drive. Signing in with Google doesn’t give Raoly this access; connecting here does.'}
      </p>

      <div className="flex flex-wrap items-center gap-2 border-t border-divider pt-3">
        <Button
          variant={status.connected ? 'secondary' : 'default'}
          size="sm"
          disabled={busy}
          onClick={() => void connect()}
        >
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {busy ? 'Opening Google…' : status.connected ? 'Reconnect' : 'Connect Google'}
        </Button>
        {status.connected && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmOpen(true);
            }}
          >
            Disconnect
          </Button>
        )}
        <span className="flex-1" />
        <a
          href="https://myaccount.google.com/connections"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-control text-xs text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        >
          Manage at Google
          <ExternalLink className="size-3" strokeWidth={1.6} aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Google?</AlertDialogTitle>
            <AlertDialogDescription>
              Raoly’s access to {status.email ?? 'this account'} is revoked at Google and its tokens
              are deleted. Signing in with Google keeps working. You can connect again any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={disconnect.isPending}
              onClick={(e) => {
                e.preventDefault(); // stay open until the request settles
                void onDisconnect();
              }}
            >
              {disconnect.isPending ? 'Disconnecting…' : 'Disconnect'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** Settings.html service card, minus the switch and Configure (they come with each service). */
function ServiceCard({
  service,
  status,
}: {
  service: GoogleService;
  status: GoogleConnectionStatus;
}) {
  const live = service.liveLabel !== undefined;
  const granted = status.connected && status.scopes.includes(service.scope);
  const extraMissing =
    granted &&
    service.extraScope !== undefined &&
    !status.scopes.includes(service.extraScope.scope);
  const chip = !status.connected
    ? { label: 'Not connected', variant: 'default' as const }
    : !granted
      ? { label: 'Not granted', variant: 'butter' as const }
      : extraMissing && service.extraScope
        ? { label: service.extraScope.label, variant: 'butter' as const }
        : { label: service.liveLabel ?? 'Access granted', variant: 'mint' as const };
  const hint = !status.connected
    ? live
      ? 'Connect Google to start'
      : 'Coming soon'
    : !granted
      ? 'Reconnect and tick it at Google'
      : extraMissing && service.extraScope
        ? service.extraScope.hint
        : live
          ? ''
          : 'Coming soon';

  return (
    <section
      aria-labelledby={`service-${service.key}`}
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-[12px] text-[13px] font-semibold"
          style={{ background: service.tile.bg, color: service.tile.fg }}
        >
          {service.abbr}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={`service-${service.key}`} className="font-display text-base font-medium">
            {service.name}
          </h3>
          <p className="text-xs text-ink-muted">{service.mode}</p>
        </div>
      </div>
      <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-[13px] text-ink-soft">
        {service.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Badge variant={chip.variant}>{chip.label}</Badge>
        <span className="flex-1" />
        {service.action === 'syncTasks' && granted ? (
          <SyncAllTasksButton />
        ) : service.action === 'sendTestEmail' && granted && status.email ? (
          <SendTestEmailButton to={status.email} />
        ) : (
          hint && <span className="text-xs text-ink-faint">{hint}</span>
        )}
      </div>
    </section>
  );
}
