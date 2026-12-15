# syntax=docker/dockerfile:1.7
#
# Production images for the monorepo, built on the server itself (no registry):
#   docker build --target api-runtime -t pm-api .
#   docker build --target web-runtime -t pm-web .
# docker-compose.prod.yml builds both. Works on linux/amd64 and linux/arm64
# (the Oracle Ampere VM): every base image here is multi-arch.

ARG NODE_VERSION=22.20.0

# ── Base for building: Node + pnpm (the version in package.json) ───────────
FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    HUSKY=0 \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

# ── Deps: every workspace's dependencies, dev included (for building) ──────
# Only the manifests first, so source changes don't redo the install.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/api-client/package.json packages/api-client/
COPY packages/db/package.json packages/db/
COPY packages/env/package.json packages/env/
COPY packages/eslint-config/package.json packages/eslint-config/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ── Builder: the API bundle, the Next standalone server, API prod deps ─────
FROM deps AS builder
# The Firebase web config is public and baked into the client bundle at build
# time. NEXT_PUBLIC_API_URL stays empty: the browser calls /api on its own
# origin and Caddy routes it.
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
COPY . .
RUN pnpm --filter @pm/api build
RUN NODE_ENV=production \
    NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY \
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN \
    NEXT_PUBLIC_FIREBASE_PROJECT_ID=$NEXT_PUBLIC_FIREBASE_PROJECT_ID \
    NEXT_PUBLIC_FIREBASE_APP_ID=$NEXT_PUBLIC_FIREBASE_APP_ID \
    pnpm --filter @pm/web build
# The API bundle keeps its declared dependencies external (the @pm/*
# packages and what they use are bundled in): install exactly those,
# production only, as plain files.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm --filter @pm/api deploy --prod /out/api
# pnpm links optional peers that exist elsewhere in the workspace: Next.js
# (and its compilers), Playwright and TypeScript come in through better-auth's
# peers, and the API never loads them. The musl builds of native modules are
# dead weight on this glibc image. Removing them cuts the image by more than
# half; the smoke test and the API's boot prove nothing needed them.
RUN cd /out/api/node_modules/.pnpm \
    && rm -rf next@* @next+swc-* @playwright+test@* playwright@* playwright-core@* \
              typescript@* *linuxmusl* *-musl@*

# ── Runtime base: Node and an init, nothing else ───────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends dumb-init \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 1001 --home-dir /app appuser
ENV NODE_ENV=production
WORKDIR /app
# dumb-init as PID 1 passes SIGTERM on, so `docker stop` shuts Node down
# cleanly (connections closed) instead of a SIGKILL after 10s.
ENTRYPOINT ["dumb-init", "--"]

# ── API: dist/main.js (the API) and dist/migrate.js (the migrate step) ─────
FROM runtime AS api-runtime
COPY --from=builder --chown=appuser:appuser /out/api/node_modules ./node_modules
COPY --from=builder --chown=appuser:appuser /out/api/package.json ./package.json
COPY --from=builder --chown=appuser:appuser /repo/apps/api/dist ./dist
# The committed SQL migrations, read by dist/migrate.js from ./drizzle.
COPY --from=builder --chown=appuser:appuser /repo/packages/db/drizzle ./drizzle
USER appuser
ENV PORT=3001
EXPOSE 3001
# The deployed commit, shown by /health/deep and Settings → System status.
# Last, so a new commit only changes this layer.
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
CMD ["node", "dist/main.js"]

# ── Web: Next's standalone server ──────────────────────────────────────────
FROM runtime AS web-runtime
ENV PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
# server.js plus only the files it imports, traced from the repo root, so the
# workspace packages are in it. Static assets and public/ are copied beside it.
COPY --from=builder --chown=appuser:appuser /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=appuser:appuser /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=appuser:appuser /repo/apps/web/public ./apps/web/public
USER appuser
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
