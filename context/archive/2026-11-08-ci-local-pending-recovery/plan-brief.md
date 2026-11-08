# ci-local pending recovery — Plan Brief

> Full plan: `context/changes/ci-local-pending-recovery/plan.md`
> Research: `context/changes/ci-local-pending-recovery/research.md`

## What & Why

`scripts/ci-local.sh` can leave a commit's `ci-local` status `pending` forever without saying so (audit F2, F3, both
HIGH). A killed run (SIGKILL, power loss, harness) never runs its EXIT trap, and the next run takes the lock without
knowing which sha hangs; when GitHub refuses both the final status and the fallback `error`, the terminal never says
LEFT PENDING. The autonomous run waits on that status to merge, so a silent pending stalls it for an hour.

## Starting Point

The lock file holds only a pid, written after `mkdir` (a record-less lock is stolen at once); the pending description
is `running: <jobs>`; `pending_posted` is set after the POST (a TERM during it skips the fallback); `cleanup` tries the
fallback `error` once, silently.

## Desired End State

The lock records `<pid> <sha> <start> <mode>` atomically and is never taken before that record exists (unless older
than a minute). The pending description names the run (`run <sha12>-<pid>, start <UTC>`). The next status-mode run
posts `error: interrupted …` on a killed run's sha when its newest status is still that run's pending. A refused
fallback is retried once and then reported as LEFT PENDING with gh's message, on the terminal and in `summary`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Lock record | one line in `$LOCK/pid`, temp file next to the dir + `mv` | atomic and compatible with old pid-only locks | Research |
| Record-less lock | refused under 1 min, taken over after | closes race (a) without stranding a crashed lock | Plan |
| Recovery predicate | newest status `pending` and names `run <dead id>` | exact without clocks; never overwrites a newer status | Research |
| Who recovers | status-mode run posts; `--no-status` only prints | phase agents never post real statuses | change.md |
| Window (b) | flag before the POST, cleared on refusal; async TERM test | closes the signal window and pins it in a test | Plan |
| F3 retry | `cleanup` reuses `post_final` (gh stderr kept in `post_err`) | one retry helper, `finish` output unchanged | Plan |
| Terminal channel | LEFT PENDING on fd 4 | inside a job stderr is the job log ([E7]) | Research |
| Real-kill proof | `[human]` row | needs real statuses on a sha that does not matter | Plan |

## Scope

**In scope:** lock record + age rule, run id in the pending description, flag ordering, takeover recovery,
fallback retry + LEFT PENDING (fd 4 + `summary`), tests with stubs, script header, `deploy/README.md` § 11, a
follow-up file for the `ci-status.sh` threshold.

**Out of scope:** audit F4–F13 (PR #13), `ci-status.sh` itself (skill-owned), part (c) of the ci-local follow-up and
TERM → 143, a host field, roadmap edits.

## Architecture / Approach

Two safety nets: the existing in-process one (`cleanup`), now retried and loud, and a new cross-process one (the next
run's takeover), keyed by the run id `<sha12>-<pid>` that already labels containers and now also sits in the lock
record and the pending description.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Lock record and dead-run recovery (F2), `tdd` | record, age rule, run id in pending, flag-before-POST, recovery; +12 tests | TERM test timing in the CI container |
| 2. Loud failed fallback (F3) and seam sweep, `tdd` | `post_final` in `cleanup`, LEFT PENDING on fd 4 + summary, docs, follow-up; +3 tests | `cleanup` aborting under `set -e` |

**Prerequisites:** branch `feat/ci-local-pending-recovery`; Docker for shellcheck; Vitest/git with the sandbox disabled.
**Estimated effort:** two implement sessions; suite 282 → 297 tests.

## Open Risks & Assumptions

- GitHub's `statuses[]` lists the newest status per context first (as `reuse_from` assumes); a wrong order only
  means no recovery, never a wrong overwrite.
- The real SIGKILL path is proven by stubs and a maintainer check, not by the run.

## Success Criteria (Summary)

- A killed run's pending is closed by the next status-mode run; a newer status is never touched.
- No path leaves `pending` silently: either `error` is posted or the terminal and `summary` say LEFT PENDING.
- PR head full `ci-local` run green with the new pending description shape.
