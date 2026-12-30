#!/usr/bin/env bash
# Starts the two built images in production mode, with their own Neo4j and Redis, and signs in
# through the UI's nginx. A build cannot show a missing page or an API that exits at start-up.
# It does not run the page's JavaScript: that would need a browser.
#
# Usage: ./scripts/smoke-docker.sh <api image> <ui image>
# Needs Docker and curl. Uses a free port and its own container names,
# so it can run beside a running copy of the app. Everything it starts is removed at the end.
set -euo pipefail

cd "$(dirname "$0")/.."
api_image=${1:?api image}
ui_image=${2:?ui image}
run="diagram-builder-smoke-$$"

SMOKE_EMAIL=smoke@example.com
SMOKE_PASSWORD="smoke-$(openssl rand -hex 12)"
neo4j_password="smoke-$(openssl rand -hex 12)"

cleanup() {
  code=$?
  if [ "$code" -ne 0 ]; then
    for name in api ui neo4j; do
      echo "--- $name log"
      docker logs --tail 40 "$run-$name" 2>&1 || true
    done
  fi
  docker rm -fv "$run-ui" "$run-api" "$run-redis" "$run-neo4j" >/dev/null 2>&1 || true
  docker network rm "$run" >/dev/null 2>&1 || true
  exit "$code"
}
trap cleanup EXIT

# wait_for <seconds> <what> <command...>
wait_for() {
  local limit=$1 what=$2
  shift 2
  for _ in $(seq "$limit"); do
    if "$@" >/dev/null 2>&1; then
      echo "ok   $what"
      return 0
    fi
    sleep 1
  done
  echo "FAIL $what: not ready after ${limit}s"
  return 1
}

docker network create "$run" >/dev/null
docker run -d --name "$run-neo4j" --network "$run" --network-alias neo4j \
  -e "NEO4J_AUTH=neo4j/$neo4j_password" neo4j:2026.11.0 >/dev/null
docker run -d --name "$run-redis" --network "$run" --network-alias redis redis:7.4-alpine >/dev/null
wait_for 90 "Neo4j answers" \
  docker exec "$run-neo4j" cypher-shell -u neo4j -p "$neo4j_password" 'RETURN 1'

# No NODE_ENV: the image must default to production
docker run -d --name "$run-api" --network "$run" --network-alias api \
  -e NEO4J_URI=bolt://neo4j:7687 -e NEO4J_USERNAME=neo4j -e "NEO4J_PASSWORD=$neo4j_password" \
  -e REDIS_HOST=redis -e TRUST_PROXY=1 -e OTEL_ENABLED=false \
  -e "JWT_SECRET=$(openssl rand -hex 32)" \
  -e "TEST_USER_EMAIL=$SMOKE_EMAIL" -e "TEST_USER_PASSWORD=$SMOKE_PASSWORD" \
  "$api_image" >/dev/null
docker run -d --name "$run-ui" --network "$run" -p 127.0.0.1::80 "$ui_image" >/dev/null

wait_for 60 "API is healthy" docker exec "$run-api" wget -qO- http://127.0.0.1:8741/health
SMOKE_URL="http://$(docker port "$run-ui" 80/tcp | head -1)"
wait_for 30 "UI is served" curl -fsS "$SMOKE_URL/"

# The page names its script, and the script is there (not the page again, nginx's answer to most
# unknown addresses)
script=$(curl -fsS "$SMOKE_URL/" | grep -oE '/assets/[^"]+\.js' | head -1 || true)
[ -n "$script" ] || { echo "FAIL the page names no script"; exit 1; }
type=$(curl -fsS -o /dev/null -w '%{content_type}' "$SMOKE_URL$script")
[[ "$type" == *javascript* ]] || { echo "FAIL $script is served as '$type'"; exit 1; }
echo "ok   the page and its script are served"

# Nobody gets in without a token; signing in gives one that works
workspaces() {
  curl -sS -o /dev/null -w '%{http_code}' "$@" "$SMOKE_URL/api/workspaces"
}
code=$(workspaces)
[ "$code" = 401 ] || { echo "FAIL signed out: expected 401, got $code"; exit 1; }
token=$(curl -fsS -H 'Content-Type: application/json' \
  -d "{\"email\":\"$SMOKE_EMAIL\",\"password\":\"$SMOKE_PASSWORD\"}" \
  "$SMOKE_URL/api/auth/login" | sed -nE 's/.*"token":"([^"]+)".*/\1/p')
[ -n "$token" ] || { echo "FAIL signing in gave no token"; exit 1; }
code=$(workspaces -H "Authorization: Bearer $token")
[ "$code" = 200 ] || { echo "FAIL signed in: expected 200, got $code"; exit 1; }
echo "ok   signing in works, and the API answers with data from Neo4j"
