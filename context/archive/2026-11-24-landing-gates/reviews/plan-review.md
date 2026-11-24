<!-- PLAN-REVIEW-REPORT -->
# Plan Review: landing-gates Implementation Plan

- **Plan**: context/changes/landing-gates/plan.md
- **Mode**: Deep
- **Date**: 2026-11-24
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 4 warnings, 3 observations

Reviewed unattended (run `2026-11-23-audit-fixes-2`, step `/10x-plan-review`): no AskUserQuestion; triage done in place
per the agent contract (CRITICAL → fixed, WARNING → fixed when obvious, else Known risks; OBSERVATION → recorded).
Claims were checked against the code on `feat/landing-gates` (tree = `b78b981` + docs), not the plan's word.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1–F4 fixes |
| Plan Completeness | WARNING → PASS after F5 fix |

## Grounding

Grounding: 10/10 paths ✓ (`scripts/ci-local.sh`, `scripts/ci-local/gate.sh`, `scripts/portal-local.sh`,
`scripts/portal-local.test.ts`, `scripts/prod-verify.sh`/`.test.ts`, `deploy/ops/ad-ops-root`/`ad-ops.test.ts`,
`deploy/systemd/ai-digest-run.sh`/`.test.ts`, `src/components/reading-desk/thumb-image.tsx`, `public/fonts/manifest.json`,
`src/app/dashboard/usage-card.test.ts`), 12/12 symbols ✓ (`ALL_JOBS`, `start_runner` with `-e CI=true`, `run_in`
with in-container `timeout --kill-after=30`, `ensure_image`, `--log` job regex `^[a-z-]+$`, `--jobs` needs `--no-status`,
`git archive` of a local sha (a `git stash create` commit works with `--no-status`), `readSessionConfig`
(`AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL` only), `sessionCookieName` → `ai_digest_session`, `openPortalDb`/
`issueLoginToken`/`consumeLoginToken`, `landingRewrite` independent of config, proxy sets exactly `private, no-store`,
`portal_ready` JS shape, `PORTAL_ERROR_EREs`, `acceptClientError` caps 20/60), brief↔plan ✓.

### Focus checks (step prompt)

- **ci-local `e2e` job** — fits the model: job body copied by `run_in` (no stdin), runner labelled `ad-ci-local` +
  run label so `cleanup` removes it on every exit path, nothing publishes a port (3102/3103 are the container's own
  loopback), bounded by `run_in … e2e 900` (`timeout --kill-after=30`), `playwright install --with-deps chromium`
  through `pnpm exec` resolves the lockfile's 1.65.0 browser revision (deterministic), the tests themselves stay
  offline (i.ytimg routed in the fixture; SMTP sink local), a job failure lands in `failed` → one red `ci-local` status
  (`finish`), Docker space guard runs once before the first job for every job. `--log <sha> e2e` passes the job regex.
  Profile `CI_JOBS` text is Step 5b's (recorded in `change.md`), `ci-status.sh` reads only the context. OK.
- **OB-224** — wrapper exclusion, fixture ERE and seam row planned; privacy row planned; one report per page load.
  Found F1 (two E2E assertions broken by keeping the `img`), F2 (double counting via the ref callback), F3 (shared owner
  cap in E2E).
- **OB-215** — fixed argv `node -e`, `timeout 15`, shell re-validation regex, missing line → notice. Loopback cannot see
  Caddy, so a Caddy fault cannot make a false exit 1 (it is simply out of scope, F2 follow-up). The landing rewrite does
  not depend on the portal config (`landingRewrite(pathname, method, signedIn)`), so an external config fault cannot
  turn `/` into a failing word. Found F4: a rollback verify of a pre-landing sha would read a false exit 1.
- **Newsletter** — `signal-landing.anon.spec.ts` uses label/role/text selectors only; the two CSS rules are retargeted;
  visual gate row 1.5 present. Fonts manifest test reads the real files. OK.
- **Degraded-state views** — props-only views with verbatim JSX, client leaves passed as `children`, `git diff` row and
  reviewer row 3.5 guard behaviour. OK.
- **`Full e2e in phase gate:` / `Driver:`** — present in all six phases and right: P1–P4 change rendered UI or specs
  (yes), P5 (`deploy/`, `scripts/prod-verify.sh`, docs) and P6 (ci-local scripts, docs; the job itself runs the anon
  project) no UI (no). Drivers tdd/impl/tdd/tdd/tdd/impl match the work (P2's proof is the smoke itself). Each phase is
  sized for one fresh agent; P4 is the largest (component, two validators, wrapper, fixture, ~10 specs) but cohesive.

## Findings

### F1 — Keeping the failed `img` mounted breaks two existing E2E assertions

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 — Thumbnail state; Critical Implementation Details „Thumb report”
- **Detail**: The plan keeps the failed/placeholder image with `hidden` and says only the seven report specs change.
  `tests/e2e/signal-portal.spec.ts` „signal-portal-thumbnail” asserts `await expect(img).toHaveCount(0)` after aborting
  the held routes, and `tests/e2e/items.spec.ts` „items-thumbnail” asserts `exhausted.locator("img")).toHaveCount(0)`
  for the placeholder row. Both go red; the contract allows a spec change only when the phase makes it.
- **Fix**: Phase 4 updates both to `toBeHidden()` + `toHaveAttribute("data-thumb", "error" | "placeholder")`, titles and
  other selectors unchanged; named in Critical Implementation Details „E2E thumbnails”, Phase 4 § 4 and row 4.5.
- **Decision**: FIXED (in plan)

### F2 — The ref callback can count one failing image several times

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „Thumb report”; Phase 4 § 1–2
- **Detail**: `ThumbImage` uses an inline ref callback (`check`), a new function each render, so React re-invokes it
  after every `setState`; today that is harmless because a hidden image unmounts. With the node kept mounted and module
  counters, one image already `complete` with `naturalWidth 0` would bump `failed` on each re-render — a page with one
  or two broken thumbnails could report `all_failed`. Also unstated: the attribute before settle (lazy images below the
  fold never load) and that `isPlaceholderThumbnail` is `<= 120`, true for 0.
- **Fix**: Count once per element on the unsettled→settled transition; `data-thumb` absent until settled; check
  `naturalWidth === 0` first. Added to Critical Implementation Details and rows 4.1/Phase 4 criteria.
- **Decision**: FIXED (in plan)

### F3 — Thumb reports from every E2E `/items` load spend the server's shared owner cap

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 4; Open Risks (only the production cap was considered)
- **Detail**: The E2E portal is one process for the whole run; `acceptClientError` caps owner reports at 60 per 10
  min and answers 429 past it. With the fixture aborting every `i.ytimg.com` request, each signed-in `/items` load with
  ≥ 3 video rows sends one `thumb` report: 23 `goto("/items…")` in signed-in specs today, plus retries and item-link
  navigations, on top of the crash/stream/skew/poll/share reports. The helper hides thumb reports from the specs'
  matchers but not from the cap: a run near 60 turns the later report specs' `204` into `429`, a flaky red that grows
  with every new spec.
- **Fix A ⭐ Recommended**: the default fixture fulfils `https://i.ytimg.com/**` with one fixed 320×180 SVG (still
  offline); only specs that need a failure abort it on the page (the new thumb test, „signal-portal-thumbnail”).
  - Strength: deterministic — ordinary loads send no report, so the cap is untouched whatever the suite grows to.
  - Tradeoff: `offline-fixture.spec.ts` and the `support/test.ts`/`AGENTS.md` sentences change in the same phase.
  - Confidence: HIGH — page routes already override the context route in two specs today.
  - Blind spot: a spec that silently relied on icons-only rows (none found by grep: `img` count assertions exist only in
    the two specs of F1).
- **Fix B**: keep aborts, measure the owner report count of a full run and require headroom.
  - Strength: smaller diff.
  - Tradeoff: a margin, not a guarantee; breaks again as specs are added.
  - Confidence: MEDIUM.
  - Blind spot: retries under `CI` multiply loads.
- **Decision**: FIXED via Fix A (Critical Implementation Details „E2E thumbnails”, Phase 4 § 4, row 4.5)

### F4 — A rollback verify of a pre-landing sha would read a false exit 1

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 § 2 (`prod-verify.sh`)
- **Detail**: `prod-verify.sh <sha>` also verifies rollback targets. An image older than the Signal landing
  (`0413cc7`; the exact `private, no-store` arrived in `c4918f9`) answers `/` with a 307 to `/login` or without the
  needle → `status_307`/`no_marker` → exit 1 on a healthy production, i.e. a false „deployment defect” after a
  rollback. The readiness rule already solves the same problem with git (`PROD_VERIFY_GIT`, route file in `<want>`).
- **Fix**: failing words exit 1 only when `<want>` ships the needle (`git show <want>:src/app/landing/landing-header.tsx`
  has `className="login" href="/login"` — true for both the `Link` and the plain-anchor versions — and `<want>:src/proxy.ts`
  has `private, no-store`); otherwise a notice; unknown `<want>` → exit 5. Landing JS gets `AbortSignal.timeout(10000)`.
  Added to Phase 5 § 2, its criteria and row 5.1.
- **Decision**: FIXED (in plan)

### F5 — Open follow-ups whose `Trigger:` fires on this change were not swept

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: change.md „Follow-ups …” table (only the two just-archived changes were read); Phase 1, Phase 3, Phase 6
- **Detail**: `change.md` checked only the follow-ups of the two just-archived changes. A sweep of every
  `context/archive/*/follow-ups/*.md` `Trigger:` (sub-agent, then spot-checked: `newsletter.tsx` „developera.” + newline +
  `<br />`, `landing-css.test.ts` `unscopedSelectors`, `items/page.tsx` Suspense without `<noscript>`) finds these firing:
  `2026-11-22-signal-landing` „Newsletter text runs together at ≤540 px” (Trigger: edit of `newsletter.tsx`, P1) and
  „CSS scoping guard gaps” (Trigger: edit of `landing.css`, P1) — open and cheap; `2026-11-22-signal-portal` „items page
  needs JavaScript” (Trigger: next change to `items/page.tsx`, P3) — open, owner design choice; `2026-11-13-owner-login-link`
  #5 and `2026-11-13-run-and-source-status` #5 („Playwright is not a ci-local job”) — closed by P6;
  `2026-11-14-manual-run-with-log` #4 and `2026-11-16-team-summary-share` (project chain; Trigger: E2E becoming a ci-local
  job) — only the full suite satisfies them; `2026-11-11-observability-fixes` #11 (job bodies from the checkout) and #12
  (F8 125/137, F9 rc propagation; Trigger: change to `scripts/ci-local/*.sh` / a new `job_*` line). Not fired or already
  closed: ci-local F4 / gated-server-deploy reduced-env smoke (`job_image` untouched), observability #14/#25/#27,
  db-offsite-backup #4 and portal-login-readiness (closed: `backup_*` keys in `cmd_status`), walking-skeleton #7 (closed),
  owner-login-link #7 (closed), audit-fixes-batch #8/#10 (`step`/`HARDEN` untouched), engine-store-faults OB-221 (counter
  line, not a stamp), portal-error-alarms F7 (no landing client code) and F9 (no Dockerfile edit).
- **Fix**: P1 includes the newsletter `{" "}` before the hidden `<br>` and the two `landing-css.test.ts`
  guards (rows in 1.1). P6's `follow-ups/review-fixes.md` records: closed by this change (owner-login-link #5,
  run-and-source-status #5), carried to F1 (manual-run-with-log #4, team-summary-share chain), fired and deferred with
  reasons and fresh triggers (observability #11: needs a per-commit job list; #12 F8: re-classifying exits changes every
  job's status; signal-portal items no-JS: owner design choice and P3 must move JSX verbatim). #12 F9 is met in the
  contract: `e2e.sh` starts with `set -euo pipefail`, `job_e2e` ends in `run_in`.
- **Decision**: FIXED (in plan)

### F6 — `e2e` job failure artefacts die with the runner

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 1
- **Detail**: Traces/screenshots (`trace: on-first-retry`) and the HTML report stay in the runner container, which
  `cleanup` removes; only the `list` reporter output reaches `.ci-local/<sha>/e2e.log`. Enough to name the red spec;
  a reproduction then runs locally. Not changed.
- **Decision**: RECORDED

### F7 — `e2e` job is arm64 and downloads apt + chromium per run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Open Risks
- **Detail**: Already in the plan's Open Risks (apt/CDN outage fails the job as exit 1, not infrastructure 3; runner
  arm64 like `gate`). Accepted as planned; a cached runner image is the stated remedy.
- **Decision**: RECORDED

### F8 — Gate-smoke session uses `tsx` from the repo, not from the standalone tree

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 § 2
- **Detail**: `scripts/portal-local.sh smoke` will need `node_modules/.bin/tsx` (dev dependency) and the source
  `src/core/db/portal-auth.ts` with its migration track. Fine for the local gate (always after `pnpm install`); the
  image smoke deliberately does not do this (plan's decision). The EXIT trap must be extended (it already removes
  `$claude_config`), not replaced. Recorded for the implementer.
- **Decision**: RECORDED

## Triage summary

- Fixed in plan: F1, F2, F3 (Fix A), F4, F5
- Recorded: F6 (also in plan `## Known risks (plan-review)`), F7, F8
- Progress: still 40 rows, one `## Progress` heading at the end, every Success-Criteria bullet mapped (rows 1.1, 4.1,
  4.5, 5.1 retitled to carry the added checks); no checkbox outside Progress.
- Verdict after fixes: REVISE → SOUND

VERDICT: PROCEED — one critical (two E2E thumbnail assertions) and four warnings fixed in plan.md; the ci-local e2e job, OB-215 verify rule and thumb report are sound against the code
