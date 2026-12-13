#!/usr/bin/env bash
set -euo pipefail

suite=$1
shift
integration() {
  node --import tsx --test packages/backend/test/*.test.mjs
}
if [[ $suite == integration && -n ${TEST_DATABASE_URL:-} ]]; then
  integration
  exit
fi
if [[ $suite != integration ]]; then
  if [[ ${1:-} == --built ]]; then
    shift
  else
    pnpm build:frontend
    pnpm build:backend
  fi
  mkdir -p test-results tests/screenshots
fi

export ENTRYPACT_DEV_PASSWORD BETTER_AUTH_SECRET DOCS_OIDC_SECRET ENTRYPACT_BOOTSTRAP_CODE TEST_UID TEST_GID
ENTRYPACT_DEV_PASSWORD=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
DOCS_OIDC_SECRET=$(openssl rand -hex 32)
ENTRYPACT_BOOTSTRAP_CODE=$(openssl rand -hex 32)
TEST_UID=$(id -u)
TEST_GID=$(id -g)
project="entrypact-test-$(openssl rand -hex 6)"
compose() {
  docker compose -p "$project" -f tooling/compose.test.yaml "$@"
}
trap 'compose down --volumes' EXIT
compose up --detach --wait --wait-timeout 90 db
if [[ $suite == integration ]]; then
  export TEST_DATABASE_URL
  TEST_DATABASE_URL="postgres://entrypact:$ENTRYPACT_DEV_PASSWORD@$(compose port db 5432)/entrypact"
  integration
else
  if [[ $suite == screenshots ]]; then
    if [[ ${1:-} == --update-snapshots ]]; then
      export SNAPSHOT_ACCESS=rw
    fi
    set -- screenshots.spec.mjs "$@"
  fi
  compose exec -T db createdb -U entrypact security_tests
  compose run --rm --no-deps browser "$@"
fi
