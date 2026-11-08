# Follow-ups — ci-local-pending-recovery

## Stale-pending age threshold in `ci-status.sh`

`.claude/skills/10x-autonomous-run/scripts/ci-status.sh` (`limit`) belongs to the skill owner and is out of scope here
(audit F2, § 6 point 3): a pending left by a killed run should stop being waited on after an age threshold.

Trigger: a `ci-status --watch` waiting out its hour on a pending left by a killed run, or the next 10x-autonomous-run skill update.

## Remaining parts of "Harden the signal and lock windows"

Parts (a) and the pending half of (b) of `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` are done in
this change. Part (c) (signal between a posted success and `final_done=1`) and `trap … TERM` exiting 143 stay open there.

Trigger: a `ci-local` success seen overwritten by `error`.
