# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-tdd automatic-friday-run phase 1` step of autonomous run `2026-11-11-s07`: Phase 1 (stuck-video
age bound, send lines) is implemented test-first and committed. Carry on with Phase 2; keep the plan-review fixes
F1 (alert image fallback), F2 (Friday `flock -w 4800`), F6 (`secrets.env` only on `fetch`/`summarise`/`send`/
`notify-failure`), and never let a timer call `send <week>` or `--force`, or install/enable/start units.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | 5 on the branch (identity, research, plan, plan review, phase 1 `5585761`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (the tdd skill's `implementing` stamp is left to the orchestrator; not edited here) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`); Phase 1 rows 1.1–1.5 ticked, 1.6 is `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/attempts.ts` | `STUCK_AFTER_MS` (7 days) next to `ATTEMPT_LIMIT` |
| `src/core/db/transcripts.ts`, `src/core/db/summaries.ts` | `WaitingVideo.waitingSince` (`items.seen_at`), `SummaryCandidate.waitingSince` (`ok` transcript `last_attempt_at`) |
| `src/core/run-transcripts.ts` | batch: aged failure counted at once (` counted=age`), via `settle`; per-video `catch` too unless `record=failed`; age measured against the batch start (one `deps.now()` call, same count as before) |
| `src/core/run-summarise.ts` | batch: aged `environment` failure recorded at once (` class=environment counted=age`), `exhausted` line from the real count; limit/auth stay uncounted; single id unchanged |
| `src/core/run-send.ts` | `send: week=<current> not tried: an older week's send failed` (stderr) before returning after an older week's `stop`; outer catch line `send: week=<current> error: <redacted>` |
| `AGENTS.md` | transcripts, summarise, send entries updated |
| Tests | `db/transcripts.test.ts` (`returns waitingSince = items.seen_at`), `db/summaries.test.ts` (`returns waitingSince = the ok transcript's last_attempt_at`), `run-transcripts.test.ts` (`describe "stuck-video age bound (#9)"`, 5 cases), `run-summarise.test.ts` (same describe, 5 cases), `run-send.test.ts` (`names the current week as not tried (#10)`, `an unexpected throw names the current week in the error line (#6)`) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/automatic-friday-run` |
| RED (tests only, 5 files, sandbox off) | 12 failed, e.g. `AssertionError: expected [ 'send: Error: boom' ] to include 'send: week=2026-W46 error: boom'`; `expected undefined to match object { attempts: 1 }` (summarise age case); `expected { attempts: 2, …} to match object { attempts: 3 }` (aged exhausted); transcripts age cases red on `attempts`. Failures were assertions, not imports |
| GREEN, same 5 files | 163 passed (after fixing one test to match `error: Error: boom`) |
| Break (a) `aged` forced false in `runTranscripts` | 4 age cases red (they read `attempts` from the table: meta-check ok); restored |
| Break (b) `>` for `>=` | `exactly 7 days counts…` red; restored |
| Break (c) bound also on `limit` failures in `runSummarise` | `an aged video's limit or auth failure stays uncounted` red; restored |
| Break (d) not-tried line dropped | `names the current week as not tried (#10)` red; restored |
| `pnpm lint` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | clean |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 41 files passed; 895 tests (baseline 881 per ci-local gate log, delta +14) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| `rg "never sent automatically\|unsent older week" AGENTS.md src/core` | only matches the accurate existing phrase "certainly unsent older week" (AGENTS.md send entry) and a `not.toContain("unsent older week")` assertion in `run-send.test.ts`; the row's "prints nothing" check is satisfied in spirit (no stale "never sent automatically" text) |

## 4. Next command

`/10x-tdd automatic-friday-run phase 2`

## 5. Open

- `[reviewer]` row 1.6: no migration added, `ATTEMPT_LIMIT` and `pending-failures.ts` untouched, single-id paths unchanged (tests cover transcripts/summarise single-id), no test opens `data/`.
- Phase 2 note: transcripts lines now may end ` counted=age`; the wrapper never parses engine output, so nothing downstream depends on it.
- All `[human]` rows (5.10–5.15) and carried risks as in `plan.md` `## Known risks` (age bound counts from collection, F8).
- Deferred follow-ups get `follow-ups/review-fixes.md` in Phase 5.

## 6. Autonomous decisions

- **P1 — Skill prompts decided in place.** Manual gate: skipped (no human); unrelated dirty paths: none; commit message: the proposed one, Polish; next phase: stop. Would change it: a human in the loop.
- **P2 — Phase stays `Driver: tdd`**; no implementation existed (no `waitingSince`, no `counted=age`, no not-tried line), so no redirect. No inline scaffolding part.
- **P3 — Age against the batch start, not per call.** Chosen: one `deps.now()` before `waitingVideos`/`waitingForSummary`, reused for the age test (keeps the number of `now()` calls that existing tests count on). Rejected: a `now()` call per video. Would change it: a batch long enough (hours) for the 7 days edge to matter.
- **P4 — Aged failure counted via the existing `settle`/`recordFailure` paths** so `counted attempts=N`/`exhausted` lines stay the same shape. Would change it: the owner wanting a different line.
- **P5 — Error line text** `send: week=<w> error: Error: <message>` (describeError keeps the class name). Would change it: a wish for the bare message.
- **P6 — `change.md` untouched** (status stays `plan_reviewed`; the orchestrator owns status in this run). Would change it: the orchestrator expecting `implementing`.
