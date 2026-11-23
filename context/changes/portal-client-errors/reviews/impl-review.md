<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-client-errors

- **Plan**: context/changes/portal-client-errors/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-23
- **Verdict**: NEEDS ATTENTION (before triage); after the fix commit: APPROVED with warnings recorded as follow-ups
- **Findings**: 0 critical, 4 warnings, 4 observations

Unattended run `2026-11-23-audit-fixes`: triage done by the reviewer (contract rule 1), no question asked.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Evidence (re-run by the reviewer, sandbox disabled)

| Check | Result |
|---|---|
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK |
| Vitest, on the branch head `ad16db9` | 183 files / 3330 tests = baseline 172 / 3226 + 11 files / +104 tests |
| Vitest after the fix commit | 183 files / 3331 tests (+1 row: streamed body cap) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` (head) | 109 passed = baseline 101 + 8 new, no flake; ports 3100/3102/3103 free after |
| Shellcheck (AGENTS.md command, Docker, koalaman/shellcheck:v0.11.0) | 21 files, exit 0 (no finding in `deploy/ops/ad-ops-root`) |
| `ad-ops.test.ts` (`cmd_runs` keep and cut rows) | green inside the full Vitest run |
| Re-executed break, unit (Phase 1 c): `clientErrorOpen` also lets `GET` through | red: `gate.test.ts` „keeps the gate for /api/client-error GET”; restored, 23/23 green |
| Re-executed break, E2E (Phase 6 a): `ErrorView` no longer calls `reportClientError` | red: both `client-errors.spec.ts` rows, `page.waitForResponse: Test timeout of 30000ms exceeded`; restored |
| New row (F1) seen red before the fix | `expected 101 to be less than 10` (the whole streamed body was read) |
| Privacy: `AI_DIGEST_E2E_CRASH` | only `playwright.config.ts`, `src/core/portal/e2e-crash.ts` (+ test, scan test), `deploy/systemd/ai-digest-run.test.ts` (exclusion assertion) and `AGENTS.md`; absent from `deploy/` scripts, `Dockerfile`, `.env.example`, `scripts/` |
| Privacy: address, host or IP added | none outside test fixtures (`kamil@example.com`, `a@b.pl`, `x.example` planted strings that the tests prove absent from every line) |
| Auth posture | `clientErrorOpen` exact path + `POST`; GET/HEAD/OPTIONS, `/api/client-error/x`, case variants keep 401 or the login redirect; a cookie-less caller never reaches `hasSession` (route row with a mocked `hasSession`); no new redirect target |
| Input validation | every field against a fixed Set or an anchored regex without `m` (`NAME`, `DIGEST`, `STREAM_REASON`); `a@b.cz`, CR/LF, spaces, `|`, `http_1234` refused (node check); unknown fields dropped; empty response bodies |
| Rate caps | anon 20 / owner 60 per 10-minute window, one `capped` line per window; refused lines identical, so `portalLog` dedup keeps them to one per minute |
| `guardAction` coverage | 12 `useActionState` calls in `src/app/**`, all `guardAction(`, enforced by `guard-action-scan.test.ts`; no awaited action outside the guards except the plan's three exceptions |

## Findings

### F1 — Public route buffered an unbounded body

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/api/client-error/route.ts `POST`
- **Detail**: `await request.text()` read the whole body before counting it. A chunked or lying request from a logged-out caller (the one public POST) was buffered whole before the 413; Caddy sets no `request_body max_size`. The plan said „copies the pattern” of `readBoundedBody`; it did not.
- **Fix**: copy the share route's streaming `readBoundedBody` (cancel at 1 KiB); new row with a 100-chunk stream and no content-length.
- **Decision**: FIXED in `fix(portal-client-errors): poprawki z przeglądu implementacji` (`readBoundedBody` in the route; row „413 for a streamed body without content-length…” seen red first).

### F2 — `ssh ad-ops runs` word list in AGENTS.md lacked `client_error`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (Phase 5 seam sweep)
- **Location**: AGENTS.md § Commands, the `ssh ad-ops runs` portal word list
- **Detail**: Phase 5 required the list to gain `client_error`; only the new bullet and the proxy sentence changed. The list also missed `test_mail=` and `prompt_image=`, which `cmd_runs` already keeps (older drift).
- **Fix**: add the three words and name `client_error` beside the reinstall note.
- **Decision**: FIXED in the same fix commit.

### F3 — Stop window: a fetch throw during Stop now reads as interrupted

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence (Phase 4 „stop unchanged”)
- **Location**: src/app/items/[id]/chat/run-stream.ts `runStream` catch; the `stop` callbacks of the three hooks
- **Detail**: the old hooks set `stopRequested` at the start of `stop()`, before `await stopTurnAction`, and a throw then ended `stopped`. `runStream` reads `signal.aborted`, which is set only after the action returns, so a network throw in that window ends `interrupted` and sends a `kind=stream reason=client` report. Narrow (the server normally ends with a `stopped` frame), visible only as the wrong end copy.
- **Fix**: pass an `isStopping: () => boolean` (the hooks' old ref) into `runStream` and treat it like `aborted`.
  - Strength: restores the Phase-4 contract exactly. Tradeoff: three hooks and the runner change. Confidence: HIGH. Blind spot: no E2E can open that window deterministically.
- **Decision**: DEFERRED — `follow-ups/review-fixes.md` item 6 (not cheap across three hooks; no data or security effect).

### F4 — Anonymous reports can crowd the ops view

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root `cmd_runs` with `src/core/portal/client-error.ts` `CAPS.anon`
- **Detail**: `ssh ad-ops runs` keeps the last 20 portal lines. A visitor varying the digest writes ~20 accepted lines per 10 minutes, which can push `request_error`/`chat_turn` lines out of that view (journald keeps them).
- **Fix**: a separate `client_error` tail in `cmd_runs`, or anon lines folded to a count.
- **Decision**: DEFERRED — follow-up item 7 (a `deploy/` change that needs a reinstall; `fix:engine-store-faults` touches `deploy/` next).

### F5 — Two of three word lists are not tied to their result types

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/settings/operations.ts `SETTINGS_REFUSALS`, src/core/settings/test-mail.ts `TEST_MAIL_CODES`
- **Detail**: only `RECIPIENTS_REFUSALS` is used by its type; the other two are hand lists, so Phase 5 meta-check (b) („fails when the core grows a word”) holds for recipients only.
- **Fix**: derive the result types from the const lists (`satisfies`/`(typeof X)[number]`).
- **Decision**: DEFERRED — follow-up item 8.

### F6 — Skew sentence in three places; route words twice

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/ui/stale-page-notice.tsx, src/app/sources/messages.ts `CODE.stale`, src/app/items/[id]/chat/thread-picker.tsx (shorter announce); src/lib/client-error.ts `FIXED` beside `ROUTE_PATTERNS`
- **Fix**: one exported sentence constant; `FIXED` derived from `ROUTE_PATTERNS`.
- **Decision**: DEFERRED — follow-up item 9 (waits for the owner's wording, row 3.6).

### F7 — Probe reads headers on every production request; bad JSON logged as anon

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/reading-desk/e2e-crash.tsx `Probe`; src/app/api/client-error/route.ts JSON catch
- **Detail**: inert (`crashMode` null without `crashAccepted`), but adds one empty dynamic hole per page; an owner's unparseable body logs `caller=anon` (by design: refused before the cookie read).
- **Fix**: check `crashAccepted(process.env)` before rendering the Suspense.
- **Decision**: DEFERRED — follow-up item 10.

### F8 — Stale test title

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/nav.test.ts „…unknown ones to the failure sentence”
- **Fix**: title says „neutral sentence”.
- **Decision**: FIXED in the fix commit.

## Manual rows

- Ticked by this review: 1.5, 2.5, 3.7, 4.5, 5.7 (after F2), 6.4.
- 1.6 `[reviewer] (CI at ship)` stays open: names CI job `ops-check` and the log lines `::: shellcheck (21 files)` / `ALL PASSED`; local shellcheck already clean on 21 files.
- `[visual]` 2.6, 3.5, 5.5 → visual gate; `[human]` 2.7, 3.6, 5.6, 6.5, 6.6 → owner.

MERGE: CLEAR — no open CRITICAL, every automated criterion met and re-run green after the fix commit; the four warnings are fixed (F1, F2) or recorded with triggers (F3, F4).
