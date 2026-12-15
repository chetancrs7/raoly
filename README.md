# raoly

Personal project management platform. A Turborepo + pnpm workspaces monorepo.

| Path                  | Package          | What it is                                        |
| --------------------- | ---------------- | ------------------------------------------------- |
| `apps/web`            | `@pm/web`        | Next.js 15 (App Router) + Tailwind v4 + shadcn/ui |
| `apps/api`            | `@pm/api`        | NestJS 11 API                                     |
| `packages/db`         | `@pm/db`         | Drizzle ORM schema + migrations                   |
| `packages/env`        | `@pm/env`        | Zod-validated env schemas                         |
| `packages/shared`     | `@pm/shared`     | Zod API contracts used by both apps               |
| `packages/api-client` | `@pm/api-client` | Generated typed client + TanStack Query hooks     |

Performance: [PERFORMANCE.md](./PERFORMANCE.md) has the measured bundle sizes and LCP, what's lazy-loaded and why, and the budgets CI enforces.

## Requirements

- Node.js 22 (`nvm use` reads `.nvmrc`)
- pnpm 9 (pinned in `package.json` via `packageManager`; `corepack enable` picks it up)

## Local development

1. `docker compose up -d` — starts Postgres 17 (with pgvector), Redis 7, and Adminer
2. `cp apps/api/.env.example apps/api/.env`, then set `BETTER_AUTH_SECRET` and the
   `GOOGLE_*` values (see [Google OAuth setup](#google-oauth-setup-one-time) below) —
   the API refuses to start without them; also set the `FIREBASE_*` values (see
   [Firebase Phone Auth setup](#firebase-phone-auth-setup-one-time))
3. `cp apps/web/.env.example apps/web/.env.local`, then set the `NEXT_PUBLIC_FIREBASE_*` values
4. `pnpm install`
5. `pnpm dev` — web on :3000, api on :3001

- Postgres: `localhost:5432` (user/pass/db: `pm`/`pm`/`pm`)
- Redis: `localhost:6379`
- Adminer (DB GUI): http://localhost:8080
  - System: PostgreSQL, Server: `postgres`, Username: `pm`, Password: `pm`, Database: `pm`

The API health check is at `GET http://localhost:3001/health`. On boot the API checks once that Postgres and Redis are reachable and logs a warning if not, so it still starts without Docker running.

### Google OAuth setup (one-time)

1. Go to https://console.cloud.google.com/apis/credentials
2. Create (or select) a project
3. Configure OAuth consent screen → External → Testing
   - App name: "PM Platform (dev)"
   - User type: External
   - Test users: add your own Google email
   - Scopes: `openid`, `email`, `profile` (add more in later branches as needed)
4. Create credentials → OAuth 2.0 Client ID → Web application
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3001/api/auth/callback/google`
5. Copy the Client ID and Client Secret into `apps/api/.env`:
   - `GOOGLE_CLIENT_ID=...`
   - `GOOGLE_CLIENT_SECRET=...`
6. Generate an auth secret: `openssl rand -base64 32` → `BETTER_AUTH_SECRET=...`

#### Additional setup for Google API access

Same OAuth client, no new env vars (see [Google API integration](#google-api-integration)):

1. On the OAuth client, add a **second** authorized redirect URI:
   `http://localhost:3001/google/callback`. Keep `/api/auth/callback/google` for sign-in.
2. On the consent screen → **Data access** (scopes), add:
   - `.../auth/calendar.readonly`
   - `.../auth/calendar.events` (time blocks)
   - `.../auth/tasks`
   - `.../auth/gmail.send`
   - `.../auth/drive.readonly`
3. Stay in **Testing**, with your own Google account as a test user. No verification is
   needed for personal use.
4. Enable the APIs you'll use (Calendar, Tasks, Gmail, Drive) under **APIs & Services →
   Library**. Connecting works without them; calls to a disabled API fail.

### Authentication

BetterAuth runs inside the API and owns every route under `/api/auth`
(`GET /api/auth/get-session` returns `null` when signed out). The web app talks
to it with `better-auth/react` using `credentials: 'include'`. After Google sign-in
the API sets the session cookie on `localhost` (shared across ports) and redirects
back to the web app. Sessions last 30 days.

**Phone OTP.** Firebase sends and verifies the SMS code; Better Auth owns the
session. A signed-in user verifies a number at `/settings/phone`, which calls
`POST /api/auth/phone/link`: it attaches the number to _that_ user
(`phone_number`, `phone_number_verified`) and links a `firebase` account row.
Phone sign-in (`POST /api/auth/firebase-auth/sign-in-with-phone`, from
`better-auth-firebase-auth`) then resolves to the same user — no duplicates.

**API routes are protected by default.** `AuthGuard` is registered globally
(`APP_GUARD` in `AuthModule`) and answers `401` with the standard error
envelope (`{ "error": { "code": "UNAUTHORIZED", ... } }`) unless the request
carries a valid session. Opt a route (or a whole controller) out with `@Public()`:

```ts
@Public()
@Get('health')
getHealth() { ... }
```

Read the signed-in user with `@CurrentUser()` (or `@CurrentSession()`):

```ts
@Get('me')
getMe(@CurrentUser() user: AuthUser) {
  return { user };
}
```

`GET /me` is a canary for the guard. BetterAuth's `/api/auth/*` routes are
mounted in `main.ts` outside the Nest router, so the guard never sees them.

### Firebase Phone Auth setup (one-time)

Phone OTP uses Firebase Authentication as the SMS verifier. The API and web app
**will not start** without these values.
**Note:** SMS verification requires the Blaze (pay-as-you-go) plan with a
billing account attached. The first 10 SMS per day are free — for personal
use this is effectively $0/month.

1. Go to https://console.firebase.google.com → create a project
2. Upgrade to Blaze plan (Project settings → Usage and billing)
3. Enable Authentication → Sign-in method → Phone
4. Project settings → General → Your apps → add a Web app
   - Copy `apiKey`, `authDomain`, `projectId`, `appId` into `apps/web/.env.local`:
     `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`,
     `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`
5. Project settings → Service accounts → Generate new private key (JSON)
   - Copy `project_id`, `client_email`, `private_key` into `apps/api/.env`:
     `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
   - Wrap the private key in double quotes; keep the literal `\n`
6. Add `localhost` to Authentication → Settings → Authorized domains
7. Enable the reCAPTCHA provider for localhost (Firebase handles this automatically for localhost)

## Projects API

All routes require authentication (global `AuthGuard`). Every query is scoped
to the signed-in user, so another user's project ID returns `404`, not `403`.

| Method | Path                    | Purpose                                          |
| ------ | ----------------------- | ------------------------------------------------ |
| GET    | `/projects`             | List (paginated; filter by status and search)    |
| GET    | `/projects/:id`         | Get one                                          |
| POST   | `/projects`             | Create (`201`)                                   |
| PATCH  | `/projects/:id`         | Partial update                                   |
| DELETE | `/projects/:id`         | Archive (soft delete); `404` if already archived |
| POST   | `/projects/:id/restore` | Restore; `404` unless archived                   |

List query params: `page` (default 1), `pageSize` (default 20, max 100),
`status` (`active` / `archived` / `completed`), `search` (name substring,
case-insensitive). Archived projects are hidden unless `status=archived`.

Request bodies, params and queries are validated with the `@pm/shared` Zod
schemas (`zodBody` / `zodQuery` / `zodParam` pipes). Every error, from any
Nest route, uses the `zApiError` envelope:
`{ "error": { "code": "...", "message": "...", "details"?: { "field": ["..."] } } }`.

## Tasks API

All routes require authentication, and every query is scoped to the signed-in
user (another user's task is a `404`). Every task belongs to a project the
caller owns. Subtasks go **two levels** deep (task → subtask); anything
deeper, a parent in another project, or a missing parent is a `409 CONFLICT`
with `details.parentTaskId`.

| Method | Path                             | Purpose                                                                                  |
| ------ | -------------------------------- | ---------------------------------------------------------------------------------------- |
| GET    | `/tasks`                         | List (paginated, filtered)                                                               |
| GET    | `/tasks/tree?projectId=...`      | A project's top-level tasks, each with its `subtasks`                                    |
| GET    | `/tasks/:id`                     | Get one                                                                                  |
| POST   | `/tasks`                         | Create (`201`)                                                                           |
| PATCH  | `/tasks/:id`                     | Partial update (including status)                                                        |
| POST   | `/tasks/:id/complete`            | status → `done`, `completedAt` → now; idempotent                                         |
| POST   | `/tasks/:id/reopen`              | `done`/`cancelled` → `todo`, `completedAt` → null; idempotent                            |
| DELETE | `/tasks/:id`                     | Hard delete (`204`); subtasks cascade, time entries are unlinked                         |
| POST   | `/tasks/bulk`                    | One op on up to 100 tasks; see [Bulk actions](#bulk-actions)                             |
| GET    | `/tasks/:id/timeline`            | Comments and activity, newest first; see [Comments and activity](#comments-and-activity) |
| POST   | `/tasks/:id/comments`            | Add a comment (`201`)                                                                    |
| PATCH  | `/tasks/:id/comments/:commentId` | Edit your comment                                                                        |
| DELETE | `/tasks/:id/comments/:commentId` | Delete your comment (`204`)                                                              |

List query params: `page`, `pageSize`, `projectId`, `parentTaskId`, `status`,
`priority`, `search` (title substring), `tags` (any of; repeat the param:
`tags=a&tags=b`), `dueBefore`, `dueAfter` (ISO), `overdueOnly=true` (due in
the past and not `done`/`cancelled`), `rootOnly=true` (no parent).

Lists sort open work first: status (`in_progress`, `todo`, `blocked`, `done`,
`cancelled`), then priority (`urgent` → `low`), then due date (undated last),
then newest.

`completedAt` is set exactly when status is `done`: setting status to `done`
stamps it (or keeps the existing one), any other status clears it, and an
explicit `completedAt` is only accepted for a done task (`409` otherwise).

## Time entries and timers

All routes require authentication and are scoped to the signed-in user. An
entry's project must be yours (`404` otherwise), and its task, if given, must
belong to that project (`409 CONFLICT`, `details.taskId`).

| Method | Path                                                           | Purpose                                                  |
| ------ | -------------------------------------------------------------- | -------------------------------------------------------- |
| GET    | `/time-entries`                                                | List, newest first (paginated, filtered)                 |
| GET    | `/time-entries/summary?from=&to=&groupBy=project\|day\|source` | Totals and buckets for a time range                      |
| GET    | `/time-entries/:id`                                            | Get one                                                  |
| POST   | `/time-entries`                                                | Create (`201`): `mode` = `manual`, `timer` or `pomodoro` |
| PATCH  | `/time-entries/:id`                                            | Partial update (audited)                                 |
| DELETE | `/time-entries/:id`                                            | Delete (`204`, audited)                                  |
| GET    | `/timers/current`                                              | The running timer, with server-computed `elapsedSeconds` |
| POST   | `/timers/start`                                                | Start (`200`); returns the running timer if one exists   |
| POST   | `/timers/stop`                                                 | Stop (`201`), now or at `endedAt`: saves a time entry    |

**Creating entries.** `manual` takes `durationMinutes`; the end is
`startedAt + duration`. `timer` and `pomodoro` take `endedAt`; the duration is
`endedAt − startedAt`, rounded and at least one minute. The end must be after
the start, or the request gets a `409`. `isBillable` defaults to `true`.

**Updating entries.** Start, end and duration stay consistent:

- `durationMinutes` moves the end
- `endedAt` recomputes the duration
- `startedAt` alone moves the whole entry and keeps its length
- sending both `endedAt` and `durationMinutes` is a `400`

**List filters:** `projectId`, `taskId`, `from` / `to` (bounds on `startedAt`, inclusive),
`source`, and `billableOnly=true`. `billableOnly=false` means no filter.

**Summary:** buckets per project (with its name), per UTC day (`YYYY-MM-DD`,
ascending), or per source. Each bucket has total minutes, billable minutes and
an entry count; the response also has overall totals. `from` must not be after
`to`.

**Timers.**

- **One per user:** the timer is the Redis key `timer:{userId}`.
- **Start** uses `SET … NX GET`, so of two racing starts exactly one wins, and the other gets
  the winner's timer back with `alreadyRunning: true`.
- **Stop** uses `GETDEL`, so a timer becomes exactly one entry. A second stop gets
  `404 No active timer`.
- **Stop at a time:** the optional body `{ "endedAt": "<ISO>" }` ends the entry there instead
  of now. It must be after the start and at most 30s in the future (clock skew; that much is
  clamped to now), otherwise `409 CONFLICT` with `details.endedAt`. The end is checked before
  the timer is taken out of Redis, so a rejected stop leaves it running. No body, or `{}`,
  stops now as before.
- **Failed stop:** if saving the entry fails, the timer is put back.
- **Deleted task:** if the task was deleted while the timer ran, the time is logged to the
  project without it.
- **No TTL:** a forgotten timer keeps running until it's stopped.
- **Persistence:** Redis runs with AOF, so timers survive a Redis restart, but not a
  `FLUSHALL`.
- **Redis connection:** the client connects lazily (`lazyConnect`), so building the OpenAPI
  document needs no Redis.
- **Mode:** `POST /timers/start` takes `mode: 'timer' | 'pomodoro'` (default `timer`), and
  `GET /timers/current` returns it (`null` when nothing runs). Stop saves the entry with
  that mode as its `source`. A timer stored before modes existed counts as `timer`.

**Audit log.** Every create, update and delete writes an `audit_log` row:

- `entity: 'time_entry'`, `action: 'create' | 'update' | 'delete'`
- `before`: the entry before the change, `null` on create
- `after`: the entry after the change, `null` on delete

Writes are best-effort: a failed audit insert is logged, and the change still succeeds.
Tasks, projects, dependencies and time blocks are audited too; see [Audit log](#audit-log).

## API docs and client generation

The API describes itself with OpenAPI. In dev, Swagger UI is at
http://localhost:3001/api/docs and the raw document at `/api/docs-json`
(neither is served in production).

The document is built from the `@pm/shared` Zod schemas — no DTO classes.
Controllers use the decorators in `apps/api/src/common/swagger`:
`@ApiZodResponse`, `@ApiZodBody`, `@ApiZodQuery`, `@ApiUuidParam`,
`@ApiErrorResponses`. Named models (`Project`, `Task`, `CreateTaskInput`, …)
are registered in `common/swagger/models.ts`. Every route sets an explicit
`operationId`, which names the generated function and hook.

`@pm/api-client` is generated from that document by **orval**: typed fetchers
(`listProjects`, `createTask`, …) and TanStack Query v5 hooks
(`useListProjects`, `useCreateTask`, …). Requests send the session cookie, and
non-2xx responses throw `ApiClientError` (`status`, and the `ApiError` envelope
as `body`).

**When you change a controller:**

1. Update its Swagger decorators (a new body or response type also goes in
   `common/swagger/models.ts`)
2. `pnpm codegen` — regenerates `openapi.json` **and** `@pm/api-client`
3. Commit both `openapi.json` and `packages/api-client/src/generated/`
4. Use it in the web app: `import { useListProjects } from '@pm/api-client'`

**CI guard:** CI rebuilds `openapi.json` from the controllers on every PR and
fails if it differs from the committed file — so you cannot forget step 2.

**Do not hand-edit generated files.** They are overwritten on every `pnpm codegen`.

## App shell

The web UI follows the Raoly design spec in `docs/design` (kept out of git):
dark only, Outfit for headings and numbers, Inter for UI text.

- **Root layout** (`app/layout.tsx`) loads the fonts and wraps every page in
  `Providers`: TanStack Query, `TooltipProvider`, and Motion with
  `reducedMotion="user"`.
- **`(app)` route group** is the signed-in shell: the icon rail plus the page.
  Its layout redirects to `/login` on the server when there is no session, so
  signed-out browsers never get the shell's HTML. The API still enforces auth.
- **`(auth)` route group** holds `/login`, with no rail.
- **Error handling:** `not-found.tsx` serves the 404. `error.tsx` boundaries sit at
  the root and inside `(app)`, so the rail stays visible when a page throws.
  "Try again" refetches the route.

**Rail** (`components/sidebar.tsx`): 64px, icons only, with a tooltip and
`aria-label` on each item. It has the R mark, Dashboard, Projects, Tasks, Time
tracking, Calendar, GitHub, then Settings and the account menu (Settings,
Sign out). The off-white active square slides between items through a shared
Motion `layoutId`. Below 640px the rail is hidden, because the design puts
bottom tabs there; those come with the mobile work.

**Styling:** `app/tokens.css` is a verbatim copy of
`docs/design/tokens/tokens.css`. `app/globals.css` turns the tokens into
Tailwind utilities (`bg-surface`, `text-ink-muted`, `rounded-card`,
`font-display`, `bg-mint-tint`, …) and maps the shadcn/ui variables onto them.
shadcn components live in `components/ui` (Radix base). Add more with
`pnpm dlx shadcn@latest add <name>` from `apps/web`, then restyle them with the
tokens.

**Query defaults** (`app/providers.tsx`):

- `staleTime` 30s and `gcTime` 5m
- No refetch on window focus
- Queries never retry a 4xx (`ApiClientError`); anything else is retried up to 2 times
- Mutations never retry
- Devtools are dev only, bottom-right

**Routes:**

| Route                    | Page                          |
| ------------------------ | ----------------------------- |
| `/`                      | Dashboard                     |
| `/projects`              | Projects list                 |
| `/projects/:id`          | Project detail                |
| `/tasks`                 | Tasks (list or board)         |
| `/tasks/:id`             | Task detail                   |
| `/time`                  | Time tracking                 |
| `/calendar`              | Calendar (week or month)      |
| `/github`                | GitHub (repos and activity)   |
| `/settings`              | Settings index                |
| `/settings/phone`        | Phone verification            |
| `/settings/audit`        | Audit log                     |
| `/settings/integrations` | Integrations (Google, GitHub) |
| `/login`                 | Sign in (outside the shell)   |

## Projects UI

- **`/projects`** is a card grid. It has search, a status filter (All · Active · Completed ·
  Archived), pagination, create and edit dialogs, and archive/restore. "All" means
  everything except archived, matching the API's default.
- **`/projects/:id`** follows `docs/design/screens/Project.html`: a breadcrumb, the colour
  ring, the title and an actions menu. Only the Tasks tab works yet; it lists the project's
  tasks (see Tasks UI). Unknown or malformed ids show "Project not found".
- **The project panel** (240px, from `Sidebar.html`) sits next to the rail on `/projects/*`
  and `/github`, at 1024px and wider. It lists non-archived projects with a local filter,
  links to the archived ones, and creates new ones. Favourites wait for a favourite flag
  in the API.

**Data:** components call the generated hooks from `@pm/api-client` (`useListProjects`,
`useGetProject`, `useCreateProject`, `useUpdateProject`, `useArchiveProject`,
`useRestoreProject`).

**Filters live in the URL** (`?status=archived&search=web&page=2`), so a filtered view
survives refresh and back/forward, and can be bookmarked. Search writes to the URL 300ms
after typing stops. Changing a filter goes back to page 1.

**Mutations:**

- Each one shows a toast on success and on error. Errors are worded by `getErrorMessage`
  (`lib/api-error.ts`), which adds the per-field details from the `ApiError` envelope.
- On success they invalidate the list queries, and the project's own query where there
  is one, rather than writing to the cache. That keeps filters, sorting and totals right.
- Archive and restore aren't optimistic: they wait for the API.

**Forms** use react-hook-form with `zodResolver`. Name, description and colour reuse the
`@pm/shared` field schemas, so the client checks what the API validates. The budget is
entered in hours and sent as minutes. The contract can't clear a budget, so leaving it
blank when editing keeps the current one.

**Every list has three states:** a loading skeleton, an empty state, and an error with
"Try again". There are two empty states: "No projects yet" offers to create one, and
"No projects match your filters" offers to clear them.

## Tasks UI

- **`/tasks`** follows `docs/design/screens/Tasks.html`:
  - one card per project, with Google Tasks–style rows: a round checkbox, the title with its
    notes underneath, chips, and a due pill (coral when overdue, sky for today)
  - subtasks indented under their parent, and foldable
  - an always-visible quick-add bar (title, date and project, then Enter)
  - a full **New task** dialog for every field
- **Filters** sit in the URL (`?when=&projectId=&priority=&search=`):
  - The design's pills: **All · Today · This week · Upcoming · Overdue · No due date ·
    Completed**. Everything except Completed shows open tasks only.
  - Search, project and priority sit on a second row. Status is covered by the pills and the board.
- **List or board.** The board has four columns (To do, In progress, Blocked, Done).
  - Drag a card to another column to change its status. Pointer only, with a 6px threshold so
    clicks still work.
  - Filtered to one project, drag a card above or below another to put the column in order; a
    line shows where it will land. See [Board order](#board-order-density-and-more-pills).
  - Each column scrolls on its own under its header. On narrow screens the columns scroll
    sideways.
  - The choice is a per-browser preference in `localStorage` (`lib/tasks-view.ts`), not part
    of the URL.
- **`/tasks/:id`** follows `TaskDetail.html`:
  - a description card
  - the subtasks as a checklist, with progress and an inline "+ Add subtask"
  - a Details panel: status, priority, tags, due date, the estimate against the project
    budget, and timestamps
  - Edit and Delete buttons
  - "Blocked by" and "Blocking" under Connections; see [Task dependencies](#task-dependencies)
  - Start timer, Drive, the time log and the connections arrive with their branches.
- **The project page's Tasks tab** (`Project.html`) lists that project's open tasks, with an
  inline "Add a task" and a collapsible "Completed (n)".

**Data:** `useListTasks` (one query, pageSize 100). Subtasks are nested on the client
(`nestTasks` in `lib/tasks.ts`), so every filter applies to subtasks too. The pills translate
to API params in `toListParams`:

- **Today:** `dueAfter` / `dueBefore` around the browser's day
- **This week:** `dueAfter` / `dueBefore` from today through Sunday (weeks start Monday)
- **Upcoming:** `dueAfter` set to the end of today
- **No due date:** `noDueDate=true`
- **Overdue:** `overdueOnly`
- **Completed:** `status=done`

**Mutations:**

- **Complete and reopen** are optimistic everywhere the task is cached, and completing
  offers Undo.
- **Moving a card** on the board is optimistic too.
- **Rollback:** a failure restores the cache and toasts the error. If a refetch fails while
  data is on screen, the data stays up with a "Couldn't refresh" banner.
- **Create, edit and delete** toast on success and on error, then invalidate every
  `/tasks…` query.
- **Deleting** a task also deletes its subtasks (FK cascade), and unlinks its time entries.

**The dialog** uses react-hook-form with `zodResolver`, and title and notes reuse the shared
schemas. A task's project and parent are fixed once it exists, so editing doesn't move it. A
picked due date is stored as the end of that day, so a task due today isn't overdue until
midnight.

**The contract can't clear** a due date or an estimate on update. The dialog says so.

### Board order, density and more pills

**Board order.** `tasks.position` (int, default 0) orders a task within its project and
status; `POST /tasks/reorder { projectId, status, orderedIds }` saves a column top to bottom
after a drag.

- **Positions:**
  - **0 means "not ordered by hand".** A column nobody has reordered keeps the automatic order
    (priority, then due date), and new tasks join it at 0.
  - **After a reorder** the column holds 1…n, and new tasks or tasks moved in from another
    column (edit, complete, reopen) go to its end.
  - **Lists sort by status, then position, then priority and due date**, so nothing changes
    until you drag.
- **Reorder:**
  - **Moves tasks between columns.** Tasks listed from another column take its status, and
    `completedAt` follows (set entering Done, cleared leaving it). Google Tasks hears about
    the change like any save.
  - **Hidden tasks don't jump.** The board shows only what the filters let through, and
    subtasks aren't on it. Each task that wasn't listed keeps its place after the listed task it
    followed.
  - **Errors:** `404` if the project isn't yours; ids that aren't yours or in that project are
    skipped. Only rows whose status or position change are written.
- **On the board:**
  - Reordering works when the board is filtered to one project (positions are per project).
    Across all projects you can still drag between columns, and a hint says to choose a project
    to set the order.
  - It's optimistic and rolls back with a toast if the server refuses. Dropping a card where it
    was sends nothing.
  - It's built on `@dnd-kit/core` alone: each card is also a drop target, and above or below
    its middle decides the side.

**Density.** List view only: the rows icon next to List / Board.

- **Compact:** one line per task (title, status, priority, due; notes and tags hidden,
  subtasks folded).
- **Comfortable:** the default.
- **Spacious:** more room and two lines of notes.

It's a per-device preference in `localStorage` (`lib/tasks-density.ts`), like List / Board.

**More pills.** **This week** (due today through Sunday) and **No due date** join the design's
pills, still one row in the URL (`?when=week`, `?when=nodue`); the API gained
`GET /tasks?noDueDate=true`.

**Not included:** ordering in the list view or on the project page, bulk select, saved filter
sets, subtask dragging.

### Task dependencies

A task can be **blocked by** other tasks in the same project: "A depends on B" means A waits
until B is done or cancelled.

- **Semantics:**
  - **Blocked here is computed.** Each task carries `blockedByCount`, the number of its
    blockers that are still open. It's separate from `status: 'blocked'`, which you set by
    hand (say, waiting on an email); a task can be both.
  - **It's a hint, not a lock.** Nothing changes status when a blocker finishes, and a blocked
    task can still be moved, reordered and completed.
- **Data:** `task_dependencies (task_id, depends_on_task_id)`, migration `0013`.
  - One row per pair (unique index).
  - Deleting either task removes its rows (cascade on both sides).
  - A CHECK constraint refuses a task depending on itself.
- **API:**
  - `GET /tasks/:id/dependencies` → `{ taskId, blockedBy[], blocking[] }`. Each entry has id,
    title, status, priority and project; closed blockers are still listed.
  - `POST /tasks/:id/dependencies { dependsOnTaskId }` → `201`.
  - `DELETE /tasks/:id/dependencies/:dependsOnTaskId` → `204`.
- **Errors:**
  - `400` for a task depending on itself.
  - `404` if either task isn't yours (each is checked), or the link doesn't exist.
  - `409` for another project, a link that exists already, or one that would close a cycle.
- **Cycles:**
  - Before inserting "A depends on B", one recursive query checks whether B already leads
    back to A, following chains up to 100 deep.
  - The check and the insert share a transaction holding a per-project advisory lock, so two
    opposite links added at once can't both get in.
- **`blockedByCount`** comes from one grouped query per response (a page of tasks, the tree,
  or a single task), counting blockers that aren't done or cancelled.
- **UI:**
  - **Task page** (`TaskDetail.html`'s "Blocked by" row, under Connections):
    - Blocked by lists the blockers, each with its status and a remove button; done ones are
      struck through.
    - "Add blocker" opens a searchable picker of the project's open tasks. It leaves out the
      task itself, its current blockers and the tasks it already blocks; a longer loop is
      refused with a toast.
    - Blocking lists what waits on this task.
  - **List rows:** an orange lock (coral already means overdue), with "Blocked by n open
    tasks" on hover.
  - **Board cards:** dimmed to 65% with the lock; full strength on hover or focus, and still
    draggable.

**Not included:** cross-project links, automatic status changes, blocking completion,
notifications, critical path, a dependency graph.

### Saved views

Save the `/tasks` filters under a name, load them in one click, and pin favourites to the
rail.

- **What a view is:** a name plus the page's URL params (`when`, `projectId`, `priority`,
  `search`, and any future ones), stored as JSON in `saved_views` (migration `0014`).
  - Loading one navigates to `/tasks?…`; results are never stored, so a view always shows
    today's tasks.
  - `page` and empty values are never saved.
  - List vs board and row density stay per-device preferences, not part of a view.
- **On `/tasks`:** the **Views** menu sits next to List / Board.
  - **The menu:** each view with its filters in words, "Save current filters…" and "Manage
    views…".
  - **The trigger** shows the view that's on screen, filled; otherwise it reads "Views",
    outlined.
  - **A view is showing** when the URL's params match it exactly, in any order and ignoring
    `page`. Change a filter and it no longer is; there's no "modified" tracking.
  - **Loading a view** is a navigation (`router.push`), so Back returns to the previous
    filters.
- **Save:** a name, what will be saved ("Upcoming · PM Platform MVP · High priority"), and
  "Pin to the rail". A taken name is shown on the field (409) and the dialog stays open.
- **Manage:** pin or unpin, and delete with no confirmation (a view is a preference). A deleted
  view stays in the list with **Undo** until the dialog closes.
- **Pinned views in the rail** (`Sidebar.html` is icon-only):
  - Each is a square with the view's initials ("UO" for "Urgent open") and its name in a
    tooltip, under the main items.
  - The one on screen gets a raised square and ring; the off-white square stays on Tasks.
  - They're one click from any page. The group scrolls when there are many, and is hidden with
    none pinned.
- **API:**
  - `GET /saved-views?route=tasks`; without `route`, every page's views (the rail uses this).
  - `POST /saved-views { route, name, query, pinned? }` → `201`. The name is trimmed, at most
    60 characters, and unique per page (`409` otherwise). `query` holds at most 20 string
    params, each value up to 500 characters.
  - `PATCH /saved-views/:id { name?, query?, pinned?, position? }`. The route can't change.
  - `DELETE /saved-views/:id` → `204`.
  - Another user's view is `404`. Views are ordered by `position`, append-only (each new view
    goes last); there's no reorder UI.
- **Schema room:** `route` also allows `time` for a later branch; `icon` is reserved and
  always null.

**Not included:** the Time page, result caching, `?_view=` links, icons, reordering, sharing,
copying views, default views, "modified from" tracking.

### Bulk actions

Act on many tasks at once from `/tasks`, in the list or on the board.

- **Selecting:** **Select** in the header turns on a square checkbox on each row and card,
  beside the round "done" one. The header then shows **Select all (N)** (what the view shows),
  **Clear (N)** and **Cancel**.
  - The selection belongs to the current filters: changing a filter or the search clears it.
  - Selected rows are tinted and selected cards get a lilac border.
  - Project and task pages have no selection.
- **The bar:** with anything selected, a floating bar shows "N selected · Complete · Reopen ·
  More · Delete · ✕". It sits where the running-timer pill does, or just above it while a timer
  runs. On phones the buttons are icons only.
- **Actions** (one request each; afterwards selection mode ends):

  | Action           | What happens                                                                                                                                                                                                          |
  | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | **Complete**     | `done`, `completedAt` now. Tasks already done are left alone and keep their original `completedAt`                                                                                                                    |
  | **Reopen**       | Done or cancelled → `todo`, `completedAt` null; open tasks are left alone                                                                                                                                             |
  | **Set priority** | (More) one priority for all                                                                                                                                                                                           |
  | **Add tags**     | (More) comma-separated, up to 10; added to each task's tags, nothing removed. A task that would pass 20 tags fails                                                                                                    |
  | **Move**         | (More) to another project, in one transaction: subtasks come along, linked time entries follow, and dependencies that would now join two projects are removed (the dialog says so). A subtask picked on its own fails |
  | **Delete**       | Permanent, after a confirmation. Subtasks are deleted too; tracked time is kept, unlinked                                                                                                                             |

- **The toast** counts what worked: "3 tasks completed", or "2 completed · 1 failed" with the
  reasons. When something failed, selection mode stays on with nothing selected.
- **API:** `POST /tasks/bulk` with one op per call. The body depends on the op:
  - `{ op: 'complete' | 'reopen' | 'delete', ids }`
  - `{ op: 'move', ids, projectId }`
  - `{ op: 'set-priority', ids, priority }`
  - `{ op: 'add-tags', ids, tags }`

  Unknown or extra keys, no ids, repeated ids or more than 100 are a `400`; a move to another
  user's project is a `404`. The response is `200 { op, succeeded, failed: [{ id, message }],
total }`: other users' ids fail as "Task not found or not yours", and tasks already in the
  asked-for state count as succeeded.

- **Side effects:**
  - Changed tasks are pushed to Google Tasks as on any save. A moved task gets a new copy in
    its new project's list; the old copy stays, since nothing is deleted on Google's side.
  - A timer running on a task that moved logs its time to the task's new project.

**Not included:** shift-click ranges, selecting across filters or more than the view shows,
editing several fields in one call, undo, optimistic updates, and audit log entries (each
changed task's [timeline](#comments-and-activity) does record the change).

### Comments and activity

Each task page ends with an **Activity** card: a comment box, then comments and changes to the
task together, newest first.

- **Comments:** type in the box and press **Comment** or **Cmd/Ctrl+Enter**. Your comments show
  edit and delete buttons on hover (always on touch screens). Editing happens in place (Escape
  cancels), and an edited comment says "(edited)". Delete has no confirmation.
- **Formatting (Markdown-lite):** `**bold**`, `*italic*`, `` `code` ``, `[text](https://…)`,
  bare `https://` links, and `- ` or `1. ` lists. It's rendered as React elements, never as
  HTML, so a comment can't inject markup; links that aren't `http`/`https` stay plain text and
  open in a new tab. Up to 10,000 characters.
- **Activity** is recorded by the API after each change, from every path that makes it (the task
  dialog, the board, bulk actions, dependencies, time blocks):

  | Kind                                      | Recorded when                                                   |
  | ----------------------------------------- | --------------------------------------------------------------- |
  | `created`                                 | The task is created                                             |
  | `title_changed`, `description_changed`    | An edit changes them (values compared, not what was sent)       |
  | `status_changed`, `completed`, `reopened` | Status moves: to done is "completed", done → open is "reopened" |
  | `priority_changed`, `due_changed`         | An edit or bulk set-priority changes them                       |
  | `tags_changed`                            | Tags are edited or bulk-added (with what was added and removed) |
  | `project_changed`                         | A bulk move (each subtask that came along gets one too)         |
  | `dependency_added`, `dependency_removed`  | "Blocked by" links change, including ones a move removed        |
  | `blocked_time`, `unblocked_time`          | A time block is made, moved or resized, or removed              |

  Each entry keeps what it needs to read as it did then (status and priority labels, project
  names, the blocker's title, the block's times), so renaming or deleting those later doesn't
  change history. Recording is fire-and-forget: if it fails the change still succeeds, and a
  warning is logged.

- **Paging:** 20 at a time, with **Load older**. For each page the API reads up to a page of
  each kind, merges them by time and returns one page. The cursor is opaque (time and id, to the
  millisecond), so items with the same time are neither skipped nor repeated.
- **API:**
  - `GET /tasks/:id/timeline?before=<cursor>&limit=1–50` (default 20) →
    `{ items: [{ kind: 'comment', comment } | { kind: 'activity', activity }], nextCursor }`;
    `nextCursor` is null on the last page.
  - `POST /tasks/:id/comments { body }` → `201` with the comment. `PATCH` the same
    `{ body }` at `/tasks/:id/comments/:commentId`; `DELETE` it for a `204`.
  - The body is trimmed, 1–10,000 characters; extra keys are a `400`. A task or comment that
    isn't yours is a `404`.
- **Data:** `task_comments` and `task_activity` (migration `0017`), both deleted with their
  task.

**Not included:** real-time updates, @-mentions, reactions, threads, unread markers, attachments
on comments, and audit log entries for comments.

## Time tracking UI

`/time` follows `docs/design/screens/Time.html`, top to bottom:

- **The timer card.**
  - **Idle:** shows `00:00:00`. Pick **1. a project**, add **2. a description**, set Billable
    and an optional task, then **Start timer**.
  - **Running:** shows "Running since HH:mm", a live `HH:MM:SS` clock and a coral **Stop
    timer**. The project and task are fixed once a timer starts (`POST /timers/start` takes
    them, and nothing edits a running timer). The description and Billable can still be
    changed: they are kept as a draft (`components/timer/timer-draft.ts`, in
    `localStorage`) and written to the entry with a `PATCH` right after Stop, whichever Stop
    button is used. Without that, timer entries would always be billable.
- **This week:** a billable vs non-billable bar per local day, Monday to Sunday, plus
  **By project**. Totals come from `GET /time-entries/summary`. The day bars are built from
  the week's entries, because the summary's day buckets are UTC.
- **Entries:** grouped by local day, newest first, each day with its total. Each row has the
  time range, the project ring, the task or project, the note, chips (Edited, Pomodoro,
  Billable / Non-billable), the duration, and a menu with Edit and Delete.
  - **Filters** are in the URL: `?project=&from=YYYY-MM-DD&to=YYYY-MM-DD&billable=true&page=`.
    Without a range, the list shows this month. The range picker has presets (this week,
    last 7 days, this month, last 30 days) or takes two clicks on the calendar.
  - **Manual entry / Edit** is one dialog: project and task (fixed when editing), a native
    date and start time, the duration, the description and Billable. The duration accepts
    `1h 30m`, `1.5h`, `90` or `1:30` (`parseDuration` in `lib/time-format.ts`), up to 24h,
    and shows the parsed value as you type.

**The running timer everywhere else:**

- A floating pill on every page except `/time` and the dashboard (both have a timer card),
  with the live clock, project, description and Stop. It slides in and out with Motion.
- A mint dot on the rail's Time tracking icon.

All of these read one cached `GET /timers/current`, polled every 15s and on window focus.
The clock ticks every second from the server's `elapsedSeconds` plus the time since that
response arrived, so it never drifts and snaps to the server on each poll. Starting while
another timer runs shows that timer (`alreadyRunning`).

- **Audit log** (beside Entries): the latest five changes, one line each, with a link to the
  full log at `/settings/audit`. See [Audit log](#audit-log).

**Invalidation:** every time mutation refetches every `/time-entries…`, `/timers…` and
`/audit-log…` query, so the timer, chart, By project, list and audit log all update together.

## Pomodoro

`/focus` is full-screen focus mode from `docs/design/screens/Focus.html`, with no rail. Open
it with **Pomodoro** on `/time` (or the pill while one runs); **Exit focus** or Esc goes back.

- **Focus** is the shared server timer started with `mode: 'pomodoro'`, so it survives
  reloads, other pages and Redis restarts, and the pill and `/time` card show it. One timer at
  a time: while a plain timer runs, `/focus` offers to stop it first.
- **Start** opens a dialog: a project (the last one used by default), an optional task and a
  note. The countdown and ring come from the server's elapsed time.
- **When focus ends,** the timer stops and a `source: 'pomodoro'` entry is saved. A rising
  three-note chime plays (Web Audio, no audio file), and a system notification appears if the
  tab is hidden and permission was granted. Then the break starts.
  - This runs from `PomodoroWatcher`, mounted in both layouts, so it happens on any signed-in
    page, not only `/focus`.
  - A pomodoro noticed late (no tab open when it ended) is saved at its planned length, not
    the overrun.
- **Break:** client-only, stored in `localStorage` (`raoly:pomodoro-phase`), so it survives
  reloads. **Skip break** or **+5 min**; a falling chime when it ends. A break that ended more
  than 5 minutes ago ends quietly.
- **Stop early** logs what was done; **Skip to break** logs it and starts the break.
- **Settings:** focus 1–120 and break 1–60 minutes, with 25 / 5 and 50 / 10 presets
  (`raoly:pomodoro-settings`, per browser). The running pomodoro keeps the lengths it started
  with (`raoly:pomodoro-plan`); a pomodoro started on another device uses the current settings.
- **Stats:** today's sessions (and this week's), minutes focused today, and the streak of
  consecutive local days with a pomodoro, which isn't broken by today being empty yet. They are
  computed in the browser from the last 30 days of `GET /time-entries?source=pomodoro`
  (`lib/pomodoro-stats.ts`), so streaks stop at 30 days.

**Not in v1:** long breaks after N sessions, session dots, Pause, auto-completing the task, and
syncing the break across devices. (Ambient sound came later; see below.)

### Focus mode

Focus mode is `/focus` itself, built on the pomodoro above: no second overlay, no backend
changes, no new dependencies. It adds:

- **Focus on a task:** **Focus** in a task's ⋯ menu (open tasks) or on the task page opens
  `/focus?taskId=…`.
  - The setup dialog comes filled with that task and its project; the parameter is then dropped,
    so a reload doesn't ask again.
  - With a session already running, `/focus` just shows it.
- **Length:** 15 / 25 / 45 / 90 minutes or **Other** (5–180), defaulting to your pomodoro
  setting. It's stored as this session's plan (`raoly:pomodoro-plan`), so `PomodoroWatcher`
  ends it on time. The break keeps your setting.
- **+5 min** while focusing moves the end 5 minutes later, up to 240 in all. It only changes
  the plan; the server timer just keeps running.
- **"What did you do?"** When a session ends on `/focus` (time up, **Stop early**, or **Skip to
  break**), a dialog asks, prefilled with the session's note.
  - **Save note** replaces the entry's description (`PATCH /time-entries/:id`).
  - **Skip** leaves it as logged; the entry is saved either way, and the break carries on.
- **Ambient sound:** the design's card: **Off · Rain · Brown noise · Fan**, with a volume
  slider, remembered per device (`raoly:focus-sound`).
  - All generated with Web Audio (`lib/focus-sound.ts`, no audio files): rain is high-passed
    noise with a slow swell, brown noise is integrated noise, and the fan is low-passed white
    noise. Café and Forest from the design need recordings, so they're left out.
  - It plays while `/focus` is open and stops when you leave. If the browser holds a saved sound
    back (autoplay rules), the card says "Click anywhere to start it".
- **Closing the tab** mid-session asks first. The timer keeps running on the server either way.
- **Idle detection** doesn't prompt during a pomodoro on `/focus`: reading or thinking isn't
  idling. Elsewhere it works as before.

**Not included:** pause, a keyboard shortcut to start (the command palette is a later branch),
streaks or focus stats beyond the pomodoro ones, music.

## Idle detection

If a timer (plain or pomodoro) runs while you're away, a **Still working?** prompt asks what
to log. It shows how long the timer has run and when you were last active, then offers:

- **Still working — keep it running:** nothing changes; the full time is logged on stop.
- **I stepped away at HH:mm:** stops with `endedAt` = the last activity, so only the active
  time is logged. Disabled when there was no activity since the timer started.
- **Stop now:** stops at this moment.

Escape, clicks outside and a close button are all off: the time logged is always a choice.

**How it detects idleness** (`lib/use-idle-detector.ts`, mounted by `IdleDetection` in both
signed-in layouts, so `/focus` too):

- Only while a timer runs and detection is on. A timer starting counts as activity.
- Activity is mouse, keyboard, scroll, wheel and touch, kept in a ref (no re-renders).
- Tabs share activity over a `BroadcastChannel` (at most one message per 10s), so working in
  one tab keeps the others from prompting.
- A visible tab checks every 30s, and immediately when the tab becomes visible again, so
  waking the laptop prompts at once.
- If the timer is stopped elsewhere while the prompt is open, the prompt closes by itself.

**Settings:** `/settings` → Idle detection: on/off and the threshold (5, 10, 15, 30 or
60 minutes, default 15). Saved on your account (see [Preferences](#preferences)), so every
device follows it.

Detection is deliberately client-only: there is no server-side auto-stop, because a long
meeting or time thinking away from the keyboard is still work. The prompt lets you decide.

## Dashboard

`/` follows `docs/design/screens/Main.html`, built from data that already exists (no new
endpoints):

- **Header:** today's date and a greeting by the browser's clock, with your first name, then
  **Log time** and **New task** (the existing manual entry and task dialogs).
- **Timer:** a ring with the live clock that fills once an hour, the project and description,
  then **Stop timer** and **Focus mode**. Idle, **Start timer** opens a dialog with the same
  fields as the `/time` card (both use `useStartTimerForm`).
- **Today:** four tiles:
  - **Tracked:** today's total, plus this week's.
  - **Billable:** billable time and its share.
  - **Pomodoros:** today's count and the streak.
  - **Tasks done:** tasks completed today, and how many due ones are left.
- **Due today:** open tasks due today and overdue ones ("Overdue 3d"), soonest first, with
  the round checkbox to complete them. Up to six, then a link to the rest.
- **Calendar** (beside Due today): today's events from every calendar as a timeline, time then
  a blue block with its calendar's colour; with nothing today, the next few. Click one for its
  details. See [Calendar](#calendar).
- **Prepare for**, under Calendar: meetings in the next 24 hours, with a mint check once you've
  written prep notes. Click one to write them there. See [Meeting prep](#meeting-prep-v1).
- **Project health**, under Prepare for: the five active projects with the lowest scores, each
  with its change over the last week; click one for its Health tab. See
  [Project health score](#project-health-score).
- **Coming up** and **Recent activity**, under those: the next open tasks after today, and the
  `/time` audit card.
- **Tracked time — last 12 months:** one square per day, shaded by hours (none, under 2h,
  under 4h, 4h or more), with the year's total and billable share. It reads
  `GET /time-entries/summary?groupBy=day`, whose days are UTC, so an entry started near
  midnight can land on the neighbouring square. The GitHub heatmap joins it in Branch 39.
- **Commit activity** and **When you work**, side by side under it. See
  [Analytics widgets](#analytics-widgets).

**Every widget is independent.** Each card is a `WidgetShell` (`components/widget-shell.tsx`)
with its own loading skeleton, error message with Retry, and empty state. A failing request
only empties its own card. Dates come from the browser clock, so "today" is your day, and the
cards render after mount to avoid server/browser time zone mismatches.

**Not here yet:** Search / ⌘K (Branch 49), GitHub contributions (Branch 39).

### Custom layout

**Customize** in the dashboard header turns on edit mode. A bar stays at the top with
**Reset**, **Cancel** and **Save**, and every widget gets a dashed outline and a strip with
its name and an eye:

- **Move:** drag a widget from anywhere on it. With the keyboard, Tab to its name, Space to
  pick it up, the arrow keys to move it, Space to drop it.
- **Hide or show:** the eye. Hidden widgets stay in edit mode, faded and marked _Hidden_, so
  they can come back; outside edit mode they're gone.
- **Save** stores the layout (it's enabled only when something changed). **Cancel** drops the
  changes. **Reset** asks first, then deletes your saved layout, so every widget is back in
  its original place and shown.

While editing, the widgets themselves can't be clicked. With every widget hidden, the
dashboard says so and offers Customize.

**Widgets** (11), in their default order, the one above: Timer, Today, Due today, Calendar,
Prepare for, Project health, Coming up, Recent activity, Tracked time (12 months), Commit
activity, When you work.

**What you can change:** order and visibility. **What you can't:** a widget's width (each
keeps the width Main.html gives it, and the row wraps: Timer two parts to Today's one, Due
today three to a right-hand card's two, Tracked time a whole row, the two pattern cards half
each), what a widget shows, the header, or adding widgets of your own. One layout per user,
not per device.

**API** (`apps/api/src/dashboard`):

- `GET /dashboard/layout` returns `{ widgets: [{ id, visible }] }`: your saved layout, or
  the default if you never saved one.
- `PUT /dashboard/layout` replaces it. Every widget exactly once: a duplicate or a missing
  widget is a `400` (`details.duplicate` / `details.missing`), an unknown id fails
  validation.
- `POST /dashboard/layout/reset` deletes the saved layout and returns the default.

**Storage:** `dashboard_layouts`, one row per user (`user_id` is the primary key), the layout
as `jsonb`. No row means the default, which is why Reset deletes instead of saving it.

**Adding or removing a widget** is an id in `DASHBOARD_WIDGET_IDS` (`@pm/shared`, whose order
is the default) plus an entry in `components/dashboard/widget-registry.tsx`. Every read is
reconciled against that list: saved layouts get a new widget appended, shown, and silently
drop ids that no longer exist. No data migration either way.

### Analytics widgets

Two read-only aggregates of existing data at the bottom of the dashboard, in the design's
heat scales (lilac for GitHub, green for tracked time). Hover a cell for its numbers; nothing
is clickable.

- **Commit activity:** projects × the last 30 days.
  - Rows are projects with at least one commit in the window, by name. Each cell counts that
    project's commits that day across its linked repos, shaded in thirds of the busiest cell.
  - Days are calendar days in your time zone, as on the project GitHub tab.
  - Without GitHub connected it asks you to connect. Commits synced before a disconnect stay in
    the database but aren't shown.
  - Empty: "No commits in the last 30 days in your linked repos."
- **When you work:** weekdays (Mon–Sun) × hours (0–23, labelled every 3) over the last 8 weeks.
  - In the browser's time zone (`Intl…resolvedOptions().timeZone`), shown under the title.
  - Each cell is the total over the window, not an average; the tooltip says "over 8 weeks".
  - An entry is split across the hours it covers, so 9:30–11:00 adds 30 minutes to 9h and 60 to
    10h. Running timers are left out.
- **API** (`apps/api/src/analytics`):
  - `GET /analytics/commits?days=30` (7–90) → `{ days, projects, cells, max, total }`. Every
    project row has one cell per day, zeros included. Empty arrays without GitHub or commits.
  - `GET /analytics/time-heatmap?weeks=8&timezone=…` (1–26 weeks) → `{ grid, max,
totalMinutes, weeksCount, timezone }`. Always 7 × 24, Monday first.
- **Time zones:** an unknown `timezone` never reaches SQL. It falls back to UTC with a warning
  in the API log, and `timezone` in the response says which zone was used. Without the
  parameter, the zone your browser last reported is used.
- **No new tables, jobs or caches:** both are single aggregate queries per request. The
  dashboard caches the commit grid for a minute and the hour grid for five.
- **Heat colours** are CSS variables (`--heat-lilac-0…3`, `--heat-green-0…3` in `globals.css`,
  used through `lib/heat.ts`), shared with the GitHub heatmaps and the 12-month card. Raoly is
  dark only, so there is one set.

**Not included:** clicking through from a cell, date ranges, per-project hour grids, averages
per cell, export.

## Audit log

Every change to your data, kept for good (rows are never pruned). Written by the global
`AuditService` (`apps/api/src/audit`): `record()` is fire-and-forget, so a failed insert is
logged and the change itself still succeeds. Each row has `entity`, `entityId`, `action`,
`before` / `after` snapshots and a stored `context` label.

**What's recorded**

| Entity            | Actions                | Written by                                                                 |
| ----------------- | ---------------------- | -------------------------------------------------------------------------- |
| `time_entry`      | create, update, delete | `TimeEntriesService` (manual entries, timers, pomodoros)                   |
| `task`            | create, update, delete | `TasksService`: edits, complete / reopen, board drags across columns       |
|                   | block, unblock         | `TimeBlocksService`: a time block set, moved (before and after) or removed |
| `task_dependency` | create, delete         | `TaskDependenciesService`; `entityId` is `<taskId>:<dependsOnTaskId>`      |
| `project`         | create, update         | `ProjectsService`; archive and restore are `update`s of `status`           |

Bulk task actions write one row per task changed, never one per batch, each with that task's
real before and after (a move includes its subtasks). A board drag within a column only
changes order, so it isn't audited.

**Context.** `context: { primaryLabel, secondaryLabel }` is stored when the row is written,
so a row reads the same after its task is renamed or deleted: a task's title and project, a
project's name, an entry's description and project, a dependency's task and "blocked by X".
Rows from before migration `0018` (time entries only) have no stored context; the read side
builds one from the row's own snapshot, with the project name joined from `projects`.

**API** (`apps/api/src/audit-log`), scoped to you, newest first:

- `GET /audit-log?entity=&entityId=&action=&from=&to=&page=&pageSize=` returns
  `{ items, page, pageSize, total, totalPages }`. `from`/`to` bound `createdAt`, inclusive.
  An unknown `entity` or `action` is a `400`.
- `GET /audit-log/export.csv?entity=&action=&from=&to=` downloads the same rows as CSV
  (`audit-YYYY-MM-DD.csv`). Columns: `created_at, entity, entity_id, action, primary_label,
secondary_label, before, after`, with the snapshots as JSON. RFC 4180 quoting, CRLF line
  ends, and a leading `'` on cells starting with `= + - @` so spreadsheets don't run them as
  formulas. At most 10,000 rows; `X-Total-Count` says how many matched.

**UI:**

- `/time` has the design's Audit log card: the latest five changes as one line each
  ("Reproduce bug: marked Billable", "Fix mobile nav: marked Done") and **View all**.
- `/settings/audit` (linked from Settings) has the whole log, grouped by local day, 50 per
  page.
  - Filter by entity (time entries, tasks, dependencies, projects), by action (created,
    edited, deleted, blocked, unblocked) and by a day range with presets. Filters are in the
    URL: `?entity=&action=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=`.
  - **Export CSV** downloads the log with the filters on screen.
  - Each row reads from its context: "Fix mobile nav: marked Done", "Personal Website:
    archived", "Fix mobile nav: blocked by Draft docs", "Write tests: time blocked Mon 7 Dec,
    14:00–15:00".
  - Click a row to expand it. **Edits** (and moved time blocks) show a Field / Before / After
    table of the changed fields only; `updatedAt` and board position are left out.
    **Creates** show every field of the new thing, **deletes** show it as it last was. Sync
    ids (Google task, list and event ids) are hidden.
  - Values are readable: local times, `1h 30m`, status and priority labels, and project and
    task names instead of ids.

**Not audited:** AI chats, saved views, comments and Google sync writes. There is no undo
from the log.

## Google API integration

Raoly uses **two separate Google OAuth flows** on the same OAuth client:

1. **Sign-in** (BetterAuth): `openid email profile` only. Unchanged.
2. **API access** (this section): Calendar, Tasks, Gmail and Drive, started from
   **Settings → Integrations** (`/settings/integrations`).

Asking for API scopes at sign-in would show a long consent screen on first login and tie
sign-in to Google's app verification. Keeping them apart means signing in never changes
what Raoly can do with your Google data.

**Scopes** (least privilege): `calendar.readonly`, `calendar.events` (create and delete
events, for time blocks; not calendars or sharing), `tasks`, `gmail.send` (send-only, no
reading mail) and `drive.readonly`, plus `openid email` to name the connected account.
Google lets you untick scopes on the consent screen; whatever you grant is stored and shown
per service. An account connected before `calendar.events` was added keeps reading the
calendar; its card says **Read-only** until you press **Reconnect**.

**Flow** (`apps/api/src/google`):

1. `POST /google/connect-start` (signed in, optional `{ returnTo }`) returns Google's
   consent URL. The web app navigates the whole page there.
2. Google sends the browser to `GET /google/callback?code=…&state=…`. The callback:
   - checks the `state`: single-use, 10 minutes, kept in Redis with the user and the return
     path, so neither travels through Google;
   - checks the browser is signed in as the user who started, so a consent link sent by
     someone else can't attach your Google account to theirs;
   - exchanges the code, reads the account's email, stores the tokens, and redirects to
     `WEB_URL{returnTo}?connected=1`.
3. Any failure redirects with `?error=` (`access_denied`, `oauth_failed`, `state_expired`,
   `session_mismatch`, `no_refresh_token`, `exchange_failed`), shown as a toast.

`returnTo` must be a path in the web app (`/…`, not `//…`), so the callback can't be used as
an open redirect. Connecting again (Reconnect) replaces the tokens and keeps `connectedAt`.

**Endpoints:** `GET /google/status` (connected, email, granted scopes, dates; never tokens),
`POST /google/connect-start`, `DELETE /google/disconnect` (revokes the grant at Google,
then deletes the row; `204` even if nothing was connected). The callback isn't in the
OpenAPI document, since only Google calls it.

**Storage:** `google_accounts`, one row per user (unique `user_id`), with the access token,
refresh token, expiry and scopes. Tokens are plain text in v1: the API and the database live
together, so whoever can read the table can most likely read a key next to it. Encryption at
rest is later hardening.

**Using Google from other modules:** import `GoogleModule` and inject `GoogleApiService`:

```ts
const token = await this.google.getAccessToken(userId);
await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
  headers: { Authorization: `Bearer ${token}` },
});
```

- The token is valid for at least 5 more minutes; it's refreshed first if not, and concurrent
  callers share one refresh. A rotated refresh token is saved.
- Not connected: `403 FORBIDDEN`. Not `401`, which means "your session ended".
- Revoked at Google (`invalid_grant`): the row is deleted, so Settings shows Connect again,
  and the caller gets a `403`.
- Google down: the error is thrown and the connection is kept, so the caller can retry.

**Not yet:** the per-service switches and Configure buttons from the design (they come with
each service), several Google accounts, and a background refresh job (refresh happens on
demand).

## Google Tasks sync

A one-way mirror, Raoly → Google Tasks (`apps/api/src/google-tasks`), as the Settings, Project
and Task detail designs describe it:

- **Each project is a Google Tasks list** named after the project (created on the first push,
  stored as `projects.google_task_list_id`). Each task is a Google task in it, stored as
  `tasks.google_task_id`, and each subtask is nested under its parent.
- **Pushed on save.** Creating, editing, completing or reopening a task queues a push
  (BullMQ, 1.5s later, so a burst of edits mostly becomes one). Failed pushes retry with
  backoff.
- **A safety net every 30 minutes** pushes every task of every user with Tasks access, and
  renames lists whose project was renamed.
- **Never pulled back, never deleted.** Edits made in Google Tasks are overwritten by the next
  push. Deleting a task here leaves its Google copy.

| Raoly                       | Google Tasks                                                             |
| --------------------------- | ------------------------------------------------------------------------ |
| title                       | title (`[Cancelled] ` prefix when cancelled)                             |
| description, priority, tags | notes (description, then "Priority: high · Tags: a, b"; medium left out) |
| due date                    | due: the task's day in your time zone (Google Tasks ignores times)       |
| done, cancelled             | completed                                                                |
| todo, in progress, blocked  | needs action (reopening clears Google's completion time)                 |
| subtask                     | nested under its parent's Google task                                    |

**Time zone.** A due date means a calendar day, and background jobs have no browser to ask
which one. The web app sends `X-Time-Zone` on every write (only writes, so reads don't need a
CORS preflight). The API keeps it per user in Redis (`user-tz:{userId}`) and falls back to UTC.

**Deleted in Google:** a task deleted there is created again on the next push (new id). A
list deleted there is created again with all the project's tasks, and a subtask whose parent
is gone gets its parent back first.

**Endpoints** (need Google connected with Tasks access, otherwise `403`):

- `POST /tasks/:id/sync-google`: push one task now → `{ taskId, googleTaskId, action }`.
- `POST /tasks/sync-google-all`: push everything → `{ total, created, updated, failed, errors }`.
  One failing task is listed and the rest carry on.
- A Google failure is a `502` with Google's reason ("Google 503: …").

**UI:**

- Task detail → **Connections → Google Tasks**: `Synced → "Project" list` or "Not synced yet",
  with **Sync now**.
- The project's task list header: **Synced with Google Tasks** once its list exists.
- Settings → Integrations → Google Tasks: **Syncing on save** and **Sync all now**.

**Background jobs.** BullMQ runs in the API process, on Redis, with keys under `pm-bull:`.

- The queue is `google-tasks-sync`, worked one job at a time.
- The 30-minute schedule is a job scheduler with a fixed id (`upsertJobScheduler`), so
  restarting the API never adds a second one:
  `redis-cli zcard pm-bull:google-tasks-sync:repeat` → `1`.
- Saves, Sync now and the scheduled run take turns per user, so one task can't be created
  twice in Google.
- While `pnpm openapi:generate` runs (CI has no Redis), the queue, worker and scheduler are left
  out (`apps/api/src/openapi/mode.ts`).

**Setup:** enable the **Google Tasks API** for your Google Cloud project (APIs & Services →
Library), then connect Google with Tasks ticked.

**Not included:** two-way sync, importing from Google Tasks, deleting in Google, choosing a
list, a per-service on/off switch, and a "last synced" time.

## Calendar

A mirror of your Google calendars (`apps/api/src/google-calendar`), shown on `/calendar`
(`docs/design/screens/Views.html`) and on the dashboard, plus time blocks for tasks (see
[Time blocks](#time-blocks)).

**`/calendar`:**

- **Week** (the default): hour rows, Google events as blue blocks, overlapping events side by
  side, all-day events in a row above, and a line at the current time. It opens scrolled to
  08:00, or to now if later.
- **Month**, from the **Week ▾** switch: whole weeks around the month, up to three events a
  day, then "+N more", which opens that day's week.
- **List**, from the same switch: the month's events day by day ("Today", "Tomorrow",
  "Thu 3 Dec"), all-day ones first; days without events are left out.
- **Calendars:** each event has a bar in its calendar's Google colour, and the legend shows one
  swatch per calendar. With several calendars, **All calendars** picks one.
- **Event details:** click an event for a popover with its calendar, time, place, Google Meet
  link, attendees (and how many are going), description, a repeat mark for recurring events,
  and **Open in Google Calendar**. Descriptions are shown as plain text, never as HTML.
- The URL holds the view: `?view=week|month|list&date=YYYY-MM-DD&cal=<calendar id>`.
  ‹ Today › move by a week or a month.
- The header shows "Google Calendar connected · synced 3 minutes ago", with Sync now.
- The grid always renders. Anything missing is a note above it: not connected, Calendar not
  allowed, the first sync running, a load error, or a range outside the synced window.
- Editing happens in Google Calendar. Raoly only creates and removes its own time blocks.

**Sync** (`CalendarSyncService`):

- **Calendars:** Google's calendar list (hidden calendars left out) is stored in
  `google_calendars` with each calendar's name and colours. Events are synced for every
  calendar shown in Google ("selected"). A calendar removed from the list, or no longer shown,
  loses its events here too.
- **One calendar failing** (a shared one you lost access to, say) is listed in the result's
  `errors` and left as it was; the others still sync. The calendar list failing stops the
  sync before anything changes.
- **Window:** 30 days back to 90 days ahead. Recurring events come expanded into instances
  (`singleEvents`), and pages are followed until Google stops.
- **Upsert** on `(user_id, calendar_id, google_event_id)` (an invite can sit on two
  calendars), in batches of 500, so syncing again never duplicates.
- **Stale rows:** per calendar, rows in the window Google didn't return (deleted, cancelled,
  moved out) are deleted, using the same overlap rule Google uses for the window. Rows outside
  the window are never touched.
- **When Google fails, nothing is deleted:** a failed call throws before the delete. A
  successful empty answer means the window really is empty.
- **When it runs:** every 15 minutes for every user with Calendar access (a BullMQ job
  scheduler, idempotent like Tasks'), on Sync now, and once on its own after connecting, so
  the calendar isn't empty until the next run.
- **Disconnecting Google**, or access being revoked at Google, deletes the mirror: events
  and calendars.

**All-day events** carry a date, not a time. They're stored as midnight UTC of the first day
to midnight UTC of the day after the last (Google's end date is exclusive), and the web app
reads their dates in UTC. So an all-day event is on the right day in every time zone. Timed
events are placed by local time, and multi-day ones show on each day they cover.

**Endpoints:**

- `GET /calendar/events?from=&to=&calendarId=`: events overlapping the range (at most 100
  days), by start, from every calendar or just `calendarId`. Cancelled events never show.
- `GET /calendar/calendars`: your calendars with their colours, primary first, and whether
  each is shown (`selected`).
- `GET /calendar/upcoming`: the next 5 within 14 days. An event happening now counts, since
  `endsAt` is after now.
- `GET /calendar/status`: `{ lastSyncedAt, from, to }` of the last default-window sync.
- `POST /calendar/sync` (optional `{ from, to }`, at most 400 days): refresh now →
  `{ calendars, fetched, upserted, deleted, from, to, errors }`.
  - `403` without Calendar access.
  - `502` if Google fails, with Google's reason.

### Time blocks

Reserve time for a task: Raoly creates an event on your **primary** Google Calendar, linked
to the task. One block per task.

**Where:**

- **`/calendar`, week view:** an **Unscheduled** tray under the grid lists open tasks with no
  block, by due date. Drag one onto a half-hour slot (the slot turns dashed green) or press its
  calendar button; a dialog opens with the start (prefilled from the slot) and a duration
  (30m, 1h, 1h 30m, 2h). **Block time** creates the event.
- **Task detail:** a **Time block** row ("Fri 4 Dec, 10:00–11:00" with Remove, or Not scheduled
  with Block time).
- **Task ⋯ menu:** **Block time**, or **Remove time block**.
- Blocks show as **dashed green** events on the week, month, list and dashboard. Their popover
  links to the task and has **Remove**.
- Without Calendar write access, these places link to Integrations (Connect or Reconnect
  Google) instead.

**The event:** the task title, on `primary`, green (`colorId 2`), with the project, the
task description and a link back to the task in its description. It carries private extended
properties (`raolyTimeBlock: '1'`, `raolyTaskId`), which is how sync marks it as a block
(`google_calendar_events.task_id`) wherever it came from. Edit or move it in Google Calendar:
the calendar shows the change after the next sync, while the task keeps the times it was
blocked with.

**Endpoints:**

- `POST /tasks/:id/block-time` `{ startAt, durationMinutes }` (5–480, a multiple of 5) →
  `{ taskId, googleCalendarEventId, startAt, endAt, htmlLink }`. The task stores the event id
  and times (`tasks.google_calendar_event_id`, `time_block_starts_at`, `time_block_ends_at`)
  without touching `updated_at`, and the event shows on the calendar at once.
  - `403` when Google isn't connected or `calendar.events` wasn't granted (reconnect).
  - `409` if the task already has a block, or the start is more than 7 days ago or a year
    ahead. Two blocks racing for one task: one wins, the other's event is deleted.
  - `502` if Google fails; nothing is saved.
- `DELETE /tasks/:id/block-time` → `204`, also when there's no block. Deletes the event in
  Google, then clears the task.
  - Already deleted in Google, Google access lost, or disconnected: cleared here anyway.
  - Google failing otherwise: `502`, and the block stays so you can retry.
- `PATCH /tasks/:id/block-time` `{ startAt, durationMinutes }`: move and/or resize (see
  below).

Deleting a task leaves its block in your calendar (delete it there); completing a task leaves
it too.

### Block management

On the week view (`WeekPlanner`, with Calendar write access):

- **Move:** drag a time block to another day or time. It keeps its length and lands on the
  quarter hour where its top is dropped. Dropping it where it was does nothing.
- **Resize:** drag a block's bottom edge (the cursor turns ↕). The block shows the new end as you
  drag; 5-minute steps, 5 minutes to 8 hours.
- **Click an empty slot:** pick an unscheduled task (search by title or project; arrow keys and
  Enter work), then the block dialog opens with that slot's start.
- A click on a block still opens its details; a drag doesn't. Google events that aren't
  blocks can't be moved or resized here.
- Changes wait for the server (no optimistic update), then the calendar and tasks refresh,
  with a "Block moved" or "Block resized" toast.

`PATCH /tasks/:id/block-time` (`updateTaskBlockTime`) patches the Google event's start and end
and stores the new times on the task (again without touching `updated_at`).

- `404` if the task has no block; `403`, `409` (start more than 7 days ago or a year ahead) and
  `502` as for creating.
- **Self-healing:** if the event was deleted in Google, it's created again at the new time and
  the task points at the new event (the result's `googleCalendarEventId` changes). Raoly is the
  source of truth for the block; Google mirrors it.
- If the block is removed or replaced while the request runs, it's a `409` and nothing is kept.

**Overlaps:** events that overlap share the day's width side by side (`layoutDay` in
`apps/web/lib/calendar.ts`): each cluster of overlapping events, including chains where A
overlaps B and B overlaps C, gets as many lanes as it needs, and each event the first lane free
at its start.

**Not included:** per-event colours (events use their calendar's),
RSVPs, reminders, choosing which calendars to sync from Raoly (it follows what you show in
Google), the design's Eisenhower matrix (it's about tasks, not the calendar), creating other
events, several blocks per task, blocking time on a calendar other than primary, removing
blocks when a task is deleted or completed, a day view, dragging a block to another week
(go to that week first), moving or resizing with the keyboard, undo, optimistic updates, and
touch long-press (pointer events work with touch, without a special gesture).

### Week view improvements

- **All-day events are bars across their days.** Monday to Wednesday is one bar over three
  columns, not three chips. Bars that share a day stack in lanes, longer ones on top. An event
  running past the visible week is cut at that edge with a square end and a chevron (it doesn't
  navigate). A bar opens the same details as any event. Google's all-day end date is exclusive,
  so an event "ending" Thursday covers Wednesday last.
- **Timed events past midnight are a block on each day, cut at midnight.** Mon 22:00 → Tue 02:00
  shows as 22:00–24:00 on Monday and 00:00–02:00 on Tuesday. The cut ends are square, and a
  piece that began the day before shows a ↳ mark; its details give the event's real times. A
  time block that crosses midnight moves by its first piece and stretches by its last (only the
  last has the resize edge). The grid still shows the whole day, scrolling, as in Views.html.
- **Mini calendar** to the left of the week (week view, wide screens from `lg` up):
  - its own ‹ › change only the month it shows, never the week;
  - clicking a day shows that day's week (a day of the next or previous month also turns its
    page);
  - today is a filled circle and the viewed week a band across its seven days;
  - **Today** at the bottom brings both back: this month there and this week in the view.
  - The tray of unscheduled tasks stays below the week, as in the design.
- The date logic is in `apps/web/lib/calendar-week-utils.ts`.

**Not included:** dragging or resizing all-day events, creating events from the all-day row,
week numbers or year navigation in the mini calendar, a mini calendar on narrow screens or in
month and list views, and any API change.

## Meeting prep (v1)

Your notes per meeting, and open tasks that look related (`apps/api/src/meeting-prep`). No AI,
no Drive context, no email; those build on this later.

**A meeting** is a timed event with other people on it (attendees). Solo events, all-day events
and time blocks get no prep.

**Where:**

- **Calendar event popover:** a **Prep notes** box and **Related tasks** under the event's
  details. Save with **Save notes** or Ctrl/⌘+Enter; there's no autosave, and "Unsaved changes"
  shows until you do. Saving empty notes clears them.
- **Dashboard → Prepare for:** meetings starting in the next 24 hours (not ones under way), by
  start, with attendees and related-task counts. A mint check means notes are written, an empty
  circle not yet; click one for the same prep panel.

**Notes** live in `meeting_notes`, one row per (user, calendar, Google event id): event ids are
unique per calendar, and the id survives the event being moved or renamed. The title, start and
attendees are copied in when you save, from the synced event when Raoly has it (else from what
the client sent). So notes stay readable after the event changes or leaves the synced window:
prep shows the event as it is now, or the saved copy once it's gone.

**Related tasks** (`related-tasks.ts`, a heuristic you can read and tune, not AI): open tasks
(to do, in progress, blocked) that share a significant word with the event's title, or whose
project the title names. Words are compared whole ("plan" doesn't match "planning"),
lowercased, at least 4 letters or 2+ characters with a digit ("q4", "v2"); common meeting words
("sync", "weekly", "meeting", "review", "call"…) are ignored, so "Weekly sync" matches nothing.
Best match first, then priority, then due date; at most 5.

**Events come from the calendar mirror** (synced every 15 minutes and on Sync now), like the
rest of the calendar, so prep never waits on Google and works while it's down. A change made in
Google shows after the next sync.

**API:**

- `GET /meeting-prep?eventId=&calendarId=` (`calendarId` defaults to `primary`, your primary
  calendar): the event, your notes (`""` and `notesUpdatedAt: null` until saved) and related
  tasks. `404` when the event isn't synced and has no notes. `eventId` is Google's id (an
  event's `googleEventId`).
- `POST /meeting-prep/notes` `{ calendarId, eventId, eventTitle, eventStartAt, attendees, notes }`
  → `204`. Notes up to 20,000 characters; empty is allowed.
- `GET /meeting-prep/upcoming` → `{ meetings }` for the next 24 hours. Without Google (or before
  the first sync) it's empty; the card says to connect.

**Not included:** AI summaries or suggested questions, Drive documents (Branch 33), emailing a
brief (Branch 30), history with each attendee, prep tasks, templates, sharing prep, rich text or
Markdown, and autosave.

## Email (Gmail send)

The plumbing for sending email from your own Gmail (`apps/api/src/email`). The
[weekly digest](#weekly-digest) uses it; reminders will too.

**How it's built:**

- `EmailService.send({ userId, to, subject, text, html?, kind })`: **what features call.**
  Checks Google is connected with `gmail.send`, takes a rate-limit slot, sends, and writes an
  `email_log` row. Import `EmailModule` and inject it; never call `GmailService` directly.
- `GmailService`: builds the message with nodemailer's `MailComposer` (multipart text + HTML,
  RFC 2047 subjects, CRLFs; never hand-rolled MIME) and sends it with Gmail's
  `users.messages.send` REST call, using a token from `GoogleApiService` (the one place
  tokens are refreshed). From: `Raoly <your connected address>`.
- `renderEmailShell({ title, body })` (`email-shell.ts`): the HTML around every email, a
  centred white card with inline styles (what email clients render). `escapeHtml` anything
  you didn't write yourself before putting it in `body`.

**Why the REST API and not SMTP:** Gmail's SMTP with OAuth2 needs the full-mailbox scope
(`https://mail.google.com/`: read, delete, everything). The REST send works with `gmail.send`
alone, which is all Raoly asks for.

**Rate limit:** 30 sends per user per clock hour (`email:count:{userId}:{hour}` in Redis,
expiring after an hour). Attempts count, so a buggy loop stops at 30 even while Gmail is
failing. Past it: `429 RATE_LIMITED` with the minutes until the next hour.

**Errors:** Google not connected or `gmail.send` not granted → `403` (reconnect); Gmail
refusing access → `403`; Gmail failing otherwise → `502` with Gmail's reason, nothing logged.
No retries: the caller decides.

**`email_log`:** one row per email Gmail accepted (`to`, `subject`, Gmail's message id,
`kind`: `test | digest | reminder | meeting-prep | other`, `sent_at`). `kind` is a text
enum, so adding one needs no migration.

**Test it:** Settings → Integrations → Gmail → **Send test email**, or
`POST /email/send-test { to, subject? }`. `to` must be your connected Google address (any
case); anything else is a `400`, so the endpoint can't email other people. It arrives as
"Raoly test email" (check Spam the first time).

**Not included:** reminders, meeting prep emails, attachments, CC/BCC/reply-to,
send-as aliases, scheduling, retries, bounce handling, tracking.

## Weekly digest

Your week in plain numbers, from your own Gmail, **Sunday 18:00 in your time zone**
(`apps/api/src/weekly-digest`, Settings.html's "Weekly digest (plain numbers)").

**What's in it** (the week Monday 00:00 → Sunday 24:00 where you are, so Sunday's digest is
the week ending that night):

- **Time tracked:** total and billable, the top project, and time per project (with its
  colour).
- **Completed:** tasks finished this week (count, and the latest 10).
- **Overdue:** open tasks past due now (count, and the oldest 10).
- **Coming up:** meetings in the next 7 days (timed, with other people on them, from the
  synced calendar; count, and the first 5), times in your zone.
- A link to Raoly. Subject: "Your week, 30 Nov – 6 Dec 2026: 12h 30m tracked, 8 done" (or
  "a quiet one").

It's a multipart email (plain text and HTML in `renderEmailShell`), built by a pure
`renderDigest` (no database, easy to test). Everything you wrote (task titles, project
names, meeting titles) is escaped in the HTML; project colours must be `#rrggbb`. No AI
summary: it would only restate the numbers.

**Settings → Notifications:** the **Weekly digest** switch (on by default), its day, hour and
time zone (all [preferences](#preferences)), the next and last send, and **Send a preview**,
which mails this week's digest now (whether the switch is on or not).

**The schedule:** a BullMQ job scheduler checks every hour (`0 * * * *`,
`upsertJobScheduler`, so restarts never add a second). Each user with Gmail gets theirs when
it's their day and hour in their zone, if the switch is on. The default is Sunday 18:xx in the
zone their browser last reported (UTC until then), so it follows you across zones and
daylight saving, with no server `TZ` to set; a zone pinned in Settings replaces the
browser's. Hourly is enough for half- and quarter-hour zones too: every local hour contains a
`:00` UTC run.

**Which week:** sent on a Sunday, the week ending that night (Monday to Sunday); sent any
other day, the last full week, so a Monday 08:00 digest covers the week just gone rather than
one that has barely started. The overdue list and the next 7 days of meetings are always as
of the send.

**Once a week:** a scheduled send claims the ISO week it covers first (Redis
`digest:{userId}:{2026-W49}`, `SET NX`, 14 days), so two runs (or two API processes) send one
email, and moving the day can't send the same week twice. If sending fails the claim is released.
Previews never claim the week. The email limit (30 an hour) still applies to everything.

**Endpoints:** `GET /weekly-digest/settings` (zone, whether it's pinned, next and last
send; the switch, day and hour are `PATCH /preferences`), `POST /weekly-digest/preview` (`403` without Gmail, `429` past the limit, `502` if Gmail fails).

**Catching up by hand:** add a `send-due-digests` job with `{ at: "<ISO time>" }` to the
`weekly-digest` queue to run the hourly check as of then (for when the API was down at
send time). The schedule never sets `at`.

**Not included:** AI summaries, charts, streaks, choosing the day or time, per-project
digests, unsubscribe links (the switch is the way out), sending anywhere but your connected
address, and catching up automatically after downtime.

## Drive files

Link Google Drive files to projects and tasks (`apps/api/src/google-drive`, read-only
`drive.readonly`). The file stays in Drive; Raoly keeps its id plus a copy of its metadata
(name, type, size, last edit, icon and link) taken when you attach it.

**Where:**

- **Task detail → Files from Google Drive** (`docs/design/screens/TaskDetail.html`): each file
  as a coloured type tile (DOC, SHEET, PDF, PNG…), its name, "Google Doc · edited yesterday" or
  "Image · 412 KB", **Open in Drive ↗**, and × to remove it (it stays in Drive).
- **Project → Files · Drive** tab: the same card for the project. The project's other tabs
  are still to come.
- **Search Drive** and **Attach file** open the picker: browse My Drive folder by folder
  (breadcrumb, up), or search every file and folder by name. Already-attached files show as
  "Attached" and can't be picked again. It opens at My Drive each time; **Show more** loads
  the next 100.
- Without Drive access the card links to Integrations; the list and removing still work.

**The copy is a snapshot:** rename a file in Drive and the card keeps the name it had when you
attached it; Open in Drive always opens the current file.

**API:**

- `GET /drive/browse?folderId=&search=&pageToken=`: a folder's contents (`root` is My Drive),
  folders first then by name, or with `search`, files whose name contains it anywhere. Trash
  never shows. Search text is escaped for Drive's query grammar (`Sam's notes` works, and
  can't change the query).
- `GET|POST /projects/:id/files`, `DELETE /projects/:id/files/:attachmentId`, and the same
  under `/tasks/:id/files`. Attaching takes `{ driveFileId }` and reads the file's current
  metadata from Drive, which also checks the id:
  - `404` if it doesn't exist, you can't open it, or it's in the trash;
  - `409` for a folder, or a file already attached there (a unique index; two racing attaches
    give one `201` and one `409`);
  - `403` without Drive access, `502` if Drive fails.
- Every route checks the project or task is yours (`404` otherwise).

**Storage:** `project_files` and `task_files`, one per parent, each with a real foreign key,
so deleting a project or task removes its links. Unique on (parent, Drive file id).

Drive is called through its REST API with a token from `GoogleApiService` (no Drive SDK).

**Not included:** search inside files (that's [Drive RAG](#drive-rag-semantic-search)),
uploads, copying files, shared drives, picking several files at once, thumbnails, and file
counts on task or project rows.

## Drive RAG (semantic search)

Search the text of the Drive files you've attached to projects and tasks, by meaning rather
than exact words (`apps/api/src/google-drive/rag`, the **Search** page at `/search`, in the
rail after Calendar). Only attached files are read, and only your own: two people attaching
the same shared file each get their own index.

**Optional.** It needs `GEMINI_API_KEY` in `apps/api/.env` (free at
https://aistudio.google.com/apikey). Without it RAG is off and nothing else changes:
attaching still works, `/search` says how to turn it on, search and reindex return `503`.
Set the key and restart the API: files attached while it was off are queued at startup.

**How a file gets indexed** (a BullMQ job on the `rag-index` queue, two at a time):

1. Attaching a file (`DriveAttachmentEvents`) queues it and marks it `pending`; the attach
   returns at once.
2. The job checks the file is still attached, reads fresh metadata, then the text: Google Docs
   and Slides exported as plain text, Sheets as CSV, PDF (`pdf-parse`), Word .docx
   (`mammoth`), HTML (`cheerio`, scripts and styles dropped), plain text, Markdown, CSV.
   Images, video, audio and other types have nothing to read: they end `indexed` with 0
   passages, not `failed`. Files over 25 MB aren't downloaded; only the first 200,000
   characters of a file are indexed.
3. The text is split into passages of up to 500 characters with ~50 of overlap (paragraphs,
   then lines, sentences, words), each with its exact character offsets.
4. Gemini `gemini-embedding-001` embeds them at 768 dimensions (`RETRIEVAL_DOCUMENT`, the file
   name as title), 100 per request; vectors are normalised to length 1.
5. The passages replace any earlier ones in one transaction and the file is marked `indexed`.

Every run ends `indexed` or `failed` with the reason. Rate limits, timeouts and Google or
Gemini errors are retried (3 attempts, backing off from 5 s); a broken PDF, a file that's gone,
missing Drive access or a file too large fail at once. A failed file keeps its earlier
passages. Removing a file's last attachment (or deleting its project or task) drops its
passages.

**Endpoints** (signed in; your own files only):

- `GET /drive/rag/status`: `enabled`, files indexed and being read, passages, last read, and
  failed files with their errors.
- `POST /drive/rag/search { query, limit?, minScore?, driveFileId? }`: embeds the query
  (`RETRIEVAL_QUERY`) and returns the closest passages, best first, with a cosine score (0–1,
  default minimum 0.5, up to 20), the file's name, type and Drive link. `503` when off, `429`
  when Gemini rate limits, `502` if it fails.
- `POST /drive/rag/reindex { driveFileId }` → `202`: read it again (after editing it in
  Drive, or after a failure). `404` unless it's attached to one of your projects or tasks.

**The page:** the query lives in the URL (`/search?q=…`), results show the file, passage
number, match percentage, the passage and **Open in Drive ↗**. A status line counts files and
passages and refreshes while files are being read; files that couldn't be read are listed with
the reason and **Try again**.

**Storage:** `drive_files_indexed` (one row per user and Drive file: name, type, status, error,
passage count) and `drive_chunks` (passage text, offsets, `vector(768)` embedding). An HNSW
index (cosine, `m = 16`, `ef_construction = 64`) serves the search; it's added by hand at the
end of migration `0010`, since Drizzle can't express it. Searches use pgvector's iterative
scan so filtering to your files still fills the limit. Past ~100k passages, pre-filter in a
subquery instead.

**Gemini free tier:** each request carries up to 100 passages, so a typical document is one or
two requests. If a large first batch hits the daily quota, files fail with the reason; use
**Try again** after the quota resets, or switch the key to pay-as-you-go.

**Not included:** chat or conversational answers, AI summaries, re-reading files automatically
when they change in Drive (use reindex), indexing folders or a whole Drive, query rewriting or
reranking, page numbers, OCR for images and scanned PDFs, and file uploads. (Chat came later;
see [AI features](#ai-features).)

## AI features

Four AI features, through the AI SDK (`ai`, `apps/api/src/ai`), on Gemini by default or on your
own OpenAI-compatible server (see [AI provider](#ai-provider-gemini-or-self-hosted)):

- chat over your attached files with read-only task lookups;
- plain-English task entry;
- a weekly reflection in the digest;
- meeting briefs in meeting prep.

**The AI never changes your data:** chat tools only read, parsing only proposes, and the
reflection and briefs are text.

- **Switches** (`apps/api/.env`):
  - `GEMINI_API_KEY` turns them on (the same key as Drive RAG).
  - `ENABLE_AI=false` turns them off even with a key. It's a kill switch, and RAG search keeps
    working.
  - `AI_MODEL` picks the model (default `gemini-2.5-flash`).
  - `AI_PROVIDER=vllm` and its `VLLM_*` settings move them to a self-hosted model.
- **Off:** `GET /ai/status` says why (`{ enabled: false, reason, provider }`).
  - Chat, parsing and briefs return 503 JSON.
  - The ✦ toggle is hidden and `/chat` shows a banner with past chats still readable.
  - The digest goes out without the reflection.
- **Free tier:** roughly 15 requests a minute and 1,500 a day on Flash, plenty for one person.
  A 429 is shown as "Gemini is rate limiting requests".

### Chat over your docs (`/chat`)

- **Grounded first:** each question runs a RAG search over your attached files (top 5 passages,
  score ≥ 0.5) before generating. The passages go into the system prompt, numbered.
  - The model cites them inline as `[1]`, `[2]`. These show as small links, with the cited files
    listed under the answer.
  - With RAG off or failing, chat goes on without document context.
- **Two read-only tools:** `getOverdueTasks` and `searchTasks`. They go through the same task
  services as the API, so they're scoped to you and can't write. At most 3 model steps per
  reply.
- **Streaming:** `POST /ai/chat/sessions/:id/messages` answers as `text/event-stream`:
  - `question` (your saved message), `citations`, `tool` (a lookup in progress), `text` deltas,
    `error`, then `done` with the saved reply.
  - Validation, AI off and an unknown chat are normal JSON errors before the stream starts.
  - `X-Accel-Buffering: no` keeps proxies from buffering it.
  - The web reads it with `fetch` (`lib/sse.ts`), since EventSource can't POST.
- **Interruptions:** closing the tab or pressing **Stop** aborts generation. A failure mid-reply
  shows an error. Either way, what arrived is saved, marked "Reply cut short", so the next
  question has the context.
- **Saved:** `ai_chat_sessions` / `ai_chat_messages` (migration `0015`).
  - A new chat is named after its first question.
  - The last 20 messages go back to the model as history.
  - Deleting a chat (confirmed) deletes its messages.
  - Other users' chats are 404.
- **API:** `GET /ai/chat/sessions` · `POST` (optional `title`) · `GET /ai/chat/sessions/:id` ·
  `DELETE …/:id`.

### Plain-English tasks (`/tasks` and project pages)

- **In the quick-add bar:** with AI on, a ✦ toggle in "Add a task" switches it to plain English,
  e.g. "Send the invoice to Lumen by Friday, high priority, about an hour".
- **Reading:** Enter calls `POST /ai/parse-task`. Structured output (`generateText` with
  `Output.object`) gives title, notes, project, due date, priority, estimate, confidence and a
  one-line rationale.
  - **Dates:** read in your time zone ("Friday" = next Friday 17:00; "tomorrow" 17:00; "next week"
    Monday 09:00).
  - **Project:** must be one of your active projects. Bad dates and out-of-range estimates are
    dropped on the server.
- **Review:** a dialog shows it with every field editable and how sure the AI is.
  - If no project was named, the bar's project is used; on a project page it's that project.
  - Nothing exists until **Create task**, which goes through the usual `POST /tasks`. Cancel
    keeps the sentence for another try.

### Weekly reflection in the digest

- **What:** the digest (see [Weekly digest](#weekly-digest)) opens with three or four plain
  sentences on the week's numbers (time, billable, done, overdue, meetings, top project), ending
  with one suggestion for next week.
  - **HTML:** an indigo "Weekly reflection" callout above the numbers.
  - **Text:** a `— Weekly reflection —` block.
- **Best-effort:**
  - With AI off, the call failing or taking over 20 seconds, the digest sends without it,
    logging "Weekly reflection skipped".
  - A week with nothing tracked or done gets no reflection and no AI call.
  - The scheduled send and **Send me a preview** both include it.

### Meeting briefs

At the top of meeting prep (the calendar's event popover and the dashboard's **Prepare for**),
an **AI brief**: two or three sentences on what the meeting is likely about, three to five
questions to ask, and a short agenda.

- **Context:** read on the server, never sent by the client:
  - the synced event (title, time in your zone, attendees);
  - your prep notes;
  - meeting prep's related open tasks;
  - the closest passages in your attached Drive files. They're found by the title plus the
    attendees' names, so they're about _this_ meeting; the brief lists the files it actually
    drew on under **From your files**.
- **Shown with it:** a context badge (from the model's confidence), when it was written and by
  which model, with "(self-hosted)" for vLLM. Related tasks aren't repeated: prep lists them
  right below.
- **Saved and reused:** `meeting_briefs` (migration `0016`), one per event, keeping the model
  and the provider that wrote it.
  - Opening prep shows the saved one at once: `GET /meeting-prep/brief` never generates.
  - It's reused until it's over a week old or the meeting moves. Then prep says it's out of date
    and **Write a new one** (or ↻) replaces it.
- **API:** `POST /meeting-prep/brief { calendarId?, eventId, regenerate? }` returns the saved
  brief if it's still good, else a new one.
  - **Off-limits:** 409 for all-day events and ones with nobody else on them; 404 for an event
    that isn't in your synced calendar.
  - **Failures:** 429 / 502 when the model is rate limiting or fails, keeping the old brief.
  - **Model output** is cleaned up: list markers stripped, at most five items, unknown passage
    numbers dropped, confidence kept within 0–1.

### AI provider: Gemini or self-hosted

Every AI feature asks `AiProviderService` for a model and never knows which one it is, so one
switch moves them all.

- **`google`** (default): Gemini, on with `GEMINI_API_KEY`; free tier, nothing to run.
- **`vllm`:** any server with the OpenAI Chat Completions API (vLLM, Ollama, LM Studio, Groq,
  Together, OpenRouter, …) via `@ai-sdk/openai-compatible`:

  ```bash
  AI_PROVIDER=vllm
  VLLM_BASE_URL=http://localhost:8000/v1   # required; AI is off without it
  VLLM_API_KEY=                            # only if the server was started with --api-key
  VLLM_MODEL=Qwen/Qwen2.5-7B-Instruct      # the served model id (this is the default)
  ```

  Restart the API and chat, parsing, the reflection and briefs all use it. `GET /ai/status`
  reports `provider` and `model`.

- **Running vLLM** (not part of `docker compose`; it needs an NVIDIA GPU, about 16 GB for a 7B
  model):

  ```bash
  docker run --rm --gpus all -p 8000:8000 \
    -v ~/.cache/huggingface:/root/.cache/huggingface \
    vllm/vllm-openai:latest \
    --model Qwen/Qwen2.5-7B-Instruct --max-model-len 8192 \
    --enable-auto-tool-choice --tool-call-parser hermes
  ```

  The last two flags let the chat call its task tools.

- **Notes on self-hosting:**
  - **Structured output:** task parsing and briefs ask for JSON matching a schema
    (`response_format: json_schema`). vLLM supports it; with a server that doesn't, chat still
    works but those two fail with 502.
  - **Tools:** smaller models call `getOverdueTasks` / `searchTasks` less reliably than Gemini.
  - **Errors:** say what to check. An unreachable server gives "Couldn’t reach the AI server
    (VLLM_BASE_URL)"; a refused key or unknown model gives "Check VLLM_API_KEY and VLLM_MODEL".
  - **Embeddings for Drive RAG stay on Gemini.**
  - **Cost:** a GPU left running costs more in power than Gemini's free tier, unless it's already
    on for something else.

**Not included:** tools that change data, chat from calendar or email, editing or branching
messages, exporting chats, picking models or prompts in the app, caching answers, token or cost
tracking, a different provider per feature, LangGraph-style workflows, streaming briefs, or
emailing agendas.

## GitHub integration

Link GitHub repositories to projects to see their commits, pull requests and contribution
heatmaps (`apps/api/src/github`, read-only). It uses a **personal access token** each user
pastes, not OAuth: a GitHub OAuth app allows one callback URL (so separate apps for dev and
prod), while a token takes a minute to make, works the same everywhere and needs no client
secret on the server. The tables suit OAuth too if that's ever needed. GitHub isn't a sign-in
provider; Google remains the sign-in method.

**Connect:** Settings → Integrations → GitHub → **Connect GitHub**.

1. Create a token at https://github.com/settings/tokens/new?scopes=repo,read:user (the link
   ticks the scopes). A fine-grained token with read access to contents, metadata and pull
   requests works too.
2. Paste it. Raoly checks it with GitHub (`400` if GitHub refuses it), stores it, shows the
   account, avatar and the token's scopes, and syncs any repos you'd already linked.
3. **Replace token** swaps it; **Disconnect** forgets it. The token keeps working at GitHub
   until you revoke it at github.com/settings/tokens; Raoly doesn't revoke tokens you made.

**Link a repository:** a project's **GitHub** tab or `/github` → **Link repository**. The
dialog lists your 300 most recently updated repositories (owned, collaborator and
organisation), filtered as you type; ones already linked are marked. Linking sends only the
repository's GitHub id: the server checks your token can read it (`404` otherwise) and takes
the name from GitHub. A repo can be linked once per project (`409`); unlinking deletes its
synced commits and pull requests.

**Sync** (BullMQ `github-sync` queue, two at a time):

- Every 30 minutes (`*/30 * * * *`, a job scheduler with a fixed id, so restarts never add a
  second) every linked repo whose owner has GitHub connected is synced, least recently synced
  first. Also straight after linking or connecting, and on **Sync now** (a project's repos,
  or all of yours on `/github`).
- Each sync looks the repo up by its id, so renames and transfers follow. Commits: the last 90
  days the first time, then since the last sync minus an hour (commit dates aren't push order),
  up to 300 per sync. Pull requests: the 50 most recently updated, any state, kept current
  (title, state, merged).
- Idempotent: unique on `(repo_id, sha)` for commits and `(repo_id, number)` for pull
  requests. `raw` keeps a trimmed copy of GitHub's payload.
- A failure is shown on the repo's card and cleared by the next sync that works. GitHub having
  a bad minute or the rate limit being spent are retried (3 attempts); a revoked token or a repo
  the token can't see stop at once.

**Where it shows:**

- **Project → GitHub tab:** linked repos (unlink, open on GitHub, last sync or error), commits
  per day over 13 weeks in your time zone, commit and open-PR counts, and recent commits and
  pull requests.
- **`/github`** (`docs/design/screens/GitHub.html`): connection and last sync, every linked
  repo with its project, commits in the last 7 days and open PRs, commits per week for each
  project over 16 weeks, and an All / Commits / Pull requests feed.

Synced data is read from the database, so both work while GitHub is down or disconnected.

**Endpoints:** `GET /github/status`, `POST /github/connect { token }`,
`DELETE /github/disconnect`, `GET /github/repos`, `GET /github/overview`,
`POST /github/sync`, `GET|POST /projects/:id/repos`, `DELETE /projects/:id/repos/:linkId`,
`GET /projects/:id/github`, `POST /projects/:id/github/sync` (`202`). Not connected → `403`;
GitHub refusing the token → `403` asking you to reconnect; rate limited → `429`; GitHub
failing → `502`.

**Storage:** `github_accounts` (one token per user, plain text like the Google tokens),
`project_repos` (+ `last_synced_at`, `sync_error`), `github_commits` (+ `html_url`,
`synced_at`), `github_pull_requests`.

**Not included:** issues, importing tasks from GitHub, reviewing, commenting on or merging pull
requests, browsing files, commit diffs and line counts, webhooks (polling only), notifications,
several GitHub accounts, Actions status, GitHub Enterprise, the dashboard's 12-month heatmap
(Branch 39), and OAuth.

### Pull request details

On a project's GitHub tab, a pull request's title opens its details in a dialog; the small
arrow beside it still goes straight to GitHub. The dialog shows:

- **Header:** title and number, Open / Draft / Merged / Closed, author, `head → base`,
  labels in their GitHub colours, and **Open on GitHub**.
- **Meta:** commits, files changed with `+additions −deletions`, when it was opened and
  merged or closed.
- **Reviews:** a summary (change requests first, then approvals, else "No reviews yet"), then
  one row per reviewer. Each reviewer counts once, by their latest approval, change request or
  dismissal; a comment afterwards doesn't undo an approval (as on GitHub).
- **Description:** the PR body as plain text.
- **Commits:** short sha, first line, author, date. Up to 100; past that it says how many of
  how many and links to GitHub.
- **Files changed:** a letter per file as in `git status` (A, M, D, R, C), renames as
  `old → new`, `+/−` per file. The first 10, then **Show N more**. Up to 300; past that
  it says so and links to GitHub.
- **Linked tasks:** your tasks in any project whose title or description says `#<number>` or
  `<owner>/<repo>#<number>`, open ones first (20 at most), with project, priority and status.
  `#12` doesn't match `#123` or another repo's `other/repo#12`. Click one to go to it.

**API:** `GET /projects/:id/github/repos/:linkId/pulls/:number` (`linkId` is the repo link,
now on each pull request in `GET /projects/:id/github` as `repoId`). Fetched from GitHub
when asked, four calls in parallel (the PR, its commits, its files in pages of 100, its
reviews) and never stored; the client keeps it for 30 seconds. `404` if the project isn't
yours, the repo isn't linked to it, or GitHub has no such PR (or your token can't see it);
`403` without GitHub; `429` / `502` as above.

**Not included:** commenting, approving, merging or closing; diffs and file contents; CI checks;
review comment threads; caching; auto-refresh; opening pull requests from `/github`.

## Project health score

Every project gets a 0–100 health score from six components, each scored 0–1
(`apps/api/src/project-health`). The formula is in `health-calculator.ts`, a pure function:
the same data always gives the same score. Weights are fixed, not user-configurable.

| Component          | Weight | Scores                                                                       |
| ------------------ | -----: | ---------------------------------------------------------------------------- |
| Deadline adherence |   0.25 | Tasks completed in the last 30 days that were done by their due date         |
| Time budget        |   0.20 | Budget left: `1 − min(1, tracked ÷ budget)`, all time tracked on the project |
| Activity           |   0.15 | `1 − days since the last task change or time entry ÷ 14` (0 after 14 days)   |
| Velocity           |   0.15 | `min(1, completed last 14 days ÷ (completed the 14 before + 1))`             |
| Overdue            |   0.15 | `1 − overdue open tasks ÷ open tasks` (todo, in progress, blocked)           |
| Commits            |   0.10 | `min(1, commits in the last 14 days ÷ 5)`, across the project's linked repos |

`score = round(100 × Σ value × weight)`, from exact values; each component's
`contribution` (value × weight) is rounded for display.

- **No data scores a neutral 0.7**, marked "no data": no completions in 30 days, no budget, no
  activity ever, nothing completed in 28 days, no open tasks. A brand-new project scores 70: no
  signal isn't the same as unhealthy.
- **No GitHub repo linked:** commits count for nothing and their 0.10 is shared out in
  proportion, so the other five still add up to 1 (deadline becomes 0.278). Linking GitHub never
  lowers a project's ceiling.
- **Labels:** 80 or more healthy (mint), 60–79 watch (butter), 40–59 at risk (orange), below 40
  critical (coral).
- **Archived and completed projects** aren't recomputed: their last score stays, and
  recomputing one returns `409`.

**Snapshots:** each computation is saved to `project_health_snapshots` with its whole
breakdown (values, weights, details), so an old snapshot still reads as it was if the formula
changes. A BullMQ job scheduler (`project-health-nightly`, `0 3 * * *`, 03:00 server time)
snapshots every active project; opening a project's Health tab computes one if it has none
yet, and **Recompute now** saves a fresh one. Older snapshots holding only per-component
ratios (the demo seed's) still render, with a note that details weren't kept.

**Where it shows:**

- **Project → Health tab** (`docs/design/screens/Health.html`): the score in a gauge, its trend
  over 30 or 90 days (one point a day, the healthy and watch bands shaded), "What makes up the
  score" (each component's value, weight, the points it adds and why, e.g. "3 of 4 tasks
  completed on time"), and every active project, lowest first, with its weekly change and the
  component pulling it down. `/projects/:id?tab=health` opens the tab directly.
- **Dashboard → Project health:** the five active projects needing attention most.

**Endpoints:** `GET /projects/:id/health` (score, breakdown, 90 days of daily history;
`?recompute=true` saves a fresh snapshot), `POST /projects/:id/health/recompute`,
`GET /projects-health/summary` (active projects, lowest first, with `delta7d` against the last
snapshot at least 7 days old). `404` for a project that isn't yours.

**Not included:** configurable weights, AI scoring, alerts when a score drops, health in the
weekly digest, a separate health page, predictions, and a cross-project average.

## Command palette

`⌘K` on macOS, `Ctrl+K` elsewhere, opens the command palette (`docs/design/screens/Palette.html`)
from any signed-in page, even while you're typing in a field; press it again to close it. The
dashboard's **Search ⌘K** button opens it too.

**What it lists:**

- **Actions:** Start timer (or "Go to the running timer" when one is running), New task, Log
  time, New project, Start a focus session, New AI chat. The first four open their usual dialogs;
  the palette closes first so the two dialogs never fight over focus.
- **Go to:** the rail's pages plus Focus.
- **Recent** (nothing typed): the last 8 tasks, projects and chats you opened from the palette,
  kept for 7 days in this browser's localStorage (per device, on purpose).
- **Search results**, from 2 characters, 200 ms after you stop typing, 5 per group:
  - **Tasks:** title or description contains the text; with the project's name.
  - **Projects:** name contains the text, archived ones included.
  - **Documents:** attached Drive files by meaning (score ≥ 0.5); opens the file in Drive. Empty
    when semantic search is off (no `GEMINI_API_KEY`) or Gemini fails.
  - **AI chats:** title contains the text.
  - **Search everything:** the same text on `/tasks` and `/search`, for more than five.

Actions and Go to filter instantly as you type; matching is a case-insensitive substring
(`%` and `_` are literal), not fuzzy.

**Keys:** `↑` `↓` move (wrapping), `↵` runs, `Esc` closes and clears the query.

**API:** `GET /search?q=&limit=5` (`q` 2–200 characters, `limit` 1–20 per group) runs the
four searches in parallel and returns `{ q, tasks, projects, documents, chatSessions }`.

**Not included:** single-key shortcuts like `N` or `G D`, dictation, fuzzy matching, ranking
across groups, saved searches, recent items synced across devices, and custom commands.

## Motion principles

Every animation follows these rules; the values are `docs/design`'s (`tokens.css`: `--raoly-ease-out`,
`--raoly-dur-fast`, `--raoly-dur-base`). New animations should follow them, and a comment should say
why when one doesn't.

1. **Durations:** 160 ms for hover and press, 240 ms for entrances, cards and drawers. Nothing that
   holds you up lasts more than 300 ms.
2. **Easing:** `cubic-bezier(0.2, 0.8, 0.2, 1)` (`ease-raoly` in CSS, `EASE_OUT` in Motion) for
   entrances and hover; springs (240 ms, no bounce) for things that move to a new place.
3. **Transform and opacity only:** never width, height, top, left, margin or padding, which make the
   browser lay the page out again every frame. (Folding a task's subtasks open is the one
   exception: it animates height, as it has to.)
4. **Capped stagger:** 30 ms between list items, 300 ms at most whatever the length:
   `Math.min(index * 0.03, 0.3)`. Items added later (a new task) come in at once.
5. **Reduced motion is respected:** `<MotionConfig reducedMotion="user">` in
   `app/providers.tsx` turns every Motion movement into a plain fade when the OS asks for less
   motion, and the button press uses `motion-safe:`, so it doesn't happen at all.
6. **Entrances only, no exits on navigation:** the old page goes at once; an exit animation would hold
   the new one back.

**Where it lives:**

- **Page change:** the page under the rail fades and rises 6 px in
  (`components/motion/page-transition.tsx`). Only the pathname counts, so filters (`?when=…`)
  don't replay it, and `/chat` → `/chat/:id` (a new chat being saved) keeps the screen.
- **List entrances** (`components/motion/stagger.ts`): tasks on `/tasks` and a project's
  page, project cards, dashboard widgets (not while customizing, where dnd-kit moves them), and
  `/search` results.
- **Buttons:** scale to 98% while pressed (`components/ui/button.tsx`).
- **Rail:** the active square slides to the new page.
- Already there and unchanged: completed tasks folding away, subtasks and audit rows opening, the
  running-timer pill, the Pomodoro ring.

**Where it doesn't:** the command palette (instant on purpose), dialogs, popovers and tooltips
(Radix's own fade), toasts (Sonner's), refetched data, validation errors, skeletons, heatmaps.

## PWA and offline

Raoly installs as an app: to the home screen on phones (Safari: Share → Add to Home Screen), or as its
own window from Chrome or Edge (the install icon in the address bar). Offline, pages you've opened
still open, and three actions are queued and sent when the connection is back. API responses aren't
cached (TanStack Query keeps them in memory), so the data on screen is what the app had already loaded:
a page reloaded offline opens, but empty until you're back.

**Install:** `public/manifest.webmanifest` (Raoly, standalone, `#0e0e0e`), icons in `public/icons/`
(192, 512, a maskable 512 with the mark inside the safe zone, and an Apple touch icon), and
`appleWebApp` metadata in `app/layout.tsx` for iOS. One theme colour: the app is dark only. Pinch-zoom
stays on.

**Service worker** (`public/sw.js`, registered by `components/pwa/service-worker-registrar.tsx` after
the page loads, in production builds only: in `next dev` the static files aren't content-hashed, so
it would serve stale code):

| Request                                      | Strategy                                      |
| -------------------------------------------- | --------------------------------------------- |
| `/_next/static/*`                            | Cache first (content-hashed, never changes)   |
| `/icons/*`, `/manifest.webmanifest`          | Cache first                                   |
| Page navigations                             | Network first → cached copy → `/offline`      |
| Other same-origin GETs (page data, fonts)    | Network first → cached copy                   |
| The API (its own origin), `/api/*`, non-GETs | Not touched: always the network, never cached |

It precaches four files (`/offline`, the manifest, two icons), takes over at once
(`skipWaiting` + `clients.claim`) and never caches redirects (a signed-out visit's redirect to
`/login`). Bump `CACHE_VERSION` when the strategy changes. Signing out clears the cached pages.

**Offline actions** (`lib/offline-queue.ts`, IndexedDB via `idb`):

| Action                         | Why it's safe to send later                    |
| ------------------------------ | ---------------------------------------------- |
| Log time (the Log time dialog) | Adds an entry; nothing needs its id meanwhile  |
| Complete a task                | Sets a state, and the API makes it idempotent  |
| Add a comment                  | Adds a comment; nothing needs its id meanwhile |

Each is sent normally when it can be; only when the server can't be reached (the browser is offline,
or the request gets no answer) is it queued, with a toast saying so. A completed task keeps its tick.
Everything else needs the connection: creating, editing, reopening or deleting tasks, bulk actions,
the timer, projects, calendar blocks.

**Sync** (`lib/offline-queue-processor.ts`, `lib/offline-sync.ts`):

- Oldest first, when the connection comes back, when the app opens, and every 10 s while something
  waits. Reconnecting syncs _before_ queries refetch, so a task completed offline doesn't flicker
  back.
- **2xx:** removed. **4xx:** refused for good (the task was deleted, say): removed, with a toast
  saying what. **5xx, 401, 408, 429, no answer:** kept and retried after 2 s, 4 s, then it stops
  after 3 tries and says so; "Sync now" tries again, "Clear" gives up on them. Nothing is dropped
  silently.
- One sync at a time across tabs (a Web Lock), so two tabs never send the same action twice. Each
  attempt's error is kept with the action in IndexedDB (`raoly-offline` → `actions`).
- Signing out clears the queue: the next person must not send someone else's actions.

**Banner** (`components/pwa/offline-banner.tsx`, Mobile.html's pill): at the top of every signed-in
page while offline ("Offline · 2 actions queued, will sync") or while actions wait online, with
**Sync now** and **Clear** (no confirmation: it's the way out). Gone when online with nothing queued.

**Not included:** offline task creation (it needs the server's id), offline delete, move, bulk or
timer, background sync while the app is closed, conflict resolution (one user, last write wins), an
update prompt (the new worker takes over at once), cached API responses (TanStack Query keeps reads),
an install button (the browser's own is enough), push notifications.

## Keyboard shortcuts

Everything can be done with the mouse; shortcuts are a faster way for people who want one. Press
`?` anywhere in the app (or pick "Keyboard shortcuts" in the ⌘K palette) to see them all.

| Group      | Keys            | Action                                                              |
| ---------- | --------------- | ------------------------------------------------------------------- |
| Navigation | `G` then `D`    | Dashboard                                                           |
|            | `G` then `T`    | Tasks                                                               |
|            | `G` then `P`    | Projects                                                            |
|            | `G` then `C`    | Calendar                                                            |
|            | `G` then `M`    | Time tracking                                                       |
|            | `G` then `S`    | Settings                                                            |
|            | `/`             | Search your docs                                                    |
| Panels     | `⌘K` / `Ctrl+K` | Command palette                                                     |
|            | `?`             | Keyboard shortcuts                                                  |
| Create     | `N`             | New task                                                            |
|            | `⇧N`            | New project                                                         |
| Timer      | `T`             | Start timer (with one running: go to it)                            |
|            | `L`             | Log time                                                            |
|            | `F`             | Focus mode (`/focus`)                                               |
| Task list  | `J` / `K`       | Next / previous task (`/tasks`, list view)                          |
|            | `↵`             | Open the task                                                       |
|            | `X`             | Complete or reopen                                                  |
|            | `E`             | Edit                                                                |
| General    | `Esc`           | Close the dialog; on a list, drop the highlight, then the selection |

**How they behave**

- **One list:** `lib/keyboard/shortcuts.ts` holds every shortcut with its handler; the handler
  (`use-keyboard-shortcuts.ts`, mounted by `components/keyboard/keyboard-shortcuts.tsx`), the `?`
  dialog and this table all follow it. Adding one is one entry.
- **Typing wins:** nothing fires from an input, textarea, select or rich-text field, except `Esc`.
  `⌘K` works there too: it has its own handler (`lib/command-palette.ts`), which the list documents
  but never runs, so it can't fire twice.
- **Dialogs and menus pause them:** while one is open, only its own keys work (`Esc` closes it).
- **Sequences** (`G` then `T`) allow 1 second between the keys; after that `G` is forgotten.
- **Exact modifiers:** `K` never fires on `⌘K`, and `N` never on `⇧N`. `Alt`/`Option` combinations are
  left to the browser and OS.
- **Scopes:** J, K, ↵, X and E only work on `/tasks` in the list view (not the board). The highlight
  walks the top-level tasks in the order shown, scrolls into view, stops at the ends, and starts
  over when the filters change. ↵ on a focused button or link still presses that instead.
- **The dialogs are shared:** N, ⇧N, T, L open the same task, project, timer and time-entry dialogs as
  the palette's actions (`lib/keyboard/app-dialogs.ts`), so there's one of each.
- **Hints:** the dashboard's Log time and New task buttons show `L` and `N` (from `sm` up, where
  there's a keyboard), and tell screen readers through `aria-keyshortcuts`.

**Not included:** rebinding shortcuts, a first-visit tour, vim-style modes, bulk actions from the
keyboard (select mode and the bar do that), Alt/Option shortcuts.

## Accessibility

The target is WCAG 2.2 AA. axe-core checks run in CI; test with a screen reader by hand before big releases.

### What's in place

- **Skip link.** The first Tab on any page shows "Skip to main content"; Enter moves focus to `<main id="main-content">`. Every page has that id: the app shell, `/focus`, `/login` and `/offline`.
- **Focus after navigation.** Each client-side route change focuses `<main>` (`tabIndex={-1}`, no ring). A fresh page load leaves focus alone, so Tab still starts at the skip link.
- **Live regions.** `<LiveRegion>` in the root layout mounts a polite and an assertive region. `announce(message, priority?)` from `lib/a11y/announce.ts` writes to them, from components or plain modules (the offline sync calls it).
  - Toasts are read already: Sonner's list is a polite live region. So `announce()` is for what nothing else says:
    - the J/K highlight ("Write notes…, 2 of 9"), which moves without moving focus;
    - Undo after completing a task, which has no toast of its own;
    - offline actions that can't sync, which go to the assertive region.
- **Current page and toggles.** The rail's active link has `aria-current="page"`. Segmented controls (List/Board, filters) are Radix toggle groups, which expose their state with `aria-checked`.
- **Dialog focus.** Radix traps focus while a dialog is open and returns it to the trigger when it closes.
  - A dialog opened by a shortcut or a palette action has no trigger to return to. It returns focus to whatever had focus when it opened, else the task row J/K highlighted, else `<main>`.
  - Leaving bulk selection puts focus on the first task.
  - The helpers are `lib/a11y/focus-return.ts`.
- **Icon buttons.** Every icon-only button and link has an `aria-label` saying what it does ("Close task", "Change row density (now compact)"), not what the icon shows.
- **Hover-only actions.** Row and card menus (tasks, projects, time entries, comments) also appear on `group-focus-within` and while open, so they're there for keyboard users.
- **Scrolling areas.** A scrolling area with nothing focusable inside can take focus itself, with a ring, so arrow keys can scroll it: the calendar's hours, the shortcut list, and the unscheduled tray when its chips are disabled.
- **Links in sentences** have a faint underline at rest, which turns full on hover, so they aren't told apart by colour alone (WCAG 1.4.1).
- **Headings.** Each page has one h1 and no skipped levels. The outline is in a comment at the top of each `page.tsx`.
- **Reduced motion.** `MotionConfig reducedMotion="user"` (see Motion principles).
- **Contrast.** The faintest text colour (`ink-faint` #908F89) is at least 4.67:1 on every surface.

### Testing

**Automated** (`apps/web/e2e/a11y.spec.ts`, part of the E2E suite and its CI job):

```bash
pnpm --filter @pm/web test:e2e:a11y
```

- It runs axe-core (WCAG 2.0, 2.1 and 2.2, A and AA) on `/login` and `/offline` signed out, and on nine signed-in pages as the E2E test user. Critical and serious violations fail the run; moderate and minor ones are printed.
- It also checks that the skip link is the first Tab stop and that it moves focus to `<main>`.
- Setup is the same as the rest of the suite (see E2E tests).

**By hand** (before releases):

1. **Keyboard only.** Can you reach every action, is there a ring on everything focused, and does Esc close dialogs and put focus somewhere sensible?
2. **Screen reader.**
   - macOS: VoiceOver (Cmd+F5).
   - Windows: NVDA (free).
   - Linux: Orca.
3. **Zoom to 200%.** Content reflows without sideways scrolling (WCAG 1.4.10).
4. **Contrast.** Use DevTools' contrast ratio on any text you add: at least 4.5:1 for body text.

### Known limitations

- cmdk, Sonner and Radix handle their own ARIA; we don't override it.
- Charts describe themselves only roughly: the tracked-time heatmap has a `role="img"` label, and the others rely on their headings. None offers a data table for screen readers.
- Windows High Contrast (forced colours) isn't tuned.
- Out of scope: AAA conformance, visual regression tests, and a conformance statement.

## Preferences

Per-user settings saved on the account (`user_preferences`, one row per user), shown in
**Settings → Notifications** and **Idle detection**. Every change saves at once.

| Preference                      | Default            | Values                                  |
| ------------------------------- | ------------------ | --------------------------------------- |
| `digestEnabled`                 | on                 | on / off                                |
| `digestDay`, `digestHour`       | Sunday (7), 18     | 1 = Monday … 7 = Sunday; 0–23           |
| `timezone`                      | `null` (automatic) | an IANA zone, or `null` = the browser's |
| `taskRemindersEnabled`          | on                 | on / off                                |
| `idleDetectionEnabled`          | on                 | on / off                                |
| `idleDetectionThresholdMinutes` | 15                 | 5, 10, 15, 30 or 60                     |

**No row means the defaults**, and they are exactly the behaviour from before preferences
existed: someone who never opens Settings sees no change. Reading never creates a row; the
first change does. `configuredAt` in the response is when that happened (`null` until then).

**Task reminders:** only the switch for now. Nothing sends overdue-task reminders yet; the
preference is saved so they can start out respecting it.

**Moving over:** the migration copies each user's old weekly-digest switch
(`notification_settings`) into the new table, then drops the old table. Idle settings used to
be saved per device in `localStorage` (`raoly:timer-settings`): the first load on each device
moves them to the account if they differ from the defaults and the account's idle settings are
still the defaults (the first device wins), then removes the local copy either way.

**Endpoints:** `GET /preferences`, `PATCH /preferences` (any subset; unknown keys, bad
ranges, unknown zones or an empty body are `400`). Defaults and schemas live in
`@pm/shared` (`DEFAULT_PREFERENCES`, `zUserPreferences`, `zUpdatePreferencesInput`,
`IDLE_THRESHOLD_OPTIONS`, `DIGEST_DAY_LABELS`).

## Data export

**Settings → Data & backups → Export JSON** downloads everything you own as `pm-export-YYYY-MM-DD.zip`. It holds a `pm-export-YYYY-MM-DD/` folder with one JSON file per table, plus:

- `manifest.json`: schema version, options, row counts, notes;
- `README.md`: what each file is and how they reference each other.

### What's in it

| Files                                                                                 | Contents                                                                                      |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `user.json`                                                                           | Your profile: name, email, image, phone (one object)                                          |
| `projects`, `tasks`, `time_entries`, `task_dependencies`                              | Core data                                                                                     |
| `task_comments`, `task_activity`, `audit_log`                                         | Comments and history (the audit log is optional)                                              |
| `attachments`                                                                         | Drive files attached to projects and tasks: pointers (`driveFileId`, metadata), not the files |
| `meeting_notes`, `meeting_briefs`, `google_calendars`, `google_calendar_events`       | Calendar and meetings                                                                         |
| `ai_chat_sessions`, `ai_chat_messages`, `drive_files_indexed`, `drive_chunks`         | AI chats and the Drive search index                                                           |
| `project_repos`, `github_commits`, `github_pull_requests`, `project_health_snapshots` | GitHub sync and health scores                                                                 |
| `saved_views`, `dashboard_layouts`, `user_preferences`, `email_log`                   | Preferences, and the emails the app sent you                                                  |
| `google_accounts`, `github_accounts`                                                  | Which accounts are connected, and their scopes                                                |

### Never included

- **OAuth access and refresh tokens.** The account tables are exported column by column, so a new secret column isn't picked up by accident.
- **Sign-in state:** Better Auth's `session`, `account` and `verification` tables.
- **Vector embeddings**, unless you switch them on (`tasks.descriptionEmbedding`, `drive_chunks.embedding`). They're large and only useful for rebuilding search elsewhere.
- **Drive file contents** and **server secrets**.

### Options

- **From / To:** whole local days. Each dated table is filtered by its own date column (README.md in the ZIP lists them), for example tasks by `createdAt` and time entries by `startedAt`. Profile, settings and account rows always come whole. A row in the range can reference one outside it.
- **Include audit log:** on by default.
- **Include search embeddings:** off by default.

### How it works

- **Request:** `GET /export?dateFrom&dateTo&includeAudit&includeEmbeddings` (`apps/api/src/export`). Each table is scoped to the signed-in user directly, or through the project, task, repo, chat or indexed file it belongs to.
- **Row cap:** 10,000 rows per table. A file that hits it is listed under `truncated` in the manifest rather than cut silently.
- **Response:** the queries finish first, so a failure is an ordinary JSON error. Then the ZIP streams with `archiver`, with `Cache-Control: no-store`.
- **Web:** a plain link, like the audit log's CSV. The session cookie goes along, and the browser streams the file to disk.
- **Format version:** `manifest.json` carries `schemaVersion: "1.0"` (`EXPORT_SCHEMA_VERSION` in `@pm/shared`). Bump it when a file's shape changes.
- **Tests:** `e2e/export.spec.ts` unzips the download (a small reader in `e2e/zip.ts`, on Node's zlib). It checks counts, ownership, the options, and that no key anywhere looks like a token, password, secret or embedding.

### Not yet

Import or restore, CSV and Markdown exports, and scheduled Drive backups. The design's Data & backups card shows them; they come in later branches if at all.

## E2E tests

Playwright tests (`apps/web/e2e`) for the flows that matter most, in Chromium. They run in CI on every push and PR, in their own `e2e` job.

### Signing in

Google sign-in can't be automated, so the API has a test-only sign-in:

- `POST /test/auth/session { email }` finds or creates the user and opens a 24-hour session. It returns `{ userId, email, sessionToken, cookie }`.
  - `cookie` is the `better-auth.session_token` value. Better Auth signs that cookie (`token.HMAC` with `BETTER_AUTH_SECRET`), so the raw token alone isn't accepted.
- `POST /test/auth/cleanup { userId }` deletes a test user. Every table that references the user cascades.
- **Only with `ENABLE_TEST_AUTH=true`.** Without it, `AppModule` doesn't import the module, so the routes don't exist. Each handler also checks the flag.
- **Only `*.test` addresses**, the domain reserved for testing. Anything else gets a 404, like a missing route. So even with the flag on against a dev database, it can't sign in as, or delete, a real account or the seeded `demo@pm.local`.
- The routes aren't in `openapi.json`, and the API logs a warning at startup whenever they're mounted.
- **Never set `ENABLE_TEST_AUTH` in production.**

### How a run works

- **Global setup** signs in `e2e@raoly.test` once. It saves the cookie as Playwright storage state (`e2e/.auth/`, gitignored), which every test starts from.
- **Each test** creates its own projects and tasks through the API, with names from `uniqueSuffix()` (`e2e-<time>-<random>`). It acts in the UI, then checks the result through the API. Nothing depends on seeded data.
- **Global teardown** deletes the test user (and with it everything the tests made) and the state files.
- **Serial** (`workers: 1`): the tests share one user, and some of its state is global, such as the running timer and the offline queue.
- **Reduced motion** is emulated, and CI retries a failed test twice.

| File                 | Tests | Covers                                                                                |
| -------------------- | ----- | ------------------------------------------------------------------------------------- |
| `auth.spec.ts`       | 3     | Dashboard when signed in; sign-out ends the session; signed-out visitors go to /login |
| `projects.spec.ts`   | 2     | Create in the dialog; archive moves it to the Archived filter                         |
| `tasks.spec.ts`      | 2     | Create, complete and reopen; open list vs Completed                                   |
| `timer.spec.ts`      | 1     | Start and stop on the dashboard logs a `timer` entry                                  |
| `palette.spec.ts`    | 2     | Ctrl/⌘K opens and navigates; finds a task by title and opens it                       |
| `keyboard.spec.ts`   | 4     | G T, N, ?, and no shortcuts while typing in a field                                   |
| `focus-mode.spec.ts` | 1     | Focus from a task's menu, stop early, the note becomes the `pomodoro` entry           |
| `offline.spec.ts`    | 1     | Complete offline, then it syncs when the connection is back                           |
| `a11y.spec.ts`       | 13    | axe-core on signed-out and signed-in pages, and the skip link                         |

### Running locally

```bash
docker compose up -d
pnpm db:migrate
# apps/api/.env: ENABLE_TEST_AUTH=true
pnpm dev                    # API on :3001, web on :3000
pnpm test:e2e               # headless
pnpm test:e2e:ui            # Playwright's UI mode
pnpm test:e2e -- -g timer   # one flow
```

- Locally, Playwright expects both servers to be running already. In CI it starts the built ones itself.
- Against other ports, set `PLAYWRIGHT_BASE_URL` and `NEXT_PUBLIC_API_URL`.
- Against `next dev`, a page's first compile can outlast an assertion's 10 seconds. If a first run fails that way, run it again, or test a production build (`pnpm build`, then `pnpm start`).
- The tests sign in as their own user, so your data isn't touched.
- Failures keep a screenshot and a video in `test-results/`. A retried test also keeps a trace (`npx playwright show-trace`). In CI, the HTML report and those files are uploaded as the `playwright-report` artifact.

### Not covered

- Firefox and Safari, mobile viewports, visual regression, load tests, and backend unit tests.
- Edge cases: the suite is the critical paths, one test each.

## Environment variables

Env schemas live in `@pm/env` and are validated with Zod at startup.
Dev runs use convenient localhost defaults; **production runs require every
variable to be explicitly set** — the API refuses to boot otherwise.

- `apps/api/.env` — copy from `apps/api/.env.example`
- `apps/web/.env.local` — copy from `apps/web/.env.example`
- `secrets.env` (production, at the repo root) — copy from `secrets.env.example`; see
  [Production deployment](#production-deployment)

`NEXT_PUBLIC_API_URL` is the one exception to "every variable": empty or unset in a
production build means the API is on the same origin, under `/api` (Caddy routes it).

`pnpm check:env` verifies the three example files match the schemas (`secrets.env.example`
must also have the Postgres and Redis settings and the Cloudflare Tunnel token and hostname,
and must never set `ENABLE_TEST_AUTH`).
It runs in CI on every PR, so adding a new env var means:

1. Add to the Zod schema in `packages/env/src/*.ts`
2. Add to the matching `.env.example`
3. Add to your local `.env` / `.env.local`

## Shared contracts

`@pm/shared` holds every Zod schema and inferred TypeScript type that
crosses the API boundary. Frontend and backend both import from it — the
API contract has exactly one definition.

- `import { zCreateProjectInput, type Project } from '@pm/shared/project'`
- `import { zPaginationQuery, type ApiError } from '@pm/shared/common'`
- `import { TASK_STATUSES } from '@pm/shared/enums'`

Sub-entrypoints: `@pm/shared`, `/common`, `/enums`, `/project`, `/task`, `/time-entry`.

**Do not** import Drizzle types from `@pm/shared` — the DB schema and the
API contract are separate concerns that stay aligned by convention.
**Do not** hand-write TypeScript interfaces in `apps/*` — always infer from
Zod via `z.infer<typeof schema>`.

## Database

Schema lives in `@pm/db` (Drizzle ORM). Postgres 17 + pgvector via Docker Compose.

- `pnpm db:generate` — generate SQL migration from schema changes
- `pnpm db:push` — push schema to the local database (dev only; asks for confirmation)
- `pnpm db:migrate` — apply the committed migrations (non-interactive; used by CI and `db:reset`)
- `pnpm db:studio` — open Drizzle Studio at https://local.drizzle.studio

Migrations are committed in `packages/db/drizzle/`. Never edit them by hand, with one
exception: the HNSW vector index at the end of `0010` (Drizzle can't express it).

**Adding a table:** create a file in `packages/db/src/schema/`, export it from
`schema/index.ts`, run `pnpm db:generate`, then `pnpm db:push`.

The BetterAuth tables in `schema/auth.ts` are generated by the BetterAuth CLI
(`npx auth generate`); see the header of that file before changing them.

## Demo data

`pnpm db:seed` populates the database with a demo user, 3 projects,
15 tasks across all statuses, ~30 time entries over two weeks, GitHub
repos + commits, and 11 days of health snapshots per project.
The data is deterministic (`faker.seed(42)` and a fixed date anchor of
2026-11-01), so every run produces identical rows.

`pnpm db:reset` drops every table, re-applies the migrations, and re-seeds — for
when you want a clean slate locally. **Refuses to run with `NODE_ENV=production`.**

The seed is **idempotent** — running it twice deletes and recreates the
demo user's data (cascade handles everything). It does not touch data
from other users.

Demo user: `demo@pm.local` — real login is wired in Branch 9.

## Scripts

| Command                 | Does                                                 |
| ----------------------- | ---------------------------------------------------- |
| `pnpm dev`              | Start every app in watch mode                        |
| `pnpm build`            | Build every app                                      |
| `pnpm start`            | Run the built apps                                   |
| `pnpm typecheck`        | Type-check every package                             |
| `pnpm lint`             | Lint every package                                   |
| `pnpm format`           | Format the repo with Prettier                        |
| `pnpm check:env`        | Check `.env.example` files vs schemas                |
| `pnpm openapi:generate` | Build the API and write `openapi.json`               |
| `pnpm codegen`          | `openapi:generate`, then regenerate `@pm/api-client` |
| `pnpm clean`            | Remove build output and `node_modules`               |

## Code quality

- `pnpm lint` — ESLint across all packages (cached by Turborepo)
- `pnpm lint:fix` — same, with autofix
- `pnpm format` — Prettier write across the repo
- `pnpm format:check` — Prettier check (used in CI later)

Git hooks (Husky v9):

- **pre-commit** — runs `lint-staged` (ESLint `--fix` + Prettier on staged files only)
- **commit-msg** — enforces Conventional Commits via commitlint

Bypass in an emergency with `git commit --no-verify` — but never do this on `main`.

## CI

GitHub Actions runs on every pull request and every push to `main`:

- `pnpm lint` — ESLint across all packages
- `pnpm typecheck` — TypeScript across all packages
- `pnpm build` — production builds
- OpenAPI drift check — `openapi.json` must match the controllers

Turborepo cache is restored from `.turbo` and saved on miss, so repeat runs
with no changes complete in under a minute.

**Branch protection (recommended):** enable "Require status checks to pass"
on `main` and select the `ci` job. This ensures no PR merges with a red CI.

## Production deployment

The app runs as one Docker Compose stack (`docker-compose.prod.yml`) on a single Oracle
Cloud Always Free ARM VM. No inbound port is open except SSH: Caddy, the only service that
publishes a port, listens on `127.0.0.1:8080`, and the public reaches it through a Cloudflare
Tunnel that the VM opens outwards ([below](#public-https-via-cloudflare-tunnel)).

```text
Internet ──✗──▶ only SSH (:22) is open
Browser ──https──▶ Cloudflare ◀── tunnel (outbound) ── cloudflared

Oracle VM
└─ cloudflared ─▶ caddy:80  (127.0.0.1:8080 for the SSH tunnel)
   ├─ /api/*            ─▶ api:3001  (prefix stripped)
   ├─ /api/auth/*, /health, /google/callback ─▶ api:3001  (as is)
   └─ everything else   ─▶ web:3000
   api ─▶ postgres, redis  (private network)
   migrate: one-shot, before api starts
```

**One origin.** The browser reaches the API on the page's own origin, under `/api`: the
API's routes (`/projects`, `/tasks`…) share paths with the web pages, so Caddy strips the
prefix (`/api/projects` → API `/projects`). BetterAuth's `/api/auth/*`, Google's
`/google/callback` and `/health` reach the API unchanged. A production web build leaves
`NEXT_PUBLIC_API_URL` empty for this. Server components (the signed-in check) call the API
container directly at `API_INTERNAL_URL` (`http://api:3001`). Dev and E2E still set
`NEXT_PUBLIC_API_URL=http://localhost:3001` and call the API on its own origin.

### What's in the repo

| File                         | What it is                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Dockerfile`                 | Multi-stage build: `api-runtime` (the API bundle, its production dependencies, the SQL migrations) and `web-runtime` (Next standalone) |
| `docker-compose.prod.yml`    | postgres, redis, migrate (one-shot), api, web, caddy, cloudflared; healthchecks; two private networks                                  |
| `Caddyfile`                  | The routing above, plus `nosniff`, `SAMEORIGIN` and referrer headers                                                                   |
| `secrets.env.example`        | Every production setting, with placeholders. Copy to `secrets.env` (gitignored, mode 600)                                              |
| `scripts/deploy.sh`          | Pull `main`, build, migrate, restart, wait for health, smoke test                                                                      |
| `scripts/smoke-test.sh`      | Through Cloudflare: health, deep health, `/api` routing, BetterAuth, the login page, Google sign-in start, and test sign-in **off**    |
| `scripts/backup.sh`          | Gzipped `pg_dump`, 14 days kept                                                                                                        |
| `deploy/pm-platform.service` | systemd unit: the stack comes back after a reboot                                                                                      |
| `cloudflare/README.md`       | The one-time Cloudflare Tunnel setup (dashboard), Google OAuth URLs, checks, troubleshooting                                           |

Notes on the images:

- Both run as a non-root user (uid 1001) under `dumb-init`, so `docker stop` reaches Node at
  once instead of a SIGKILL 10 seconds later.
- `migrate` runs `node dist/migrate.js` from the API image: drizzle-orm's migrator over the
  committed `packages/db/drizzle` SQL, the same bookkeeping as `pnpm db:migrate`, with no
  drizzle-kit or TypeScript at runtime. Never `db:push` in production. The API starts only
  after it exits 0.
- The web image is Next's `output: 'standalone'` server, traced from the repo root
  (`outputFileTracingRoot`) so the `@pm/*` workspace packages are included. Standalone is
  skipped on Windows, which can't create the symlinks it copies; only the Linux image needs it.
- The Firebase web config (`NEXT_PUBLIC_FIREBASE_*`) is public and baked into the web build as
  build args from `secrets.env`, so changing it needs a rebuild (`deploy.sh` always rebuilds).
- Postgres runs `docker/postgres/init.sql` on its first boot (the `vector`, `pgcrypto` and
  `uuid-ossp` extensions), as in dev.
- Redis has a password (`REDIS_PASSWORD`) even on the private network.

### Prerequisites

1. **An Oracle Cloud Always Free ARM VM**: Ubuntu 24.04, Ampere A1 (2 OCPU / 12 GB is
   plenty), 50–100 GB boot volume. "Out of host capacity" is common: retry, or try another
   availability domain.
2. **SSH**: add your public key when creating the VM; check `ssh ubuntu@<vm-ip>` works.
3. **Docker** with the compose plugin, on the VM:

   ```bash
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl git
   sudo install -m 0755 -d /etc/apt/keyrings
   sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
   sudo chmod a+r /etc/apt/keyrings/docker.asc
   echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
     | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
   sudo apt-get update
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo usermod -aG docker ubuntu   # then log out and back in
   ```

4. **A domain on Cloudflare and a tunnel**, with its token: [cloudflare/README.md](./cloudflare/README.md).
5. **Google OAuth**: in Google Cloud Console, on the app's OAuth client, add
   `https://app.your-domain.com` to the authorized JavaScript origins, and both redirect
   URIs: `https://app.your-domain.com/api/auth/callback/google` (sign-in) and
   `https://app.your-domain.com/google/callback` (connecting Google services). Without
   them, sign-in fails with `redirect_uri_mismatch`. Keep the `localhost` ones for dev.

### First deploy

```bash
# On the VM
sudo mkdir -p /opt/pm-platform && sudo chown ubuntu:ubuntu /opt/pm-platform
git clone <this repository's URL> /opt/pm-platform
cd /opt/pm-platform

cp secrets.env.example secrets.env
chmod 600 secrets.env
nano secrets.env          # every value; passwords from: openssl rand -base64 32 | tr -d '/+='

./scripts/deploy.sh
```

`deploy.sh`:

1. Checks `secrets.env` (exists, mode 600, no `ENABLE_TEST_AUTH`) and the tools.
2. Fast-forwards `main` (`SKIP_PULL=1` deploys the checkout as it is).
3. Builds both images. The first build on the VM takes several minutes; later builds reuse
   the BuildKit cache (the pnpm store is a cache mount).
4. Starts Postgres and runs `migrate` **before** touching the running API: if a migration
   fails, the old version keeps serving.
5. `up -d --remove-orphans`, waits for `/health` through Caddy on the VM (up to 120s), runs
   the smoke test against `https://$PUBLIC_HOSTNAME` (through Cloudflare), prunes old
   images, prints `docker compose ps`.

Any failure exits non-zero with the recent logs.

### Public HTTPS via Cloudflare Tunnel

The app is public at `https://$PUBLIC_HOSTNAME` through a Cloudflare Tunnel: no inbound
ports, no certificates to manage. Setup (once, in the Cloudflare dashboard):
[cloudflare/README.md](./cloudflare/README.md).

```text
Browser
  │ https
  ▼
Cloudflare edge (certificate, DDoS protection)
  │ tunnel, opened outwards by the VM (port 7844)
  ▼
cloudflared  (compose service, no ports)
  │ http
  ▼
caddy:80 ─┬─▶ api:3001  (/api/*, /health, /google/callback)
          └─▶ web:3000  (everything else)
```

- The tunnel points at `caddy:80`, so Caddy's routing is unchanged; cloudflared reaches it
  by name on the `proxy` network.
- The token comes from `CLOUDFLARE_TUNNEL_TOKEN` in `secrets.env` and reaches cloudflared as
  a file under `/run/secrets`, not in its environment or command line.
- Its healthcheck calls cloudflared's `/ready` (on the container's own `localhost:2000`);
  `restart: unless-stopped` and the systemd unit bring it back after a crash or reboot.
- Cloudflare sees the traffic in clear at its edge: fine for your own tasks. The free plan
  caps request bodies at 100 MB; the app has no uploads.
- Optional, not set up: Cloudflare Access in front of the app
  ([cloudflare/README.md](./cloudflare/README.md#cloudflare-access-optional-not-set-up)).

The SSH tunnel still works for a look at the stack, but sign in through the domain: the app
only trusts its `https://` origin.

```bash
# From your laptop
ssh -L 8080:localhost:8080 ubuntu@<vm-ip>
# then open http://localhost:8080
```

After each deploy, sign in and click through once (create a task, log time, complete it):
the smoke test can't sign in, because Google sign-in can't be automated, and the test-only
sign-in must stay off in production.

### Redeploying

```bash
cd /opt/pm-platform && ./scripts/deploy.sh
```

A deploy replaces the containers: expect 30–60 seconds of downtime.

### Start on boot

```bash
sudo cp /opt/pm-platform/deploy/pm-platform.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pm-platform
sudo systemctl status pm-platform     # "active (exited)": compose started the stack
```

The unit runs `compose up -d --wait`, so it fails (and says so) if a service never becomes
healthy. Containers also restart on their own (`restart: unless-stopped`).

### Backups

```bash
sudo mkdir -p /var/backups/pm-platform && sudo chown ubuntu:ubuntu /var/backups/pm-platform
./scripts/backup.sh
```

Daily at 03:00 (`crontab -e` as `ubuntu`):

```text
0 3 * * * /opt/pm-platform/scripts/backup.sh >> /var/backups/pm-platform/backup.log 2>&1
```

Backups are gzipped plain SQL without owners or grants, readable only by you, 14 days kept
(`RETENTION_DAYS`). They stay on the VM: copy the latest one somewhere else (e.g. your Google
Drive) by hand now and then. Automatic off-site copies are a later branch.

**Restoring** goes into an **empty** database (the dump creates the tables and extensions):

```bash
C="docker compose --env-file secrets.env -f docker-compose.prod.yml"
$C stop api web
$C exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE \"$POSTGRES_DB\"" -c "CREATE DATABASE \"$POSTGRES_DB\""'
gunzip -c /var/backups/pm-platform/pm-20261214-030000.sql.gz \
  | $C exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
$C up -d
```

### Running compose commands by hand

Always pass the same flags as the scripts:

```bash
docker compose --env-file secrets.env -f docker-compose.prod.yml ps
docker compose --env-file secrets.env -f docker-compose.prod.yml logs -f api
```

`docker compose … config` prints the resolved settings, **secrets included**: don't paste its
output anywhere.

### Observability

Structured logs, a deep health check, a status page and an external uptime check. No
metrics stack (Prometheus, Grafana, Loki, OpenTelemetry): for one app on one VM, greppable
logs, one external check and a status page cover it.

#### Structured logs (pino)

The API logs through [pino](https://getpino.io) (`apps/api/src/logging`): one JSON object
per line in production, one coloured line per entry in dev (pino-pretty). Every
`new Logger(Name)` in the services goes through it. A request line keeps the method, the
path, the user agent, the status and `responseTime` (ms); 5xx responses are logged at
`error` level.

- **Never logged**: headers (cookies, authorization) and request bodies. The redact
  paths (cookies, auth headers, `X-Ingest-Secret`, password, token, OTP and code fields,
  `set-cookie`) catch them if that ever changes. OAuth `code`, `state` and token query
  parameters show as `[REDACTED]` in URLs.
- **Not logged**: `/health` and `/health/deep` (Docker's healthcheck polls every 15s), and
  BetterAuth's `/api/auth/*`, which answers before Nest's middleware runs.
- **Level**: `info` in production, `debug` in dev. There's no `LOG_LEVEL` switch.

Docker keeps each container's stdout, **rotated**: every service in
`docker-compose.prod.yml` uses the `x-logging` anchor, `json-file` with `max-size: 10m` and
`max-file: 5`, so 50 MB per service at most (350 MB for all seven). Without it, Docker's
logs grow until the disk is full.

```bash
C="docker compose --env-file secrets.env -f docker-compose.prod.yml"
$C logs -f api                                   # follow the API
$C logs -f                                       # every service
$C logs --no-log-prefix api | grep '"level":"error"'
# Requests slower than a second (needs jq: sudo apt-get install -y jq)
$C logs --no-log-prefix api | jq -cR 'fromjson? | select(.responseTime > 1000) | {time, req, res, responseTime}'
```

#### Deep health check

`GET /health/deep` (from outside: `https://app.your-domain.com/api/health/deep`) probes
Postgres (`SELECT 1`) and Redis (`PING`), 2 seconds at most each. Public, no session: it
only says whether they answer. Always HTTP 200; read `status`:

```json
{
  "status": "ok",
  "checks": {
    "database": { "ok": true, "latencyMs": 3, "error": null },
    "redis": { "ok": true, "latencyMs": 1, "error": null }
  },
  "version": "a1b2c3d",
  "uptimeSeconds": 123456
}
```

`ok`: both answer. `degraded`: one doesn't. `down`: neither. `version` is the deployed
commit (`deploy.sh` builds the API image with `APP_VERSION`), `dev` from source.
`/health` is unchanged: instant, no dependencies, for Docker's healthcheck. The smoke test
checks both.

#### Status page

**Settings → System status** (`/settings/status`, from `GET /status`, signed in only):

- The overall state (operational / degraded / down), uptime, version, Node version.
- Postgres and Redis with their latency.
- **Background jobs**: for each BullMQ queue (Google Tasks sync, Google Calendar sync,
  GitHub sync, Drive search index, project health snapshots, weekly digest), the latest
  successful and failed run. Read from BullMQ's own history in Redis
  (`getCompleted` / `getFailed`), so it holds what each job's `removeOnComplete` /
  `removeOnFail` keeps; there's no separate tracking. **Failing** = the newest finished run
  failed; **No runs yet** = nothing in its history (it hasn't run, or had nothing to do).
- Google and GitHub connections, and whether AI is on (provider, model, or why it's off).

#### Uptime alerts with healthchecks.io (free, recommended)

[healthchecks.io](https://healthchecks.io) alerts you when an expected ping doesn't arrive.
The VM pings it every 5 minutes **only if** `/api/health/deep` says `ok` through the public
URL. A down database, a down tunnel or a dead VM all mean no ping, so an email.

1. Sign up (free plan: 20 checks), **Add Check**: period 5 minutes, grace 5 minutes. Copy
   its ping URL (`https://hc-ping.com/<uuid>`).
2. On the VM, `crontab -e` as `ubuntu`:

   ```text
   */5 * * * * curl -fsS -m 10 https://app.your-domain.com/api/health/deep | grep -q '"status":"ok"' && curl -fsS -m 10 --retry 3 https://hc-ping.com/<uuid> >/dev/null
   ```

3. Integrations: email is on by default; add Slack, Telegram or others if you like.
4. Test it: `docker compose … stop api`, wait 10 minutes for the email, `… start api`; the
   next ping marks the check up again.

Uptime Kuma (self-hosted) does the same with a dashboard, but it's one more service to run
and keep updated: worth it for many services, not one. Not included.

#### Error tracking (Sentry: optional, not set up)

Sentry's free plan (5,000 errors a month) would add stack traces and context to unhandled
errors without grepping logs. To add it later: create `pm-api` (Node) and `pm-web`
(Next.js) projects, install `@sentry/nestjs` and `@sentry/nextjs`, initialise them with
their DSNs (`SENTRY_DSN_API`, `NEXT_PUBLIC_SENTRY_DSN` in `secrets.env` and the env
schemas), redeploy. GlitchTip is a self-hosted, Sentry-compatible alternative.

#### Not included on purpose

Prometheus metrics, Grafana dashboards, Loki or other log shipping, OpenTelemetry tracing,
APM, alerting rules beyond the healthchecks.io ping, SLOs.

### Not set up yet

- Log shipping, metrics and error tracking (Sentry is documented under Observability).
- Automatic deploys, a container registry, more than one instance, blue/green.

### Troubleshooting

- **`no matching manifest for linux/arm64`**: an image lacks an ARM build. Everything used
  here is multi-arch: `node:22-bookworm-slim`, `pgvector/pgvector:pg17`, `redis:7-alpine`,
  `caddy:2-alpine`, `cloudflare/cloudflared`.
- **The smoke test's public health check fails**: the tunnel; see the troubleshooting in
  [cloudflare/README.md](./cloudflare/README.md#troubleshooting).
- **Caddy answers 502**: `api` or `web` isn't up. `… ps`, then `… logs api` / `… logs web`.
- **`migrate` failed**: `… logs migrate`. Usually a schema change committed without its
  migration (`db:push` in dev): run `pnpm db:generate` on a dev machine, commit the SQL,
  redeploy.
- **Sign-in fails with `redirect_uri_mismatch`**: the Google OAuth client is missing one of
  the URLs in Prerequisites.
- **Smoke test: test sign-in returned 200**: `ENABLE_TEST_AUTH` is set somewhere. Remove it
  and redeploy; `deploy.sh` also refuses to run while `secrets.env` sets it.
