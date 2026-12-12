'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import { useCommandPaletteHotkey, useCommandPaletteOpen } from '@/lib/command-palette';

// cmdk, the search query and the palette's UI: fetched the first time it opens.
const CommandPalette = dynamic(
  () => import('./command-palette').then((m) => ({ default: m.CommandPalette })),
  { ssr: false },
);

/**
 * Mounted in the (app) layout in the palette's place. ⌘K / Ctrl+K is
 * registered here, always, so the shortcut works before the palette's code
 * has loaded; the palette itself is loaded on its first open (a beat on that
 * first ⌘K, cached after). Once loaded it stays mounted, so closing animates
 * and gives focus back as before.
 */
export function CommandPaletteLoader() {
  const open = useCommandPaletteOpen();
  const [loaded, setLoaded] = useState(false);
  useCommandPaletteHotkey();

  if (open && !loaded) setLoaded(true);
  return loaded ? <CommandPalette /> : null;
}
