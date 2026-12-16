# Raoly

A personal project management app, built for one person: you. Tasks, time tracking, Google
Calendar, Tasks, Gmail and Drive, GitHub, and AI, in one place. It runs on an Oracle Cloud
Always Free VM behind a Cloudflare Tunnel.

**Cost to run: about $1.50 a year**, for the domain name. Everything else is a free tier.

Version 1.0.0. [CHANGELOG.md](./CHANGELOG.md) has the history: 63 pull requests, one per
feature.

---

## What it does

- **Tasks:** projects, subtasks, list and board views, priorities, due dates, tags,
  "blocked by" dependencies, comments and an activity timeline, bulk actions, saved views
  pinned to the rail.
- **Time tracking:** a timer (one running per user), manual entries, pomodoro and a
  full-screen focus mode, idle detection ("Still working?"), and an audit log of every change.
- **Dashboard:** widgets you reorder and hide: today's tasks, the timer, tracked time over
  12 months, commit activity, when you work, upcoming meetings, project health.
- **Google:** Calendar mirrored into the app with time-blocking for tasks, one-way sync to
  Google Tasks, meeting prep notes, a weekly digest sent from your Gmail, Drive files attached
  to projects and tasks, and semantic search over them.
- **GitHub:** a personal access token; repos linked to projects; commits and pull requests
  synced, with heatmaps and PR details (files, reviews, linked tasks).
- **Project health:** a 0–100 score from six components, snapshotted nightly, with a trend.
- **AI (optional):** chat over your Drive files with citations, plain-English task creation
  (it proposes, you confirm), a weekly reflection in the digest, and meeting briefs. Gemini by
  default, or any OpenAI-compatible server. The AI never changes your data.
- **Everyday polish:** a ⌘K command palette, keyboard shortcuts (`?` lists them), an
  installable PWA that works offline, motion that respects reduced motion, and accessibility
  checked with axe in CI.
- **Yours to take:** Settings → Export JSON downloads everything you own as a ZIP.

The interface follows the Raoly design: dark only, an icon-only rail, Outfit and Inter.

---

## Quick start (local development)

Requirements: Node.js 22 (`nvm use` reads `.nvmrc`), pnpm 9 (`corepack enable` picks up the
pinned version), Docker.

```bash
git clone https://github.com/chetancrs7/raoly
cd raoly
pnpm install

# Postgres 17 (with pgvector), Redis 7 and Adminer
docker compose up -d

# Env files: then fill in the values below
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# Tables and demo data
pnpm db:migrate
pnpm db:seed

# Web on :3000, API on :3001
pnpm dev
```

Open http://localhost:3000 and sign in with Google.

**The API won't start** until `apps/api/.env` has `BETTER_AUTH_SECRET`, the `GOOGLE_*` values
and the `FIREBASE_*` values, and the web app needs the `NEXT_PUBLIC_FIREBASE_*` values in
`apps/web/.env.local`. The two one-time setups below give you all of them.

The seed creates `demo@pm.local` with 3 projects, 15 tasks, about 30 time entries and
GitHub data. It's for trying the UI and for tests; your Google sign-in creates your own,
empty account.

| Service  | Address               | Notes                                           |
| -------- | --------------------- | ----------------------------------------------- |
| Web      | http://localhost:3000 | Next.js                                         |
| API      | http://localhost:3001 | `GET /health`; the OpenAPI UI at `/api/docs`    |
| Postgres | `localhost:5432`      | user, password and database: `pm`               |
| Redis    | `localhost:6379`      |                                                 |
| Adminer  | http://localhost:8080 | System PostgreSQL, server `postgres`, user `pm` |

### Google OAuth (one-time)

1. In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials),
   create or pick a project.
2. **OAuth consent screen:** External, Testing, with your own Google account as a test user.
   Add the scopes for Calendar (`calendar.readonly`, `calendar.events`), Tasks (`tasks`),
   Gmail (`gmail.send`) and Drive (`drive.readonly`), on top of `openid email profile`.
3. **Create credentials → OAuth client ID → Web application:**
   - Authorized JavaScript origin: `http://localhost:3000`
   - Redirect URIs: `http://localhost:3001/api/auth/callback/google` (sign-in) and
     `http://localhost:3001/google/callback` (connecting Google services)
4. Copy the client ID and secret into `apps/api/.env` as `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`, and set `BETTER_AUTH_SECRET` from `openssl rand -base64 32`.
5. Under **APIs & Services → Library**, enable the Calendar, Tasks, Gmail and Drive APIs.

Signing in asks only for your name and email. Calendar, Tasks, Gmail and Drive are a
separate consent: **Settings → Integrations → Connect Google**.

### Firebase phone OTP (one-time)

Phone verification uses Firebase Authentication to send and check the SMS. It needs the
Blaze plan, whose first 10 SMS a day are free.

1. Create a Firebase project, upgrade it to Blaze and enable **Authentication → Phone**.
2. Add a web app and copy its config into `apps/web/.env.local`
   (`NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID`).
3. Generate a service-account key and copy `project_id`, `client_email` and `private_key`
   into `apps/api/.env` (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
   `FIREBASE_PRIVATE_KEY`, in double quotes with the literal `\n`).

Verify a number at `/settings/phone`; you can then sign in with it.

### AI (optional)

1. Get a free Gemini key at https://aistudio.google.com/apikey.
2. Set `GEMINI_API_KEY` in `apps/api/.env` and restart the API.

That turns on Drive search, chat, plain-English tasks, the digest's reflection and meeting
briefs. `ENABLE_AI=false` turns the AI features off again while keeping search. Without a key
the rest of the app works unchanged: `/search` and `/chat` explain how to turn them on, and
the digest goes out without the reflection. `AI_PROVIDER=vllm` with the `VLLM_*` settings
moves the AI features to a self-hosted, OpenAI-compatible model.

The full setup for both apps is in [docs/development.md](./docs/development.md).

---

## Development

### Commands

```bash
pnpm dev                  # web + API in watch mode
pnpm build                # build everything
pnpm start                # run the built apps
pnpm typecheck            # TypeScript, every package
pnpm lint                 # ESLint, every package (pnpm lint:fix to fix)
pnpm format               # Prettier write (pnpm format:check to check)
pnpm check:env            # .env.example files vs the Zod env schemas

pnpm db:generate          # SQL migration from schema changes
pnpm db:migrate           # apply the committed migrations
pnpm db:push              # push the schema straight to the local DB (dev only)
pnpm db:seed              # demo data (idempotent)
pnpm db:reset             # drop, migrate, seed (refuses in production)
pnpm db:studio            # Drizzle Studio

pnpm openapi:generate     # build the API and write openapi.json
pnpm codegen              # openapi:generate, then regenerate @pm/api-client

pnpm test:e2e             # Playwright, headless (both servers running, ENABLE_TEST_AUTH=true)
pnpm test:e2e:ui          # Playwright's UI mode
pnpm --filter @pm/web test:e2e:a11y        # the axe checks only
pnpm --filter @pm/web check:bundle-size    # bundle budget, after a web build
pnpm --filter @pm/web analyze              # bundle treemaps

pnpm clean                # remove build output and node_modules
```

Commits follow Conventional Commits (commitlint), and the pre-commit hook runs ESLint and
Prettier on staged files.

### Repo structure

```text
raoly/
├── apps/
│   ├── api/                 NestJS 11 API: REST, BullMQ jobs, Drizzle
│   └── web/                 Next.js 15 app (App Router), with e2e/ Playwright tests
├── packages/
│   ├── api-client/          Generated typed client (orval + TanStack Query)
│   ├── db/                  Drizzle schema, migrations and seed
│   ├── env/                 Zod-validated env for both apps
│   ├── eslint-config/       Shared ESLint presets
│   └── shared/              Zod contracts and inferred types: the API's single definition
├── scripts/                 deploy.sh, smoke-test.sh, backup.sh, check-env-examples.ts
├── docker/                  Postgres init (extensions)
├── deploy/                  systemd unit
├── cloudflare/              Cloudflare Tunnel setup
├── docs/                    Features, development and deployment in detail
├── Dockerfile               Multi-stage build: api-runtime and web-runtime
├── docker-compose.yml       Dev services
├── docker-compose.prod.yml  Production stack
├── Caddyfile                Internal reverse proxy
├── openapi.json             The API spec, generated and committed
├── secrets.env.example      Production settings template
├── CHANGELOG.md             The release history
└── PERFORMANCE.md           Bundle sizes, LCP and budgets
```

### How the pieces fit

- **One contract.** Every request and response is a Zod schema in `@pm/shared`. The API
  validates with it and generates `openapi.json` from it; orval turns that into
  `@pm/api-client`, which the web app uses for every call. CI fails if `openapi.json` drifts
  from the controllers.
- **Auth.** BetterAuth runs inside the API under `/api/auth/*` with Google sign-in and
  Firebase phone OTP. A global guard makes every other route private unless marked
  `@Public()`, and every query is scoped to the signed-in user.
- **Background jobs.** BullMQ on Redis runs six queues: Google Tasks sync, Google Calendar
  sync, GitHub sync, the Drive search index, nightly project health snapshots, and the weekly
  digest. **Settings → System status** shows each one's last run.
- **Env.** `@pm/env` validates both apps' env at startup: localhost defaults in dev, every
  variable required in production.

### Tech stack

- **Web:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4,
  shadcn/ui on Radix, TanStack Query v5, Motion, dnd-kit, cmdk, Sonner, react-hook-form,
  date-fns, idb.
- **API:** NestJS 11, Drizzle ORM, PostgreSQL 17 with pgvector, Redis 7, BullMQ,
  BetterAuth, Firebase Admin, the Google APIs, Octokit, the AI SDK (Gemini and
  OpenAI-compatible), nodemailer, archiver, pino.
- **Infrastructure:** Docker Compose, Caddy, Cloudflare Tunnel, an Oracle Cloud Always Free
  ARM VM, systemd.
- **Tests:** Playwright end to end, with axe-core; there's no unit test suite.
- **CI (GitHub Actions):** env check, lint, typecheck, build, bundle budget, OpenAPI drift,
  a seed smoke test, and the E2E suite against real Postgres and Redis.

### Docs

| File                                             | What's in it                                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| [docs/features.md](./docs/features.md)           | How every feature works: the API, each screen, Google, GitHub, AI, offline, shortcuts, export |
| [docs/development.md](./docs/development.md)     | Local setup in full, auth, the API contract, database, E2E tests, env, CI                     |
| [docs/deployment.md](./docs/deployment.md)       | Production on the VM: images, deploys, backups, the tunnel, observability, troubleshooting    |
| [cloudflare/README.md](./cloudflare/README.md)   | The one-time Cloudflare Tunnel setup                                                          |
| [PERFORMANCE.md](./PERFORMANCE.md)               | Bundle sizes, LCP, what's lazy-loaded and the CI budgets                                      |
| [CHANGELOG.md](./CHANGELOG.md)                   | Every pull request, by phase, and what was left out                                           |
| [apps/api/.env.example](./apps/api/.env.example) | Every API setting                                                                             |
| [apps/web/.env.example](./apps/web/.env.example) | Every web setting                                                                             |
| [secrets.env.example](./secrets.env.example)     | Every production setting                                                                      |

---

## Production deployment

The app runs as one Docker Compose stack on a single Oracle Cloud Always Free ARM VM. The
public reaches it through a Cloudflare Tunnel that the VM opens outwards, so no port is open
to the internet except SSH.

```text
Browser ──https──▶ Cloudflare edge (certificate, DDoS protection)
                        ▲
                        │ tunnel, opened outwards by the VM
Oracle VM               │
└─ cloudflared ─────────┘
   └─▶ caddy:80
       ├─ /api/*                                 ─▶ api:3001  (prefix stripped)
       ├─ /api/auth/*, /google/callback, /health ─▶ api:3001  (as is)
       └─ everything else                        ─▶ web:3000
       api ─▶ postgres, redis  (private network)
       migrate: one-shot, before the API starts
```

The browser reaches the API on the page's own origin, under `/api`, so a production build
leaves `NEXT_PUBLIC_API_URL` empty.

### Setup (once)

1. **A VM:** Oracle Cloud Always Free, Ubuntu 24.04, Ampere A1 (2 OCPU / 12 GB is plenty),
   with your SSH key. "Out of host capacity" is common: retry, or try another availability
   domain.
2. **Docker** with the compose plugin on the VM (the commands are in
   [docs/deployment.md](./docs/deployment.md#prerequisites)).
3. **A domain on Cloudflare and a tunnel** whose public hostname points at `http://caddy:80`:
   [cloudflare/README.md](./cloudflare/README.md).
4. **Google OAuth:** add `https://app.your-domain.com` as an authorized origin, and both
   redirect URIs on that origin: `/api/auth/callback/google` and `/google/callback`.
5. **Clone and configure:**

   ```bash
   sudo mkdir -p /opt/pm-platform && sudo chown ubuntu:ubuntu /opt/pm-platform
   git clone https://github.com/chetancrs7/raoly /opt/pm-platform
   cd /opt/pm-platform
   cp secrets.env.example secrets.env
   chmod 600 secrets.env
   nano secrets.env   # every value, including CLOUDFLARE_TUNNEL_TOKEN and PUBLIC_HOSTNAME
   ```

6. **Deploy:** `./scripts/deploy.sh`
7. **Start on boot:**

   ```bash
   sudo cp deploy/pm-platform.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now pm-platform
   ```

### Deploying an update

```bash
cd /opt/pm-platform && ./scripts/deploy.sh
```

It checks `secrets.env`, fast-forwards `main`, builds both images, runs migrations before
touching the running API (a failed migration leaves the old version serving), restarts the
stack, and smoke-tests it through Cloudflare. Expect 30–60 seconds of downtime.

The API image is stamped with `git describe --tags`, so `/api/health/deep` reports `v1.0.0`
for the release and `v1.0.0-3-gabc1234` three commits later. After a deploy, sign in and
click through once: the smoke test can't sign in with Google.

### Backups

`./scripts/backup.sh` writes a gzipped `pg_dump` to `/var/backups/pm-platform/` and keeps 14
days. Run it daily from cron:

```text
0 3 * * * /opt/pm-platform/scripts/backup.sh >> /var/backups/pm-platform/backup.log 2>&1
```

Backups stay on the VM: copy the latest one elsewhere (your Google Drive, say) now and then.
Restoring is in [docs/deployment.md](./docs/deployment.md#backups).

### Observability

- **Logs:** pino, one JSON line per request in production, with cookies, tokens and
  passwords redacted. Container logs rotate at 10 MB × 5. On the VM:
  `docker compose --env-file secrets.env -f docker-compose.prod.yml logs -f api`.
- **Health:** `GET /api/health/deep` (public) checks Postgres and Redis and answers `ok`,
  `degraded` or `down`, with the version. `/health` stays a quick liveness check.
- **Status page:** **Settings → System status** shows the services, each background job's
  last success and failure, your integrations and the AI configuration.
- **Uptime alerts:** a free [healthchecks.io](https://healthchecks.io) check. A cron job on
  the VM pings it every 5 minutes while `/api/health/deep` says `ok` through the public URL;
  when the pings stop, you get an email.
- **Error tracking:** Sentry is documented as an option, not set up.

The cron line and log recipes are in
[docs/deployment.md](./docs/deployment.md#observability).

---

## Your data

**Settings → Data & backups → Export JSON** downloads `pm-export-YYYY-MM-DD.zip`:

- one JSON file per table you own: projects, tasks, time entries, comments, dependencies,
  saved views, the audit log, AI chats, synced Google and GitHub data and more;
- `manifest.json`, with the export's schema version;
- a `README.md` describing the files and how they reference each other.

Access tokens and secrets are never included. A date range is optional, and so are the audit
log and the search embeddings.

---

## Design decisions

- **Google and phone sign-in, no passwords.** Nothing to hash or leak; Google handles MFA,
  and phone OTP is a second way in.
- **A GitHub personal access token, not OAuth.** One read-only token per user, and no OAuth
  app to register per environment.
- **One-way Google Tasks sync.** Raoly is the source of truth. Two-way sync needs conflict
  and deletion handling: a different feature.
- **The calendar is a mirror.** Reads come from Postgres, refreshed every 15 minutes, so
  views are fast; editing events stays in Google, apart from time blocks.
- **Gemini by default, any OpenAI-compatible server as an option.** The free tier costs
  nothing and needs nothing running; `AI_PROVIDER=vllm` is there for a GPU of your own.
- **No agent framework.** The AI features are linear (retrieve, then generate), so they use
  the AI SDK directly.
- **Docker Compose, not Kubernetes.** One VM and one user; a single point of failure is
  accepted.
- **Cloudflare Tunnel.** No open ports, HTTPS without certificates to manage, and free.

What was deliberately left out is listed in [CHANGELOG.md](./CHANGELOG.md#what-was-not-built).

---

## Cost

| Service                 | Plan                   | Used for                               |
| ----------------------- | ---------------------- | -------------------------------------- |
| Oracle Cloud ARM VM     | Always Free            | The server                             |
| Cloudflare              | Free                   | DNS, HTTPS, tunnel                     |
| Google Cloud APIs       | Free quotas            | Sign-in, Calendar, Tasks, Gmail, Drive |
| Gemini API              | Free tier              | Embeddings and AI features             |
| Firebase Authentication | Blaze, 10 SMS/day free | Phone OTP                              |
| GitHub API              | Free, 5,000 req/hour   | Commit and PR sync                     |
| healthchecks.io         | Free                   | Uptime alerts                          |
| Domain                  | ~$1–2/year             | The public hostname                    |

**Total: about $1.50 a year.**

---

## License

A personal project with no license. Clone it and change it for your own use.
