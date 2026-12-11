/**
 * The first thing Tab reaches on every page (WCAG 2.4.1 Bypass Blocks).
 * Hidden until focused, then a pill in the top-left corner; Enter moves
 * focus to <main id="main-content">, past the rail and panel. Every page's
 * <main> carries that id: the app shell, /focus, /login and /offline.
 *
 * z-[100] sits above everything else (dialogs are z-50).
 */
export function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    >
      Skip to main content
    </a>
  );
}
