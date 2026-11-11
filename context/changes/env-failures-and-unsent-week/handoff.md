# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-tdd` Phase 3 step of run 2026-11-11-fix-env-unsent. Phases 1 (`eb699ab`), 2 (`5285b6e`) and 3 (`7c142c7`) are committed; Phase 4 (`impl`) is untouched. The next agent must not change the send behaviour, rule-R code or the explicit `send <week>` path; Phase 4 is bookkeeping and the seam sweep.

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | docs commits + `eb699ab` (P1) + `5285b6e` (P2) + `7c142c7` (P3) + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`); 1.1–1.5, 2.1–2.5, 3.1–3.6 ticked; 1.6, 1.7, 2.6, 3.7 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/digests.ts` | `DigestStore.unsentOlder(week)` returns `{ week, sendStartedAt }[]` ascending |
| `src/core/run-send.ts` | `runSend` loops older weeks (auto only) then the current week through `sendOneWeek`; lazy one-time `verify()` (`ensureVerified`); worst exit code wins; `stop` on verify/sendMail/markSent failure; no `unsent older week` line any more |
| `src/core/db/digests.test.ts` | `unsentOlder` case returns markers |
| `src/core/run-send.test.ts` | 9 new `automatic path` cases (order, uncertain alarm, stop on 550, lost reply, compose skip, not built, already sent, verify once, explicit untouched); fake server gained `mode.rcptRejects` (count); `W44` constant; old "reports an older unsent week" case replaced |
| `AGENTS.md` | `send` entry: catch-up rule, `uncertain` alarm, stop, exit codes |
| `context/changes/env-failures-and-unsent-week/plan.md`, `handoff.md` | Progress rows 3.1–3.6, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests only; no stub needed, the store returns strings and `runSend` never sends older weeks) | 9 failed / 58 passed. `AssertionError: expected [ 'AI Digest W46 ' ] to deeply equal [ 'AI Digest W44 ', …(2) ]`; store: `expected [ '2026-W43', '2026-W44', '2026-W46' ] to deeply equal [ { week: '2026-W43', …(1) }, …(2) ]`; also `expected +0 to be 1`, `expected [] to have a length of 1 but got +0` |
| GREEN: digests + run-send tests | 67 passed (sandbox disabled) |
| Deliberate breaks (each restored) | (a) as planned (skip the `sendStartedAt` check, here: refuse only on `sentAt`) stayed GREEN: `beginSend` in auto mode also returns `uncertain`, a second guard. Strengthened by sending older weeks in explicit mode: uncertain case and lost-reply case red. (b) continue after an older failure: first run with `rcptReject` stayed green (the current week fails too, no mail either way); strengthened with `mode.rcptRejects = 1` (only W45 fails): 550 case and lost-reply case red; meta-check: the case counts the server's received messages and `sent_at`, not output lines. (c) `ORDER BY week DESC`: order case and store case red. (d) `verify()` per week: verify-once case red |
| Docs break (3.5) | stale `never sent automatically` phrase put back: `grep -c "unsent older week=\|never sent automatically" AGENTS.md` = 1 (caught), restored = 0 |
| `pnpm lint`; `next typegen && tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox disabled) | 41 files passed (baseline 41, +0), 879 tests (baseline 849; P1 +10, P2 +12, P3 +8: 9 new, 1 replaced) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |

## 4. Next command

`/10x-implement env-failures-and-unsent-week phase 4`

## 5. Open

- Reviewer rows: 1.6 dead-proxy live check (copied database, absolute scratchpad root, never `data/`); 1.7; 2.6; 3.7 (explicit `send <week>` branch unchanged: `sendOneWeek` with mode `explicit`; no real SMTP host; no test opens `data/`); 4.6.
- Human checklist (Phase 4): 4.7 stuck-only-queue residual risk; 4.8 env failures stop after 3 in a row; 4.9 rule R under partial outages, single id, SE-1 order (uncertain older week alarms without blocking later weeks; first certain-send failure stops; uncomposable older week skipped with exit 2).
- Phase 4 follow-ups (`follow-ups/review-fixes.md`, 5 `Trigger:` lines); Closed lines for failed-item-retries #1/#6/#9 and digest-email-delivery #4/#5.
- `runSend` still has an outer `catch` that returns 2 for an unexpected throw inside a week, even after older weeks were sent; `worst` is then not merged (the sent weeks stay sent).
- No lessons file in the foundation folder.

## 6. Autonomous decisions

- Manual confirmation gate, commit message, "next phase" and unrelated-dirty-path prompts decided in place: committed the planned set only, skill-proposed message, stopped after Phase 3. Driver stays `tdd` (no older-week sending or `sendStartedAt` in `unsentOlder` existed). No mixed-phase question: the whole phase is testable.
- Break (a) and (b) were strengthened as described in §3 rather than left un-ticked; row 3.3 carries the annotation. Would change: a reviewer wanting the literal planned break kept.
- The older-week uncertain alarm reuses `refuse()`, so the line is `send: week=<w> uncertain: a send started at … was not confirmed; check the inbox, then run send <w>` on stdout (same as the current-week one), for S-07's failure mail. Would change: S-07 wanting stderr or a distinct prefix.
- A refusal on an older week (uncertain, or already sent by a race) never stops the run; only verify/sendMail/markSent failures do.
- `change.md` status not touched.
