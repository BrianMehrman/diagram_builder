#!/usr/bin/env bash
# Runs the tests that need a real Neo4j, against a new, empty one that is removed afterwards.
# They change data and recover stuck imports, so never point them at the database you work with.
#
# Usage: npm run test:neo4j    (needs Docker)
set -euo pipefail

cd "$(dirname "$0")/.."
name="diagram-builder-test-neo4j-$$"
trap 'docker rm -fv "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -p 127.0.0.1::7687 -e NEO4J_AUTH=neo4j/password123 \
  neo4j:2026.11.0 >/dev/null
for _ in $(seq 90); do
  docker exec "$name" cypher-shell -u neo4j -p password123 'RETURN 1' >/dev/null 2>&1 && break
  sleep 1
done

NEO4J_URI="bolt://$(docker port "$name" 7687/tcp | head -1)"
export NEO4J_URI NEO4J_INTEGRATION=1 NEO4J_USERNAME=neo4j NEO4J_PASSWORD=password123
# The same files as the "Neo4j Integration Tests" job in .github/workflows/ci.yml
files=$(cd packages/api && grep -rl --include='*.test.ts' NEO4J_INTEGRATION src)
# shellcheck disable=SC2086 # one argument for each file
npm test -w @diagram-builder/api -- --run $files
