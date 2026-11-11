# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-tdd audit-fixes-batch phase 1` step of run `2026-11-11-audit-fixes-s09`: Phase 1 is committed
(`864da68`), rows 1.1–1.5 ticked, 1.6 is `[reviewer]`. Next is Phase 2 (`Driver: tdd`). Phase 4's classifier reads the new
lines: ` record=failed | <cause>` (transcripts, summarise) and `video=<id> count=failed | <cause>` — keep these texts.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | 4 docs commits + `864da68` (`fix(audit-fixes-batch): … (p1)`) + this handoff/Progress docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the implement skill's status move is the orchestrator's) |
| `## Progress` rows remaining | 43 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-transcripts.ts` | `settle` guarded per id (`count=failed`); catch line ` record=failed \| <cause>`; an unrecorded failure is neither pending nor a pass; a video already stored before the throw is not held; open-db via `describeError` |
| `src/core/run-summarise.ts` | per-video `try` around `summariseOne` (`databaseFailure`: `failed class=environment record=failed \| <cause>`, held as environment failure, counts for `failed` and the streak); guarded `settle` and aged `recordFailure`; open-db via `describeError` |
| `src/core/run-build-digest.ts` | uncertain-week line (`send started at <ts> not confirmed; nothing added (run send to check)`); open/build catches via `describeError` |
| `src/core/run-send.ts`, `src/core/run-check-sent.ts` | open-db catch via `describeError` only |
| `src/core/test-fault-db.ts` | test helper `faultyDb(db, fail)`: Proxy over a real `Db` whose prepared statements throw on demand |
| `src/core/run-{transcripts,summarise,build-digest,send,check-sent}.test.ts` | new cases (14 added, 1 changed: the DG-4 `send_started_at`-only case) |
| `AGENTS.md` | transcripts, summarise, build-digest entries name the new lines |
| `context/changes/audit-fixes-batch/plan.md` | Progress 1.1–1.5 ticked with `864da68` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| RED (before the runner edits), 15 failing cases in the five files, all assertions, all other tests passed | e.g. `AssertionError: expected { itemId: 'vid00000001', … } to match object { status: 'blocked', attempts: +0 }` (`attempts: 1`, EF-1); `expected 'cannot open http://***@h/x' … to deeply equal TypeError: cannot open http://***@h/x \| SQLITE_CANTOPEN` (DG-3); `expected 'video=vid00000001 status=error detail=…' to contain ' record=failed \| '` (RT-3); `expected 'threw: Error: disk I/O error' to be 1` (RT-2, EF-5; the helper turns a rejection into a value); `already sent; nothing added` vs `send started at … not confirmed` (DG-4) |
| GREEN: the five runner test files | 5 files, 164 tests passed |
| Break 1: `unrecorded` back into the pass branch | red: EF-1 case only; restored. Meta-check: only the EF-1 case sees it, as designed (the older `record=failed over an older failing row` case never covered a pending failure plus no later pass) |
| Break 2: summarise per-video `try` removed (rethrow) | red: 3 cases (save throws, item `recordFailure` throws, three in a row); restored. Meta-check: the aged and settle cases stay green because their own guards are separate; that is correct |
| Break 3: both `settle` guards rethrow | red: 4 cases (transcripts settle normal and aged, summarise settle, summarise item `recordFailure`, which reaches the same path); restored |
| Break 4: DG-4 line forced to `already sent` | red: the `send_started_at`-only case; restored. Meta-check: the plain `sent_at` case stays green, so the break is specific to the uncertain row |
| `pnpm lint` | OK, no warnings |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 45 files passed, 973 tests (baseline 45 files / 959 tests, +14 tests, +0 files) |
| `pnpm build` | OK |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off, no smoke in the profile |
| Hooks (PostToolUse, Stop) | fired on edits; nothing outstanding at the commit |

## 4. Next command

`/10x-tdd audit-fixes-batch phase 2`

## 5. Open

- Manual row 1.6 `[reviewer]`: no migration; `ATTEMPT_LIMIT`, rule R, `STUCK_AFTER_MS`, `stopped:` texts unchanged;
  open-db still exit 2; single-id paths unchanged; no test opens `data/` (all use temporary roots).
- Phase 2 note: `run-send.ts` open-db line already moved to `describeError` here; Phase 2's send tests should not
  re-expect the old message-only form.
- Human checklist (plan Phase 6): 6.9 reinstall `deploy/` only after `scripts/prod-verify.sh <merge sha>` exit 0,
  Saturday–Wednesday, never Friday 05:00–09:15, no unit running; 6.10 first daily run with the new wrapper; 6.11 first
  Friday check; 6.12 the Mon–Thu check rule (`check-sent --previous`) against the owner's 5.15.
- Known risks and deferred follow-ups: as in the plan (`## Known risks`) and Phase 6 (`follow-ups/review-fixes.md`
  with `Trigger:` lines, including `Trigger: S-09 blog-post-summaries` for the classifier/`runFetch` coupling).
- No `lessons.md` in the foundation folder.

## 6. Autonomous decisions

- **TDD gate: implementation absent, driver stays `tdd`.** The catches, the EF-1 branch and the DG-3/DG-4 lines did not
  exist (15 RED assertions). Would change: none.
- **Test seam: `faultyDb` Proxy helper** (`src/core/test-fault-db.ts`) instead of adding store injection to the
  runner deps, so runner signatures and the CLI stay unchanged. Rejected: faking `now()` call counts (cannot reach
  `countAttempt`/`save`). Would change: a reviewer preferring store injection.
- **Summarise database failure is held (rule R) like an environment failure**, with the reason `database write
  failed: <cause>`; it counts toward `failed` and the 3-in-a-row streak, so a broken database stops the batch with the
  existing `stopped:` line. Rejected: counting it as an item failure (would spend an attempt on a video whose summary
  was fine). Would change: the owner wanting DB write errors never to touch attempts.
- **Transcripts: a failure whose row `attempt()` already stored before the throw is not added to `pending` or settled**
  (plan: "the caught video is not added to `pending`"). Side effect: such a blocked row is not counted later in that
  batch; the next run decides. Would change: counting it at once for aged videos.
- **Aged summarise `recordFailure` failure prints `count=failed | <cause>`** after the already printed `failed … counted=age`
  line (not a second `record=failed`), and keeps the attempts from the outcome. Would change: none.
- **Commit type `fix`**: production code dominates the diff. Docs (Progress shas, this handoff) in a follow-up
  commit, since a row cannot cite the sha of its own commit and amending is forbidden.
- **Skill prompts decided in place** (manual gate, how to proceed, commit message, dirty paths): committed only the
  planned set, stopped after Phase 1.
