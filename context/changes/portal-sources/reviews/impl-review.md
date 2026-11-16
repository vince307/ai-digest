<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-sources Implementation Plan

- **Plan**: context/changes/portal-sources/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-16
- **Verdict**: NEEDS ATTENTION (1 CRITICAL fixed in `1c175cc`; cheap warnings fixed, the rest deferred with Trigger lines)
- **Findings**: 1 critical, 6 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (small drifts F8, F10) |
| Scope Discipline | PASS |
| Safety & Quality | FAIL before the fix (F1), PASS after; F5 deferred |
| Architecture | PASS (F9 observation) |
| Pattern Consistency | WARNING (F4, F9) |
| Success Criteria | PASS after F1 (image smoke was red on the slice tree) |

## Suites re-run by the reviewer

Contract baseline (main `c538ca8`): Vitest 90 files / 2003 tests, e2e 33 passed.

| Suite | Slice tree `25fc328` | After the review fixes | vs baseline |
|---|---|---|---|
| `pnpm lint && pnpm format:check` | OK | OK | |
| `next typegen && tsc --noEmit` | OK | OK | |
| Vitest (sandbox off) | 96 files / 2186 | 96 / 2189 | +6 files / +183, then +186 (3 review cases) |
| `pnpm build`; `portal-local.sh smoke 3100` | OK; `portal-local: ok` | OK; `portal-local: ok` | |
| `pnpm exec playwright test` | 41 passed | 41 passed | 33 + 8 |
| shellcheck v0.11.0 (all tracked shell scripts) | exit 0 | exit 0 (`image-smoke.sh` changed) | |
| `install-ops.test.sh` in Docker | `ALL PASSED` | not re-run (no `deploy/` change in the fixes) | |
| `docker build` + `scripts/image-smoke.sh` | build OK, **smoke FAIL** (F1) | build OK, smoke `ALL PASSED` | |
| `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh deploy/ops/ad-backup` | exit 0 | exit 0 | installed scripts byte-identical |

## Deliberate breaks re-executed (each red, then restored)

| Driver | Break | Result |
|---|---|---|
| tdd (p3) | drop `requireSession()` from `removeSourceAction` | `actions.test.ts` „every action checks the session before it does anything” red: `promise resolved "{ tone: 'ok', code: 'removed' }" instead of rejecting` |
| tdd (p3) | skip the literal check and the `lookup` hook on redirect hops in `createGuardedFetch` | 4 `guarded-fetch.test.ts` cases red (e.g. „checks every redirect hop…”: `expected Error: getaddrinfo ENOTFOUND internal.test to be an instance of BlockedAddressError`) |
| impl (p4) | `bg-blue-500` in `add-source-form.tsx` | `scripts/ui-literals.test.ts` red |
| e2e (p5) | the „Usuń” trigger calls `onConfirm` at once | „Anuluj keeps the row…” red, but as `locator.click: Test timeout of 30000ms exceeded` waiting for „Anuluj” (F6) |
| review fix F2 | restore `deps.feedFetch ?? deps.fetch` | new case red: `expected [ 'http://127.0.0.1:9/feed' ] to deeply equal []` |
| review fix F3 | revert `resolveSources` to `existsSync` | new case „an unreadable data/ keeps the data path…” red |
| review fix F4 | raise the cap 100× | new case „an input longer than 2048 characters…” red |

SSRF bypass probe (reviewer's own stub, `createGuardedFetch` with an injected lookup that lets only the first hop reach a
local server, which then redirects): `2130706433`, `0177.0.0.1`, `0x7f.1`, `127.1`, `[::ffff:127.0.0.1]`,
`[::ffff:7f00:1]`, `[0:0:0:0:0:0:0:1]`, `localhost`, `localhost.`, `[::]`, `0.0.0.0`, `[::127.0.0.1]`,
`[64:ff9b::7f00:1]` — every one `BlockedAddressError`, the stub never reached on the second hop.

## Findings

### F1 — Image smoke expects the old readiness line

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/image-smoke.sh (portal readiness check after `portal /api/health ok`)
- **Detail**: The regex ended `chat=disabled$`; Phase 3 appended ` sources_channels=disabled`, so `scripts/image-smoke.sh` failed on the slice tree (`FAIL: portal /api/health/ready does not answer 503 ready=no with names only`), and every later image check was skipped. The CI job `image` (part of the `ci-local` gate) would have been red at ship. No phase gate runs the image smoke, so no phase saw it. The observed line also proves the HARD rules: the image's portal without `YOUTUBE_API_KEY` answers `sources_channels=disabled`, and `problems=` lists only the config names.
- **Fix**: append ` sources_channels=disabled` to the anchored regex; rebuild and re-run the smoke.
- **Decision**: FIXED in `1c175cc` ( smoke `ALL PASSED` after a rebuild)

### F2 — `runAddSource` fell back to the plain fetch for the feed check

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-add-source.ts `runAddSource`
- **Detail**: It passed `feedFetch: deps.feedFetch ?? deps.fetch`, so any caller without `feedFetch` bypassed the guard that `addSource` defaults to; the field's own comment said the opposite. Production was safe only because `defaultRunAddSourceDeps` sets `createGuardedFetch()`.
- **Fix**: pass `deps.feedFetch` through; the test deps inject `feedFetch` explicitly; new case „without an injected feedFetch the feed check is the guarded one…”.
- **Decision**: FIXED in `1c175cc`

### F3 — `resolveSources` fell back on any `existsSync` false

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/paths.ts `resolveSources`
- **Detail**: `existsSync` is false for `EACCES`/`EPERM` too, so an unreadable `data/` silently switched readers to the pre-switch root file. That breaks the plan's „no silent fallback” rule, and removed sources would come back.
- **Fix**: `statSync`; fall back only on `ENOENT`/`ENOTDIR`, otherwise keep the data path so the reader's own error names the store. New case (skipped as root).
- **Decision**: FIXED in `1c175cc`

### F4 — Docs seam and small hardening

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: AGENTS.md (`ssh ad-ops runs` portal words; `pnpm run add-source` exit codes); src/app/sources/actions.ts `inputOf`; src/core/sources/lock.ts `withSourcesLock`; src/app/sources/add-source-form.tsx (DESIGN-GAP comment)
- **Detail**: AGENTS.md did not list `source_add|source_remove` among the kept portal words, and did not document the AS-10 output change (`Error:` and exit 2 for busy or an internal failure). `inputOf` had no length cap; chat's `renameThreadAction` caps its input. A `statSync` error other than `ENOENT` in the lock loop `continue`d past the deadline check, so the loop could spin. The form's comment named a placeholder that does not exist.
- **Fix**: all four applied: the AGENTS.md words, the 2048-character cap to `invalid_input` with a new case, the deadline check on any stat error other than `ENOENT`, and the comment.
- **Decision**: FIXED in `1c175cc`

### F5 — Stale-lock race and the release of a foreign lock

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/sources/lock.ts `withSourcesLock`
- **Detail**: Two writers that both see a stale lock can both enter, because B's `rmSync` deletes A's fresh lock. The `finally` also unlinks without an ownership check. It needs a crashed writer plus two concurrent writers (the owner's portal and the CLI).
- **Fix**: rename the stale file to a unique name before unlinking; release only a lock that carries this writer's nonce.
  - Strength: closes the double entry.
  - Tradeoff: more lock code and tests for a case that needs a crash plus a race.
  - Confidence: MED — the pattern is standard, but not yet used in this repo.
  - Blind spot: rename semantics on the server's bind mount.
- **Decision**: DEFERRED — follow-ups/review-fixes.md #7 with its Trigger line

### F6 — The E2E dialog break goes red only as a timeout

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/portal-sources.spec.ts „Anuluj keeps the row and the store untouched”
- **Detail**: The spec does assert the rule: with the dialog skipped it goes red, because the removal unmounts the row and its dialog. But the red is a 30 s test timeout on the „Anuluj” click, not an assertion that names the rule. Not CRITICAL: the spec does not survive its break.
- **Fix**: assert that zero Server Action POSTs were made before „Usuń bezpowrotnie” (follow-ups #8).
- **Decision**: DEFERRED — follow-ups #8

### F7 — Address policy gaps outside local and metadata ranges

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/net/address.ts `isBlockedAddress`
- **Detail**: Teredo `2001::/32`, the TEST-NETs, `2001:db8::/32`, `100::/64`, `fec0::/10` and `192.88.99.0/24` are allowed. None is a loopback, private, metadata or local range. The collector's later fetches stay unguarded (follow-up #3, already recorded).
- **Fix**: add the ranges with table rows.
- **Decision**: DEFERRED — follow-ups #9

### F8 — Extra `SourceEditError` code `invalid_entry` mapped to a refusal

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/config/write-sources.ts `SourceEditCode`; src/core/sources/operations.ts `addSource`
- **Detail**: The plan listed `not_listed|last_channel|invalid`. Phase 2 added `invalid_entry` (the entry fails the schema after the edit) and maps it to `refused/invalid_input`. A broken store is still `invalid` → `failed` (AS-10 test). This reads as the user's entry, not a serialisation bug, so the plan's AS-10 intent holds.
- **Fix**: none now; follow-ups #10.
- **Decision**: ACCEPTED

### F9 — Small portal seams

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/components/reading-desk/source-row.tsx (imports `@/app/dashboard/icons`); src/core/status/sources.ts `readSourceStates` vs src/core/status/dashboard.ts `readEngineStatus` (repeated YAML-to-list mapping); src/app/sources/actions.ts `logEvent` (unique `dedupKey`)
- **Detail**: The p4 extraction left the shared row depending on a route folder; the list mapping is duplicated; each event's unique dedup key fills the 256-entry `seen` map of `portalLog`. The dashboard is visually unchanged (same markup).
- **Fix**: follow-ups #11.
- **Decision**: DEFERRED

### F10 — Later phase changed an earlier default, as planned

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/sources/operations.ts `SourceOpsDeps.feedFetch`
- **Detail**: Phase 3 made `feedFetch` optional with the guarded fetch as default, per the plan's contract note. `checkFeed` rethrows `BlockedAddressError` unchanged. The portal action passes no `feedFetch`, so it is guarded. The only hole, in the CLI path, was F2. `run-remove-source.ts` passes `feedFetch: fetch`, which is harmless because remove makes no network call.
- **Decision**: ACCEPTED

## HARD safety checklist (step prompt)

- Cron engine with `data/sources.yaml` absent and present: `run-fetch.test.ts` cases plus the image smoke `PASS: fetch exits 2 with the YOUTUBE_API_KEY message` (root fallback). Corrupt data file fails loudly: the „invalid data, no fallback” cases; F3 closes the EACCES path.
- Every reader goes through the resolver: `run-fetch`, `status/dashboard`, `status/items`, `status/sources`, `run-backup`, `operations`. The shell hits are the image-smoke fixture mounts and the wrapper's snapshot-layout check; both are acceptable.
- Backup chain: the installed wrapper, pull script and `ad-backup` are byte-identical to `c538ca8`. The snapshot keeps `sources.yaml` plus `meta` `sources_store=`, and the three compatibility cases are green.
- Rollback to `c538ca8`: the consequences are in plan Migration Notes and runbook § 13/§ 17.
- SSRF guard per hop: re-run green, and the bypass probe is above.
- Server Actions: `requireSession()` is the first statement, they call `addSource`/`removeSource` (FR-015), CSRF is Next's origin check (same as chat and login), and there is no redirect.
- `sources_channels=`: informational only. Proven by the fixture rows for both parsers and `prod-verify.sh`, and by the image smoke's `problems=` list.
- Portal healthy without the key: the image smoke `health 200 ok`.
- No test touches `data/` or the real network: subagent sweep plus the E2E key guard.

## Reviewer rows

Ticked with `1c175cc`: 1.5, 2.4, 3.4, 4.4, 4.5 (after the F4 AGENTS.md fix), 5.3. Row 3.4 holds for the portal: logs and states carry fixed words only, and the key is read as presence or passed into `addSource`. The CLI keeps today's `Added <key>` and `Refused <input>` echo in the owner's own terminal, per the plan's „line shapes kept” contract (follow-up #6).
Left open, `[reviewer] (CI at ship)`:
- 1.6: `scripts/ci-local.sh --log <ship sha> image` must show `PASS: fetch exits 2 with the YOUTUBE_API_KEY message` and `ALL PASSED`. Both were seen locally after F1, and before F1 that job would have failed.
- 3.5: `scripts/ci-local.sh --log <ship sha> ops-check` must show `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED`. `install-ops.test.sh` printed `ALL PASSED` locally.

MERGE: CLEAR — the one CRITICAL (F1, image smoke regex) is fixed and proven by a green rebuild + smoke, every suite re-run green against the baseline, warnings fixed or deferred with Trigger lines
