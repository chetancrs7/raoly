import {
  GithubLogo,
  GoogleCalendarLogo,
  GoogleDriveLogo,
  GoogleTasksLogo,
} from '@/components/integrations/brand-logos';
import { cn } from '@/lib/utils';

import { SidePanel } from './side-panel';

const WORKS_WITH = [
  { name: 'Google Calendar', logo: GoogleCalendarLogo },
  { name: 'Google Tasks', logo: GoogleTasksLogo },
  { name: 'Drive', logo: GoogleDriveLogo },
  { name: 'GitHub', logo: GithubLogo },
];

/** Beside sign in and register: what Raoly is, with sample cards. */
export function AuthHero() {
  return (
    <SidePanel
      eyebrow={
        <span className="inline-flex h-[35px] w-fit items-center gap-[9px] rounded-full border border-border-strong px-3.5 text-[13px] font-medium">
          <span aria-hidden className="size-[7px] rounded-full bg-butter" />
          Time · Tasks · Focus · GitHub
        </span>
      }
      title="Projects, time and focus in one calm place."
      description="Plan tasks, track every hour, run focus sessions and see how healthy each project really is."
    >
      <SampleCards />
      <div className="relative mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium xl:[@media(min-height:840px)]:mt-[70px]">
        <span className="font-normal text-ink-faint">Works with</span>
        {WORKS_WITH.map(({ name, logo: Logo }) => (
          <span key={name} className="inline-flex items-center gap-[7px]">
            <Logo className="size-4" />
            {name}
          </span>
        ))}
      </div>
    </SidePanel>
  );
}

const card = 'absolute border border-border-strong shadow-[0_24px_60px_rgba(0,0,0,0.45)]';
const HEAT = [
  'bg-(--heat-green-0)',
  'bg-(--heat-green-1)',
  'bg-(--heat-green-2)',
  'bg-(--heat-green-3)',
];

/** Sample data, for looks only. Smaller on short or narrow screens, gone when the text needs the room. */
function SampleCards() {
  return (
    <div
      aria-hidden
      className="relative mt-auto h-[230px] w-[526px] shrink-0 origin-top-left scale-75 [@media(max-height:680px)]:hidden xl:[@media(min-height:840px)]:h-[306px] xl:[@media(min-height:840px)]:scale-100"
    >
      <div
        className={cn(
          card,
          'top-[22px] left-0 flex w-[270px] items-center gap-5 rounded-[22px] bg-surface py-5 pr-6 pl-[22px]',
        )}
      >
        <svg width="68" height="68" viewBox="0 0 68 68" fill="none" strokeWidth="5">
          <circle cx="34" cy="34" r="31.5" className="stroke-accent" />
          <circle
            cx="34"
            cy="34"
            r="31.5"
            className="stroke-mint"
            strokeDasharray="139 198"
            transform="rotate(-90 34 34)"
          />
        </svg>
        <div className="flex flex-col gap-[3px] text-xs font-medium">
          <span className="text-mint">● Tracking</span>
          <span className="font-display text-[28px] leading-9 font-normal tracking-[-0.4px]">
            00:42:18
          </span>
          <span className="text-ink-muted">Raoly API</span>
        </div>
      </div>

      <div
        className={cn(
          card,
          'top-[156px] left-10 flex flex-col gap-3.5 rounded-inner bg-surface p-[17px]',
        )}
      >
        <div className="flex justify-between text-xs font-medium">
          <span className="text-ink-muted">Tracked time · 12 months</span>
          <span>1,412 h</span>
        </div>
        <div className="grid auto-cols-[9px] grid-flow-col grid-rows-[repeat(5,9px)] gap-[3px]">
          {Array.from({ length: 125 }, (_, i) => (
            <span key={i} className={cn('rounded-[2px]', HEAT[(((i * 7) ^ (i >> 1)) % 5) % 4])} />
          ))}
        </div>
      </div>

      <div
        className={cn(
          card,
          'top-[4px] left-[229px] flex w-[280px] rotate-2 flex-col gap-3 rounded-inner bg-raised p-[18px]',
        )}
      >
        <div className="flex gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-coral-tint px-2.5 py-1 text-coral">Urgent</span>
          <span className="rounded-full bg-lilac-tint px-2.5 py-1 text-lilac">Frontend</span>
        </div>
        <span className="font-display text-base leading-[22px] font-medium">
          Fix OAuth redirect on Safari
        </span>
        <div className="flex flex-col gap-2 text-[13px] leading-[19px]">
          <span className="flex items-center gap-2">
            <span className="size-3.5 rounded-full bg-mint" />
            Reproduce on iOS
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3.5 rounded-full border-[1.5px] border-ink-faint" />
            Patch callback handler
          </span>
        </div>
        <div className="h-1 rounded-full bg-accent">
          <div className="h-full w-1/2 rounded-full bg-butter" />
        </div>
      </div>

      <div
        className={cn(
          card,
          'top-[184px] left-[392px] flex w-[134px] flex-col gap-1 rounded-inner bg-surface p-[15px]',
        )}
      >
        <span className="text-xs font-medium text-ink-muted">Project health</span>
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-[40px] leading-[46px] font-light tracking-[-0.5px]">
            82
          </span>
          <span className="text-xs font-medium text-mint">↑2</span>
        </div>
        <svg width="100" height="20" viewBox="0 0 100 20" fill="none">
          <polyline
            points="0,17 20,13 40,14 60,8 80,6 100,2"
            className="stroke-mint"
            strokeWidth="1.6"
          />
        </svg>
      </div>
    </div>
  );
}
