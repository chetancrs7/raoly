'use client';

import { AUDIT_ACTIONS, AUDIT_ENTITIES, type AuditAction, type AuditEntity } from '@pm/shared';
import { endOfMonth, format, isValid, parseISO, startOfMonth, subDays } from 'date-fns';
import { CalendarDays, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { DateRange } from 'react-day-picker';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { NativeSelect } from '@/components/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AUDIT_ACTION_LABEL, AUDIT_ENTITY_LABEL } from '@/lib/audit';

import { AuditExportButton } from './audit-export-button';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11-30" from the URL → a local Date, or null. */
function parseDay(v: string | null): Date | null {
  if (!v || !DAY.test(v)) return null;
  const d = parseISO(v);
  return isValid(d) ? d : null;
}

function isAction(v: string | null): v is AuditAction {
  return (AUDIT_ACTIONS as readonly (string | null)[]).includes(v);
}

function isEntity(v: string | null): v is AuditEntity {
  return (AUDIT_ENTITIES as readonly (string | null)[]).includes(v);
}

/**
 * The filters, from the URL: ?entity=task|…&action=create|update|delete|block|unblock&from=YYYY-MM-DD&to=YYYY-MM-DD&page=
 * Days are local calendar days. Without from/to the log covers all time.
 */
export function useAuditFilters() {
  const sp = useSearchParams();
  const action = sp.get('action');
  const entity = sp.get('entity');
  const from = parseDay(sp.get('from'));
  const to = parseDay(sp.get('to'));
  const range = from !== null && to !== null && from <= to ? { from, to } : null;
  const page = Number(sp.get('page'));
  return {
    entity: isEntity(entity) ? entity : null,
    action: isAction(action) ? action : null,
    range,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Entity and action selects, day range, Clear and Export CSV; every change goes to the URL. */
export function AuditLogFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const f = useAuditFilters();
  const [rangeOpen, setRangeOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();

  function setParams(update: Record<string, string | null>) {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(update)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    params.delete('page');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  // One update for both ends, so neither overwrites the other.
  const setRange = (from: Date, to: Date) => {
    setParams({ from: format(from, 'yyyy-MM-dd'), to: format(to, 'yyyy-MM-dd') });
    setRangeOpen(false);
  };
  const now = new Date();
  const presets = [
    { label: 'Today', from: now, to: now },
    { label: 'Last 7 days', from: subDays(now, 6), to: now },
    { label: 'This month', from: startOfMonth(now), to: endOfMonth(now) },
    { label: 'Last 30 days', from: subDays(now, 29), to: now },
  ];
  const hasFilters = f.entity !== null || f.action !== null || f.range !== null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <NativeSelect
        aria-label="Entity"
        value={f.entity ?? ''}
        onChange={(e) => {
          setParams({ entity: e.target.value || null });
        }}
        className="w-44"
      >
        <option value="">Everything</option>
        {AUDIT_ENTITIES.map((en) => (
          <option key={en} value={en}>
            {AUDIT_ENTITY_LABEL[en]}
          </option>
        ))}
      </NativeSelect>

      <NativeSelect
        aria-label="Action"
        value={f.action ?? ''}
        onChange={(e) => {
          setParams({ action: e.target.value || null });
        }}
        className="w-44"
      >
        <option value="">All changes</option>
        {AUDIT_ACTIONS.map((a) => (
          <option key={a} value={a}>
            {AUDIT_ACTION_LABEL[a]}
          </option>
        ))}
      </NativeSelect>

      <Popover
        open={rangeOpen}
        onOpenChange={(open) => {
          setRangeOpen(open);
          // Each opening starts a new selection: first click = start, second = end.
          setDraft(undefined);
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="secondary" className="font-normal">
            <CalendarDays strokeWidth={1.6} aria-hidden />
            {f.range
              ? `${format(f.range.from, 'd MMM')} – ${format(f.range.to, 'd MMM yyyy')}`
              : 'Any date'}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-2 p-2">
          <div className="flex flex-wrap gap-1.5 px-1 pt-1">
            {presets.map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRange(p.from, p.to);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <Calendar
            mode="range"
            selected={draft}
            defaultMonth={f.range?.from ?? new Date()}
            numberOfMonths={2}
            onSelect={(r) => {
              setDraft(r);
              if (r?.from && r.to && r.from.getTime() !== r.to.getTime()) setRange(r.from, r.to);
            }}
          />
        </PopoverContent>
      </Popover>

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            router.replace(pathname, { scroll: false });
          }}
        >
          <X strokeWidth={1.6} aria-hidden /> Clear
        </Button>
      )}

      <AuditExportButton className="ml-auto" />
    </div>
  );
}
