'use client';

import type { SavedViewRoute } from '@pm/shared';
import { Bookmark, Check, ChevronDown, Pin, Plus, Settings2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { buildViewHref, useSavedViews, useViewSummary } from '@/lib/saved-views';
import { cn } from '@/lib/utils';

import { ManageViewsDialog } from './manage-views-dialog';
import { SaveViewDialog } from './save-view-dialog';

/**
 * The page's saved views: pick one, save the current filters, or manage
 * them. The trigger shows the view whose filters are on screen (filled), or
 * "Views" (outlined) when the filters don't match one. Loading a view is a
 * navigation (push), so Back returns to the previous filters.
 */
export function ViewsMenu({ route = 'tasks' }: { route?: SavedViewRoute }) {
  const router = useRouter();
  const { list, views, activeView, currentQuery } = useSavedViews(route);
  const summarize = useViewSummary();
  const [saveOpen, setSaveOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={activeView ? 'secondary' : 'outline'}
            size="sm"
            aria-label={activeView ? `Saved views: ${activeView.name} is showing` : 'Saved views'}
          >
            <Bookmark
              className={cn('size-4', activeView && 'fill-current')}
              strokeWidth={1.6}
              aria-hidden
            />
            <span className="max-w-[160px] truncate">{activeView ? activeView.name : 'Views'}</span>
            <ChevronDown className="size-3.5 opacity-60" strokeWidth={1.8} aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {views.length === 0 ? (
            <p className="px-2 py-3 text-xs text-ink-muted">
              {list.isPending
                ? 'Loading views…'
                : list.isError
                  ? 'Couldn’t load your views.'
                  : 'No saved views yet. Save the current filters to come back to them.'}
            </p>
          ) : (
            <>
              <DropdownMenuLabel className="text-xs text-ink-faint">Saved views</DropdownMenuLabel>
              <div className="max-h-[min(50vh,360px)] overflow-y-auto">
                {views.map((v) => {
                  const active = activeView?.id === v.id;
                  return (
                    <DropdownMenuItem
                      key={v.id}
                      aria-label={`${v.name}: ${summarize(v.query)}${v.pinned ? ', pinned' : ''}${active ? ', showing' : ''}`}
                      className="items-start gap-2"
                      onSelect={() => {
                        router.push(buildViewHref(route, v.query));
                      }}
                    >
                      <Check
                        className={cn('mt-0.5 size-4', active ? 'opacity-100' : 'opacity-0')}
                        strokeWidth={1.8}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{v.name}</span>
                        <span className="block truncate text-xs text-ink-faint">
                          {summarize(v.query)}
                        </span>
                      </span>
                      {v.pinned && (
                        <Pin
                          className="mt-0.5 size-3.5 fill-current text-ink-faint"
                          strokeWidth={1.6}
                          aria-label="Pinned"
                        />
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </div>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onSelect={() => {
              setSaveOpen(true);
            }}
          >
            <Plus className="size-4" strokeWidth={1.8} aria-hidden /> Save current filters…
          </DropdownMenuItem>
          {views.length > 0 && (
            <DropdownMenuItem
              onSelect={() => {
                setManageOpen(true);
              }}
            >
              <Settings2 className="size-4" strokeWidth={1.6} aria-hidden /> Manage views…
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveViewDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        route={route}
        query={currentQuery}
        sameAs={activeView}
      />
      <ManageViewsDialog open={manageOpen} onOpenChange={setManageOpen} views={views} />
    </>
  );
}
