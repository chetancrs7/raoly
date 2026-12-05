'use client';

import Link from 'next/link';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { buildViewHref, useSavedViews, viewInitials } from '@/lib/saved-views';
import { cn } from '@/lib/utils';

/**
 * Pinned task views in the icon-only rail (Sidebar.html: no text labels,
 * aria-label + tooltip). Each is a 44px square with the view's initials. The
 * one whose filters are on screen gets a raised square and ring, leaving the
 * off-white square to the Tasks item. Nothing renders without pinned views.
 */
export function RailViews() {
  const { views, activeView } = useSavedViews('tasks');
  const pinned = views.filter((v) => v.pinned);
  if (pinned.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Pinned views"
      className="flex min-h-0 [scrollbar-width:none] flex-col items-center gap-2 overflow-y-auto [&::-webkit-scrollbar]:hidden"
    >
      <span aria-hidden className="my-1 h-px w-7 shrink-0 bg-border" />
      {pinned.map((v) => {
        const active = activeView?.id === v.id;
        return (
          <Tooltip key={v.id}>
            <TooltipTrigger asChild>
              <Link
                href={buildViewHref(v.route, v.query)}
                aria-label={`Saved view: ${v.name}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-control text-[13px] font-medium tracking-wide transition-colors duration-160 ease-raoly',
                  'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? 'bg-raised text-ink ring-1 ring-border-strong'
                    : 'text-ink-faint hover:bg-raised hover:text-ink',
                )}
              >
                <span aria-hidden>{viewInitials(v.name)}</span>
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {v.name}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
