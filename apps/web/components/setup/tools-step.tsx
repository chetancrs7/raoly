'use client';

import { useGetGithubStatus, useGetGoogleStatus } from '@pm/api-client';
import { Check, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';

import { authButton } from '@/components/auth/auth-card';
import { GithubConnectDialog } from '@/components/github/github-integration-card';
import { type BrandLogo, GithubLogo, GoogleLogo } from '@/components/integrations/brand-logos';
import {
  useConnectGoogle,
  useGoogleConnectResult,
} from '@/components/integrations/use-connect-google';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Step 2. One row for Google, not one per service as drawn: a single consent
 * screen covers Calendar, Tasks, Gmail and Drive.
 */
export function ToolsStep() {
  const google = useGetGoogleStatus();
  const github = useGetGithubStatus();
  const { connect, busy } = useConnectGoogle('/welcome/tools');
  const [githubOpen, setGithubOpen] = useState(false);
  useGoogleConnectResult();

  const any = google.data?.connected === true || github.data?.connected === true;

  return (
    <>
      <ul className="flex flex-col gap-2.5">
        <Tool
          logo={GoogleLogo}
          name="Google"
          detail="Calendar, Tasks, Gmail and Drive"
          loading={google.isPending}
          connected={google.data?.connected === true}
        >
          <Button
            variant="secondary"
            size="sm"
            aria-label="Connect Google"
            disabled={busy}
            onClick={() => void connect()}
          >
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {busy ? 'Opening…' : 'Connect'}
          </Button>
        </Tool>
        <Tool
          logo={GithubLogo}
          name="GitHub"
          detail="Commits and pull requests"
          loading={github.isPending}
          connected={github.data?.connected === true}
        >
          <Button
            variant="secondary"
            size="sm"
            aria-label="Connect GitHub"
            onClick={() => {
              setGithubOpen(true);
            }}
          >
            Connect
          </Button>
        </Tool>
      </ul>
      <Button asChild variant={any ? 'default' : 'secondary'} className={authButton}>
        <Link href="/welcome/project">{any ? 'Continue' : 'Skip for now'}</Link>
      </Button>
      <GithubConnectDialog open={githubOpen} onOpenChange={setGithubOpen} replacing={false} />
    </>
  );
}

function Tool({
  logo: Logo,
  name,
  detail,
  loading,
  connected,
  children,
}: {
  logo: BrandLogo;
  name: string;
  detail: string;
  loading: boolean;
  connected: boolean;
  /** The Connect button. */
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-3.5 rounded-[16px] border bg-canvas px-3.5 py-3',
        connected ? 'border-(--heat-green-2)' : 'border-border-strong',
      )}
    >
      <span
        aria-hidden
        className="flex size-[38px] shrink-0 items-center justify-center rounded-[11px] bg-raised"
      >
        <Logo className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-[15px] leading-[22px] font-semibold">{name}</span>
        <span className="text-[13px] leading-[19px] text-ink-muted">{detail}</span>
      </span>
      {loading ? (
        <Skeleton className="h-9 w-20 rounded-[12px]" />
      ) : connected ? (
        <span className="flex items-center gap-[5px] text-[13px] font-medium text-mint">
          <Check className="size-4" strokeWidth={1.8} aria-hidden />
          Connected
        </span>
      ) : (
        children
      )}
    </li>
  );
}
