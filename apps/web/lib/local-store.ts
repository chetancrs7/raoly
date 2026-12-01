'use client';

import { useSyncExternalStore } from 'react';
import type { z } from 'zod';

/**
 * A JSON value in localStorage behind a schema. Snapshots are cached by the
 * raw string, so useSyncExternalStore sees the same object until it changes.
 * When storage is blocked the value lives in memory until the page reloads.
 */
export function createStore<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  const event = `${key}:change`;
  let memory: string | null = null;
  let cachedRaw: string | null | undefined;
  let cached = fallback;

  function rawValue(): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory;
    }
  }

  function read(): T {
    const raw = rawValue();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = fallback;
      if (raw !== null) {
        try {
          const parsed = schema.safeParse(JSON.parse(raw));
          if (parsed.success) cached = parsed.data;
        } catch {
          // Not JSON (hand-edited): the fallback.
        }
      }
    }
    return cached;
  }

  function write(value: T | null) {
    memory = value === null ? null : JSON.stringify(value);
    try {
      if (memory === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, memory);
    } catch {
      // Not persisted; `memory` keeps it for this page load.
    }
    window.dispatchEvent(new Event(event));
  }

  function subscribe(onChange: () => void) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) onChange();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(event, onChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(event, onChange);
    };
  }

  return {
    read,
    write,
    use: () => useSyncExternalStore(subscribe, read, () => fallback),
  };
}
