# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-impl-review` step of run 2026-11-11-fix-env-unsent. Review done, one critical and one warning fixed in `5dee094`, verdict `MERGE: CLEAR`. The next agent must not skip the ship CI row 4.6: the gate log must show 41 files / 881 tests.

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | docs + P1 `eb699ab` + P2 `5285b6e` + P3 `7c142c7` + P4 `433c1c6` + review fix `5dee094` + impl-review docs commit (see `git log main..HEAD`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 4: 4.6 `[reviewer] (CI at ship)`, 4.7-4.9 `[human]` (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/env-failures-and-unsent-week/reviews/impl-review.md` | review report, ends `MERGE: CLEAR — …` |
| `src/core/summarise/agent.ts`, `agent.test.ts` | F1: error subtype decides the class before `is_error` (`createAgentSummariser` `attempt`) |
| `src/core/run-transcripts.ts`, `run-transcripts.test.ts` | F2: `record=failed` failure kept out of `pending` (`runTranscripts`, flag `unrecorded`) |
| `context/changes/env-failures-and-unsent-week/follow-ups/review-fixes.md` | follow-ups #6-#8 added (F3-F5), each with `Trigger:` |
| `context/changes/env-failures-and-unsent-week/plan.md` | rows 1.6, 1.7, 2.6, 3.7 ticked |
| `context/changes/env-failures-and-unsent-week/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| Gate on `63878da` | lint 0; typegen + tsc 0; Vitest 41 files / 879 tests (baseline 41 / 849: +0 files, +30 tests); build 0 |
| Gate on `5dee094` | lint 0; tsc 0; Vitest 41 / 881 (849 + 30 + 2 review tests); build 0 |
| Live dead-proxy check (row 1.6) | copied DB under the scratchpad, proxy `127.0.0.1:9`, two runs: `stopped: 3 videos failed in a row (blocked=0 error=3)`, `… exhausted=0 uncounted=3`, exit 1; three rows `error|0` after both runs; `data/ai-digest.db` mtime unchanged |
| Break: uncertain-week guards | `beginSend` guard only → 1 digests test red; `refuse` only → 4 run-send tests red; both → 5 red and the uncertain week is mailed. Restored. Each guard has its own test; "never sent" is proven by counting the server's messages |
| Break: F1/F2 tests | each new test red without its fix (`expected true to be false`; `counted attempts=3` / attempts 3), green with it |
| Migration / hooks | no migration in the diff; no `.claude/`/`.github/` change; no `--no-verify` |
| E2E | none (E2E=off) |

## 4. Next command

`/10x-archive env-failures-and-unsent-week` then ship

## 5. Open

- 4.6 `[reviewer] (CI at ship)`: `scripts/ci-local.sh --log <PR head sha> gate` shows `Test Files  41 passed (41)` and no `Test Files .*failed`.
- `[human]` 4.7 stuck-only-queue residual risk (`runTranscripts`, `runSummarise`); 4.8 env failures stop after 3 in a row; 4.9 rule R under partial outages, single id, SE-1 order.
- Follow-ups #6 (`runSend` outer `catch` drops `worst`), #7 (`unsentOlder` `sendStartedAt` unread), #8 (`uncounted=` over-report in the `runTranscripts` catch) in `follow-ups/review-fixes.md`.
- The live check's scratch copy `<scratchpad>/env-live` could not be deleted here (rm denied); it lies outside the repo.
- No lessons file.

## 6. Autonomous decisions

- F1 rated CRITICAL and fixed in place: it broke the plan's item/env contract for a real CLI shape (verified in the bundled binary). Rejected: deferring to a follow-up. Would change: evidence that the CLI never sets `is_error` on error subtypes.
- F2 fixed (cheap, plan text explicit). Would change: none.
- F3-F5 recorded as follow-ups, not fixed: no behaviour risk to the owner decisions. Would change: S-07 depending on the exact exit code of a throwing `send`.
- Triage prompt of the skill ("triage now/later/done") decided as "triage now" in place, per the step prompt.
