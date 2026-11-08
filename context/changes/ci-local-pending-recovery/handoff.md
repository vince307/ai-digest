# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written by the `/10x-new` step of run `2026-11-08-pending-f01`: the change folder and `change.md` (status `new`) exist; no code changed. The next agent researches; it must not widen scope beyond F2 + F3 (+ follow-up parts (a)/(b), see change.md) and must never post a real `ci-local` status (`--no-status` and fakes only).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | 1 on the branch: this step's `docs(ci-local-pending-recovery): tożsamość zmiany (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` (roadmap: no item for this change, untouched) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-pending-recovery/change.md` | identity: source (audit F2/F3, PR #13), problem, scope in/out, "audit claim \| repo now \| correction" table, related follow-ups, autonomous decisions |
| `context/changes/ci-local-pending-recovery/handoff.md` | this handoff |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/ci-local-pending-recovery` |
| `git diff --stat 676f1db HEAD -- scripts/ deploy/` | 3 files: `reuse_from` + header, § 11 bullet **Reuse**, reuse tests only — nothing F2/F3 touch |
| Read of `scripts/ci-local.sh` (`cleanup`, `post_status`, `post_final`, `finish`, `die`, lock block) and `scripts/ci-local.test.ts` (`describe("status hardening")`, `GH_STUB` `refuse-<state>`) | every F2/F3 claim confirmed; corrections in change.md table |
| Bash experiment in `$TMPDIR`: EXIT trap after `exit` inside `f >>log 2>&1` | trap stderr reached the terminal, log empty (bash restores redirections) |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research ci-local-pending-recovery`

## 5. Open

- Research questions: how the lock record is written atomically (temp + `mv` inside `$LOCK`) and read on takeover; how to read "newest `ci-local` status of the dead sha" (`gh_ api …/commits/<sha>/status` jq, as in `reuse_from`) and the fake `GH_STUB` support it needs; 140-char pending description with run id + start; where `cleanup` writes the LEFT PENDING line (`summary` exists only after `: >"$logs/summary"`).
- Follow-up to write at archive: stale-pending age threshold in `.claude/skills/10x-autonomous-run/scripts/ci-status.sh` (`limit`, skill owner).
- `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows": parts (a)/(b) planned here; part (c) and TERM 143 stay open there.
- Out of scope: audit F4–F13 (PR #13).

## 6. Autonomous decisions

- Scope F2 + F3 only, `ci-status.sh` out (contract Change 1). Would change: F3 needing a `die` reshape → F5 piece joins.
- Fold follow-up parts (a) empty-pid takeover race and (b) signal between pending POST and `pending_posted=1`; leave (c). Would change: plan-review finding (b) too intrusive.
- No host in lock/description (one Mac). Would change: a second CI machine.
- Recovery posts only from a status-mode run, for a dead run that posted pending, while the dead sha's newest status is still pending; `--no-status` only prints. Would change: maintainer wanting `--no-status` to repair.
- Next = `/10x-research` (step prompt), `/10x-frame` skipped (cause confirmed in repo). Would change: GitHub API unable to tell the newest status reliably.
