<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-error-alarms Implementation Plan

- **Plan**: context/changes/portal-error-alarms/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent: the risky claims were each a handful of reads)
- **Date**: 2026-11-23
- **Verdict**: SOUND after triage (REVISE before: 5 warnings, all fixed in plan.md)
- **Findings**: 0 critical, 5 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1, F2, F3, F5 — fixed) |
| Plan Completeness | WARNING (F4 — fixed) |

## Grounding

Grounding: 17/17 paths ✓ (`Dockerfile`, `src/core/portal/{startup,request-error,client-error,log}.ts`,
`src/lib/{client-error,guard-action}.ts`, `src/app/sources/{remove-source.tsx,messages.ts}`,
`share-composer.tsx`, `use-share-stream.ts`, `use-preview-stream.ts`, `manual-run.tsx`, `settings-props.ts`,
`deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts`,
`scripts/{deploy-workflow,prod-deploy-local,ci-local}.test.ts`, `tests/e2e/action-skew.spec.ts`); symbols ✓
(`reportClientError`, `MAX_SENDS`, `STREAM_REASON`, `CLIENT_ERROR_KINDS`, `ROUTE_PATTERNS` incl. `/`, `portalLog` dedup,
`acceptClientError` capped line, `cmd_runs`, `only_advisory_reasons`, `check_fail portal-after-setup`, `messages.ts`
`unavailable`); brief↔plan ✓ (six phases, same drivers and e2e flags). Progress↔Phase ✓: one `## Progress` at the end,
6+1 / 6+1 / 5+1 / 4+4 / 8+7 / 3+1 rows match the Success Criteria bullets one to one; no checkbox outside Progress.

## Attention points of the step prompt — checked against the code

- **Image, `COPY src ./src`**: `ls src` = `app components core instrumentation-client.ts instrumentation.ts lib proxy.ts`;
  the six selective copies already bring every `*.test.ts` under `src/app`, `src/core`, `src/lib`, and their `deploy/`
  imports (`manual-fixtures.ts`, `engine-line-fixtures.ts`, `tests/e2e/support/manual-pickup.ts`) stay copied, so the
  whole-`src` copy adds exactly `instrumentation-client.ts` to what `next build` type-checks. `.dockerignore` excludes
  nothing under `src` (F8 makes the guard assert that). The guard reads the real `readdirSync("src")` and the real
  Dockerfile, so it goes red on a real omission (deliberate break (a)). An image without the arg: `ARG …=""` → empty
  `ENV` → `build=none` (P1 row 1.7 builds exactly that).
- **`NEXT_PUBLIC_*` inlining**: `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md` — replaced at
  `next build` with the value of the build environment, frozen afterwards, only for direct `process.env.NEXT_PUBLIC_X`
  reads (dynamic lookups are not inlined). The `ENV` sits before `RUN pnpm exec next build` in `portal-build`, and the
  plan reads `process.env.NEXT_PUBLIC_AI_DIGEST_BUILD` directly: the client constant reaches the bundle; the image-smoke
  row `PASS: client bundle carries the build id` proves it on the ci-local image built with the arg.
- **`cmd_runs` `-o short-iso`**: every filter is `^`-anchored (`^run: mode=<m> `, `^ ⨯ `, `^docker:`, the allow-list,
  `^portal: client_error` split, `^pull: …`), the ` | Name CODE$` rule is end-anchored and survives the prefix; `grep -n
  … | sort -t: -k1,1n | cut -d: -f2-` keeps the ISO colons (`-f2-`). Gaps found: F2 (`logger -t ad-backup` has no
  `[pid]`; single-quoted sed script). Consumers: only `deploy/ops/ad-ops.test.ts` (`describe("runs")`, argv row with
  `-o cat`), `install-ops.test.sh` (asserts the timer lines only, unaffected) and the runbook; no script in `scripts/`,
  `deploy/home/` or `.github/` parses `ssh ad-ops runs`. The wrapper-alarm-gaps fixtures (`deploy/engine-line-fixtures.ts`)
  are wrapper EREs over `-o cat` engine lines, not `cmd_runs` output: unaffected. Host names: after F2 every printed
  journal line passes a `^$TS` anchor that follows the normalised prefix, so an un-normalised line (host kept) is dropped.
- **OB-232 daily counter**: bounded (`timeout 20`, `--since -24h`), through `run` like every wrapper read, only for an
  enabled portal unit, advisory only (the stamp is still written, `only_advisory_reasons` + `ADVISORY_REASONS` sync row).
  Gap F3: the capture of a failing/timed-out `journalctl` under `set -euf -o pipefail` would end the daily run. Anon
  lines are excluded by `caller=owner( |$)` in every counted ERE plus row (a). Thresholds: F6.
- **Reporter retry (OB-233)**: bounded by `MAX_SENDS` counting attempts and one retry per pair; across reloads each
  load has its own 10 and the server's per-caller window cap (20 anon / 60 owner per 10 min) bounds a reload loop.
  Gaps F1: losing today's in-flight guard, and a 429 retry.
- **Privacy**: `tag=` comes from the server env validated `^[0-9a-f]{40}$`; the client `build` only through `buildWord`
  (`same|none|other|<12 hex>`); `dropped=`/`suppressed=` are integers; refusal lines carry fixed `cause=` words; the
  `dangling_active` line carries a fixed kind. Rows 1.2, 2.3, 5.3 test it with real request bodies.
- **Phase gates**: `Driver:` and `Full e2e in phase gate:` present in all six phases and right — P1 no (Dockerfile,
  core, no route/view), P2 yes (route behaviour), P3 yes (client bundle and key-list specs), P4 yes (views), P5 no
  (wrapper, ad-ops, notify-failure: no rendered UI), P6 `e2e` after the P5 seam sweep, for risks built in P3–P4.
- **Phase size**: P1–P4 and P6 fit one agent; P5 is heavy (F9) but cohesive; no merge or split needed.
- **Follow-ups whose trigger names this change**: F3 Stop window (P3, in scope), F4 crowding (closed, already split),
  F6 `onRequestError` count (answered in runbook § 16, P5), OB-48 (closed: `check_fail portal-after-setup` exists in
  `ai-digest-run.sh`), OB-46 (re-deferred, convincing: `health_js` arming risks restarting a healthy portal), F7 (not
  fired: no landing probe). Two more triggers checked by this review (F7 below), both not fired.

## Findings

### F1 — Marking after 2xx drops today's in-flight guard; 429 retried uselessly

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „Retry rule”; Phase 3 § 1
- **Detail**: `src/lib/client-error.ts` `reportClientError` does `sent.add(key)` before `fetch`, which today also stops
  identical concurrent reports (a burst of the same `window_error`). Marking only after 2xx would let every identical
  error raised while the first is in flight send (up to `MAX_SENDS`), burning the page's budget so a later distinct
  error is never reported. The rule also retried 429, but `acceptClientError` answers 429 for the rest of a 10-minute
  window, so a retry 2 s later only meets the cap again.
- **Fix**: in-flight reservation of the key, released only when the pair fails; every 4xx incl. 429 final; test rows.
- **Decision**: FIXED (Critical Implementation Details, Phase 3 automated row, Progress 3.1, Autonomous decisions)

### F2 — `cmd_runs` normalisation: `[pid]` is not always there; `$TS` inside a single-quoted sed script

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „`cmd_runs` time prefix”; Phase 5 § 4
- **Detail**: `deploy/ops/ad-backup` `note` logs with `logger -t ad-backup --` (no `--id`), so its `short-iso` lines are
  `<ISO> <host> ad-backup: pull: …` without `[pid]`; a normaliser requiring `[pid]` leaves those lines un-normalised and
  the `^$TS pull:` filter silently drops every pull line. The portal filter is a single-quoted `sed -nE '…'` script, so
  `$TS` cannot simply be written into it. The stubs of the plan all carried a pid.
- **Fix**: optional `[pid]` in the normaliser, `$TS` spliced into the sed script, an `ad-backup` stub without pid, and
  a row that a `-- Boot … --` marker or an un-normalised line (host kept) is dropped.
- **Decision**: FIXED (Critical Implementation Details, Phase 5 automated row, Progress 5.1 unchanged title scope)

### F3 — A failing or timed-out journal read would end the daily run

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „Daily counter”; Phase 5 § 1
- **Detail**: `deploy/systemd/ai-digest-run.sh` runs `set -euf -o pipefail`; the plan guarded each `grep -c` with
  `|| true` but not the `journalctl` capture, whose `timeout 20` exits 124. That would abort `mode_daily` before the
  alert line and the stamp, turning an advisory counter into a failed daily run. Partial counts after a timeout should
  not be compared with a threshold either.
- **Fix**: capture with `|| rc=$?`; a non-zero `rc` prints `run: mode=daily portal_errors=unknown`, no reason; rows with
  stub exit 1 and 124 assert the run's exit and stamp unchanged.
- **Decision**: FIXED (Critical Implementation Details, Phase 5 automated row, Progress 5.1)

### F4 — Landing boundary: `reset` vs Next 16 `retry`, missing CSS import, a non-existent `route` input

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 3
- **Detail**: the installed `error.md` (Next 16) gives `error.js` the props `{ error, retry }` and calls `reset` the
  exception; `src/app/error.tsx` uses `retry`. `landing.css` is imported only by `landing/page.tsx`, which the boundary
  replaces, so the `.signal-landing` styles are not guaranteed without the boundary importing it. `ClientErrorInput` has
  no `route` field (the route is `routePattern(window.location.pathname)`).
- **Fix**: `retry`, `import "./landing.css"` plus its own `.signal-landing` root, `reportClientError({ kind: "boundary",
  error })`.
- **Decision**: FIXED (Phase 4 § 3)

### F5 — The poll E2E in a new file races `manual-run.spec.ts` on the shared spool

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 2
- **Detail**: the poll only runs while a run is non-terminal, so the test must start one, which writes a request file
  into the shared E2E spool; `playwright.config.ts` is `fullyParallel: true`, and `manual-run.spec.ts` asserts
  `requests()` has length 1 after its own `resetSpool`. A separate `stream-reports.spec.ts` would race it. The plan
  also said „no write reaches the engine” for a test that writes a request.
- **Fix**: the poll test goes into `manual-run.spec.ts` (serial, `resetSpool` `beforeEach`/`afterAll`); the stream-cut
  test stays in the new file. Playwright count still +3.
- **Decision**: FIXED (Phase 6 § 2)

### F6 — Network words count toward the owner threshold

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „Daily counter”
- **Detail**: the owner ERE counts `kind=stream|poll reason=network`, which a phone on a flaky network produces without
  a portal fault; 5 per 24 h can be reached. Kept (still an owner-visible failure); the owner row 5.10 decides.
- **Decision**: ACCEPTED → `## Known risks`

### F7 — Two more triggers checked, not fired

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: change.md follow-up table; Phase 5 § 5
- **Detail**: `2026-11-23-engine-store-faults` OB-221 escalation (trigger: `mode_daily`/`mode_check` stamps; P5 adds no
  stamp) and `2026-11-23-portal-client-errors` #8 F5 (trigger: a new settings/test-mail result word; `dangling_active`
  is a state word) were not evaluated in change.md; neither fires.
- **Decision**: ACCEPTED → `## Known risks` (Phase 5 records them in follow-ups)

### F8 — The copies guard ignores `.dockerignore`

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 1
- **Detail**: `COPY src ./src` copies nothing that `.dockerignore` excludes; today it excludes nothing under `src`, but
  a future line would be an omission the guard cannot see.
- **Fix**: the guard also asserts no `.dockerignore` line excludes `src` or a path under it.
- **Decision**: FIXED (Phase 1 § 1)

### F9 — Phase 5 is the heaviest phase

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 5
- **Detail**: wrapper counter, mail sentence, seam rows, `cmd_runs` with every runs stub re-prefixed, runbook,
  `AGENTS.md`, follow-ups, seam sweep and two Docker checks. Cohesive (one deploy/ vertical); a split would put the
  seam sweep before part of the deploy changes.
- **Decision**: ACCEPTED → `## Known risks` (commit sub-steps 1–4 on green and return `NEEDS_CONTINUATION` if needed)

VERDICT: PROCEED — no critical finding; five warnings (reporter in-flight guard and 429, `cmd_runs` pid-less ad-backup lines and sed quoting, daily read failure under `set -e`, landing boundary `retry`/CSS/route, poll E2E spool race) fixed in plan.md, observations recorded in Known risks.
