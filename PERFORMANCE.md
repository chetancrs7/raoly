# Performance

Measured numbers, what was optimized and why, and the two CI canaries: a bundle budget and LCP budgets. Update it whenever a change moves either one meaningfully.

All sizes are gzipped JavaScript from a production build (`next build`). "First load" means the chunks a browser downloads when a route is opened directly: root, layout and page chunks, polyfills excluded.

## At v1.0.0

Measured on the release branch (2026-12-16), with the same build, machine and method as the sections below.

| Measure                  | v1.0.0                                      | Branch 55 |
| ------------------------ | ------------------------------------------- | --------- |
| Bundle total, all chunks | **876.2 KB** across 95 chunks (124 KB left) | 871.8 KB  |
| LCP `/`, two runs        | 540 ms, 544 ms                              | 492, 304  |
| LCP `/tasks`             | 1008 ms, 768 ms                             | 772, 660  |
| LCP `/projects`          | 532 ms, 696 ms                              | 344, 532  |
| LCP `/login`             | 136 ms, 168 ms                              | 84, 96    |
| E2E suite                | 45 passed (14 in `a11y.spec.ts`)            | —         |

- The bundle grew 4.4 KB since Branch 55, across the branches that added the export, preferences and system status settings pages.
- The LCP values are well inside their budgets (2500 ms signed in, 2000 ms for `/login`). They vary between runs and are mostly local API time; nothing here points to a regression.
- Background job counts (last success and failure per queue) are on **Settings → System status** of the running app; a local build has no job history to report.

## Bundle budget

**Budget: 1000 KB**, the gzipped sum of every client chunk in `apps/web/.next/static/chunks`. It's enforced in CI after the build (`pnpm --filter @pm/web check:bundle-size`).

| Measured at Branch 55                                             | Size                                             |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| Total, all chunks                                                 | **871.8 KB** across 93 chunks (budget is +14.7%) |
| Largest chunks: React and React DOM (`framework-*`, `1c2bee6d-*`) | 67.2 KB, 53.1 KB                                 |
| Command palette, lazy (cmdk, palette UI)                          | 5.9 KB, 4.0 KB                                   |
| `?` help dialog, lazy                                             | 5.9 KB                                           |

- **It's a canary, not a first-load number.** It sums every chunk, route-only and lazy ones included, so it's far more than any page downloads. What it catches is growth: a new dependency, or code that stopped being tree-shaken.
- **Splitting doesn't shrink it.** Lazy-loading moves bytes into separate chunks, so this branch's total went _up_ 14.7 KB (857.1 KB on main → 871.8 KB, from chunk overhead) while every page's first load went down. The first-load table below is what tracks the user-facing effect.
- **Checked:** importing `firebase/firestore` and `firebase/storage` into the dashboard put it 60.8 KB over and failed the check (exit 1). Firestore alone added 126.7 KB and still passed, with 1.5 KB to spare: the headroom absorbs one large accidental dependency, not two.
- **Raising it:** if a change legitimately needs more, raise `BUDGET_KB` in `apps/web/scripts/check-bundle-size.mjs` and record the new measurement and the reason here.

To see what's in the bundle:

```bash
pnpm --filter @pm/web analyze   # production build + treemaps in .next/analyze/ (opens them)
```

## First-load JS per route

Branch 55, before → after:

| Route                    | main     | Branch 55 | Change |
| ------------------------ | -------- | --------- | ------ |
| `/` (dashboard)          | 421.6 KB | 412.8 KB  | −8.8   |
| `/tasks`                 | 421.7 KB | 412.4 KB  | −9.3   |
| `/tasks/[id]`            | 400.1 KB | 390.8 KB  | −9.3   |
| `/projects`              | 381.8 KB | 345.1 KB  | −36.7  |
| `/projects/[id]`         | 416.4 KB | 409.1 KB  | −7.3   |
| `/time`                  | 434.5 KB | 415.3 KB  | −19.2  |
| `/calendar`              | 412.6 KB | 364.2 KB  | −48.4  |
| `/github`                | 376.6 KB | 326.4 KB  | −50.2  |
| `/search`                | 375.2 KB | 323.1 KB  | −52.1  |
| `/chat`, `/chat/[id]`    | 379.2 KB | 327.1 KB  | −52.1  |
| `/settings`              | 377.8 KB | 325.7 KB  | −52.1  |
| `/settings/integrations` | 385.4 KB | 333.2 KB  | −52.2  |
| `/settings/phone`        | 406.8 KB | 354.7 KB  | −52.1  |
| `/settings/audit`        | 381.2 KB | 345.9 KB  | −35.3  |
| `/focus`                 | 292.8 KB | 290.7 KB  | −2.1   |
| `/login`                 | 207.7 KB | 207.9 KB  | —      |
| `/offline`               | 231.1 KB | 231.4 KB  | —      |

- **Pages that use the shared dialogs themselves** (the dashboard's and the task list's "New task", the time page's "Log time") still load that code up front, so they gain less.
- **`/focus` and the signed-out pages** have their own layouts without the palette, so they're unchanged.

## LCP (Largest Contentful Paint)

`apps/web/e2e/performance.spec.ts` measures LCP on `/`, `/tasks`, `/projects` and `/login`. It runs as part of the E2E suite, against a production build, and logs each value (`[LCP] / → 492ms`).

**Budgets:** 2500 ms for the signed-in pages, 2000 ms for `/login`. These are loose on purpose: shared CI runners are several times slower than a laptop, and the test should catch a regression (say, something heavy landing in first load), not a slow runner.

**Measured locally** (production build, `next start`, headless Chromium, AMD Ryzen 7 7735HS, two runs):

| Page        | Run 1  | Run 2  |
| ----------- | ------ | ------ |
| `/`         | 492 ms | 304 ms |
| `/tasks`    | 772 ms | 660 ms |
| `/projects` | 344 ms | 532 ms |
| `/login`    | 84 ms  | 96 ms  |

- **What the numbers mean:** the signed-in pages paint their largest element after their data arrives (from a local API), so these numbers are mostly server and API time, not JS size. They also vary run to run, which is another reason the budgets are loose.
- **CI:** the values appear in the `e2e` job's output. The first CI run is on the Branch 55 PR; add its numbers here once a few runs have shown a stable range.

## What was optimized (Branch 55)

### The ⌘K palette loads on its first open

**Before:** the palette was mounted in the `(app)` layout, so its code (cmdk, the search UI) shipped on every signed-in page, though most visits never open it.

**Now:**

- `CommandPaletteLoader` takes its place in the layout. It registers ⌘K / Ctrl+K itself (always loaded, so the shortcut works before the palette exists) and renders the palette via `next/dynamic` only once it's first opened.
- After that the palette stays mounted, so closing still animates and returns focus as before.
- Checked: the palette's two chunks are requested on the first ⌘K and not again on the second.

### The shared dialogs load on their first open

**Before:** the palette also mounted the app-wide dialogs (new task, log time, start timer, new project) that its actions and the N, L, T and ⇧N shortcuts open. This was the bigger cost: react-hook-form, the date picker, and every form.

**Now:**

- They moved to `AppDialogs` in the layout, along with the `?` help dialog (which uses cmdk). Each is loaded with `next/dynamic` the first time it's opened, then stays mounted.
- The project panel's two "New project" buttons used to wrap their own copy of the dialog. They now open the shared one through the same store, so the layout no longer pulls in the project form either. Focus still returns to the button.
- Checked: pressing N requests the task form's chunks, `?` the help dialog's, and a palette action opens its dialog.

**Trade-off:** a beat on the first ⌘K, the first N, and so on, while the chunk loads (a few KB, from cache after). Prefetching on idle would hide it. Not done yet; see below.

## Not done, and why

### Not applicable to this codebase

The Branch 55 spec assumed some things that don't exist here:

- **Lazy-loading recharts:** this app has no chart library. The dashboard's charts (tracked-time heatmap, commit activity, when you work) are hand-drawn SVG, about 1–2 KB each.
- **A lazy focus overlay:** focus mode is its own route (`/focus`), already split from every other page.

### Measured, not worth it

- **`React.memo` on dashboard widgets.** Widgets re-render when their query data changes, which is when they should. Nothing showed up as hot, so memoizing would be guesswork.
- **`motion`**, the largest library left in the layout, used for page transitions and across many components. It's already shared, and lazy-loading individual uses wouldn't remove it from first load.
- **`zod`**, used at runtime by code the layout needs, such as reading stored settings (`lib/local-store.ts`).
- **`lucide-react`**: only imported icons ship.
- **dnd-kit**: already only on the routes that drag (task board, calendar, dashboard edit).

### Deferred

- **Prefetching the palette and dialogs** on idle (`requestIdleCallback`) or on hover of the "Search ⌘K" button, to remove the first-open beat.
- **Below-the-fold dashboard widgets:** loading them, and starting their queries, only when scrolled into view.
- **`router.prefetch()`** for navigation done with `router.push()` (`<Link>` already prefetches).

## Running it locally

```bash
# Treemaps
pnpm --filter @pm/web analyze

# Bundle budget
pnpm --filter @pm/web build
pnpm --filter @pm/web check:bundle-size

# LCP: against a production build (see "E2E tests" in docs/development.md for the API)
pnpm --filter @pm/web build
pnpm --filter @pm/web start
pnpm test:e2e -- e2e/performance.spec.ts
```
