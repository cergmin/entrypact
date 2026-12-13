#!/usr/bin/env bash
set -euo pipefail

export ENTRYPACT_DEV_PASSWORD
ENTRYPACT_DEV_PASSWORD=$(openssl rand -hex 24)
export DATABASE_URL="postgres://entrypact:$ENTRYPACT_DEV_PASSWORD@db:5432/entrypact"
export BETTER_AUTH_SECRET DOCS_OIDC_SECRET
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
DOCS_OIDC_SECRET=$(openssl rand -hex 32)
export HTTP_PORT=0
project="entrypact-smoke-$(openssl rand -hex 6)"
compose() {
  docker compose -p "$project" -f example/docker-compose.yml -f tooling/compose.smoke.yaml "$@"
}
cleanup() {
  if (( $1 != 0 )); then
    compose logs --no-color --tail 30 entrypact 2>&1 | sed "s/$ENTRYPACT_DEV_PASSWORD/[redacted]/g" || true
  fi
  compose down --volumes
}
trap 'cleanup "$?"' EXIT
compose up --detach --wait --wait-timeout 90

url="http://$(compose port entrypact 3000)"
# Docker can accept the connection and return an empty reply while Node starts.
status=$(curl --silent --show-error --fail --retry 10 --retry-all-errors --retry-delay 1 \
  --max-time 5 --output /dev/null --write-out '%{http_code}' "$url/api/ready")
echo "GET /api/ready returned $status"
test "$status" = 204
curl -fsS "$url/" | grep -i '<!doctype html>' > /dev/null
for sky in summer summer-west moonrise moonrise-moon moonrise-east; do
  test "$(curl -fsS -o /dev/null -w '%{content_type}' "$url/sky/$sky.webp")" = image/webp
done
curl -fsS "$url/api" | jq -e '.service == "EntryPact"'
for path in /backend/server.mjs /settings.json /api/missing; do
  status=$(curl -sS -o /dev/null -w '%{http_code}' "$url$path")
  echo "GET $path returned $status"
  test "$status" = 404
done

docker inspect "$(compose ps -q entrypact)" | jq -e '.[0] |
  .Config.User == "65532:65532" and .HostConfig.ReadonlyRootfs and
  (.HostConfig.CapDrop | index("ALL") != null) and
  (.HostConfig.SecurityOpt | any(. == "no-new-privileges" or . == "no-new-privileges:true")) and
  (.Mounts | any(.Destination == "/etc/entrypact" and .RW == false))'
