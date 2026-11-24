#!/usr/bin/env bash
# Job `e2e` of scripts/ci-local.sh (no ci.yml twin): the whole Playwright suite (every project of playwright.config.ts,
# in its dependency order) in the runner container, in /work (the commit's tree). `playwright.config.ts` webServer starts the SMTP
# sink, `pnpm build` and the portal on the container's own loopback (3102/3103), so nothing is published. CI=true comes
# from start_runner: workers 1, retries 2, forbidOnly, no server reuse. Measured 2026-11-24:
# 113 tests in about 2.2 min after the build.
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
step playwright version
pnpm exec playwright --version
step playwright install chromium
pnpm exec playwright install --with-deps chromium
step playwright test
pnpm exec playwright test
