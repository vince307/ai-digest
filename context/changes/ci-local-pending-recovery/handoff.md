# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written by the `/10x-research` step of run `2026-11-08-pending-f01`: `research.md` answers every question from `change.md` with source anchors and scratch experiments; no product code changed. The next agent plans; it must write the LEFT PENDING line to fd 4 (research [E7] corrects `change.md`: inside a job the EXIT trap's stderr lands in the job log) and must never post a real `ci-local` status (`--no-status` and fakes only).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | 2 on the branch after this step: `cbfc493` (identity) and this step's `docs(ci-local-pending-recovery): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-pending-recovery/research.md` | findings: lock record `<pid> <sha> <start> <mode>` in `$LOCK/pid` (temp + `mv`), record-less-dir age rule, flag-before-POST, recovery predicate (newest status `pending` + `run <dead id>` in description), F3 retry + fd 4 + summary line, `GH_STUB` extensions, test list, experiments E1–E7, proposed phases |
| `context/changes/ci-local-pending-recovery/change.md` | frontmatter `status: new` → `preparing`, `updated` 2026-11-08 (body untouched) |
| `context/changes/ci-local-pending-recovery/handoff.md` | this handoff |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/ci-local-pending-recovery` |
| Read of `scripts/ci-local.sh` (lock block, `post_status`, `post_final`, `reuse_from`, `cleanup`, `die`, `run_job`, `finish`), `scripts/ci-local.test.ts` (`GH_STUB`, `describe("lock")`, `describe("status hardening")`), `deploy/README.md` § 11, audit F2/F3/§ 6, follow-up "Harden the signal and lock windows" | every F2/F3 mechanism confirmed at `cbfc493` |
| Scratch bash experiments in `$TMPDIR` (bash 3.2.57) | E1/E1b/E1c TERM deferred until the child exits, flag-before-POST closes window (b); E2 atomic record + `read` parses old/new/empty; E3 `find -maxdepth 0 -mmin +1` fresh vs old; E4 stderr capture; E5 description 84 chars; E6 current takeover steals an unwritten lock; E7 trap stderr goes to the job log after `exit` inside a redirected call |
| E7 repeated in `docker run --pull never ubuntu:24.04` (bash 5.2.21) | same result as bash 3.2 |
| GitHub docs (`docs.github.com/en/rest/commits/statuses`) | combined status from "the latest status for all contexts"; `statuses[]` has `state`, `description`, `created_at` |
| `node …/metadata-guard.mjs mark-researched` | `{"changed":true}` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan ci-local-pending-recovery`

## 5. Open

- Plan choices listed in `research.md` § Open Questions: record-less-lock threshold (1 min proposed), `post_status_to` vs subshell, `cleanup` retry via `post_final` or inline, async signal test for window (b) or review-only, exact wording of `error: interrupted …`, the `--no-status` notice and the `summary` line.
- Four tests assert the old exact pending description (`describe("job gate")`, `describe("commit status")`, `describe("status hardening")`, `describe("reuse of a green parent")`): they change with the new description.
- Follow-up to write at archive: stale-pending age threshold in `.claude/skills/10x-autonomous-run/scripts/ci-status.sh` (`limit`, skill owner).
- `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows": parts (a)/(b) planned here; the success→error half of (b), part (c) and TERM 143 stay open there.
- Out of scope: audit F4–F13 (PR #13).

## 6. Autonomous decisions

- Research run locally, no sub-agents (one script, one test file, two doc passages; the skill's delegation default is for multi-area scope). Would change: scope widening to `ci-status.sh` or F4–F13.
- `change.md`'s fd-4 row corrected in `research.md`, not in `change.md` body (research owns findings; change.md is identity). Would change: plan-review asking the identity table to be amended.
- Recovery predicate = newest `ci-local` status is `pending` and its description carries the dead run id; no timestamps. Rejected: comparing `created_at` with the lock's start (clock-dependent). Would change: GitHub truncating or rewriting descriptions.
- Lock record kept in the file `$LOCK/pid` (first word pid) for compatibility with the existing lock tests and the runbook. Rejected: a second file `run` (two writes, two names to remove). Would change: a reader outside this script parsing `pid`.
- Proposed 2 phases, both `tdd` (F2+(a)/(b), then F3). Rejected: one phase (larger red→green loop). Would change: plan finding the shared retry helper couples them.
- Docker used once (`--pull never`, existing `ubuntu:24.04`, read-only mount) to check E7 on bash 5. Would change: nothing.
