#!/usr/bin/env bash
#
# Production deploy, on the server, from the repo checkout (/opt/pm-platform):
#   ./scripts/deploy.sh
# Pulls main, rebuilds the images, migrates, restarts, checks health and runs
# the smoke test. Brief downtime while the containers are replaced.
#
# Needs: secrets.env (600), Docker with the compose plugin, curl, git, and
# the checkout on main. SKIP_PULL=1 deploys the checkout as it is.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

COMPOSE=(docker compose --env-file secrets.env -f docker-compose.prod.yml)
BASE_URL="${BASE_URL:-http://localhost:8080}"

echo "=== PM Platform deploy ==="
echo "Repo: $REPO_DIR"
echo "Time: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo

# ── Pre-flight ──────────────────────────────────────────────────────────
if [[ ! -f secrets.env ]]; then
  echo "❌ secrets.env not found. cp secrets.env.example secrets.env, chmod 600, fill it in."
  exit 1
fi
PERMS=$(stat -c '%a' secrets.env)
if [[ "$PERMS" != "600" ]]; then
  echo "⚠️  secrets.env permissions are $PERMS; setting 600."
  chmod 600 secrets.env
fi
if grep -Eq '^[[:space:]]*ENABLE_TEST_AUTH[[:space:]]*=[[:space:]]*[^[:space:]#]' secrets.env; then
  echo "❌ secrets.env sets ENABLE_TEST_AUTH. Remove it: it must never be on in production."
  exit 1
fi
for cmd in docker curl git; do
  command -v "$cmd" >/dev/null || { echo "❌ $cmd not found"; exit 1; }
done
if ! docker compose version >/dev/null 2>&1; then
  echo "❌ The docker compose plugin is missing (docker compose, not docker-compose)."
  exit 1
fi

# ── Update the checkout ─────────────────────────────────────────────────
if [[ "${SKIP_PULL:-}" != "1" ]]; then
  BRANCH=$(git rev-parse --abbrev-ref HEAD)
  if [[ "$BRANCH" != "main" ]]; then
    echo "❌ On $BRANCH, not main. git switch main first (or SKIP_PULL=1 to deploy as is)."
    exit 1
  fi
  echo "→ Pulling main…"
  git pull --ff-only origin main
  echo
fi
echo "Deploying $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
echo

# ── Build ───────────────────────────────────────────────────────────────
echo "→ Building images (the first build on the VM takes several minutes)…"
"${COMPOSE[@]}" build
echo

# ── Migrate ─────────────────────────────────────────────────────────────
# Before touching the running API: if a migration fails, the old version
# keeps serving and nothing else changes.
echo "→ Applying migrations…"
"${COMPOSE[@]}" up -d --wait postgres
"${COMPOSE[@]}" run --rm --no-deps migrate
echo

# ── Restart ─────────────────────────────────────────────────────────────
echo "→ Starting the stack…"
"${COMPOSE[@]}" up -d --remove-orphans
echo

echo "→ Waiting for $BASE_URL/health (up to 120s)…"
for i in $(seq 1 120); do
  if curl -sf "$BASE_URL/health" >/dev/null 2>&1; then
    echo "✓ API responding through Caddy"
    break
  fi
  if [[ "$i" == "120" ]]; then
    echo "❌ No healthy response after 120s. Recent logs:"
    "${COMPOSE[@]}" ps
    "${COMPOSE[@]}" logs --tail=50 api web caddy
    exit 1
  fi
  sleep 1
done
echo

# ── Smoke test ──────────────────────────────────────────────────────────
echo "→ Smoke test…"
if ! BASE_URL="$BASE_URL" ./scripts/smoke-test.sh; then
  echo "❌ Smoke test failed. Recent API logs:"
  "${COMPOSE[@]}" logs --tail=50 api
  exit 1
fi
echo

# Old image layers pile up with every build; keep the build cache.
docker image prune -f >/dev/null

echo "✓ Deploy complete"
echo
"${COMPOSE[@]}" ps
