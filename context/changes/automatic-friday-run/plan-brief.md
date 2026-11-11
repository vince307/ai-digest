# Automatic Friday run — Plan Brief

> Full plan: `context/changes/automatic-friday-run/plan.md`
> Research: `context/changes/automatic-friday-run/research.md`

## What & Why

Roadmap slice S-07: the author gets the weekly digest on Friday by 09:00 Europe/Warsaw without running anything by
hand. New items are collected, transcribed and summarised daily; a run failure sends an e-mail; a separate check
alarms when the week was not sent. PRD FR-003, FR-012, US-01, NFR „piątek do 9:00”.

## Starting Point

The engine is complete and repeat-safe (summarise skips summarised videos, automatic send of a sent week sends
nothing), the image deploys to the VPS, and the owner has run `fetch`, `build-digest` and `send` there by hand. Nothing
runs on a schedule; no failure mail or sent check exists; a stuck video can be retried daily forever under rule R.

## Desired End State

Three systemd timers on the VPS start one root wrapper: daily 05:00 (`fetch` → `transcripts` → `summarise`),
Friday 06:00 with a 07:30 retry (`build-digest` → `send`), check Friday 09:15 (`check-sent`). Any failure mails the
failed run's journal once, secrets redacted. The maintainer installs and enables the units with commands from
`deploy/README.md` § 15; later deploys need no reinstall.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Scheduler | systemd timers + root wrapper + `OnFailure=` alert unit | one mail path covers step failures, crashes and timeouts | Research |
| Independent check | separate timer on the same VPS (weaker than FR-012 literal) | owner decision; no paid/off-server service | Owner (`[human]` 5.14) |
| Times | 05:00 daily; Fri 06:00 + 07:30; check Fri 09:15 (Warsaw) | US-01 says 06:00; retry leaves 1.5 h before 09:00 | Research |
| Missed Friday | catch-up Mon–Thu sends nothing, mails `missed` | a Monday catch-up would send the wrong week | Plan |
| Failure mail | new engine command `notify-failure`, stdin = journal, redaction by value | reuses SMTP config; covers API key and OAuth token | Research |
| Sent check | new engine command `check-sent` (exit 1 = alarm) | stored fact `digests.sent_at`; no network | Research |
| Stuck videos (#9) | failure counted at once after 7 days waiting, batch only, no migration | bounds the daily retry; age from stored columns | Research + Plan |
| Proxy | five-line env-file only for `transcripts`; helpers copied with identity test | same validator as `ad-ops-root`, no sourcing | Research + Plan |
| Activation | installer copies + reloads, never enables; maintainer enables | the run has no root and never triggers production | Owner (D3) |
| Agent visibility | read-only `ssh ad-ops runs` | a later agent can observe the first runs | Plan |

## Scope

**In scope:** age bound (#9), send "not tried" (#10) and outer-catch line (#6), `notify-failure`, `check-sent`,
wrapper `deploy/systemd/ai-digest-run.sh`, seven units, installer + `systemd-analyze verify` test, `ad-ops runs`,
image smoke, runbook § 15, AGENTS.md, profile note, follow-ups bookkeeping.

**Out of scope:** migration, metadata refresh (before 2026-12-10), separate uid, probe hardening, per-run cap, Pi
health check, off-server check, audit EF-1/EF-5/SE-7, any production engine run by the agent.

## Architecture / Approach

systemd timer → `ai-digest-<mode>.service` (oneshot, root) → `/usr/local/sbin/ai-digest-run <mode>`: reads
`APP_TAG` from `deploy.env`, takes `flock`, runs each engine step in a hardened read-only container (secrets
env-file only for steps that read a secret, data mount, tmpfs Claude home; proxy env-file for transcripts only), exit = worst step. Non-zero →
`OnFailure=ai-digest-alert@%n.service` → wrapper `alert` → `journalctl` of that invocation → container
`notify-failure` → SMTP.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine: age bound + send lines (tdd) | #9, #10, #6; AGENTS send entry fixed | boundary of the 7-day rule |
| 2. Engine: `notify-failure`, `check-sent` (tdd) | the two commands, redaction by value | a secret value leaking into a mail |
| 3. Root wrapper (tdd) | modes, container line, proxy, lock, weekday gate, alert | proxy or secret reaching the wrong place |
| 4. Units + installer + `ad-ops runs` + smoke (impl) | verified units, idempotent install, image proof | systemd differences on the server |
| 5. Runbook, bookkeeping, sweep, owner rows (impl) | README § 15, follow-ups, `[human]` rows | none technical |

**Prerequisites:** S-06 and F-02 done (they are); Docker locally for the installer test and the image smoke.
**Estimated effort:** 5 agent phases; activation and two observations by the maintainer afterwards.

## Open Risks & Assumptions

- No alarm when the VPS or its SMTP is down; the check's liveness is unmonitored (owner row 5.14).
- `summarise` read-only with the real OAuth token is unproven until the first daily run (row 5.12).
- Server systemd < 251 → alert falls back to the unit's last 6 h of journal.
- SE-7 (older week without file) mails every Friday until the batched audit fix.

## Success Criteria (Summary)

- After the maintainer enables the timers, the digest lands by 09:00 on Friday with no manual step.
- A failed daily or Friday run produces exactly one mail naming the failing step, with no secret in it.
- A Friday without a sent digest produces an alarm mail at 09:15.
