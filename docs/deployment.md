# Deployment

Running raoly in production on an Oracle Cloud Always Free VM: images, compose stack, deploys, backups, Cloudflare Tunnel and observability. Back to the [README](../README.md).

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

4. **A domain on Cloudflare and a tunnel**, with its token: [cloudflare/README.md](../cloudflare/README.md).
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
[cloudflare/README.md](../cloudflare/README.md).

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
  ([cloudflare/README.md](../cloudflare/README.md#cloudflare-access-optional-not-set-up)).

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
  "version": "v1.0.0",
  "uptimeSeconds": 123456
}
```

`ok`: both answer. `degraded`: one doesn't. `down`: neither. `version` is what was deployed:
`deploy.sh` builds the API image with `APP_VERSION` from `git describe --tags --always`, so a
tagged release reads `v1.0.0`, later commits `v1.0.0-3-gabc1234`, and `dev` from source.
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
  [cloudflare/README.md](../cloudflare/README.md#troubleshooting).
- **Caddy answers 502**: `api` or `web` isn't up. `… ps`, then `… logs api` / `… logs web`.
- **`migrate` failed**: `… logs migrate`. Usually a schema change committed without its
  migration (`db:push` in dev): run `pnpm db:generate` on a dev machine, commit the SQL,
  redeploy.
- **Sign-in fails with `redirect_uri_mismatch`**: the Google OAuth client is missing one of
  the URLs in Prerequisites.
- **Smoke test: test sign-in returned 200**: `ENABLE_TEST_AUTH` is set somewhere. Remove it
  and redeploy; `deploy.sh` also refuses to run while `secrets.env` sets it.
