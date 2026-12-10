'use client';

import { useEffect, useSyncExternalStore } from 'react';

/*
 * Whether the command palette is open, shared by the palette, the ⌘K
 * shortcut and every "Search ⌘K" button without a provider.
 */
let open = false;
// What had focus when it opened, to go back to on close (it has no trigger).
let returnFocus: HTMLElement | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCommandPaletteOpen(next: boolean | ((open: boolean) => boolean)): void {
  const value = typeof next === 'function' ? next(open) : next;
  if (value === open) return;
  if (value && typeof document !== 'undefined') {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  open = value;
  for (const l of listeners) l();
}

/** The element focused before the palette opened, if it's still on the page (once). */
export function takeReturnFocus(): HTMLElement | null {
  const el = returnFocus;
  returnFocus = null;
  return el?.isConnected ? el : null;
}

export function openCommandPalette(): void {
  setCommandPaletteOpen(true);
}

export function useCommandPaletteOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}

/**
 * ⌘K on macOS, Ctrl+K elsewhere: toggles the palette (as its footer says),
 * from anywhere, inputs included, since that's often where you are when
 * you want to jump. Left alone in rich-text editors, which use ⌘K for links.
 */
export function useCommandPaletteHotkey(): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) {
        return;
      }
      if (e.target instanceof HTMLElement && e.target.isContentEditable) return;
      e.preventDefault();
      if (e.repeat) return;
      setCommandPaletteOpen((o) => !o);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}

const isMac = () =>
  typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent);

/** "⌘" on Apple devices, "Ctrl" elsewhere ("⌘" while rendering on the server). */
export function useModKey(): string {
  return useSyncExternalStore(
    () => () => undefined,
    () => (isMac() ? '⌘' : 'Ctrl'),
    () => '⌘',
  );
}
