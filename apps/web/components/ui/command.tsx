'use client';

import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import type * as React from 'react';

import { cn } from '@/lib/utils';

/*
 * cmdk, drawn as Palette.html: a 680px card, a large Outfit input under a
 * divider, uppercase group headings, rows with a 28px icon tile and a hint
 * on the right, the selected row on #232323.
 */

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn('flex h-full w-full flex-col overflow-hidden text-ink', className)}
      {...props}
    />
  );
}

/** The search row: icon, input, then `children` (e.g. an Esc key hint). */
function CommandInput({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & { icon?: React.ReactNode }) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex items-center gap-3 border-b border-border px-5 py-[18px]"
    >
      {icon ?? <Search className="size-5 shrink-0 text-ink-muted" strokeWidth={1.6} aria-hidden />}
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          'min-w-0 flex-1 bg-transparent font-display text-lg text-ink outline-none placeholder:text-ink-faint',
          className,
        )}
        {...props}
      />
      {children}
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        'max-h-[min(520px,calc(100dvh-16rem))] scroll-py-2 overflow-y-auto overscroll-contain p-2',
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn('px-3 py-10 text-center text-sm text-ink-muted', className)}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-ink-faint [&_[cmdk-group-heading]]:uppercase',
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn('mx-3 my-1 h-px bg-divider', className)}
      {...props}
    />
  );
}

function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-sm text-ink outline-none select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-[#232323]',
        className,
      )}
      {...props}
    />
  );
}

/** The 28px tile at the start of a row. */
function CommandIcon({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="command-icon"
      aria-hidden
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-divider text-ink-soft [&>svg]:size-3.5',
        className,
      )}
      {...props}
    />
  );
}

/** The muted text at the end of a row (a project name, a time). */
function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn('ml-auto max-w-[40%] shrink-0 truncate text-xs text-ink-faint', className)}
      {...props}
    />
  );
}

/** A key cap: Esc, ↑, ↵, ⌘. */
function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[6px] border border-[#333] px-1.5 font-sans text-[11px] text-ink-muted',
        className,
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandIcon,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  Kbd,
};
