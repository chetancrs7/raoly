# Development

Setting up and working on raoly locally: environment, Google and Firebase setup, authentication, the API contract and client generation, the database, tests, scripts and CI. Back to the [README](../README.md).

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

Same OAuth client, no new env vars (see [Google API integration](./features.md#google-api-integration)):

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
`better-auth-firebase-auth`, used by `/login` and `/login/code`) then resolves to the
same user. A number nobody linked gets a `404` instead of a new, empty account
(`linked-phone-only.plugin.ts`).

**Two-step sign-in.** Optional, turned on at `/settings/two-step`: after Google or the SMS
code, `/login/two-step` asks for the 6-digit code an authenticator app shows (the iPhone's
Passwords app, for one). It is Better Auth's `twoFactor` plugin with three changes in
`two-step.plugin.ts`:

- The plugin skips Google and Firebase phone sign-in. Here every endpoint that opens a session
  asks for the code, except the few listed in `NOT_A_SIGN_IN`. An endpoint that renews the
  session of someone already signed in has to be added to that list.
- Turning it off and making new backup codes take a code, not just an open session.
- The setup key can't be read again once shown.

Five wrong codes end that sign-in, and ten in a row pause codes for 15 minutes. A device can be
trusted for 30 days. The secret and the ten backup codes are encrypted with
`BETTER_AUTH_SECRET`: change it and nobody's codes work anymore. Someone locked out for good
(phone and backup codes both lost) needs it turned off in the database:

```sql
DELETE FROM two_factor WHERE user_id = (SELECT id FROM "user" WHERE email = 'you@example.com');
UPDATE "user" SET two_factor_enabled = false WHERE email = 'you@example.com';
```

`pnpm --filter @pm/api test` runs its tests. They need Postgres, use a throwaway
`@raoly.test` user and fake only what Google and Firebase answer.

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
| `auth.spec.ts`       | 10    | Dashboard when signed in; sign-out; signed-out visitors go to /login; register; phone |
| `two-step.spec.ts`   | 5     | Turning two-step sign-in on and off; the code page: wrong, backup, ended, locked      |
| `setup.spec.ts`      | 1     | The steps after registering: name, tools skipped, first project and task              |
| `projects.spec.ts`   | 2     | Create in the dialog; archive moves it to the Archived filter                         |
| `tasks.spec.ts`      | 2     | Create, complete and reopen; open list vs Completed                                   |
| `timer.spec.ts`      | 1     | Start and stop on the dashboard logs a `timer` entry                                  |
| `palette.spec.ts`    | 2     | Ctrl/⌘K opens and navigates; finds a task by title and opens it                       |
| `keyboard.spec.ts`   | 4     | G T, N, ?, and no shortcuts while typing in a field                                   |
| `focus-mode.spec.ts` | 1     | Focus from a task's menu, stop early, the note becomes the `pomodoro` entry           |
| `offline.spec.ts`    | 1     | Complete offline, then it syncs when the connection is back                           |
| `a11y.spec.ts`       | 21    | axe-core on signed-out and signed-in pages, and the skip link                         |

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
  [Production deployment](./deployment.md#production-deployment)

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

Demo user: `demo@pm.local`.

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
