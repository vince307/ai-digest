# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written by the `/10x-tdd … phase 2` step of run `2026-11-08-pending-f01`: Phase 2 (loud failed fallback, audit F3, plus seam sweep) is committed `fc44f3d`; both phases are done and `change.md` is `implemented`. The next step is impl-review; never post a real `ci-local` status or push from a phase step.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | `cbfc493`, `0f7cc7e`, `153ea10`, `0955e53`, `5e7cd97` (Phase 1), `fc44f3d` (Phase 2), plus the docs commit with the sha suffixes and this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 5 unticked (1.7 `[reviewer]`; 2.8 `[reviewer]`; 2.9, 2.10 `[reviewer]` CI at ship; 2.11 `[human]`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `post_final` keeps the second try's stderr in global `post_err` and re-emits it; `cleanup` fallback goes through `post_final`, on failure writes `LEFT PENDING` to fd 4 and a `left-pending <context> <message>` line to `summary`; header wording (status paragraph, Logs line) |
| `scripts/ci-local.test.ts` | `GH_STUB` refused POST prints `gh: HTTP 502 refused <state>`; 3 new tests in `describe("status hardening")` (LEFT PENDING twice refused, fallback retry lands, LEFT PENDING from inside a job) |
| `deploy/README.md` | § 11 bullets **Status** and **Logi** |
| `context/changes/ci-local-pending-recovery/follow-ups/review-fixes.md` | new: `ci-status.sh` stale-pending threshold; remaining part (c) / TERM 143; two `Trigger:` lines |
| `context/changes/ci-local-pending-recovery/plan.md`, `change.md`, `handoff.md` | rows 2.1–2.7 ticked with sha; status `implemented`; this handoff |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| RED (tests only, sandbox disabled) | 3 failed / 69 passed of 72. First: `says LEFT PENDING on the terminal and in the summary…` `AssertionError: expected 'gh: HTTP 502 refused success\nad-ci: …' to contain 'LEFT PENDING'`; also `retries the fallback error once…`: `expected 'pending|ci-local|running: gate ops-ch…' to match /^error\|ci-local\|error: the final st…/`; `reports LEFT PENDING … inside a job`: `expected 'ad-ci: error: cannot start the runner…' to contain 'LEFT PENDING'`. All Phase 1 tests green. |
| GREEN | `vitest run scripts/ci-local.test.ts`: 72 passed (69 + 3) |
| `/bin/bash -n`, shellcheck v0.11.0 on `scripts/ci-local.sh scripts/ci-local/gate.sh` | clean |
| Break (a) LEFT PENDING to `>&2` instead of `>&4` | only the inside-a-job test red (test 1 stays green because stderr of the script is the terminal there); restored. Meta-check: proves the fd-4 routing only in the in-job path, which is exactly where it matters (research [E7]). |
| Break (b) `post_status` once instead of `post_final` in `cleanup` | retry test and LEFT PENDING test red; restored. Meta-check: valid, the retry-lands test needs the second try. |
| Break (c) drop the `left-pending` summary line | LEFT PENDING test red; restored. |
| Seam sweep | stale-wording rg empty; no `post_status` with `2>/dev/null \|\| true`; `post_final` count 5 (definition, `reuse_from`, `finish`, `cleanup` + comment); follow-up file has 2 `Trigger:` lines; no duplicated helper found (`post_status` already delegates to `post_status_to`) |
| Scope | `git diff --stat main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` empty |
| Local gate in contract order | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 297 tests (baseline 282 + 15, +0 files); `pnpm build` OK |
| E2E | skipped: `Full e2e in phase gate: no`, there is none |

## 4. Next command

`/10x-impl-review ci-local-pending-recovery`

## 5. Open

- `[reviewer]` rows 1.7, 2.8; 2.9, 2.10 `[reviewer] (CI at ship)` (PR head pending carries the run id, gate log shows `scripts/ci-local.test.ts (72 tests)`); 2.11 `[human]` real SIGKILL of a status-mode run on a throwaway pushed commit, then a second status-mode run posts `error: interrupted (run …)`.
- Follow-ups in `follow-ups/review-fixes.md` (`ci-status.sh` threshold; part (c) / TERM 143).
- Risks in `plan.md` § Known risks (TERM timing, concurrent takeover, `--no-status` taker consumes the dead record, newest-status ordering).
- The PR changes `scripts/ci-local.sh`: its head needs a FULL ci-local run (no reuse).

## 6. Autonomous decisions

- Manual-gate, commit-message and unrelated-dirty-path prompts decided in place: commit only the planned set, proposed message taken, stop after Phase 2. Would change: a dirty unrelated path appearing.
- Driver stays `tdd` (no implementation existed; red run confirmed). Last phase: epilogue applied, `change.md` set to `implemented` with reviewer/human rows open, as the step prompt fixes. Would change: the orchestrator's instruction.
- Final tick of rows carries sha `fc44f3d` (code commit); the docs commit holds the suffixes. Would change: nothing.
