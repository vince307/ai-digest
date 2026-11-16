<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: item-chat Implementation Plan

- **Plan**: context/changes/item-chat/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-16
- **Verdict**: NEEDS ATTENTION (1 CRITICAL fixed in `46c721d`; warnings fixed or deferred with Trigger lines)
- **Findings**: 1 critical, 5 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (small harmless drifts, F8) |
| Scope Discipline | PASS |
| Safety & Quality | FAIL before the fix (F1), PASS after |
| Architecture | PASS |
| Pattern Consistency | WARNING (F2, F4) |
| Success Criteria | PASS |

## Suites re-run by the reviewer (slice tree, then again after the fixes)

| Suite | Before fixes (`aea263c`) | After fixes | vs contract baseline (81 files / 1811 tests, e2e 26) |
|---|---|---|---|
| `pnpm lint`, `pnpm format:check` | OK | OK (after `prettier --write` of `actions.ts`) | |
| `next typegen` + `tsc --noEmit` | OK | OK | |
| Vitest (sandbox off) | 90 files / 2001 tests | 90 / 2003 | +9 files / +190 before, +9 / +192 after (2 new cases: `actions.test.ts` disabled-chat refusal, `route.test.ts` 415) |
| `pnpm build`; `portal-local.sh smoke 3100` | OK; `portal-local: ok` | OK; `portal-local: ok` | |
| `pnpm exec playwright test` | 33 passed | 33 passed | 26 + 7 (6 serial chat tests + 1 anon) |
| shellcheck (AGENTS.md command) | exit 0, no output | unchanged files | |
| `install-ops.test.sh` in Docker | `PASS: systemd units installed and verified`, `ALL PASSED` | unchanged files | |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | `PASS: portal healthy under the server flags`, `PASS: portal starts the bundled Claude CLI under the server flags`, `ALL PASSED` | unchanged image inputs except `src/` copy/route | |

Extra proof: `scripts/portal-local.sh serve 3100` with the repo `.env` holding `CLAUDE_CODE_OAUTH_TOKEN` answered `/api/health/ready` with `chat=disabled` (Next copies `.env` into the standalone tree; `portal-local.sh` removes it and unsets the token).

## Deliberate breaks re-executed by the reviewer

| Driver | Break | Result |
|---|---|---|
| tdd (p1) | `runBackup` creates an empty `chat.db` when absent | red: „without chat.db the file set … chat_db=absent” and „writes exactly the fixed file set …”; restored 8/8 |
| impl (p4/p5) | `text-red-500` in `message-list.tsx` | red: `ui-literals.test.ts` „has no literal colours …”; restored |
| e2e (p6) | `chatAvailability` ignores `runActiveMarker` | red: run-active test, expected „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”; 6 passed; restored |
| review fix F1 | drop the `chatMode` refusal in `createThreadAction` | red: expected `{ ok: true, threadId: 1 }` to equal `{ ok: false, reason: 'unavailable' }`; restored |
| review fix F2 | disable the content-type check in `POST` | red: „answers 415 …”; restored |
| review fix F3 | `beforeAll` expects `chat=enabled` | red: first chat test fails on the pattern, 5 did not run; restored |

## Hard-safety answers

- No test/E2E/smoke path reaches the subscription: `chatQueryFor` returns null without a token; `fakeAccepted` needs `AI_DIGEST_CHAT_FAKE=1`, an absolute `AI_DIGEST_E2E_DIR` and the engine root strictly inside it (`relative()`, prefix trick rejected); `portal-local.sh` serve and smoke `env -u` the token and `ANTHROPIC_API_KEY`, use a temporary `CLAUDE_CONFIG_DIR` and delete the standalone `.env`; the image smoke runs the CLI with no token on an internal network. The one gap (a reused local server on 3102) is closed by F3.
- Marker and windows: checked at start (`chatAvailability`), the marker is polled every 15 s mid-turn; windows open 10 min before each timer and `TURN_MAX_MS` is 5 min, so a turn cannot reach a run. Values match `deploy/systemd/` (`OnCalendar` 03:30, 05:00, Fri 06:00/07:30, Fri 09:15; stale ages = `TimeoutStartSec` + lock wait).
- Limit never retried: `agent.ts` returns `limit` once (break 2.3 proved it); the client has no retry, timer or reconnect.
- `ANTHROPIC_API_KEY`: presence checks only (`guards.ts` `chatAvailability`, `chatMode`); the child env is the five-name allowlist (`Options.env` replaces `process.env`).
- The portal writes only `chat.db` (`openDatabase(path, chatMigrationsDir)`); `ai-digest.db`/`runs.db` stay behind the read-only openers.
- Readiness: `chat=` is appended after `ready` is computed, never in `problems`; the fixture rows prove `ad-ops-root`, the wrapper parser and `prod-verify.sh` ignore it, so neither the installed nor an older `prod-verify.sh` exits 1/3 for it.
- No token: no Claude child, pane shows „niedostępna”, `chat=disabled`, `ready` unchanged — and, after F1, no `chat.db` is created.
- Container flags (`--memory 1g`, `--tmpfs /home/node`, `CLAUDE_CONFIG_DIR`): `PORTAL_FLAGS` lives in the installed wrapper, so they **ship only with the maintainer's reinstall** (row 1.8). The new image under the old installed flags is compatible while chat is disabled (no CLI spawn; the readiness binary lookup is read-only); the token is added only after the reinstall (rows 3.8–3.9).
- Migration: `chat.db` own track, `user_version` 1, proof tests in `chat.test.ts` (fresh file, absent-file readers create nothing, `DB_TOO_NEW` at 2); the previous image never opens it; backup and home pull handle presence and absence (tests); the installed old publisher/pull refuse an extra file, which is why F1 was CRITICAL.

## Findings

### F1 — „Nowy wątek” creates `chat.db` while chat is disabled, breaking the installed nightly backup

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/app/items/[id]/chat/actions.ts` `createThreadAction`; `thread-picker.tsx` „Nowy wątek” button
- **Detail**: The plan's compatibility argument is that `chat.db` appears only with the first turn, which needs the token, which comes after the reinstall. But `createThreadAction` called `createThread` → `writeHandle` → `openDatabase` with no chat check, and the button was enabled in the `disabled` state. One click in production after the deploy (token absent, old wrapper and pull script installed) creates `data/chat.db`; the next nightly `runBackup` (new image) stages it and the installed `publish_backup` (`SNAP_FILE_RE` without `chat`) refuses the snapshot (`unexpected staged file`), and so would the old home pull script.
- **Fix**: `createThreadAction` answers `unavailable` when `chatMode(process.env) === "disabled"` (checked after the session, before any store call); the picker disables „Nowy wątek” via `canCreate={availability.state !== "disabled"}`; test „createThreadAction refuses while chat is disabled and never creates chat.db”.
- **Decision**: FIXED (`46c721d`)

### F2 — the streaming POST route had no CSRF check beyond SameSite=Lax

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/app/api/items/[id]/chat/route.ts` `POST`
- **Detail**: Server Actions get Next's Origin check; the route parsed any content type with `request.json()`, so a `text/plain` form post from a same-site sibling subdomain (Lax is site-scoped; the VPS's Caddy is shared) could start turns and spend the budget and subscription.
- **Fix**: after the session check, anything but `content-type: application/json` answers 415 (a JSON content type cross-origin needs a CORS preflight the route never answers); route test added; the client already sends the header.
- **Decision**: FIXED

### F3 — a reused local E2E server could run chat turns on a real token

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `playwright.config.ts` `reuseExistingServer: !process.env.CI`; `tests/e2e/item-chat.spec.ts`
- **Detail**: Only `portal-local.sh` scrubs the token; a server already on 3102 is reused without it. `reuseExistingServer` belongs to `/10x-e2e-setup` (contract), so the guard goes into the spec.
- **Fix**: `test.beforeAll` reads `/api/health/ready` and requires `chat=fake` before any chat test.
- **Decision**: FIXED

### F4 — Phase 5 copy without DESIGN-GAP comments; stale track comments

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `composer.tsx`, `message-list.tsx`, `chat-pane.tsx` `END_ANNOUNCEMENT`; `next.config.ts` comment; `AGENTS.md` (Project Structure, Database access)
- **Detail**: „Twoje pytanie”, „Propozycje pytań”, „Wyślij”, „Wygeneruj ponownie”, „Limit rozmów” and the end announcements had no DESIGN-GAP comment or `change.md` row; `next.config.ts` said „three tracks”, `AGENTS.md` „both migration tracks” and omitted `chat.db` from the previous-image sentence.
- **Fix**: DESIGN-GAP 9 comments + `change.md` row 9; comments and AGENTS.md updated.
- **Decision**: FIXED

### F5 — chat failures leave no journal line

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `src/core/chat/turn.ts` `runChatTurn`; `route.ts` `.catch`
- **Detail**: `ChatOutcome.reason` is never logged; `auth`, spawn errors and throws are visible only in the pane. Needs an `ad-ops-root` allowlist word too (ops script change).
- **Fix**: bounded `portal: chat_turn=<status> reason=<word>` line + allowlist word · Strength: makes row 5.6 diagnosable · Tradeoff: touches the installed ops script (reinstall) · Confidence: MED — pattern exists for `request_error` · Blind spot: journal volume.
- **Decision**: DEFERRED → `follow-ups/review-fixes.md` F5 (Trigger: before row 5.6)

### F6 — a bad `chat.db` takes down the whole item page

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `src/app/items/[id]/page.tsx` `chatProps`; `src/core/db/chat.ts` `readHandle`
- **Detail**: Unguarded reads; a corrupt or newer `chat.db` (`DB_TOO_NEW` after a future rollback) throws in the page. Not reachable today (one track version, the previous image never opens it).
- **Fix**: degrade the pane to „unavailable” on a store error · Strength: matches the read-only tolerance policy · Tradeoff: new state and copy · Confidence: HIGH · Blind spot: busy handling in WAL.
- **Decision**: DEFERRED → follow-up F6 (Trigger: chat migration 0002)

### F7 — smaller hardening (pin, hard deadline, rename/pin item scoping, body cap, item-page locator, time helpers)

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `scripts/image-smoke.sh` (`version 2.1.322` pin), `turn.ts` `TURN_MAX_MS`, `actions.ts` rename/pin, `route.ts` body, `tests/e2e/item-page.spec.ts` `.first()`, `guards.ts` `warsawClock`
- **Fix**: see follow-up F7.
- **Decision**: DEFERRED → follow-up F7

### F8 — harmless contract drifts

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/app/items/[id]/chat/types.ts`, `actions.ts` `stopTurnAction`, `route.ts`, `scripts/image-smoke.sh`
- **Detail**: `ChatPaneProps.selected.turns` instead of `messages`, `until` preformatted `HH:MM`; `stopTurnAction` does not revalidate (client refreshes); the route leaves `readItem` to `runChatTurn` (unknown item → `no_context` frame, not 404); the smoke loads `src/core/chat/agent.ts` through tsx, so it proves the binary and flags, not the traced bundle (the E2E run proves the bundle). `countTurnsSince` moved from user to assistant rows in p2 — all callers consistent. The registry moves (p5 `active-turn.ts`, p6 `globalThis` slot) left no stale copy or comment.
- **Decision**: ACCEPTED

### F9 — the E2E limit test leaves a one-hour `chat_pause` in the E2E root

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `tests/e2e/item-chat.spec.ts` (limit test)
- **Detail**: The visual gate reuses an E2E-seeded root; after a full suite every turn there shows „paused”. Seed a fresh root (or capture the paused state last).
- **Decision**: RECORDED in handoff §5 for the visual gate

## Reviewer rows

Ticked: 1.6, 2.5, 2.6, 3.6 (the runbook names the fake variables only to say they never go to `portal.env`; `ai-digest-run.test.ts` asserts the wrapper never passes them), 4.4 and 5.4 (after F4), 6.4 (after F3). Left open as `(CI at ship)`: 1.7 (`scripts/ci-local.sh --log <ship sha> ops-check`: `PASS: systemd units installed and verified`, `ALL PASSED`) and 3.7 (`--log <ship sha> image`: `PASS: portal healthy under the server flags`, `PASS: portal starts the bundled Claude CLI under the server flags`, `ALL PASSED`); both lines were seen in the reviewer's local runs.

WARNING (not a finding against the code): a live chat turn needs the subscription and was not run by any phase or by this review; it stays the `[human]` rows 5.6 and 3.10.

MERGE: CLEAR — the one CRITICAL (F1) is fixed and break-proved, every automated criterion re-run green, remaining warnings are follow-ups with Trigger lines
