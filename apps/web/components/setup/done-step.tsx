'use client';

import { useGetGithubStatus, useGetGoogleStatus } from '@pm/api-client';
import { Check } from 'lucide-react';
import Link from 'next/link';

import { AuthBadge, authButton, AuthHeading } from '@/components/auth/auth-card';
import { Button } from '@/components/ui/button';

import { firstName, useSetup } from './setup-context';

/** The end of the setup: what was actually set up, then into the app. */
export function DoneStep() {
  const { name, project } = useSetup();
  const google = useGetGoogleStatus();
  const github = useGetGithubStatus();

  const tools = [google.data?.connected && 'Google', github.data?.connected && 'GitHub'].filter(
    Boolean,
  );
  const count = project.tasks.length;
  const rows = [
    project.created && {
      label: project.name,
      value: count === 0 ? 'Created' : `${String(count)} ${count === 1 ? 'task' : 'tasks'}`,
    },
    tools.length > 0 && { label: 'Connected tools', value: tools.join(', ') },
  ].filter((r) => r !== false);
  const first = firstName(name);

  return (
    <>
      <AuthBadge tone="mint">
        <Check strokeWidth={1.8} />
      </AuthBadge>
      <AuthHeading title={first ? `You’re all set, ${first}` : 'You’re all set'}>
        {rows.length > 0
          ? 'Raoly is ready to use.'
          : 'Raoly is ready to use. Connect your tools in Settings whenever you like.'}
      </AuthHeading>
      {rows.length > 0 && (
        <ul className="flex flex-col gap-3.5 rounded-[16px] border border-border-strong bg-canvas p-[18px]">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-3 text-[15px] leading-[23px]">
              <Check className="size-[18px] shrink-0 text-mint" strokeWidth={1.8} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{r.label}</span>
              <span className="shrink-0 text-[13px] text-ink-muted">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
      <Button asChild className={authButton}>
        <Link href="/">Open Raoly</Link>
      </Button>
      <Button asChild variant="secondary" className={authButton}>
        <Link href="/focus">Start a focus session</Link>
      </Button>
    </>
  );
}
