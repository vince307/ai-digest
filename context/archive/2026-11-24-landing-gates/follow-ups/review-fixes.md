# Follow-ups — `landing-gates` (written by phase 6)

## F1. The full Playwright suite is not a ci-local job
The `e2e` job runs `--project anon` only (36 tests, about 2.5 min). The whole suite in the same container (measured in research) took 157 s but was red: `tests/e2e/stream-reports.spec.ts` „a chat stream that ends without an end frame reports stream cut” timed out in `page.waitForRequest` on all three tries, and 32 dependent tests (`share`, `settings`, `usage`, `manual`) did not run. Cause in the Linux container is unknown (host green).
**Closed 2026-11-24** (`feat/e2e-full-suite-ci`): not the container: with `CI=true` (one worker) `item-chat`'s `[e2e:limit]` case runs first and leaves the chat-wide pause, so „Wyślij” is disabled; the spec now calls `clearChatPause()`. The `e2e` job runs the whole suite (113 green in the container).
Trigger: `stream-reports.spec.ts` green in the ci-local e2e container
Carries (the same fix closes them): `2026-11-14-manual-run-with-log` #4 (manual-run specs not in ci-local) and the `2026-11-16-team-summary-share` entry „E2E becoming a `scripts/ci-local.sh` job” (the share project chain only runs in the full suite).

## F2. Caddy-side check of `/`
`portal_landing=` (P5) reads `GET /` on the container's loopback, so a Caddy or host-side fault on the public `/` is not seen.
Trigger: a change that lets the repo name the portal's public bind or domain

## F3. The landing rewrite's `Cache-Control` is served only in the image
`src/proxy.ts` sets `Cache-Control: private, no-store` on the landing rewrite. On the host standalone build (`scripts/portal-local.sh`) the served header is Next's own `private, no-cache, no-store, max-age=0, must-revalidate` whatever the proxy sets (impl-review: proxy line removed, and a `next.config.ts` `headers()` `public, max-age=60` for `/`, both served Next's value). In a container of the built image the proxy's `private, no-store` is served (impl-review: GET and HEAD `/`, `ad-ops-root` word `ok`). Every reader uses the token rule, so both pass; the comments that say „Next serves its own” (smoke, anon spec, `ad-ops-root`, README) describe the host only. Cause of the difference not traced. `prod-verify.sh` `ships_landing` greps `private, no-store` in `src/proxy.ts`: dropping the header must change that rule too (`scripts/landing-needle.test.ts` now fails if the literal goes).
Trigger: the next change to `src/proxy.ts` `landingRewrite` handling, or a smoke that must pin the exact string

## F4. Manual-run thumb helper is only a second guard (settled at impl-review)
Removing `isErrorReport` from `tests/e2e/manual-run.spec.ts` stays green: the E2E fixture fulfils `i.ytimg.com`, so no thumb report is sent there. Impl-review struck break (c) from row 4.3 with a note (premise wrong) and ticked it on (a)+(b), both re-run red. Open only if a spec that relies on the helper is wanted.
Trigger: the next change that touches `tests/e2e/support/reports.ts`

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

## Found by impl-review (observations, no action now)

### F8. `ships_landing` trusts `next/link` to render the needle in the 0413cc7..0141de2 window
Between those commits `landing-header.tsx` used `<Link className="login" href="/login">`, which passes the git rule; a verify of a sha from that window relies on Link rendering `<a class="login" href="/login"><span>Zaloguj</span>`. Since 0141de2 (on main before any current rollback target) it is a plain `<a>`, so no `prev_sha` today is in that window.
Trigger: a rollback or verify of a sha older than 0141de2

### F9. The gate smoke passes the test session token on the curl command line
`scripts/portal-local.sh` sends `-H "Cookie: ai_digest_session=<token>"`, visible in `ps` to local users while the smoke runs. Test-only token in a temp `portal.db`, removed on exit. `curl -H @<file>` from the temp root would hide it.
Trigger: the next change to `scripts/portal-local.sh` session branch

### F10. `portal_landing` runs even when readiness is `unknown`
A hung portal can add up to ~15 s more to `ssh ad-ops status` (two `timeout 15` calls). Skip the landing call when `ready=unknown` if status latency matters.
Trigger: the next change to `deploy/ops/ad-ops-root` `portal_state`
