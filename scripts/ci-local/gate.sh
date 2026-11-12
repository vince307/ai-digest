#!/usr/bin/env bash
# Job `gate` of .github/workflows/ci.yml, step for step; run by scripts/ci-local.sh inside the runner container, in /work
# (the commit's tree). Change both together.
set -euo pipefail
cd /work

step() {
  echo "::: $*"
}

step corepack enable
corepack enable
pnpm --version
step pnpm install --frozen-lockfile
pnpm install --frozen-lockfile
step pnpm lint
pnpm lint
step pnpm format:check
pnpm format:check
step audit
scripts/audit-prod.sh
step typegen
pnpm exec next typegen
step tsc
pnpm exec tsc --noEmit --pretty false
step vitest
node_modules/.bin/vitest run --passWithNoTests
step pnpm build
pnpm build
