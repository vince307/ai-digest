# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 1` step of run `2026-11-10-s03-s04`. Phase 1 is committed
(`4a335c1`, driver `tdd`, no redirect). The next agent must not get wrong: `fatal.ts` now exports `causeChain` (the ONE
cause walker) and `describeError`; Phase 2's `primary.ts` `errorDetail` must format `causeChain` without the `TypeError:`
prefix so the detail still starts `fetch failed: …`.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | 6 on top of `8eea528`: identity, research, plan, plan review, Phase 1 `4a335c1`, this handoff/sha docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` is not set by this step (left as `plan_reviewed`) |
| `## Progress` rows remaining | 41 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/fatal.ts` | `causeChain`, `describeError(err, redact?)`, `fatalLine` (via `describeError` for an `Error`), `installFatalHandlers` |
| `src/core/cli.ts` | calls `installFatalHandlers(process)` before `main()` |
| `src/core/blogs/feed-check.ts`, `src/core/youtube/client.ts` | transport failures name class + code/syscall (`checkFeed`, `get`); `YouTubeError` still cause-less |
| `src/core/run-fetch.ts` | summary line ends ` truncated=<n>`; config errors through `fatalLine` |
| `src/core/run-transcripts.ts`, `src/core/transcripts/chain.ts`, `src/core/run-probe-transcripts.ts` | per-video try/catch (`status=error` line, batch continues); `guarded` helpers use `describeError` |
| tests | `fatal.test.ts` (`describeError`, `fatalLine codes`, `installFatalHandlers`), `blogs/feed-check.test.ts` (`checkFeed transport errors`), `youtube/client.test.ts` (2 cases), `run-fetch.test.ts` (truncated + updated exact lines), `run-transcripts.test.ts` (`per-video failures`), `run-probe-transcripts.test.ts` (cause code) |
| `context/changes/observability-fixes/plan.md` | rows 1.1–1.4 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (stub `describeError` returning `""`, wrong `fatalLine`) | 24 failed in the 6 files; first assertion: `AssertionError: expected '' to contain 'TypeError'`; also `expected 'database is locked' to contain 'SQLITE_BUSY'`, `expected '2/2 channels ok, 0 failed; 51 new (51…' to contain 'truncated=1'`, `expected 'feed request failed (TypeError)'` vs `/ENOTFOUND/`. (Some of the 24 were sandbox-only `tsx` spawn failures, not product.) |
| GREEN: the six phase files | 110 tests pass (sandbox disabled) |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 33 files passed (baseline 33, +0); 592 tests (baseline 577, +15) |
| Deliberate break (a) `code` read without string check | red: `ignores a numeric code`; restored |
| Deliberate break (b) `client.ts` `describeError(err)` without `redact` | STAYED GREEN; restored. Meta-check: the `fail()` helper redacts the whole message again, so redact inside `describeError` is a second layer; the key tests prove the end result, not that layer |
| Deliberate break (c) per-video `catch` rethrows | red: `an exception inside one video is one status=error line…`; restored |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Inside the Bash sandbox | `tsx`-spawning tests (run-fetch/run-transcripts "real entry point"), deploy/ops, proxy, run-summarise, run-add-source tests fail only there; all pass unsandboxed |

## 4. Next command

`/10x-tdd observability-fixes phase 2`

## 5. Open

- **`[reviewer]` row 1.5** (no inspect/stack/URL in `describeError`; stored details sanitized; no test opens `data/`): left unticked.
- **`[human]` rows** (plan Progress): 5.8 reinstall `deploy/ops/`; 6.11 first live `scripts/prod-drift.sh`; 6.12 C3 threshold; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- **Docs owed to Phase 6**: `AGENTS.md` `fetch` line must mention `truncated=`; `describeError` prefixes `Error: ` on plain errors (no test pinned the old line).
- **Break (b) weakness**: plan expected red; it is redundant with `fail()`. Not a gap in behaviour.
- Phase 6 cut and follow-up bookkeeping as in the previous handoff (plan Known risks, § 4 Follow-ups).

## 6. Autonomous decisions

- **Stubs for RED**: `fatal.ts` first exported wrong-valued `describeError`/`installFatalHandlers` so the quoted RED is an assertion, not "not a function". Would change: nothing.
- **`truncated=` position**: appended after `(<n> accepted)` as ` truncated=<n>` (plan left the text to the implementer); counts channels whose `collect` report has `truncated`.
- **`checkFeed` format**: `feed request failed (TypeError ENOTFOUND getaddrinfo)` built from `causeChain` name + code/syscall only, never messages. Would change: a consumer needing messages (the test forbids body text).
- **`describeError` format**: `Name: message | <code syscall> | <deepest cause message>`. Would change: Phase 2 needing another shape (then reuse `causeChain`).
- **Manual gate, commit message, unrelated dirty paths** decided in place: planned set only, proposed message, stop after the phase.
- **change.md status** not touched (skill sets `implementing`; omitted to keep the commit to the planned set). Would change: orchestrator requiring it.
