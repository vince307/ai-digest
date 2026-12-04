<!-- PLAN-REVIEW-REPORT -->
# Plan Review: audit-batch-2026-12 Implementation Plan

- **Plan**: context/changes/audit-batch-2026-12/plan.md
- **Mode**: Deep (claims checked directly against the code by the reviewer; no sub-agent)
- **Date**: 2026-12-04
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 0 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1–F4, fixed in plan) |
| Plan Completeness | WARNING (F5, fixed in plan) |

## Grounding

Grounding: 15/15 paths ✓ (`newsletter-sends.ts`, `run-newsletter.ts`, `editions.ts`, `engine-line-fixtures.ts`, `ai-digest-run.sh`, `ai-digest-check.service`, `units.test.ts`, `run-notify-failure.ts`, `run-send.ts`, `deliver.ts`, `door.ts`, `ad-ops-root`, `list-mail.test.ts`, `journal-seam.test.ts`, `deploy/caddy/sites/ai-digest-portal.caddy`); symbols ✓ (`TimeoutStartSec=11min`, units pin `["11min"]`, budget comment 595/660 s in `mode_check`, `cmd_runs` `check:48 … newsletter:12`, `USAGE` of `run-newsletter.ts`, `LIST_STALE_MS`, `latestSent`, `editionSendState`, `createWeekMirror.sent(week, at, ownPrevious)`, `refuse` in `sendOne`, `doorLog`/`oneClick` in `door.ts`, `PORTAL_ERROR_EREs.originMismatch`/`doorFailed` and the wrapper copy in `portal_errors_line`, `CHECK_REASONS_LINE_RE` branch appending `FRIDAY_SENTENCE["edition-orphaned"]`); brief↔plan ✓ (six phases, same decisions). Progress↔Phase mapping one-to-one after the edits (13/7/7/7/10/11). Every phase has `Driver:` and `Full e2e in phase gate:`; both are right (tdd for absent behaviour in 1–5, impl for the characterization test and docs in 6; full E2E only in phase 5, the one phase that changes route behaviour; no `e2e` phase, no new browser-level risk). Phase 1 (OB-426) is first.

## Findings

### F1 — The check step's exit would raise the check's exit and mail a false alarm on rollback

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — §3 Wrapper check step and reason; row 1.3
- **Detail**: `step()` in `deploy/systemd/ai-digest-run.sh` ends with `if ((rc > WORST)); then WORST="$rc"; fi` (rc capped at 2) and deletes `OUT_FILE` before returning. `mode_check` then `finish "$WORST"`; the check unit has `OnFailure=ai-digest-alert@%n.service` and no `SuccessExitStatus`, so any non-zero exit mails „alarm kontroli”. On the previous image `newsletter check` prints the usage line and exits 2 — a plain `step newsletter-check …` would mail an alarm with `alert=no` every day of a rollback, exactly the case the plan's rollback table calls „safe”. The plan stated the intent („must not raise `WORST`”) but neither the mechanism nor a test row asserting the exit; it also said „the helper reads the capture”, which no longer exists after `step` returns.
- **Fix**: Save/restore `WORST` around the step in `mode_check`, parse the capture inside `step` via `check_alerts` keyed on the step name; row 1.3 now asserts `alert=no` and `exit=0` for `ok`, `skipped`, `predates`, `busy`, `unknown` (timeout/empty) when no other reason is set.
  - Strength: matches the existing `check_alerts`/`CHECK_ORPHANED` pattern; only `newsletter-missing` raises the exit through `RUN_REASONS`.
  - Tradeoff: a docker failure of this one step stays a printed `unknown`, not an alarm (the `older-image`/`deploy-unknown` reasons still cover a broken image).
  - Confidence: HIGH — read `step`, `check_alerts`, `mode_check`, `finish` and the unit file.
  - Blind spot: None significant.
- **Decision**: FIXED (plan.md Phase 1 §3, rows 1.3)

### F2 — `newsletter-missing` fires for a subscriber who confirms after the list run

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — §2 `newsletter check` subcommand; row 1.2
- **Detail**: Production has 0 confirmed subscribers (H-337/H-338). Friday 06:0x the list run prints `skipped reason=no_subscribers` and writes no `deliveries` row; the first person confirms at 08:00; the 09:15 check (and Saturday's, still inside 36 h) sees `confirmed=1 rows=0` → `missing` → alarm, although the list run did run. `subscribers.confirmed_at` and `editions.sent_at` are both ISO strings (`iso(now)` / `toISOString()`), so the bound is one SQL predicate.
- **Fix**: Count only subscribers with `confirmed_at <= edition.sentAt`; row 1.2 gains the late-confirmer case (`skipped reason=no_subscribers`, exit 0).
- **Decision**: FIXED (plan.md Phase 1 §2, row 1.2, decision 12)

### F3 — `send --confirm`: `T` undefined for a week-inferred uncertain edition

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 — §1 Confirm command; row 2.1
- **Detail**: `editionSendState` (`src/core/digest/edition.ts`) returns `uncertain` either from the edition's own `send_started_at` or, with that null, from `startedByTheWeek` (the previous image started a send of the week after the edition was built). The plan's `T` = „the row's `send_started_at`” is null in the second case, so `markSent(label, null)` would throw or write garbage. Guard question from the step prompt („cannot mark an edition sent that was never started”): the `uncertain` state always implies a non-null marker (own or the week's), so the guard holds once `T` is taken from the same place the state came from — `View.sendStartedAt` in `sendOne` is already `ed.sendStartedAt ?? weekRow?.sendStartedAt`. The plan also did not say the state re-read and the two writes run in one immediate transaction (as `beginSend` does), nor what `--confirm` with no label or with `--tuesday` does.
- **Fix**: `T` from the `View`; null → refused, never written; one `.immediate()` transaction; exactly one label, else usage exit 2; row 2.1 gains the week-inferred case and the usage cases.
  - Strength: reuses `view()` semantics, so `--confirm` agrees with what `send`/`check-sent` print as `uncertain`.
  - Tradeoff: a week-inferred edition is confirmed at the previous image's marker, which may predate the edition's own build by nothing more than the rule allows (`at >= builtAt`).
  - Confidence: HIGH — read `editionSendState`, `startedByTheWeek`, `view()`, the sent branch and `createWeekMirror`.
  - Blind spot: none beyond F6.
- **Decision**: FIXED (plan.md Phase 2 §1, row 2.1)

### F4 — Caddy first-line parser turns a legal address list into a daily false `mismatch`

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4 — §1 Wrapper helper; row 4.1
- **Detail**: „first token … with a trailing `{` removed” reads `a.example,` from `a.example, www.a.example {` and `https://a.example` from a scheme form — both legal Caddy site addresses — and compares them as hosts → `mismatch` → `portal-url` alarm every morning. Conversely, a wrong file path reads `unknown` with no way to tell why in `ssh ad-ops runs` (the „silent pass” side). Checked: the repo site file's first line is `{$AI_DIGEST_PORTAL_DOMAIN} {`; runbook § 16 Variant A replaces it with `<domena portalu> {`, Variant B keeps the placeholder with a mode-600 drop-in (readable: the check unit runs as root, no `User=`).
- **Fix**: parse the whole address list before `{` (commas/spaces), drop `https://` and `:443`, any address failing the host regex → `unknown cause=parse`; `ok` when the portal host equals any address, `mismatch` only when all parsed and none equal; `unknown` carries `cause=<site_file|dropin|exec|parse>`; row 4.1 gains the list, scheme and wildcard cases.
  - Strength: a parse miss can never alarm, a wrong path is named in the journal, and row 6.10 (`portal_url=ok` after the reinstall) catches it once.
  - Tradeoff: one more word on the line; `unknown` stays a notice, not an alarm.
  - Confidence: HIGH — Caddyfile address syntax and the runbook layouts.
  - Blind spot: the real server file is still unobserved (row 4.6, Known risks).
- **Decision**: FIXED (plan.md Phase 4 §1, row 4.1, Known risks)

### F5 — Two fired follow-ups not addressed

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing; Phase 6 §3
- **Detail**: `2026-11-23-wrapper-alarm-gaps` „Retry count on `send: recipients=`” has `Trigger: … the next change touching run-send.ts` (phase 2 touches it); `2026-11-13-portal-backup-watch` #1 (digest-oriented check intro) has `Trigger: … the next edit of notify-failure` (phases 1, 2, 4, 5 edit it). Neither was in research's fired/not-fired table. Deferral is justified: the first was restated by `2026-11-29-audit-m3-fixes` with the narrower trigger „edits the `send: recipients=` line” (untouched); the second was answered by the owner on 2026-11-25 (INTRO kept, „Powody:” plus sentences), which `CHECK_SENTENCE` extends.
- **Fix**: deferral with reason added to „What We're NOT Doing”; phase 6 writes both into the new follow-ups file.
- **Decision**: FIXED

### F6 — `send --confirm` during an in-flight send

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2
- **Detail**: an in-flight send also reads `uncertain`; confirming it and then seeing that send fail leaves the edition `sent` without a delivered mail. Owner-run, after checking the inbox; no run-active guard is worth the code.
- **Fix**: Known risks entry plus a runbook § 7 sentence („only while no Friday/Tuesday unit is active”).
- **Decision**: FIXED (recorded)

### F7 — Phase 1 is the largest phase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1
- **Detail**: 13 rows over store, CLI, wrapper, unit, sentences and runbook. Each piece is small and test-led; a fresh agent can finish it. The plan already names the split (engine and wrapper halves, both before phase 2) if it proves too large. Not split: the deadline favours one shippable phase.
- **Fix**: none; recorded.
- **Decision**: ACCEPTED

## Checks requested by the step prompt

- Server-side reads (OB-416): wrong or unreadable path → `unknown cause=site_file|dropin`, never an alarm; parse miss → `unknown cause=parse`; only a cleanly parsed list without the portal host alarms (F4). Not silent: the cause word is in `ssh ad-ops runs`, and row 6.10 expects `portal_url=ok`.
- Check unit timeout: 595 s today (comment in `mode_check`), +60 s (30 s step + 30 s kill-after) in phase 1, +15 s `docker exec` in phase 4 = 670 s of 780 s (`13min`); `units.test.ts` pin moves with it. Sound.
- Rollback: old image + new wrapper → `newsletter check` usage exit 2 → `predates`, and with F1 the exit stays 0; `send --confirm` on the old image is a usage error (`runSend` takes at most one argument), and rows it wrote are ordinary `sent_at` values the old image reads; the narrowed ERE and `detail` line are wrapper-only; `record-run` tokens `newsletter-missing`, `portal-url`, step name `newsletter-check` pass `^(?!sk-)[a-z0-9-]{1,40}$`.
- `send --confirm` cannot confirm a never-started edition: only `uncertain` is accepted and `uncertain` implies a non-null marker; `T` comes from that marker, null refused (F3).
- `[human]` rows: every product decision (1–6) and every DESIGN-GAP sentence has one; the OB-418 reversal of an owner decision (follow-up 6 of `2026-12-01-audit-s09-fixes`) is tagged `[human-review]` (row 5.9). No decision overturned.

VERDICT: PROCEED — approach sound and every phase independently green; four blind spots (check exit on rollback, late confirmers, `--confirm` timestamp source, Caddy address parsing) fixed in plan.md, no rethink needed.
