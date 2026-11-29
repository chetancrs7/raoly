# raoly

Personal project management platform. A Turborepo + pnpm workspaces monorepo.

| Path              | Package      | What it is                               |
| ----------------- | ------------ | ---------------------------------------- |
| `apps/web`        | `@pm/web`    | Next.js 15 (App Router) + Tailwind v4    |
| `apps/api`        | `@pm/api`    | NestJS 11 API                            |
| `packages/shared` | `@pm/shared` | Shared TypeScript used by both apps      |

## Requirements

- Node.js 22 (`nvm use` reads `.nvmrc`)
- pnpm 9 (pinned in `package.json` via `packageManager`; `corepack enable` picks it up)

## Run

```sh
pnpm install
pnpm dev        # web on http://localhost:3000, api on http://localhost:3001
```

The API health check is at `GET http://localhost:3001/health`.

## Scripts

| Command          | Does                                    |
| ---------------- | --------------------------------------- |
| `pnpm dev`       | Start every app in watch mode           |
| `pnpm build`     | Build every app                         |
| `pnpm start`     | Run the built apps                      |
| `pnpm typecheck` | Type-check every package                |
| `pnpm clean`     | Remove build output and `node_modules`  |
