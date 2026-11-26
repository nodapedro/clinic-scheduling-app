#!/usr/bin/env bash
set -euo pipefail
# Run from the backend directory, after copying the TypeScript files.
if [[ ! -f package.json || ! -f src/scripts/run-tests.ts ]]; then
  echo 'Run this script from the backend directory after installing the new files.' >&2
  exit 1
fi
for suite in validation:check security:check auth:foundation:check auth:service:check auth:integration:check admin:check services:check business-hours:check blocked-periods:check availability:check; do
  npm pkg set "scripts.${suite}=tsx src/scripts/run-tests.ts ${suite}"
done
npm pkg set 'scripts.test=tsx src/scripts/run-tests.ts all' \
  'scripts.test:db:migrate=tsx src/scripts/run-tests.ts migrate' \
  'scripts.test:db:status=tsx src/scripts/run-tests.ts status'
