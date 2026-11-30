# raoly

Personal project management platform. A Turborepo + pnpm workspaces monorepo.

| Path              | Package      | What it is                            |
| ----------------- | ------------ | ------------------------------------- |
| `apps/web`        | `@pm/web`    | Next.js 15 (App Router) + Tailwind v4 |
| `apps/api`        | `@pm/api`    | NestJS 11 API                         |
| `packages/env`    | `@pm/env`    | Zod-validated env schemas             |
| `packages/shared` | `@pm/shared` | Shared TypeScript used by both apps   |

## Requirements

- Node.js 22 (`nvm use` reads `.nvmrc`)
- pnpm 9 (pinned in `package.json` via `packageManager`; `corepack enable` picks it up)

## Local development

1. `docker compose up -d` — starts Postgres 17 (with pgvector), Redis 7, and Adminer
2. `cp apps/api/.env.example apps/api/.env`
3. `cp apps/web/.env.example apps/web/.env.local`
4. `pnpm install`
5. `pnpm dev` — web on :3000, api on :3001

- Postgres: `localhost:5432` (user/pass/db: `pm`/`pm`/`pm`)
- Redis: `localhost:6379`
- Adminer (DB GUI): http://localhost:8080
  - System: PostgreSQL, Server: `postgres`, Username: `pm`, Password: `pm`, Database: `pm`

The API health check is at `GET http://localhost:3001/health`. On boot the API checks once that Postgres and Redis are reachable and logs a warning if not, so it still starts without Docker running.

## Environment variables

Env schemas live in `@pm/env` and are validated with Zod at startup.
Dev runs use convenient localhost defaults; **production runs require every
variable to be explicitly set** — the API refuses to boot otherwise.

- `apps/api/.env` — copy from `apps/api/.env.example`
- `apps/web/.env.local` — copy from `apps/web/.env.example`

`pnpm check:env` verifies both `.env.example` files match the schemas.
It runs in CI on every PR, so adding a new env var means:

1. Add to the Zod schema in `packages/env/src/*.ts`
2. Add to the matching `.env.example`
3. Add to your local `.env` / `.env.local`

## Scripts

| Command          | Does                                   |
| ---------------- | -------------------------------------- |
| `pnpm dev`       | Start every app in watch mode          |
| `pnpm build`     | Build every app                        |
| `pnpm start`     | Run the built apps                     |
| `pnpm typecheck` | Type-check every package               |
| `pnpm lint`      | Lint every package                     |
| `pnpm format`    | Format the repo with Prettier          |
| `pnpm check:env` | Check `.env.example` files vs schemas  |
| `pnpm clean`     | Remove build output and `node_modules` |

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

Turborepo cache is restored from `.turbo` and saved on miss, so repeat runs
with no changes complete in under a minute.

**Branch protection (recommended):** enable "Require status checks to pass"
on `main` and select the `ci` job. This ensures no PR merges with a red CI.
