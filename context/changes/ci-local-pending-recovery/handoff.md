# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written by the `/10x-tdd … phase 1` step of run `2026-11-08-pending-f01`: Phase 1 (lock record + dead-run recovery, audit F2) is committed `5e7cd97`. The Phase 2 implementer must route the `cleanup` fallback through `post_final` (extended with a global `post_err`) and write LEFT PENDING to fd 4, not stderr; never post a real `ci-local` status (`--no-status` and stubs only).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | `cbfc493`, `0f7cc7e`, `153ea10`, `0955e53`, `5e7cd97` (Phase 1), plus the docs commit with the sha suffixes and this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged; Phase 2 remains, so not `implemented`) |
| `## Progress` rows remaining | 12 (Phase 1: 1.7 `[reviewer]`; Phase 2: 2.1–2.11) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `post_status_to`, lock record `<pid> <sha> <start> <mode>` written by rename, one-minute rule for a record-less dir, `recover_dead`, `pending_posted=1` before the POST, run id in the pending description, header wording |
| `scripts/ci-local.test.ts` | stubs extended (`posts`, `newest-<sha>`, `hold-pending`, `lock-seen`), 12 new tests, 4 pending assertions now `PENDING_RE`; `describe("dead-run recovery")` new |
| `deploy/README.md` | § 11 bullets "Jeden przebieg naraz" and "Status" |
| `context/changes/ci-local-pending-recovery/plan.md` | rows 1.1–1.6 ticked with sha |
| `context/changes/ci-local-pending-recovery/handoff.md` | this handoff |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| RED (tests only, sandbox disabled) | 17 failed / 52 passed of 69. First: `lock > writes <pid> <sha> <start> <mode>…` `AssertionError: expected '71434' to match /^\d+ b477927c…/`; also `refuses a fresh lock directory…`: `expected +0 to be 3`; recovery: `expected '2b025fc1…' to be 'dddd…'`; seven reuse rows + 4 pending assertions on `expected 'pending\|ci-local\|running: gate ops-ch…' to match /^pending…\(run …/`. Guards (age takeover, 3 no-post rows, refused pending) were green. |
| GREEN | `vitest run scripts/ci-local.test.ts`: 69 passed (57 + 12) |
| `/bin/bash -n`, shellcheck v0.11.0 on `scripts/ci-local.sh scripts/ci-local/gate.sh` | clean (SC2015 on the first record write was fixed with an explicit `mode` variable) |
| Break (a) drop the run-id match in `recover_dead` | 2 red: "pending naming another run", "old-format pending"; restored. Meta-check: proves the identity match, the `pending ` prefix alone is not enough. |
| Break (b) `pending_posted=1` after the POST | TERM test red; restored. Meta-check: valid because the stub's `pending-in-flight` marker and the `pending-done` assertion show the TERM landed during the POST. |
| Break (c) drop the record-less age check (`if false`) | "refuses a fresh lock directory…" red; restored. (A first attempt with `-mmin -0` stayed green: macOS `find` treats it as still-young, so it was not a break.) |
| Scope `git diff --stat main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` | empty |
| Local gate in contract order | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 294 tests (baseline 282 + 12, +0 files); `pnpm build` OK |
| E2E | skipped: `Full e2e in phase gate: no`, there is none in phase 1 |

## 4. Next command

`/10x-tdd ci-local-pending-recovery phase 2`

## 5. Open

- `[reviewer]` row 1.7 (impl-review); 2.8 `[reviewer]`; 2.9, 2.10 `[reviewer] (CI at ship)`; 2.11 `[human]` real SIGKILL of a status-mode run on a throwaway pushed commit, then a second status-mode run posts `error: interrupted (run …)`.
- Phase 2 writes `follow-ups/review-fixes.md` (`ci-status.sh` stale-pending threshold; remaining part (c) / TERM 143) and must expect the test count 69 + 3 = 72.
- Risks in `plan.md` § Known risks (TERM timing, concurrent takeover, `--no-status` taker consumes the dead record, newest-status ordering).

## 6. Autonomous decisions

- Manual-gate, commit-message and unrelated-dirty-path prompts decided in place: commit only the planned set, proposed message taken, stop after Phase 1. Would change: a dirty unrelated path appearing.
- Record write split into a `mode` variable plus `printf` then `mv` (rather than `a && b || c`) to satisfy shellcheck SC2015. Would change: nothing.
- Recovery warning on a failed GET/POST goes to stderr naming the dead sha and run id (plan F3). Would change: plan review.
- Driver stays `tdd` (no implementation existed; gate confirmed by the red run).
