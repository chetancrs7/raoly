'use client';

import { useGetGoogleStatus } from '@pm/api-client';
import { Clock, Folder, LayoutDashboard, ListChecks, type LucideIcon, Target } from 'lucide-react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { SidePanel } from '@/components/auth/side-panel';
import { cn } from '@/lib/utils';

import { filledTasks, firstName, initials, useSetup } from './setup-context';

const FIRST = { title: 'This is your Raoly.', description: 'It fills in as you go.' };
const COPY: Partial<Record<string, typeof FIRST>> = {
  '/welcome/tools': {
    title: 'Your day, already filled in.',
    description: 'Meetings land beside your tasks.',
  },
  '/welcome/project': {
    title: 'And there it is.',
    description: 'One project and a task or two is plenty to begin with.',
  },
  '/welcome/done': {
    title: 'Raoly is ready.',
    description: 'Pick a task and press start whenever you are.',
  },
};

const NAV: { label: string; icon: LucideIcon }[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Projects', icon: Folder },
  { label: 'Tasks', icon: ListChecks },
  { label: 'Time', icon: Clock },
  { label: 'Focus', icon: Target },
];

const DAY = [
  { time: '09:00', label: 'Focus session', from: 'Focus', tone: 'bg-mint-tint text-mint' },
  { time: '11:30', label: 'Design review', from: 'Calendar', tone: 'bg-lilac-tint text-lilac' },
  { time: '14:00', label: 'Send invoice', from: 'Tasks', tone: 'bg-butter-tint text-butter' },
];

/** The left half of the setup steps: a small Raoly that fills in with what's entered. */
export function SetupPanel() {
  const copy = COPY[usePathname()] ?? FIRST;
  const { name, project } = useSetup();
  const google = useGetGoogleStatus();
  const connected = google.data?.connected === true;
  const tasks = filledTasks(project.tasks).slice(0, 3);

  return (
    <SidePanel title={copy.title} description={copy.description} size="md">
      <div
        aria-hidden
        className="relative mt-10 flex min-h-[426px] w-full max-w-[616px] overflow-hidden rounded-card border border-border-strong bg-surface shadow-[0_18px_40px_rgba(0,0,0,0.45)] xl:mt-[127px] [@media(max-height:700px)]:hidden [@media(max-height:820px)]:mt-10"
      >
        <div className="flex w-[160px] shrink-0 flex-col justify-between border-r border-border-strong p-3.5 text-[13px]">
          <div className="flex flex-col gap-[18px]">
            <span className="flex items-center gap-2.5 px-2 py-1 font-medium">
              <Image
                src="/brand/raoly-mark.svg"
                alt=""
                width={28}
                height={38}
                className="h-[22px] w-4"
              />
              Raoly
            </span>
            <div className="flex flex-col gap-0.5">
              {NAV.map(({ label, icon: Icon }, i) => (
                <span
                  key={label}
                  className={cn(
                    'flex items-center gap-2.5 rounded-chip px-2.5 py-2 leading-[19px]',
                    i === 0 ? 'bg-raised text-ink' : 'text-ink-faint',
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.6} />
                  {label}
                </span>
              ))}
            </div>
          </div>
          <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mint-tint text-mint">
              {initials(name)}
            </span>
            <span className="truncate">{name}</span>
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3.5 p-5">
          <span className="truncate font-display text-xl leading-8">
            Good morning{firstName(name) && `, ${firstName(name)}`}
          </span>
          <PreviewBox title="Today" filled={connected}>
            {DAY.map((e) => (
              <span key={e.time} className="flex items-center gap-3 text-[13px] font-medium">
                <span className="w-[38px] shrink-0 text-xs text-ink-faint">{e.time}</span>
                {connected ? (
                  <span
                    className={cn(
                      'flex flex-1 items-center justify-between rounded-chip px-3 py-2 leading-[19px]',
                      e.tone,
                    )}
                  >
                    {e.label}
                    <span className="text-xs">{e.from}</span>
                  </span>
                ) : (
                  <Bar className="my-[5px] w-[150px]" />
                )}
              </span>
            ))}
          </PreviewBox>
          <PreviewBox
            title={project.name.trim() || 'First project'}
            filled={project.name.trim() !== ''}
          >
            {tasks.length > 0 ? (
              tasks.map((t, i) => (
                <span key={i} className="flex items-center gap-2 text-[13px] leading-[19px]">
                  <span className="size-3.5 shrink-0 rounded-full border-[1.5px] border-ink-faint" />
                  <span className="truncate">{t}</span>
                </span>
              ))
            ) : (
              <>
                <Bar className="w-[190px]" />
                <Bar className="w-[140px]" />
                <Bar className="w-[165px]" />
              </>
            )}
          </PreviewBox>
        </div>
      </div>
    </SidePanel>
  );
}

function PreviewBox({
  title,
  filled,
  children,
}: {
  title: string;
  filled: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-[16px] border border-border-strong p-4',
        filled ? 'bg-raised' : 'border-dashed',
      )}
    >
      <span
        className={cn(
          'truncate text-[13px] leading-[19px] font-medium',
          filled ? 'text-ink' : 'text-ink-faint',
        )}
      >
        {title}
      </span>
      {children}
    </div>
  );
}

function Bar({ className }: { className: string }) {
  return <span className={cn('h-2 max-w-full rounded-full bg-accent', className)} />;
}
