<!-- PLAN-REVIEW-REPORT -->
# Plan Review: digest-recipients-test-mail Implementation Plan

- **Plan**: `context/changes/digest-recipients-test-mail/plan.md`
- **Mode**: Deep (code checked inline by the reviewer, no sub-agent: every risky claim was a direct read of one file)
- **Date**: 2026-11-18
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 0 critical, 6 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F8) |
| Blind Spots | WARNING (F1, F2, F3, F4, F6) |
| Plan Completeness | WARNING (F5, F7, F9) |

## Grounding

Grounding: 23/23 paths ✓ (`run-send.ts`, `mail/smtp.ts`, `db/settings.ts`, `settings/operations.ts`, `settings/effective.ts`,
`run-settings.ts`, `app/settings/{actions,settings-props,types,copy,page,pool-form}.ts(x)`, `ad-ops-root`, wrapper and
their tests), symbols ✓ (`readMailConfig`, `isSingleAddress`, `redactor`, `CERTAIN_CODES`, `warsawDayStart`, `smtpWord`,
`readPoolRows`/`setPoolRows`, `guardStore`, `pruneVersions`, `savePromptVersion`, `FormMessage`, `SINK_REJECT_ADDRESS`,
`readSessionConfig`), brief↔plan ✓. Progress↔Phase ✓ (5 phases, 34 rows, criteria one-to-one). Every `Driver:` and
`Full e2e in phase gate:` line checked and right (P1 tdd/no, P2 tdd/no, P3 impl/yes — rendered form, P4 tdd/no — wrapper
and docs only, P5 e2e/yes after the seam-sweep phase). No `lessons.md` exists.

## Focus checks (step prompt)

- **Digest never silently lost / never double-sent**: one mail per week keeps the `send_started_at` marker and `uncertain`
  semantics; all-rejected = `EENVELOPE` (certain, marker cleared, week stays unsent and `check-sent` alarms); partial =
  marked sent, exit 1, reason. Gaps found: root wiring (F2) and older-week `stop` (F3) — both fixed in the plan.
- **`notify-failure`/`check-mail` on `MAIL_TO`**: untouched (`readMailConfig` unchanged, rows pin it).
- **Rollback both ways**: previous image's readers never enumerate keys (checked `readSettingsState`, `readPoolRows`); new
  wrapper over an old image sees no `recipients=` line (P4 rollback row); old wrapper over the new image alerts on exit 1
  (a true alert, not a false one); a partial is marked sent, so no Mon–Thu `check-sent --previous` alarm. No portal code
  maps reason words (`settings-store` occurs only in `deploy/`), so the new reasons need no UI mapping.
- **No address in logs/journal/backup meta**: counts and fixed words only; redactor masks each stored address; no meta key.
- **Test-mail cap/concurrency**: cap in one transaction, refusals not counted; no in-flight guard (F4, fixed).
- **FR-015 / `requireSession`**: three actions, session first, same core operations as the CLI ✓.
- **Settings import boundary**: `settings-imports.test.ts` forbids `summarise/input`, `settings/preview`, `chat/turn`,
  `chat/share`; the new modules reach none of them ✓ (F8 is about the engine `send` graph, not the boundary).
- **Visual gate states**: decided and written into the Phase 3 note and row 3.7 (F6).
- **PRD**: FR-013 reading (portal test needs a saved list, portal SMTP copy) is a product narrowing, named by `[human]` 3.6;
  defaults named by 3.5. Not overturned: they follow from `portal.env` holding no `MAIL_TO`. FR-014 met by
  `effectiveRecipients`; login address stays server-only; PRD's open TODO on alerts is respected (alerts stay on `MAIL_TO`).

## Findings

### F1 — Friday reason greps would read a deleted capture file

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Key Discoveries; Phase 4 § 1
- **Detail**: The plan says „`step` leaves the output in `$OUT_FILE`” and greps „after `step send`”. In
  `deploy/systemd/ai-digest-run.sh` `step` ends with `rm -f "$OUT_FILE"; OUT_FILE=""`; `daily_alerts` works only because
  `step` calls it before that. A grep after `step` reads nothing and the reasons are never recorded. Also the
  `rejected=` regex `.* rejected=[1-9][0-9]*( |$)` could match inside the free-text `response="…"`.
- **Fix**: `friday_alerts "$name" "$rc"` called inside `step` beside `daily_alerts`, before the `rm`; ` rejected=<n>` is
  the last word of the `sent` line and the regex is anchored at `$`.
- **Decision**: FIXED (Key Discoveries, Phase 1 § 5, Phase 4 § 1)

### F2 — `send` would read the store through `process.env`, whose root may be unset

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 §§ 4–5
- **Detail**: `defaultRunSendDeps` sets `env: process.env`; `settingsDbPath(env)` resolves only `AI_DIGEST_ENGINE_ROOT` /
  `AI_DIGEST_ROOT`. A CLI `send` from the repo (root resolved from the repo, no env var) would find no store and quietly
  mail `MAIL_TO` — the silent loss the slice exists to prevent. `run-summarise.ts` avoids it by passing
  `{ AI_DIGEST_ROOT: root }`.
- **Fix**: `recipients({ AI_DIGEST_ROOT: deps.root, MAIL_TO: deps.env.MAIL_TO })`; a null root is `unreadable`, never
  `absent`; a test row with no root in `deps.env`.
- **Decision**: FIXED

### F3 — Partial send of an older week: `stop` unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 5
- **Detail**: `runSend` stops before the current week when an older week returns `stop: true`. The plan sets the partial
  week's code to 1 but not `stop`; copying the failure branches would skip the current digest.
- **Fix**: partial returns `{ code: 1, stop: false }`; a test row.
- **Decision**: FIXED

### F4 — Test mail has no in-flight guard

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §§ 3–4, Phase 3 copy
- **Detail**: The cap transaction counts, but two clicks (or a click during an `uncertain` wait) send two mails; the
  `busy` result existed only for `SQLITE_BUSY`. Also `claimTestMailSlot(…, dayStart: string, …)` against
  `warsawDayStart`, which returns a `Date`.
- **Fix**: process-local in-flight flag → `busy` without claiming the cap; copy „Mail testowy jest już wysyłany. Poczekaj na
  wynik.”; the slot keyed by `warsawDate(now)`; a concurrency test row. Cross-process duplicates stay bounded by the cap
  (Known risks).
- **Decision**: FIXED

### F5 — `[human]` 4.10 cannot be read through `ssh ad-ops runs`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 Manual, Progress 4.10
- **Detail**: `deploy/ops/ad-ops-root` `cmd_runs` keeps only `^run: mode=<m> ` lines (plus `portal:`/`pull:`); a
  `send: recipients=…` line never shows there.
- **Fix**: 4.10 reads the friday step exit and reasons in `ssh ad-ops runs`, the `send:` lines in the server journal (the
  maintainer), and the inboxes. 4.11 (`portal: test_mail=`) holds after the reinstall.
- **Decision**: FIXED

### F6 — Visual gate states without a method

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 [visual] row, Implementation Note
- **Detail**: „failed / SMTP not configured / store unavailable” were left to „matching env/file state”; „uncertain” was
  missing from the state list.
- **Fix**: written into the note: one scratch root (an E2E run root with its session), visual portal on 3101 with the E2E
  env; failed = a list of only `SINK_REJECT_ADDRESS` (all RCPT refused → `EENVELOPE`, through the product); uncertain =
  restart with `SMTP_PORT` on a dead port; SMTP not configured = restart without `SMTP_HOST` (`readSessionConfig` needs no
  SMTP, the session survives); store unavailable = a non-database `settings.db` in the scratch root only, never `data/`.
- **Decision**: FIXED

### F7 — Anonymous Server Action spec has no pattern to reuse

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 § 1
- **Detail**: No spec in `tests/e2e/` posts a `Next-Action` header; „reuse the existing gate pattern” points at nothing.
- **Fix**: spec the request (`POST /settings` with a `Next-Action` header, no redirect follow, answered by the proxy, sink
  empty) and say `requireSession` itself is the Phase 3 unit row.
- **Decision**: FIXED

### F8 — `recipients.ts` reusing `effective.ts` `isBusy`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 § 4
- **Detail**: `isBusy` is private and typed on `SettingsState`; importing `effective.ts` pulls `summarise/agent` (the SDK) and
  `defaults.ts` into the `send` command's module graph.
- **Fix**: a small exported busy-fault helper in `src/core/db/settings.ts` (or a generalised `isBusy`).
- **Decision**: FIXED (as guidance in the contract)

### F9 — Follow-ups triggered by S-09 or by edited files

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 4
- **Detail**: Checked every archived `Trigger:`. Included: filters-prompts-model 11 (p1) and 13 (p3); 14 correctly not
  triggered. Team-summary-share „recent-recipients” (Trigger: „S-09 (settings, default recipients)”) — deferral convincing
  (different audience, in „What We're NOT Doing”) but its file had no re-deferral line. Portal-proc-lookup § 1 (Trigger: an
  edit of `ai-digest-run.test.ts`, which P4 edits) is already fixed in code (`made[]` in `afterAll`). Add-source „feed
  autodiscovery” `Trigger: S-09` is the old roadmap numbering (blog-post-summaries), already re-deferred there.
  Automatic-friday-run #13 and audit-fixes #8/#10 are closed or not triggered (`step`/`HARDEN` unchanged).
- **Fix**: P4 seam sweep writes the re-deferral and the „closed in substance” lines.
- **Decision**: FIXED

### F10 — Phase 1 size and E2E retry vs cap

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1; Phase 5
- **Detail**: Phase 1 is the heaviest (six changes, nine test files) but coherent; under `CI=1` Playwright retries could
  meet the cap of 5 (two test mails per attempt).
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1–F9 (in `plan.md`) · Accepted: F10 (`## Known risks`) · Dismissed: none. Verdict after fixes: SOUND.

VERDICT: PROCEED — the approach (one settings key, never-throwing effective read, one test-mail operation with two entries) fits the codebase; the six warnings were wiring and wording gaps, now fixed in plan.md.
