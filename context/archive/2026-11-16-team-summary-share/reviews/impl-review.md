<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: team-summary-share Implementation Plan

- **Plan**: context/changes/team-summary-share/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-16
- **Verdict**: NEEDS ATTENTION before triage; after triage every WARNING is fixed (`e529cc8`) or recorded, no CRITICAL
- **Findings**: 0 critical, 5 warnings, 5 observations

Reviewed commits `3bc1985..4768d4d` (p1 `803996d`, p2 `24fba59`, p3 `b17a440`, p4 `c4c8d84`, p5 `b858e4d`, p6 `af26f8c`),
then the review fix `e529cc8`. Two read-only subagents ran: plan drift, and safety/patterns. Every suite below was
re-run in this step. Lessons file: absent.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (documented drift in the send order; the plan text is now corrected, F3) |
| Scope Discipline | PASS (one extra follow-up, the recipient chips, which is harmless) |
| Safety & Quality | PASS after fixes (F1, F2, F4 fixed; all 13 hard properties hold, list below) |
| Architecture | PASS |
| Pattern Consistency | WARNING (duplication between the chat and share paths, F7) |
| Success Criteria | PASS automated; WARNING for what can only be checked live (F5) |

## Verification (re-run in this step; contract baseline 96 files / 2189 tests, e2e 41)

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | clean (before and after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 (before and after) |
| `vitest run --passWithNoTests` (sandbox off) | before the fix: 110 files / 2317 tests = baseline + 14 files / +128 tests. After `e529cc8`: 110 / 2320 = baseline + 14 / +131 (+3 review cases) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | build exit 0. Smoke `portal-local: ok` (five PASS lines), before and after |
| `pnpm exec playwright test` (full) | 47 passed = baseline 41 + 6, before and after the fix. Ports 3100-3103 free after |
| shellcheck (AGENTS.md command) | exit 0 |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` (22 PASS lines), incl. `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `PASS: systemd units installed and verified` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh` | build exit 0. Smoke `ALL PASSED` (39 PASS lines), incl. `PASS: backup in the image: snapshot verified`, `PASS: portal image carries the share track`, `PASS: backup in the image: share.db snapshotted when present`, `PASS: portal starts the bundled Claude CLI under the server flags` |
| Signed-in `GET /items/<unknown>/share` | Run against the built portal and the E2E seed root, through a temporary probe spec (deleted afterwards, never committed):<br>• `/items/doesNotExist1/share` → **404**<br>• `/items/%2E%2E%2Fx/share` → 404<br>• `/items/doesNotExist1/share/` → 308 (trailing-slash redirect)<br>• a seeded id `/items/e2eVidFailed1/share` → 200<br>• `page.goto('/items/doesNotExist1/share')` → **404** |

### Deliberate breaks re-executed (one per driver kind, plus the fix)

- **tdd, p4.** Dropped the status guard from `beginSend`'s `UPDATE`. Five cases went red, among them `two concurrent sends of one draft deliver exactly one mail` (`expected [ 'sent', 'sent' ] to deeply equal [ 'busy', 'sent' ]`) and `two beginSend calls on one draft` (`Expected "busy" Received "ok"`). Restored.
  - Meta-check: p4 removed the in-process `sending` precheck, so the database transition really is the only lock.
- **impl, p5.** Reverted the `itemRouteDecision` pattern to `^/items/([^/]+)/?$`. `treats the share page like the item page` went red (`Expected "missing" Received "pass"`). Restored.
- **e2e, p6.** Made `parseRecipients` return only the first address. `team-summary-share: two valid recipients get one mail…` went red (`Expected substring: "e2e-b-…@e2e.invalid"`). Restored.
- **Review fix.** Both new operations cases were red against the pre-fix `operations.ts`, and the new `beginSend` case was red against the pre-fix `share.ts` (`Expected "busy" Received "cap"`).
  - With the fix in place, dropping both status guards (the `SELECT` and the `UPDATE`) still turns the concurrent-send case red.

### Hard safety properties (all hold)

- **Recipients:**
  - They come only from the request body. A „Ostatnio:” chip only appends to the typed field.
  - They are validated on the server: CR/LF/NUL is refused before splitting, at most 10 per send, deduplicated.
  - At most 10 sends per Warsaw day. The cap and the lock run in one `BEGIN IMMEDIATE` transaction.
  - A double submit gets `busy`. `uncertain` is sent again only with `confirmUncertain === true`, which the composer sets only after `window.confirm`.
- **Mail headers:**
  - `checkSubject` refuses CR/LF/NUL and runs again on the edited subject in `sendShare`.
  - `parseShareReply` and `composeShareMail` strip CR/LF.
  - `to` is a validated array.
  - So header injection is not possible.
- **Journal lines:** they carry fixed words and counts only (`recipients=<n>`). Error tails go through `describeDbError` (name and code only). No address, subject, body or question is logged; the tests scan the captured lines for them.
- **Generation:** it goes through `beginTurn` (the chat's slot), `chatAvailability`, `childEnv`, `createChatAgent`, `withDeadline`, the run-active poll, and `setPause` on a limit. It never retries, and `countGenerationsSince` counts it in the daily budget.
- **API key:** `ANTHROPIC_API_KEY` is only read, in the refusal checks and in tests. Nothing passes `--bare`.
- **Session first** in the route, in all three share actions, in the page and in the chat actions.
- **Share route:** JSON only (415), 4 KiB cap before parsing (413).
- **Databases:**
  - The portal writes only `share.db`, through its store.
  - Readers and `settleStaleShares` are existence-gated, so a disabled chat creates no file (Phase 3 test on the real filesystem).
  - Readiness is not in the diff.
- **Tests:**
  - No test reaches Claude or a real SMTP host: Playwright points `SMTP_*` at the sink (127.0.0.1:3103) and sets `AI_DIGEST_CHAT_FAKE=1`; `beforeAll` requires `chat=fake`.
  - Vitest uses an in-process `smtp-server` and fake agents.

### Migration (`share.db` track)

- **Proof tests:**
  - A fresh file migrates to `user_version` 1.
  - Readers on an absent file create nothing.
  - A file at `user_version` 2 is refused with `DB_TOO_NEW`.
  - `0001_shares.sql` is one transaction (`open.ts` applies each file inside `db.transaction`).
- **Applied onto data:** not applicable, because the file is new and created only by the first generation.
- **Previous image:** `git grep -n 'share\.db' 6f421de -- src deploy scripts` is empty, so `6f421de` never opens it.
- **Other tracks:** `chat-migrations/`, `migrations/`, `portal-migrations/` and `runs-migrations/` are not in the diff. The `chat.db` `user_version` is unchanged.
- **Backup:**
  - `runBackup` copies `share.db` only when it is present. Without it the file set is identical (break re-run in p2; image smoke line above).
  - The installed old wrapper, home pull and `ad-backup` never see a `share.db` before the reinstall: only a generation past `chatAvailability` creates it, and that needs the chat token, which waits on row 2.7.

### Seams

- **p4 send lock.** Removing the precheck is sound: `beginSend` is synchronous inside `BEGIN IMMEDIATE`. Composing first means a compose error never leaves a `sending` row.
- **p5 split.** `complete-answers.ts` has one definition; `share-input.ts` only re-exports it, and its comment is accurate.
- **p6 helper.** `tests/e2e/support/chat-state.ts` is test-only. Only `team-summary-share.spec.ts` imports it; nothing in `src/`, `scripts/`, `next.config.ts` or the `Dockerfile` names it. The only `chat-state` hit in `src/` is the unrelated `data-chat-state` attribute.
- **p6 project order.**
  - Each spec runs exactly once: `chromium` ignores `*.anon.spec.ts` and the share spec, `share` matches only `team-summary-share.spec.ts`, and `anon` matches `*.anon.spec.ts`.
  - A failing chromium spec marks the share cases „did not run” and the run exits non-zero, so nothing is hidden. Share coverage is lost for that run (F8).

## Findings

### F1 — Mail accepted, then a store error reported it as „failed”

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/share/operations.ts `sendShare`
- **Detail**: `finishSend(sent)` ran inside the `try` around `sendMail`.
  - If it threw after the server had accepted the mail, the error fell into the uncertain branch and then into the outer catch, which returned `{status:"failed"}`.
  - The owner would then read „Nie udało się wysłać… Szkic i adresy zachowano.” for a mail that did leave.
  - No automatic second mail could follow: the row stays `sending`, a retry gets `busy`, and a confirm is needed once the row is settled to `uncertain`.
- **Fix**: `sendMail` now runs in its own `try`, and `finishSend(sent)` in a separate one that answers `uncertain` with a `share_send=uncertain` line. A store error in the uncertain branch no longer turns into `failed`. New case: `a store error after the server accepted the mail is uncertain, never failed, and nothing is resent`.
- **Decision**: FIXED — e529cc8

### F2 — An in-flight send answered „cap” on a day at the limit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/share.ts `beginSend`
- **Detail**: The cap count ran before the status guard, so a share already `sending` on a capped day got `cap`, and the composer showed the daily-limit copy for a send already in flight.
- **Fix**: Inside the same `.immediate()` transaction, `beginSend` now reads the row's status first and answers `busy` when the row cannot move. The guarded `UPDATE` is kept. New case: `a row already sending on a day at the cap is busy, not cap`.
- **Decision**: FIXED — e529cc8

### F3 — Plan text still described lock-then-compose and a precheck

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: plan.md § Critical Implementation Details (send transition), Phase 4 § 3
- **Detail**: Phase 4 composes before `beginSend` and dropped the in-process `sending` precheck. Both are recorded only in `handoff.md` §6.
- **Fix**: Added an annotation in § Critical and an impl-review addendum under `## Autonomous decisions`.
- **Decision**: FIXED (plan text, this review's docs commit)

### F4 — `saveShareDraft` hid store errors as „closed” without a journal line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/share/operations.ts `saveShareDraft`
- **Detail**: The bare `catch` turned every error into `{status:"closed"}`, so a broken `share.db` left no trace.
- **Fix**: The catch now logs `portalLog("share_db=error", { error })` (name and code only). New case: `a store error while saving is closed for the owner and one share_db line in the journal`.
- **Decision**: FIXED — e529cc8

### F5 — Live generation and a real mail were only simulated

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: plan rows 2.7, 5.8 [human]
- **Detail**: Every proof uses the guarded fake `query` and the SMTP sink, so no real Claude call and no real SMTP provider was exercised. A live generation needs the subscription token, which production does not have yet (chat is `disabled`). A real mail needs the production SMTP. Neither is allowed in the run.
- **Fix**: Keep the [human] rows. Order: reinstall `deploy/` and copy the pull script first (2.7), then S-04 rows 3.8/5.6 (the token), then one live generation and a send to the owner's own address (5.8).
  - Strength: matches the run's hard limits and the dark ship.
  - Tradeoff: provider-specific behaviour (rejected recipients, rate limits) is unseen until then.
  - Confidence: HIGH — production ships with chat disabled, so nothing new is reachable there.
  - Blind spot: nodemailer `info.rejected` (a partial accept) is not surfaced.
- **Decision**: ACCEPTED — [human] rows 2.7, 5.8

### F6 — Store errors outside the typed results

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/items/[id]/share/actions.ts `context` (`previewAction`); src/core/chat/share.ts limit branch; src/app/items/[id]/share-props.ts
- **Detail**: Three places where a store error is handled badly:
  - `previewAction` can throw on a broken `share.db`.
  - In the limit case, `generation_failed` is written before `setPause`, so a failing `share.db` write would skip the pause.
  - A `share.db` error inside `chatAvailability` is logged as `chat_db=`.
- **Fix**: Filed in follow-ups/review-fixes.md with a `Trigger:` line.
- **Decision**: DEFERRED — follow-up

### F7 — Duplicated helpers between the chat and share paths

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/core/chat/turn.ts vs src/core/chat/share.ts; both routes' `readBoundedBody`; `warsawDayStart` vs `warsawMidnight`; `SUBJECT_MAX` vs `SHARE_SUBJECT_MAX`
- **Detail**: About 40 lines of runner wiring and three small helpers are duplicated.
  - Also noted in the same follow-up: `recentRecipients` reads with `.all()` and no LIMIT, and the `ADDRESS` charset is broad (not header injection).
- **Fix**: Filed in follow-ups/review-fixes.md (`Trigger:` a third use of the Claude adapter).
  - Strength: keeps the review diff small.
  - Tradeoff: the two copies can drift.
  - Confidence: MED.
  - Blind spot: none significant.
- **Decision**: DEFERRED — follow-up

### F8 — Share E2E project depends on all of chromium

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: playwright.config.ts project `share`
- **Detail**: A chromium failure skips the share cases („did not run”, and the run is red). Running the share spec alone also runs every chromium spec. Nothing is hidden, but coverage is lost for that run.
- **Fix**: Filed in follow-ups/review-fixes.md (`Trigger:` E2E in `ci-local`, or the limit case clearing its own pause).
- **Decision**: DEFERRED — follow-up

### F9 — Stale DESIGN-GAP comments

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/items/[id]/share/share-composer.tsx (DESIGN-GAP 14); src/core/mail/share-mail.ts `EYEBROW`
- **Detail**:
  - The DESIGN-GAP 14 comment said „1/3 subject column”, but the code is 3/4 (`md:col-span-3` of `md:grid-cols-4`), which is what `change.md` says.
  - The eyebrow DESIGN-GAP comment had no number, and the `change.md` row named only the composer.
- **Fix**: Comments corrected, and `change.md` row 15 now names `share-mail.ts`.
- **Decision**: FIXED — e529cc8

### F10 — Docker VM disk at 94%

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: infrastructure (Docker Desktop VM)
- **Detail**: `df -h /` inside a container showed 62.7G total and 3.6G free before the image build, 3.4G free after. The build and smoke passed. Nothing was pruned.
- **Fix**: The maintainer frees space before the ship's `ci-local` (three jobs in Docker).
- **Decision**: RECORDED — infrastructure

## Reviewer rows

- Ticked (`e529cc8`):
  - 1.5: the five words are the only `ad-ops-root` change, and no new `portalLog` line carries text.
  - 2.5: one transaction, no other track, `6f421de` names no `share.db`.
  - 3.5: generation uses every guard, no retry, the API key only in refusal checks.
  - 4.4: recipients only from the body or a chip, the source read on the server.
  - 5.4: DESIGN-GAP comments match `change.md` after F9, `requireSession` first, no `src/core` import in client files.
  - 5.5: AGENTS.md and runbook §§ 15–17 match the code, follow-ups carry `Trigger:` lines, F5–F8 closed at `803996d`.
  - 6.3: specs assert inside page regions, the seed only removes `share.db*`, no Claude or real SMTP.
- Left open:
  - CI at ship: 1.6 (job `ops-check`, line `PASS: ad-ops runs through the forced command…`), 2.6 (job `image`, `PASS: backup in the image: snapshot verified`) and 3.6 (job `image`, `PASS: portal starts the bundled Claude CLI under the server flags`). All three lines were seen locally in this step.
  - Visual: 5.6.
  - Human: 2.7, 4.5, 5.7, 5.8.

MERGE: CLEAR — no CRITICAL. Every WARNING is fixed in e529cc8 or kept as a [human] row (live generation and real mail). All suites were re-run and are green: Vitest baseline +14 files / +131 tests, E2E 41+6, smoke, image smoke, install-ops, shellcheck. The signed-in share 404 answers 404.
