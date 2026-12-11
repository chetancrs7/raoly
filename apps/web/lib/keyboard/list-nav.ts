'use client';

/**
 * J/K and friends act on whichever task list is on screen. The list view
 * registers its handlers while mounted; the shortcuts handler reads them at
 * key-press time, so nothing re-renders as they change.
 */
export type ListNav = {
  next: () => void;
  prev: () => void;
  open: () => void;
  toggleComplete: () => void;
  edit: () => void;
  /** Esc: drops the highlight, then the bulk selection. */
  clear: () => void;
};

let handlers: ListNav | null = null;

/** Registers `nav`; returns the unregister (which leaves a newer list alone). */
export function registerListNav(nav: ListNav): () => void {
  handlers = nav;
  return () => {
    if (handlers === nav) handlers = null;
  };
}

export function getListNav(): ListNav | null {
  return handlers;
}
