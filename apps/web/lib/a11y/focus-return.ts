/**
 * Where focus was, so it can go back there after a flow that removes the
 * element it started from (a keyboard shortcut, a bar that disappears).
 * Radix dialogs return focus to their trigger on their own; this covers
 * the cases where there's no trigger left to return to.
 */
export function captureFocus(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  return el instanceof HTMLElement && el !== document.body ? el : null;
}

/**
 * Focuses `el` if it's still on the page, else the first match for
 * `fallbackSelector`. No scroll jump either way.
 */
export function restoreFocus(el: HTMLElement | null, fallbackSelector?: string): void {
  if (typeof document === 'undefined') return;
  if (el?.isConnected) {
    el.focus({ preventScroll: true });
    return;
  }
  if (fallbackSelector) {
    document.querySelector<HTMLElement>(fallbackSelector)?.focus({ preventScroll: true });
  }
}

/** True when focus is nowhere in particular (the body, or a removed node). */
export function focusIsLost(): boolean {
  const el = document.activeElement;
  return el === null || el === document.body || !el.isConnected;
}

/**
 * Waits until `settled()` (an exit animation has finished, say), then, if
 * focus was lost on the way, moves it to the first of `targets` that's on
 * the page: an element, or a selector. Gives up waiting after 1.5s.
 */
export function returnFocusWhenSettled(
  settled: () => boolean,
  targets: (HTMLElement | string | null)[],
): void {
  if (typeof document === 'undefined') return;
  const started = performance.now();
  const check = () => {
    if (!settled() && performance.now() - started < 1500) {
      requestAnimationFrame(check);
      return;
    }
    if (!focusIsLost()) return;
    for (const t of targets) {
      const el = typeof t === 'string' ? document.querySelector<HTMLElement>(t) : t;
      if (el?.isConnected) {
        el.focus({ preventScroll: true });
        return;
      }
    }
  };
  requestAnimationFrame(check);
}
