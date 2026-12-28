import {
  GithubLogo,
  GoogleCalendarLogo,
  GoogleDriveLogo,
  GoogleTasksLogo,
} from '@/components/integrations/brand-logos';
import { cn } from '@/lib/utils';

import { RaolyLogo } from './auth-card';

const WORKS_WITH = [
  { name: 'Google Calendar', logo: GoogleCalendarLogo },
  { name: 'Google Tasks', logo: GoogleTasksLogo },
  { name: 'Drive', logo: GoogleDriveLogo },
  { name: 'GitHub', logo: GithubLogo },
];

/** The left half of SignIn.html: what Raoly is, with sample cards. */
export function AuthHero() {
  return (
    <aside
      aria-label="About Raoly"
      className="relative hidden flex-col justify-between gap-9 overflow-hidden border-r border-border bg-surface/60 px-14 py-12 lg:flex"
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(var(--raoly-border)_1px,transparent_1px)] [background-size:22px_22px] opacity-55"
      />
      <div
        aria-hidden
        className="absolute top-[120px] -right-40 size-[520px] rounded-full border border-divider"
      />
      <div
        aria-hidden
        className="absolute top-[190px] -right-[90px] size-[380px] rounded-full border border-divider"
      />

      <RaolyLogo className="relative h-11" />

      <div className="relative flex max-w-[540px] flex-col gap-[18px]">
        <span className="inline-flex h-[30px] w-fit items-center gap-2 rounded-full border border-border-strong bg-surface px-3 text-xs text-ink-soft">
          <span aria-hidden className="size-1.5 rounded-full bg-butter" />
          Time · Tasks · Focus · GitHub
        </span>
        <p className="font-display text-[42px] leading-[1.08] font-light text-balance xl:text-[50px]">
          Projects, time and focus in one calm place.
        </p>
        <p className="text-base leading-relaxed text-ink-muted">
          Plan tasks, track every hour, run focus sessions and see how healthy each project really
          is.
        </p>
      </div>

      <SampleCards />

      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-ink-faint">
        <span>Works with</span>
        {WORKS_WITH.map(({ name, logo: Logo }) => (
          <span key={name} className="inline-flex items-center gap-1.5 text-ink-soft">
            <Logo className="size-3.5" />
            {name}
          </span>
        ))}
      </div>
    </aside>
  );
}

const card = 'absolute border border-border-strong shadow-[0_24px_60px_rgba(0,0,0,0.45)]';
const HEAT = [
  'bg-(--heat-green-0)',
  'bg-(--heat-green-1)',
  'bg-(--heat-green-2)',
  'bg-(--heat-green-3)',
];

/** Sample data, for looks only. Hidden on short screens, where the text needs the room. */
function SampleCards() {
  return (
    <div
      aria-hidden
      className="relative h-[230px] w-[524px] origin-top-left scale-75 xl:h-[310px] xl:scale-100 [@media(max-height:760px)]:hidden"
    >
      <div
        className={cn(
          card,
          'top-[18px] left-0 flex w-[250px] items-center gap-4 rounded-[22px] bg-surface p-[18px]',
        )}
      >
        <svg width="72" height="72" viewBox="0 0 72 72" fill="none" strokeWidth="6">
          <circle cx="36" cy="36" r="30" className="stroke-accent" />
          <circle
            cx="36"
            cy="36"
            r="30"
            className="stroke-mint"
            strokeLinecap="round"
            strokeDasharray="188"
            strokeDashoffset="58"
            transform="rotate(-90 36 36)"
          />
        </svg>
        <div>
          <div className="text-[11px] text-mint">● Tracking</div>
          <div className="my-0.5 font-display text-[26px] leading-tight font-light tabular-nums">
            00:42:18
          </div>
          <div className="text-[11px] text-ink-muted">Raoly API</div>
        </div>
      </div>

      <div
        className={cn(
          card,
          'top-0 left-[230px] flex w-[280px] rotate-2 flex-col gap-2.5 rounded-[22px] bg-raised p-4',
        )}
      >
        <div className="flex gap-1.5 text-[11px]">
          <span className="rounded-full bg-coral-tint px-2.5 py-[3px] text-coral">Urgent</span>
          <span className="rounded-full bg-lilac-tint px-2.5 py-[3px] text-lilac">Frontend</span>
        </div>
        <div className="font-display text-[15px] font-medium">Fix OAuth redirect on Safari</div>
        <div className="flex flex-col gap-1.5 text-xs text-ink-soft">
          <span className="flex items-center gap-2">
            <span className="size-[13px] rounded-full bg-mint" />
            Reproduce on iOS
          </span>
          <span className="flex items-center gap-2">
            <span className="size-[13px] rounded-full border-[1.5px] border-ink-faint" />
            Patch callback handler
          </span>
        </div>
        <div className="h-1 rounded-full bg-border-strong">
          <div className="h-full w-1/2 rounded-full bg-butter" />
        </div>
      </div>

      <div
        className={cn(
          card,
          'top-[150px] left-10 flex w-[334px] flex-col gap-2.5 rounded-[22px] bg-surface p-4',
        )}
      >
        <div className="flex justify-between text-[11px] text-ink-muted">
          <span>Tracked time · 12 months</span>
          <span>1,412 h</span>
        </div>
        <div className="grid auto-cols-[9px] grid-flow-col grid-rows-[repeat(5,9px)] gap-[3px]">
          {Array.from({ length: 125 }, (_, i) => (
            <span key={i} className={cn('rounded-[2px]', HEAT[(((i * 7) ^ (i >> 1)) % 5) % 4])} />
          ))}
        </div>
      </div>

      <div className={cn(card, 'top-[178px] left-[392px] w-[130px] rounded-inner bg-raised p-3.5')}>
        <div className="text-[11px] text-ink-muted">Project health</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-display text-4xl font-extralight">82</span>
          <span className="text-[11px] text-mint">↑2</span>
        </div>
        <svg width="100" height="24" viewBox="0 0 100 24" fill="none">
          <polyline
            points="0,20 20,17 40,18 60,11 80,8 100,4"
            className="stroke-mint"
            strokeWidth="1.6"
          />
        </svg>
      </div>
    </div>
  );
}
