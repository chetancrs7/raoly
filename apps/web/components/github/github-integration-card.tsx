'use client';

import {
  getGetGithubOverviewQueryKey,
  getGetGithubStatusQueryKey,
  useConnectGithub,
  useDisconnectGithub,
  useGetGithubStatus,
} from '@pm/api-client';
import { GITHUB_NEW_TOKEN_URL, type GithubConnectionStatus } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ExternalLink, Loader2 } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';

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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

const BULLETS = [
  'Link repos to projects',
  'Sync commits and pull requests every 30 min',
  'Feeds each project’s GitHub tab and the GitHub page',
];

const linkClass =
  'inline-flex items-center gap-1 rounded-control text-xs text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Settings.html's GitHub service card, connected with a personal access
 * token rather than OAuth: Connect opens a dialog to paste one (the link
 * makes it with the right scopes ticked). Disconnecting forgets it; it stays
 * valid at GitHub until you revoke it there.
 */
export function GithubIntegrationCard() {
  const status = useGetGithubStatus();
  const [connectOpen, setConnectOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (status.isPending) return <Skeleton className="h-[200px] rounded-card" />;
  const s = status.data;

  return (
    <section
      aria-labelledby="service-github"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-lilac-tint text-[13px] font-semibold text-lilac"
        >
          GH
        </span>
        <div className="min-w-0 flex-1">
          {/* h2: a sibling of the Google account card, not one of its services. */}
          <h2 id="service-github" className="font-display text-base font-medium">
            GitHub
          </h2>
          <p className="text-xs text-ink-muted">Read-only · personal access token</p>
        </div>
      </div>

      {status.isError ? (
        <p className="text-sm text-coral">
          Couldn’t load: {getErrorMessage(status.error)}{' '}
          <button type="button" className="underline" onClick={() => void status.refetch()}>
            Try again
          </button>
        </p>
      ) : s?.connected ? (
        <Connected status={s} />
      ) : (
        <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-[13px] text-ink-soft">
          {BULLETS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Badge variant={s?.connected ? 'mint' : 'default'}>
          {s?.connected ? 'Connected' : 'Not connected'}
        </Badge>
        <span className="flex-1" />
        {s?.connected && (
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
        <Button
          variant={s?.connected ? 'secondary' : 'default'}
          size="sm"
          onClick={() => {
            setConnectOpen(true);
          }}
        >
          {s?.connected ? 'Replace token' : 'Connect GitHub'}
        </Button>
      </div>

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        replacing={Boolean(s?.connected)}
      />
      {s?.connected && (
        <DisconnectDialog open={confirmOpen} onOpenChange={setConfirmOpen} username={s.username} />
      )}
    </section>
  );
}

function Connected({ status }: { status: GithubConnectionStatus }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Avatar className="size-8">
          {status.avatarUrl && <AvatarImage src={status.avatarUrl} alt="" />}
          <AvatarFallback>{(status.username ?? '?').slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm">@{status.username}</div>
          {status.connectedAt && (
            <div className="text-xs text-ink-faint">
              Connected {format(parseISO(status.connectedAt), 'd MMM yyyy')}
            </div>
          )}
        </div>
        <a
          href="https://github.com/settings/tokens"
          target="_blank"
          rel="noreferrer"
          className={linkClass}
        >
          Manage tokens
          <ExternalLink className="size-3" strokeWidth={1.6} aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-ink-faint">Token scopes</span>
        {status.scopes.length > 0 ? (
          status.scopes.map((scope) => (
            <Badge key={scope} variant="outline">
              {scope}
            </Badge>
          ))
        ) : (
          <span className="text-xs text-ink-muted">set per repository (fine-grained token)</span>
        )}
      </div>
    </div>
  );
}

function ConnectDialog({
  open,
  onOpenChange,
  replacing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  replacing: boolean;
}) {
  const qc = useQueryClient();
  const id = useId();
  const connect = useConnectGithub();
  const [token, setToken] = useState('');
  const trimmed = token.trim();

  async function submit() {
    try {
      const s = await connect.mutateAsync({ data: { token: trimmed } });
      toast.success(`GitHub connected as @${s.username ?? ''}`, {
        description: 'Linked repositories sync now.',
      });
      setToken('');
      onOpenChange(false);
      qc.setQueryData(getGetGithubStatusQueryKey(), s);
      await qc.invalidateQueries({ queryKey: getGetGithubOverviewQueryKey() });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setToken('');
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{replacing ? 'Replace your GitHub token' : 'Connect GitHub'}</DialogTitle>
          <DialogDescription>
            Create a personal access token (classic) with the <code>repo</code> and{' '}
            <code>read:user</code> scopes, then paste it here. A fine-grained token with read access
            to contents, metadata and pull requests works too.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex flex-col gap-5"
        >
          <a
            href={GITHUB_NEW_TOKEN_URL}
            target="_blank"
            rel="noreferrer"
            className={`${linkClass} w-fit text-[13px]`}
          >
            Create a token at github.com (scopes ticked)
            <ExternalLink className="size-3" strokeWidth={1.6} aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <Field>
            <FieldLabel htmlFor={id}>Personal access token</FieldLabel>
            <Input
              id={id}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="ghp_…"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
              }}
            />
            <FieldDescription>
              Checked with GitHub, then kept in your Raoly database. Revoke it any time at
              github.com/settings/tokens.
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={trimmed.length < 20 || connect.isPending}>
              {connect.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {connect.isPending ? 'Checking…' : 'Connect'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DisconnectDialog({
  open,
  onOpenChange,
  username,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  username: string | null;
}) {
  const qc = useQueryClient();
  const disconnect = useDisconnectGithub();

  async function confirm() {
    try {
      await disconnect.mutateAsync();
      toast.success('GitHub disconnected', {
        description: 'Your token still works at GitHub until you revoke it there.',
      });
      onOpenChange(false);
      await qc.invalidateQueries({ queryKey: getGetGithubStatusQueryKey() });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Disconnect GitHub?</AlertDialogTitle>
          <AlertDialogDescription>
            Raoly forgets the token for @{username ?? 'your account'} and stops syncing. What’s
            already synced stays. The token itself keeps working at GitHub until you revoke it at
            github.com/settings/tokens.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={disconnect.isPending}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            {disconnect.isPending ? 'Disconnecting…' : 'Disconnect'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
