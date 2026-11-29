# Handoff — `two-weekly-editions` (slice S-06)

Written by the `/10x-new` step of run 2026-11-28-m3: the change folder exists with `change.md` (identity, claims vs repo,
the week-keyed change surface, migration/rollback options, OQ3 options, triggered follow-ups). Nothing is built. The
next agent must not miss that **any** migration of `ai-digest.db` makes the previous image's CLI refuse the file
(`DB_TOO_NEW`) and that this would be the first engine migration under the portal's exact-track read-only opener.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` (merge of #138) |
| Commits | 1 on the branch: `docs(two-weekly-editions): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/two-weekly-editions/change.md` | identity; roadmap/PRD claims vs repo table; every place the ISO week is the key; portal surfaces + DESIGN-GAP; migration options A–D and deploy order; OQ3 options; triggered follow-ups table; autonomous decisions |
| `context/changes/two-weekly-editions/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| `git merge-base HEAD main` | `3d0a8d8` |
| gate (lint/typecheck/unit/build/smoke/e2e) | not run: docs-only step, no code changed. Baseline on main at 3d0a8d8 (inherited, unverified): unit 229 files / 4256 tests, e2e 128 passed |
| Claims checked by reading | `deploy/systemd/ai-digest-{daily,friday,check}.timer` (05:00; Fri 06:00 + 07:30; 09:15), `src/core/db/migrations/0004_digests.sql` (`CHECK week GLOB`), `src/core/db/open.ts` `migrate` (`DB_TOO_NEW`), `src/core/db/read-only.ts` `versionFailure`, `git log` of 0008 (`63cc6a6`, 2026-11-12) vs `read-only.ts` (`7d18264`, 2026-11-13), `scripts/prod-reinstall-local.sh` `timer_words` (exactly five), wrapper `SNAP_FILE_RE`, `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`, `src/core/run-backup.ts` `WEEK_FILE` |

## 4. Next command

`/10x-research two-weekly-editions`

## 5. Open

- Research must settle: migration shape (A/B migration vs C separate `editions.db`), how the deploy migrates at once
  under the exact-track portal opener (`DB_TOO_OLD` window until an engine run; 09:15 `engine-db` alarm), and how
  `prod-reinstall-local.sh` `timer_words` tolerates a new installed-disabled Tuesday timer — `change.md` „Migration and
  rollback”, „Where the ISO week is the key today”.
- Backup/pull regexes (`ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh`
  `SUMS_LINE_RE`, `src/core/run-backup.ts` `WEEK_FILE`) silently drop or refuse a new digest file name; a Pi copy is the
  owner's step (`[human]` row if the pattern changes).
- Future `[human]` rows the plan must carry: enable the Tuesday timer (`systemctl enable --now` of the new timer,
  owner); copy the pull script to the Pi if its regex changes; accept the edition label/subject and any dashboard copy
  (DESIGN-GAP).
- DESIGN-GAP (noted in `change.md` „Portal and design”): the kit has no edition concept for „Ostatni digest”,
  „Następny digest” (`src/app/dashboard/dashboard-view.tsx` `StatTileNext`) and the `/items` week grouping.
- Follow-ups triggered: see `change.md` „Triggered follow-ups” (SE-5 send history if `digests` is rebuilt; check day
  rule #12 rewritten; `weekEntries` suffix; runbook Deploy-disabled wording; `cmd_runs`/`cmd_status` items).
- QUESTION: Edition identity, mail subject per edition and what Tuesday holds after the weekend (PRD v4 OQ3) — `src/core/db/digests.ts` `createDigestStore` / `src/core/mail/compose.ts` `WEEK_LABEL` — blocks: none
- QUESTION: Does the owner accept the 0002–0008 precedent (previous image's CLI refuses a migrated `ai-digest.db`) for this slice, or must the rollback stay tolerant (separate store)? — `src/core/db/open.ts` `migrate` — blocks: none

## 6. Autonomous decisions

1. Next step `/10x-research` instead of the skill's default `/10x-plan` — fixed by the step prompt; the surface spans
   store, five CLI commands, wrapper, installer, Pi script and two portal views. Would change: nothing.
2. Edition slot read as Tuesday 06:00 + 07:30 retry mirroring Friday; PRD FR-020's „05:00” read as the morning run
   (the daily timer) `[human-review]`. Rejected: 05:00 editions (race with the daily summarise). Would change: owner
   insisting on 05:00 mail.
3. OQ3 not decided here (plan's call, `[human-review]`); lean: week + letter or the separate-store option C, Tuesday =
   everything claimed since Friday's build. Would change: the owner naming a label/subject.
4. Migration shape not decided; options A–D recorded with the rollback cost of each. Would change: research results.
5. M-1 follow-ups saying „Trigger: S-06” (M-1 S-06 = `digest-email-delivery`) are not this slice; only their
   „next edit of …” conditions count.
6. Clipboard copy of the next command (skill step) skipped: unattended run, the orchestrator reads §4.
