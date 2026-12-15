#!/usr/bin/env bash
#
# Smoke test against a running deployment (deploy.sh runs it):
#   ./scripts/smoke-test.sh
#   BASE_URL=http://localhost:8080 ./scripts/smoke-test.sh
# Checks what a broken deploy breaks without signing in: the API, Postgres
# and Redis answer through Caddy, the web app serves pages, the browser's
# /api route works, sign-in can start, and the test-only sign-in is OFF.
# Signed-in flows are a manual click-through after each deploy.
#
# The address: BASE_URL if set; else https://$PUBLIC_HOSTNAME (from the
# environment or secrets.env), the whole public path: Cloudflare → tunnel →
# cloudflared → Caddy → API; else http://localhost:8080 (Caddy directly).

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -z "${PUBLIC_HOSTNAME:-}" && -r "$REPO_DIR/secrets.env" ]]; then
  PUBLIC_HOSTNAME=$(sed -n 's/^[[:space:]]*PUBLIC_HOSTNAME[[:space:]]*=//p' "$REPO_DIR/secrets.env" \
    | tail -n 1 | tr -d "\"' \r")
fi
if [[ -n "${PUBLIC_HOSTNAME:-}" ]]; then
  BASE_URL="${BASE_URL:-https://$PUBLIC_HOSTNAME}"
else
  BASE_URL="${BASE_URL:-http://localhost:8080}"
fi
FAILED=0
echo "Smoke test: $BASE_URL"

pass() { printf '\033[0;32m✓\033[0m %s\n' "$1"; }
fail() { printf '\033[0;31m✗\033[0m %s\n' "$1" >&2; FAILED=1; }
status() { curl -s -o /dev/null -w '%{http_code}' "$@" || true; }

# 0. Through Cloudflare: the tunnel serves the public address. Nothing else
#    can pass if this fails, so stop here with what to look at.
if [[ "$BASE_URL" == https://* ]]; then
  CODE=$(status "$BASE_URL/health")
  if [[ "$CODE" == "200" ]]; then
    pass "public health check (via Cloudflare)"
  else
    fail "public health check returned $CODE"
    HOST="${BASE_URL#https://}"
    HOST="${HOST%%/*}"
    echo "Possible causes:" >&2
    echo "  - the tunnel is down: docker compose --env-file secrets.env -f docker-compose.prod.yml logs cloudflared" >&2
    echo "  - DNS: $HOST → $(dig +short "$HOST" 2>/dev/null | head -n 1 || true) (dig not available or no answer if blank)" >&2
    echo "  - a Cloudflare Access policy in front of the app" >&2
    echo "  - 502: the tunnel's hostname should point at http://caddy:80 (cloudflare/README.md)" >&2
    exit 1
  fi
fi

# 1. Health, through Caddy to the API.
HEALTH=$(curl -sf "$BASE_URL/health" || true)
if grep -q '"status"' <<<"$HEALTH"; then pass "GET /health: $HEALTH"; else fail "GET /health: '$HEALTH'"; fi

# 1b. Deep health, under /api like the browser's calls: Postgres and Redis.
DEEP=$(curl -s "$BASE_URL/api/health/deep" || true)
if grep -q '"status":"ok"' <<<"$DEEP"; then pass "GET /api/health/deep: ok"; else fail "GET /api/health/deep: '${DEEP:0:300}'"; fi

# 2. The database: a signed-out read is a 401 from the API (it got as far as
#    the auth guard), not a 502 from Caddy.
CODE=$(status "$BASE_URL/api/projects")
if [[ "$CODE" == "401" ]]; then pass "GET /api/projects: 401 (API behind /api)"; else fail "GET /api/projects: $CODE (expected 401)"; fi

# 3. BetterAuth's session endpoint answers (it reads the database).
CODE=$(status "$BASE_URL/api/auth/get-session")
if [[ "$CODE" == "200" ]]; then pass "GET /api/auth/get-session: 200"; else fail "GET /api/auth/get-session: $CODE"; fi

# 4. The web app: the sign-in page renders.
CODE=$(status "$BASE_URL/login")
if [[ "$CODE" == "200" ]]; then pass "GET /login: 200"; else fail "GET /login: $CODE"; fi

# 5. Google sign-in starts: BetterAuth answers with Google's URL.
BODY=$(curl -s -X POST "$BASE_URL/api/auth/sign-in/social" \
  -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
  -d "{\"provider\":\"google\",\"callbackURL\":\"$BASE_URL/\"}" || true)
if grep -q 'accounts.google.com' <<<"$BODY"; then pass "Google sign-in starts"; else fail "Google sign-in: ${BODY:0:200}"; fi

# 6. SECURITY: the test-only sign-in must not exist in production.
CODE=$(status -X POST "$BASE_URL/api/test/auth/session" -H 'Content-Type: application/json' -d '{"email":"x@smoke.test"}')
if [[ "$CODE" == "404" ]]; then pass "test sign-in disabled (404)"; else fail "SECURITY: POST /api/test/auth/session returned $CODE (must be 404)"; fi

echo
if [[ "$FAILED" == "0" ]]; then echo "✓ Smoke test passed"; else echo "✗ Smoke test failed"; exit 1; fi
