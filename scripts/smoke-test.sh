#!/usr/bin/env bash
#
# Smoke test against a running deployment (deploy.sh runs it):
#   BASE_URL=http://localhost:8080 ./scripts/smoke-test.sh
# Checks what a broken deploy breaks without signing in: the API and its
# database answer through Caddy, the web app serves pages, the browser's
# /api route works, sign-in can start, and the test-only sign-in is OFF.
# Signed-in flows are a manual click-through after each deploy.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
FAILED=0

pass() { printf '\033[0;32m✓\033[0m %s\n' "$1"; }
fail() { printf '\033[0;31m✗\033[0m %s\n' "$1" >&2; FAILED=1; }
status() { curl -s -o /dev/null -w '%{http_code}' "$@" || true; }

# 1. Health, through Caddy to the API.
HEALTH=$(curl -sf "$BASE_URL/health" || true)
if echo "$HEALTH" | grep -q '"status"'; then pass "GET /health: $HEALTH"; else fail "GET /health: '$HEALTH'"; fi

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
if echo "$BODY" | grep -q 'accounts.google.com'; then pass "Google sign-in starts"; else fail "Google sign-in: ${BODY:0:200}"; fi

# 6. SECURITY: the test-only sign-in must not exist in production.
CODE=$(status -X POST "$BASE_URL/api/test/auth/session" -H 'Content-Type: application/json' -d '{"email":"x@smoke.test"}')
if [[ "$CODE" == "404" ]]; then pass "test sign-in disabled (404)"; else fail "SECURITY: POST /api/test/auth/session returned $CODE (must be 404)"; fi

echo
if [[ "$FAILED" == "0" ]]; then echo "✓ Smoke test passed"; else echo "✗ Smoke test failed"; exit 1; fi
