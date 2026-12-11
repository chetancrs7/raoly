'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { getListNav } from './list-nav';
import { type Shortcut, type ShortcutContext, SHORTCUTS, type ShortcutScope } from './shortcuts';

/** How long the second key of a sequence (g → t) may take. */
export const SEQUENCE_TIMEOUT_MS = 1000;

const CHAR_KEYS = new Set(['?', '/']);

/** Typing wins: shortcuts never fire from a field. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** Enter belongs to whatever button or link has focus. */
function isActivatable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'a, button, summary, [role="button"], [role="checkbox"], [role="menuitem"], [role="tab"], [role="option"]',
    ) !== null
  );
}

/**
 * Anything modal or a menu is open (dialog, alert, the palette, a dropdown,
 * a select list): shortcuts wait. Radix handles Esc in there itself.
 */
function overlayOpen(): boolean {
  return (
    document.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"], [role="listbox"]',
    ) !== null
  );
}

function matchesCombo(combo: string[], e: KeyboardEvent): boolean {
  const mod = e.metaKey || e.ctrlKey;
  const chars = combo.filter((k) => k !== 'mod' && k !== 'shift');
  const char = chars.at(0);
  if (chars.length !== 1 || char === undefined) return false;
  // ⌘K must never also fire K: mod has to match exactly.
  if (combo.includes('mod') !== mod) return false;
  // ? and / are what's typed, whatever it takes to type them (⇧/ for ? on
  // most layouts), so shift is ignored for them.
  if (CHAR_KEYS.has(char)) return e.key === char;
  if (combo.includes('shift') !== e.shiftKey) return false;
  return e.key.toLowerCase() === char;
}

/**
 * The global keydown listener behind SHORTCUTS: combos, two-key sequences
 * (g then t, within a second), scopes, the typing guard (only Esc gets
 * through from a field; ⌘K has its own handler), and nothing while a
 * dialog or menu is open.
 */
export function useKeyboardShortcuts(context: Omit<ShortcutContext, 'router' | 'listNav'>): void {
  const router = useRouter();
  const ctxRef = useRef(context);
  ctxRef.current = context;

  useEffect(() => {
    // The first key of a sequence and when it was pressed. Compared at the
    // second key, not cleared by a timer: timers run late in busy or
    // background tabs, and a late G must not still be waiting.
    let pending: { key: string; at: number } | null = null;
    const reset = () => {
      pending = null;
    };

    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey) return;
      const escape = e.key === 'Escape';
      if (isTypingTarget(e.target) && !escape) return;
      if (overlayOpen()) {
        reset();
        return;
      }

      const listNav = getListNav();
      const scopes = new Set<ShortcutScope>(listNav ? ['global', 'tasks-list'] : ['global']);
      const ctx: ShortcutContext = { ...ctxRef.current, router, listNav };
      const run = (s: Shortcut) => {
        // Esc keeps its default (a search field still clears itself).
        if (!escape) e.preventDefault();
        s.handler?.(ctx);
      };
      const key = e.key.toLowerCase();
      const plain = !e.metaKey && !e.ctrlKey;

      // The second key of a sequence: it's consumed either way.
      if (pending !== null && e.timeStamp - pending.at > SEQUENCE_TIMEOUT_MS) reset();
      if (pending !== null) {
        const first = pending.key;
        reset();
        if (!plain) return;
        const match = SHORTCUTS.find(
          (s) => s.sequence?.[0] === first && s.sequence[1] === key && scopes.has(s.scope),
        );
        if (match) run(match);
        return;
      }

      const combo = SHORTCUTS.find(
        (s) =>
          s.keys !== undefined &&
          s.handler !== undefined &&
          !s.handledElsewhere &&
          scopes.has(s.scope) &&
          matchesCombo(s.keys, e),
      );
      if (combo) {
        if (combo.keys?.includes('enter') && isActivatable(e.target)) return;
        run(combo);
        return;
      }

      if (plain && !e.shiftKey) {
        const starts = SHORTCUTS.some((s) => s.sequence?.[0] === key && scopes.has(s.scope));
        if (starts) {
          e.preventDefault();
          pending = { key, at: e.timeStamp };
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      reset();
    };
  }, [router]);
}
