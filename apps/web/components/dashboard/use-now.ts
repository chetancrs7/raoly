'use client';

import { useEffect, useState } from 'react';

/**
 * The browser's clock, null until mounted. Server and browser can be in
 * different time zones, so anything showing "today" renders on the client
 * only, never mismatching the server HTML. Ticks every minute, so the
 * greeting and "today" roll over without a reload.
 */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => {
      clearInterval(id);
    };
  }, []);
  return now;
}
