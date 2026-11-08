# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written by the `/10x-plan` step of run `2026-11-08-pending-f01`: `plan.md` (2 `tdd` phases, 18 Progress rows) and `plan-brief.md` are on disk; no product code changed. The next agent reviews the plan; whoever implements must write the LEFT PENDING line to fd 4 (research [E7]) and must never post a real `ci-local` status (`--no-status` and stubs only).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | 3 on the branch after this step: `cbfc493` (identity), `0f7cc7e` (research), this step's `docs(ci-local-pending-recovery): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`) — Phase 1: 1.1–1.7, Phase 2: 2.1–2.11 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-pending-recovery/plan.md` | plan: Phase 1 lock record + age rule + run id in pending + flag-before-POST + takeover recovery (F2, follow-up (a)/(b)), Phase 2 `cleanup` retry via `post_final` + LEFT PENDING on fd 4 + `summary` line + seam sweep + follow-up file (F3); `## Autonomous decisions`; `## Progress` |
| `context/changes/ci-local-pending-recovery/plan-brief.md` | one-page brief with the key-decision table |
| `context/changes/ci-local-pending-recovery/change.md` | frontmatter `status: preparing` → `planned` (body untouched) |
| `context/changes/ci-local-pending-recovery/handoff.md` | this handoff |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/ci-local-pending-recovery` |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 16 files / 282 tests passed — the branch baseline the plan cites (= contract baseline at `858f873`, delta 0) |
| `scripts/ci-local.sh --log ff230ba8464a3f63832cf8dc620c11213dae292c gate` | contains `✓ scripts/ci-local.test.ts (57 tests) 3064ms` (ANSI-coloured) — the line kind row 2.10 checks at ship |
| `metadata-guard.mjs inspect … --roadmap context/foundation/roadmap.md`; `grep -c ci-local-pending-recovery roadmap.md` | roadmap has no row with this Change ID → untouched |
| `grep -c '^- \[ \]' plan.md`; phase headings | 18 rows; both `## Phase N:` bodies start with `Driver: tdd`, `Driver why:`, `Full e2e in phase gate: no`; Success Criteria map 1:1 to Progress rows |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |
| lint / typecheck / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review ci-local-pending-recovery`

## 5. Open

- Human checklist (manual rows): 2.11 `[human]` real SIGKILL of a status-mode `scripts/ci-local.sh` run on a throwaway pushed commit, then a second status-mode run posts `error: interrupted (run …)` on the killed sha. Rows 1.7, 2.8 `[reviewer]` (impl-review); 2.9, 2.10 `[reviewer] (CI at ship)` (PR head statuses, gate log line).
- Risk: the async SIGTERM test (Phase 1 test (12)) in the `gate` container — plan says raise the stub hold, never drop the marker wait; downgrade path recorded in plan § Autonomous decisions.
- Follow-ups are written by Phase 2 into `context/changes/ci-local-pending-recovery/follow-ups/review-fixes.md`: `ci-status.sh` stale-pending threshold (`limit`, skill owner) and the remaining part (c) / TERM 143 of `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows".
- Out of scope: audit F4–F13 (PR #13).

## 6. Autonomous decisions

- No complexity interview, no AskUserQuestion: research + change.md settled every design question; remaining choices decided in `plan.md` § Autonomous decisions. Would change: plan review reopening one.
- Two coarse `tdd` phases as research proposed. Rejected: one phase; a docs-only phase. Would change: plan review finding the `post_final` change couples the phases.
- Record-less lock threshold one minute; `post_status_to <sha>` with `post_status` delegating; `cleanup` reuses `post_final` (stderr in `post_err`); async SIGTERM test for window (b); wording `error: interrupted (run <id>, started <start>)` and summary `left-pending <context> <message>`. Rejected and reversal conditions per item in `plan.md`.
- Real-kill check tagged `[human]`, not `[reviewer] (CI at ship)`: it needs real statuses and the only sha the ship posts on (PR head) matters. Would change: the ship step being allowed to push a throwaway commit.
- `[reviewer] (CI at ship)` gate-log row anchored on a line seen in `ff230ba`'s gate log (57 tests) with the expected count 72 (57 + 12 + 3). Would change: implementers recording a different delta — update the expected count, not the line kind.
- Brief written; no roadmap edit (no row with this Change ID).
