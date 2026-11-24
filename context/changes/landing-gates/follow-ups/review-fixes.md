# Follow-ups — `landing-gates` (written by phase 6)

## F1. The full Playwright suite is not a ci-local job
The `e2e` job runs `--project anon` only (36 tests, about 2.5 min). The whole suite in the same container (measured in research) took 157 s but was red: `tests/e2e/stream-reports.spec.ts` „a chat stream that ends without an end frame reports stream cut” timed out in `page.waitForRequest` on all three tries, and 32 dependent tests (`share`, `settings`, `usage`, `manual`) did not run. Cause in the Linux container is unknown (host green).
Trigger: `stream-reports.spec.ts` green in the ci-local e2e container
Carries (the same fix closes them): `2026-11-14-manual-run-with-log` #4 (manual-run specs not in ci-local) and the `2026-11-16-team-summary-share` entry „E2E becoming a `scripts/ci-local.sh` job” (the share project chain only runs in the full suite).

## F2. Caddy-side check of `/`
`portal_landing=` (P5) reads `GET /` on the container's loopback, so a Caddy or host-side fault on the public `/` is not seen.
Trigger: a change that lets the repo name the portal's public bind or domain

## F3. Dead `Cache-Control` header on the landing rewrite
`src/proxy.ts` sets `Cache-Control: private, no-store` on the landing rewrite, but the served header is Next's own `private, no-cache, no-store, max-age=0, must-revalidate` (P2/P5 measured it), so the proxy's value never reaches the client and the comments (AGENTS.md, `landing/`, smoke comments) that credit the proxy are stale. Not changed here (product behaviour); decide between dropping the header or forcing it.
Trigger: the next change to `src/proxy.ts` `landingRewrite` handling, or a smoke that must pin the exact string

## F4. Manual-run thumb helper is only a second guard (P4 row 4.3, break c)
Removing `isErrorReport` from `tests/e2e/manual-run.spec.ts` stayed green: the E2E fixture now fulfils `i.ytimg.com`, so no thumb report is sent there. Row 4.3 was left unticked for that reason. Either accept breaks (a)+(b) or add a spec that makes thumbnails fail and relies on the helper.
Trigger: impl-review of `landing-gates`, or the next change that touches `tests/e2e/support/reports.ts`

## F5. Job bodies come from the working checkout, one log dir per sha
`scripts/ci-local/<job>.sh` is read from the working tree, not from the commit's tree: an older sha run after this change gets the new job list, and `e2e` would fail on a commit without the Playwright config. Fixing needs a per-commit job list. Fired by this change (it edits `scripts/ci-local/`), deferred: reuse of a green parent and `--jobs` subsets keep the current behaviour. Source: `2026-11-11-observability-fixes` #11.
Trigger: the first ci-local run on a sha older than the `e2e` job, or the next change to `scripts/ci-local/*.sh`

## F6. Docker death, OOM 137 and 125 are classed as a plain job failure
Fired (a new `job_*` body); the first real `e2e` runs gave no 125/137, so there is nothing to classify yet. Source: `2026-11-11-observability-fixes` #12 F8.
Trigger: the first ci-local job failure with exit 125 or 137

## F7. Items page needs JavaScript to show its list
Unchanged from `2026-11-22-signal-portal`: the fix is an owner design choice (`<noscript>` un-hiding `#S:0`, or dropping the claim in AGENTS.md and `filter-toggle.tsx`); phase 3 moved JSX verbatim.
Trigger: owner word, or the next change to `src/app/items/page.tsx`

## Closed by this change
- `2026-11-13-owner-login-link` #5 and `2026-11-13-run-and-source-status` #5 („Playwright is not a ci-local job”): job `e2e`, `--project anon`.
- `2026-11-22-signal-portal` „E2E specs other than signal-portal reach i.ytimg.com”: P4's default fixture fulfils the host with a fixed SVG and `offline-fixture.spec.ts` proves it.
- `2026-11-11-observability-fixes` #12 F9 (`set -e` off in `job_*`): `e2e.sh` starts with `set -euo pipefail` like `gate.sh` and `job_e2e` ends in `run_in`, so its rc reaches `run_job`.

## Found by the real run
`scripts/ci-local.sh --log <sha> e2e` was refused (usage): the job-name pattern `^[a-z-]+$` rejected the digit. Fixed in this phase (`^[a-z0-9-]+$`) with a test row.
