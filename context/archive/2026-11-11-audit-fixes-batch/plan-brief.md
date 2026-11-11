# Batched observability audit fixes and the owner's alerting decisions — Plan Brief

> Full plan: `context/changes/audit-fixes-batch/plan.md`
> Research: `context/changes/audit-fixes-batch/research.md`

## What & Why

The schedule has been live since 2026-11-11, but three audits (PR #35, #40, #43) and eight archived follow-ups left
gaps: a daily run never checks that mail can leave, the Friday check only asks whether the week was sent, and every
single failed item in the daily run mails an alert. The owner decided (PR #44): #14 SMTP readiness every day, #15 the
check also watches collection and timers, #16 daily mail only for real outages. Several engine catch and send-line
fixes are in the same files.

## Starting Point

`deploy/systemd/ai-digest-run.sh` folds every step exit into one worst code and the daily unit mails on any
non-zero. A stopped batch and one failed item are both exit 1, and only the output (`stopped: …`,
`0/<n> channels ok`) tells them apart. `verify()` runs only inside `send`. `mode_check` reads only the `digests` row
and takes no lock. In the engine, a database error on one video can end a batch with exit 2 and no summary line.

## Desired End State

Each daily run starts with `check-mail` (verify, no mail). The wrapper prints `alert=yes reasons=…` or
`alert=no`. An item-only exit 1 stays in the journal: `SuccessExitStatus=1` means no mail. A stop, exit ≥ 2,
`check-mail` failure or every channel failing raises the exit to ≥ 2, which mails. A successful daily writes
`/opt/ai-digest/last-daily-ok`. The Friday check alarms on an unsent week, a stamp older than 48 h or missing, or a
timer that is not enabled and active. It waits for running daily/Friday jobs and stops raising false `missed`
alarms after downtime. Send and runner lines tell the truth.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| SMTP readiness | engine command `check-mail` (`verify()`), first daily step, any non-zero alerts | proven `ensureVerified` pattern; no secrets in the wrapper | Research / Plan |
| Item vs stop | wrapper reads `^stopped: ` / `^0/[1-9]… channels ok` lines, no new exit code | a new code would make a stop silent with new wrapper + old image | Research |
| Items-only exit | B1: `SuccessExitStatus=1` on the daily unit, alert raises to ≥ 2 | honest `exit=1` in the journal, unit and wrapper ship together | Plan (A1) |
| Last successful daily | root-only stamp file written by the wrapper | image-independent, no migration, journal persistence unknown | Research |
| Check order (#11) | `After=` daily+friday on the check unit, `lock 300` | boot catch-ups no longer race; lock is the loud backstop | Plan (A4) |
| Mon–Thu check | `check-sent --previous`; `missed` only if that week was not sent | Monday catch-up no longer false-alarms; `[human]` 6.12 confirms vs 5.15 | Plan (A5) |
| Check mail subject | `AI Digest — alarm kontroli (exit <status>)`, cause in the lines | the check now has three causes | Plan (A3) |
| Older week can't compose | exit 1 `skipped:`, current week still tried | exit 2 meant "configuration" | Plan (A7) |
| Migration | none | stamp, print-only `message_id`, wrapper parsing | Research |

## Scope

**In scope:** EF-1, EF-5, RT-2, RT-3, DG-3, DG-4, SE-2 (print), SE-3, SE-4, SE-7, OB-1…OB-5; follow-ups friday-run
#8, #11, #13 a–c, #14–#17, env-unsent #7, #8; `AGENTS.md`, `deploy/README.md` § 15, follow-up bookkeeping.

**Out of scope:** DG-1, DG-2, SE-5, PL-3, EF-3, EF-4, friday-run #12, #13d, an "abandon week" command (follow-ups
with `Trigger:`); off-server check and engine uid (owner); any server action by the run.

## Architecture / Approach

The engine reports facts (lines, exit codes, `check-mail`, `check-sent --previous`). The root wrapper is the policy
layer: it decides alerts, writes the stamp and checks liveness. Each wrapper reliance on the engine fails loud when
the image lacks it (unknown command → exit 2 → alert). Engine phases come first, so the merge's deploy carries the
new commands before the maintainer reinstalls the wrapper.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine catch hygiene (tdd) | per-video DB errors stay per-video, summary always printed, DG-3/DG-4 lines | changing exit meaning by accident |
| 2. Send path (tdd) | SE-7 skip exit 1, message id, not-recorded and restore lines | explicit `send <week>` drift |
| 3. Engine commands + contract (tdd) | `check-mail`, `--previous` (DST-safe), alert mail header/subject/scrub, line contract tests | secret in a line |
| 4. Daily wrapper (tdd) | `check-mail` step, alert classifier, stamp, `SuccessExitStatus=1`, shared flags | a stop read as items-only |
| 5. Check liveness (tdd) | stamp/timer alarms, lock, `After=`, Mon–Thu previous week, bounded `cmd_runs` | systemd queue ordering |
| 6. Docs + owner rows (impl) | runbook § 15, follow-ups, seam sweep, reinstall/observation rows | stale docs |

**Prerequisites:** branch `feat/audit-fixes-batch` from `main` `0eca3c0`; Docker for shellcheck, the installer test and
the image smoke.
**Estimated effort:** six phase sessions; test files 45 → 46.

## Open Risks & Assumptions

- The stamp is missing until the first daily run after the reinstall. Reinstall Saturday–Wednesday (row 6.9).
- The classifier is coupled to two engine line shapes, which Phase 3 pins. S-09 may change the fetch summary, so a
  follow-up uses S-09 as its trigger.
- When SMTP is down, the alert mail fails too. The signal is the failed unit plus `ssh ad-ops runs`.

## Success Criteria (Summary)

- A daily run with one failed video sends no mail. A stopped batch or broken SMTP shows `alert=yes` and mails when
  SMTP is up.
- The Friday check alarms when the daily runs have stopped or a timer is off, not only when the week is unsent.
- Local gate green with 46 test files, the installer `systemd-analyze verify` passes and the image smoke passes. The
  maintainer observes the first daily run and the first Friday check after the reinstall.
