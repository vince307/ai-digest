---
date: 2026-11-29T06:13:13+01:00
researcher: Claude (autonomous run 2026-11-28-m3, research step)
git_commit: e9a90706552919e81d0fb66f67f24dcd93b680c6
branch: feat/two-weekly-editions
repository: ai-digest
topic: "Two weekly digest editions (Tuesday + Friday): rollback-tolerant store, edition identity, ops, portal"
tags: [research, digest, editions, sqlite, rollback, systemd, wrapper, portal]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: two weekly editions (S-06 `two-weekly-editions`)

**Date**: 2026-11-29T06:13:13+01:00 · **Git Commit**: `e9a9070` · **Branch**: `feat/two-weekly-editions` · **Repository**: ai-digest

## Research Question

From `change.md` (roadmap corrections, options A–D, the two QUESTION lines, triggered follow-ups) and the
orchestrator's ruling on QUESTION 2: design the second (Tuesday) edition so that (1) the previous image stays correct
on the same root after a rollback (AGENTS.md: "Schema changes are forward-only migrations that the current and the
previous image both tolerate"), with a separate optional store as the primary option; (2) the edition has a label
that sorts, fits the constraints that stay, the file name, the subject, the backup regexes and the wrapper EREs;
(3) ops (Tuesday timer installed never enabled, per-edition „nie wyszło” alarm, guardian, reinstall `timer_words`,
windows, `ad-ops-root`); (4) the minimal portal change; (5) a coarse phase shape. Research only.

## Summary

- **QUESTION 2 is answered by a separate store, and the previous image stays correct.** `ai-digest.db` keeps its 8
  migrations (no 0009), so neither the previous image's CLI (`src/core/db/open.ts` `migrate`, `DB_TOO_NEW`) nor
  either portal's exact-track opener (`src/core/db/read-only.ts` `versionFailure`) sees a change. The design keeps
  the week-level state where the previous image reads it and puts only the split into a new `data/editions.db`:
  - `digests` stays one row per ISO week. `digest_items.week` stays the ISO week of the edition, and
    `digest_items.item_id PRIMARY KEY` plus `eligible`'s `NOT EXISTS (… digest_items …)` stay the one claim-once
    rule, which both images share.
  - `editions.db` holds the editions and their send markers, and which edition each claim belongs to.
  - The new image keeps the week row's two markers as a **mirror** for the previous image: `send_started_at` is set
    when the week's first edition starts sending, and `sent_at` when the first edition is confirmed. A certain
    failure restores the marker, as today.
  - The walk-through in „Rollback walk-through” shows that after a rollback the previous image never sends an item
    twice and never loses one. One cost is accepted and tagged `[human-review]` for the plan: when Tuesday's edition
    went out before the rollback, the previous image treats the week as sent. Its Friday run then prints
    `already sent; nothing added` and the Wednesday–Friday items wait for the next Friday, with no alarm. That is
    correct by the previous image's own one-digest-a-week rule.
- **Edition grammar: `<ISO week>-<ISO weekday of the slot>`**, so `2026-W49-2` (Tuesday) and `2026-W49-5` (Friday).
  - The labels sort lexically, within a week and across weeks.
  - The CHECK in `editions.db` is `GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]-[25]'`. The `digests.week` CHECK stays as
    it is, because `digests` rows stay week labels.
  - Edition files are `digest/<label>.md`. The new image also keeps writing the cumulative week file
    `digest/<week>.md`, which `digests.path` points to.
  - So the backup regexes (`run-backup.ts` `WEEK_FILE`, wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE`, Pi
    `ai-digest-pull.sh` `SUMS_LINE_RE`) need **no change and no Pi copy**: edition files are left out silently, and
    their content is in the week file.
  - Engine lines keep `week=<YYYY-Www>` as the first token and add ` edition=<label>` where today's wrapper EREs
    still match (rule under „Edition identity”).
  - Proposed subject: `AI Digest W49 · wtorek — <n> warto obejrzeć` (`… · piątek …`). It is `[human-review]` copy.
  - Tuesday holds everything that became ready and was not claimed since the previous build, i.e. since Friday's
    edition: no date window.
- **Ops.**
  - New units `ai-digest-tuesday.{service,timer}` (Tue 06:00 + 07:30, `Persistent=true`), installed and never
    enabled.
  - Wrapper mode `tuesday`: the `friday` body with a parameterised `weekday_gate` (days 2–4).
  - The check asks per edition, and the Tuesday edition only while the Tuesday timer is enabled.
  - The guardian and the check watch the Tuesday timer only while it is enabled.
  - `prod-reinstall-local.sh` `timer_words` queries each timer separately and allows exactly `not-found → disabled`
    for the new timer.
  - The windows gain Tuesday 05:00–09:15 (reinstall) and `20[5-9]` (deploy).
  - `ad-ops-root` gains `tuesday_timer=`, the timer line and a `tuesday:12` tail.
  - The engine side accepts the mode: `record-run` `MODES`, `RunMode`, `STALE_AFTER_MS`, run-active stale age, chat
    `QUIET_WINDOWS`, notify-failure intro and reasons regex.
- **Portal.**
  - Items and grouping need no change, because `digest_items.week` stays the ISO week and no E2E selector changes.
  - The dashboard needs two changes:
    - „Ostatni digest” reads the latest edition from `editions.db` read-only. When the store is absent it falls back
      to the week row. This is needed because the mirrored week row says „wysłany” after Tuesday while Friday's
      edition is still unsent.
    - „Następny digest” learns Tuesday.
  - No E2E spec asserts either tile (worker sweep of `tests/e2e`). The copy is a DESIGN-GAP.
- **Phases (5)**:
  1. `editions` store and slot rule (tdd).
  2. build-digest, send, check-sent, compose, render and notify copy (tdd).
  3. Wrapper, units, installer, `ad-ops-root`, reinstall and deploy scripts, and the engine mode lists (impl).
  4. Portal dashboard (impl, UI, `Full e2e in phase gate: yes`).
  5. Docs and runbook (impl).

  No separate e2e phase: no browser-only risk was found.

## Detailed Findings

### 1. Today's week-keyed digest (what the previous image does)

- `src/core/db/migrations/0004_digests.sql`:
  - `digests.week TEXT PRIMARY KEY CHECK (week GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]')`.
  - `digest_items.item_id PRIMARY KEY`, `digest_items.week REFERENCES digests (week)`.
  - `0006_*.sql` adds `send_started_at`.
- `src/core/db/open.ts` `openDatabase` sets `journal_mode = WAL`, `busy_timeout = 5000` and `foreign_keys = ON`.
  A claim therefore needs its `digests` row. `migrate` throws `DB_TOO_NEW` on a newer `user_version`.
- `src/core/db/digests.ts` `createDigestStore`:
  - `eligible` is claim-based (`NOT EXISTS (SELECT 1 FROM digest_items d WHERE d.item_id = i.id)`) for both videos
    and posts.
  - `saveDigest` upserts the week row and moves `built_at`; `claim` inserts claims.
  - `previousBuiltAt` is `max(built_at) … WHERE week < ?`.
  - `beginSend` runs in an immediate transaction. In `auto` mode it refuses `sent` or `uncertain`.
  - `unsentOlder` is `week < ? AND sent_at IS NULL`. `latest` is `ORDER BY week DESC`.
- `src/core/run-build-digest.ts` `runBuildDigest`:
  - The label is `isoWeek(now)` and the file `digest/${label}.md`.
  - Inside one immediate transaction: a row with `sentAt` or `sendStartedAt` set is closed (`already sent; nothing
    added` / `send started … not confirmed`). Otherwise it runs `saveDigest`, `claim(eligible.ready)`,
    `renderDigest(entries(week))` and writes the file.
- `src/core/run-send.ts` `runSend`:
  - Usage: `WEEK = /^\d{4}-W\d{2}$/`.
  - Automatic mode sends `unsentOlder` oldest first, then the current week.
  - `sendOneWeek` composes from `digests.path` inside the same immediate transaction as `beginSend`, so a concurrent
    build cannot add an item between composing and the marker.
- `src/core/run-check-sent.ts` `runCheckSent`: `check-sent [--previous]` over `isoWeek` / `previousIsoWeek` via
  `sendState`.

### 2. Rollback-tolerant store design (primary option, answers QUESTION 2)

**Why not A/B.** Any 0009 on `ai-digest.db` makes the previous image's CLI refuse the file on every command
(`open.ts` `migrate`, `DB_TOO_NEW`). Both portals would also show „niedostępne” during the window when one is on the
other's track (`read-only.ts` `versionFailure`: `DB_TOO_NEW` / `DB_TOO_OLD`). That fails the orchestrator's ruling.
Option D (no schema at all) has no distinct Tuesday value that fits the `digests.week` CHECK. **C is the only option
left, and it works**, as follows.

**Store `data/editions.db`.** It follows the existing pattern, per the portal worker on `src/core/db/plan.ts`
`recordPlanReadings`, `usage.ts` `recordCall`, `guests.ts` `openGuestsWriter`, and `withPlanRead` / `withUsageRead`
/ `withGuestsRead`:
- its own forward-only track `src/core/db/editions-migrations/0001_editions.sql`;
- created by the first writer through `openDatabase(path, editionsMigrationsDir)`;
- readers answer `none` when the file is absent and create nothing;
- the previous image's code names no such file, so it never opens it.

Proposed tables (the plan owns the names):
- `editions(label TEXT PRIMARY KEY CHECK (label GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]-[25]'), week TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK (slot IN (2,5)), path TEXT NOT NULL, created_at, built_at, send_started_at, sent_at)`.
- `edition_items(item_id TEXT PRIMARY KEY, edition TEXT NOT NULL REFERENCES editions(label))`: which edition a claim
  belongs to. There is no FK to `items`, because that table lives in the other file.

**Write ordering (error-atomic across the two files).** SQLite with WAL is not atomic across attached files on a
crash, so ATTACH buys little. The proposal is instead: every `editions.db` write happens **inside** the existing
`ai-digest.db` immediate transaction, as its last statement before the commit. An `editions.db` error throws, and
the `ai-digest.db` transaction rolls back (no claim without an edition, no marker without its edition marker).
The only window is a crash or commit failure of `ai-digest.db` after `editions.db` committed. Then:
- for a build, an `edition_items` row points at an item that is unclaimed. The next build's claim makes it
  consistent again, and the repair rule below removes or ignores stale rows;
- for a send, the edition is marked sending while the week row is not. The new image reads the edition as
  uncertain, which is loud and safe.

**Membership and repair rules (new image).**
1. Eligibility is unchanged: `createDigestStore.eligible`, claim-based, shared with the previous image.
2. Edition E of week W = the claims of W that `edition_items` attributes to E. A claim of W with no `edition_items`
   row (made by the previous image after a rollback, or a lost write) belongs to W's **open** edition, the latest
   edition of W that has not started sending. With no open edition, it belongs to the latest edition of W.
3. An edition without its own `sent_at` whose week row has `sent_at` ≥ the edition's `built_at` counts as **sent by
   the week** (the previous image sent the cumulative week file). Automatic `send` skips it and `check-sent` reads it
   as sent. In normal flow this cannot misfire: Tuesday's own `sent_at` is set and equals the mirror, and Friday's
   `built_at` is later than the Tuesday mirror.
4. With `editions.db` absent (fresh deploy, or a restore from a snapshot, since it is not backed up): every week is a
   legacy week. Its claims belong to one implicit edition whose markers are the week row's. The current week's
   unsent claims go to the open edition. So a restore loses no item and re-sends nothing.

**Week-row mirror (what keeps the previous image correct).**
- The new image sets `digests.send_started_at` only when the week's first edition starts sending (no value yet).
- It sets `digests.sent_at` only when the week's first confirmed edition is marked sent.
- A certain failure restores the mirror together with the edition marker.
- `digests.path` stays `digest/<week>.md`. The new build re-renders that cumulative file from `entries(week)` (the
  renderer it uses today) on every build, so the file is byte-shaped like the previous image's.

### 3. Rollback walk-through (previous image on the same root, ignores `editions.db`)

| Situation at rollback | Previous image's Friday `build-digest` / `send` / `check-sent` | Items |
|---|---|---|
| Tuesday edition `W49-2` sent (mirror: `digests` W49 `sent_at`) | build: `already sent; nothing added` (exit 0); send: `already sent`; check: `sent` | Tue–Fri items stay unclaimed, then are claimed once into W50 by the next Friday build. **None lost, none twice**; one Friday mail fewer, no alarm `[human-review]` |
| Tuesday edition built, send failed certainly (mirror restored: both markers null) | build appends Wed–Fri claims to W49 and re-renders `digest/2026-W49.md` (Tue + Wed–Fri); send W49 | Tuesday items reach the owner exactly once (Tuesday's never went out) |
| Tuesday send uncertain (mirror `send_started_at` set) | build: `send started … not confirmed; nothing added`; send: `uncertain` (exit 1, Friday alarm); check: `uncertain` | Correct: the uncertainty is real. The runbook's „check the inbox, then `send <week>`” resends the cumulative week file by hand only |
| Friday edition already sent too | as row 1 | none pending |
| Roll forward again after the previous image built/sent W49 | rule 3: `W49-2` (unsent, built Tue) counts as sent by the week (`sent_at` Fri ≥ built Tue); rule 2: the previous image's W49 claims fall into W49's open edition | no resend; next edition proceeds |
| Rollback before any edition was written (deploy window) | identical to today | — |

Previous-image lines keep parsing: the previous wrapper reads only Friday lines (it has no `tuesday` mode), and those
lines keep `week=<YYYY-Www>` in the place its EREs expect (§ 4).

### 4. Edition identity (OQ3)

- **Label** `YYYY-Www-d` with `d` = ISO weekday of the slot (2 Tuesday, 5 Friday). Strengths:
  - It sorts lexically: `2026-W49-2 < 2026-W49-5 < 2026-W50-2`.
  - It is self-describing and survives a slot move (e.g. `-3`).
  - It keeps the ISO week as a prefix, so the week grouping on `/items` and `formatWeekLabel` stay valid.

  Rejected:
  - `2026-W49a/b`: carries less meaning.
  - A Warsaw date: loses the week prefix that `digest_items.week` needs.
  - The plain week label for Friday plus a suffix for Tuesday: `2026-W49` sorts before `2026-W49-2`, which breaks the
    order.
- **Slot rule (pure, Warsaw):** Tue–Thu gives the Tuesday edition of the current ISO week. Fri–Sun gives the Friday
  edition of the current week. Monday gives the Friday edition of the **previous** ISO week. Consequences:
  - A late `Persistent=` start, a 07:30 retry and a manual `build-digest` from the spool (`deploy/manual-fixtures.ts`,
    kind `build-digest`) all land in the slot's edition.
  - A build in a closed edition prints `already sent; nothing added`, like today's Saturday build.
  - The claim's `digest_items.week` is the **edition's** week, not `isoWeek(now)` (it matters on Monday).
  - The rule holds whether or not the Tuesday timer is enabled. Until it is, only Friday editions arise on schedule.
- **What Tuesday holds:** all of `eligible(now).ready` at Tuesday's build. That is everything that became ready since
  Friday's build: Friday after 06:00, the weekend, Monday and Tuesday's 05:00 summarise. There is no date window, and
  the claim rule makes "exactly one edition" hold.
- **Header range / sources:** an edition's header and `source_health.failing(since)` use the previous edition's
  `built_at`. That is `editions` first, else `previousBuiltAt(week)` for legacy weeks. `run-build-digest.ts` today
  passes `store.previousBuiltAt(week.label)`. The header today is `isoWeekRange(buildDate)` in
  `src/core/digest/render.ts` `renderDigest`. The plan picks the wording (DESIGN-GAP-like copy, `[human-review]`).
- **Subject:** `src/core/mail/compose.ts` `composeDigestMail` takes `week` and parses `WEEK_LABEL = /-W(\d{2})$/`.
  That regex fails on `2026-W49-2`, so the composer must take the week and the slot. Proposal:
  `AI Digest W49 · wtorek — <n> warto obejrzeć[, 1 wybór automatyczny]`, and `· piątek` likewise. `PICK_SUFFIX` is
  unchanged, because it reads the Markdown summary line.
- **Files:** `digest/2026-W49-2.md`, `digest/2026-W49-5.md` (the mail bodies), plus the cumulative
  `digest/2026-W49.md`. The backup regexes are checked by the ops worker:
  - `src/core/run-backup.ts` `WEEK_FILE = /^\d{4}-W\d{2}\.md$/` leaves edition files out silently.
  - The wrapper's `SNAP_FILE_RE` / `SUMS_LINE_RE` and the Pi `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` only
    ever see the week file.

  So **no regex change, no Pi copy**. Widening them would refuse whole snapshots on the old wrapper or Pi script
  (`publish_fail "unexpected staged file"` exit 3; Pi `verify_snapshot` rejects the snapshot). `editions.db` is
  likewise not backed up in this slice, like `plan.db`/`guests.db`. Rule 4 makes its loss harmless.
- **Engine line grammar.** Keep `week=<YYYY-Www>` first. The edition token goes right after `sent` on the `send: …
  sent` line (`send: week=2026-W49 sent edition=2026-W49-2 message_id=…`), and right after `week=` on every other
  line (`build-digest: week=2026-W49 edition=2026-W49-2 file=…`). Checked against `deploy/engine-line-fixtures.ts`
  and the wrapper:
  - `BUILD_SKIPPED_ERE` `^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]` matches.
  - `SENT_REJECTED_ERE` `^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=[1-9][0-9]*$` and `…_PREVIOUS` match.
  - The wrapper-only recipients-ignored `^send: week=[0-9]{4}-W[0-9]{2} sent` matches.
  - An edition token placed between `week=` and `sent` would break the last two.

  The seam fixtures `NEW_SENT_LINES` gain edition lines in the same phase.
- **CLI surface:**
  - `send [<YYYY-Www-d> | <YYYY-Www>]`: the bare week only for a legacy week with no editions, else usage.
    Automatic mode sends older unsent editions (and older unsent legacy weeks) oldest first, then the current
    edition.
  - `check-sent [--previous | --slot tue|fri]`: `--slot` is the latest such slot at or before today. It prints
    `check: week=<W> edition=<E> sent at …` and keeps the exit codes.
  - `build-digest` takes no argument: `units.test.ts` "no unit … names a week label or gives send an argument" stays
    true.

### 5. Ops surface (ops worker, anchored by symbol)

- **Units:**
  - New `deploy/systemd/ai-digest-tuesday.service`: copy of Friday, `ExecStart=… ai-digest-run tuesday`,
    `TimeoutStartSec=2h`, `OnFailure=ai-digest-alert@%n.service`.
  - New `ai-digest-tuesday.timer`: `OnCalendar=Tue *-*-* 06:00 Europe/Warsaw` + `07:30`, `Persistent=true`.
  - `ai-digest-check.service` `After=` gains it.
  - Twelve units become fourteen in `install-ops.sh` `UNITS`, `deploy/systemd/units.test.ts` (`UNITS`, "exactly the
    twelve units", `RUN_SERVICES`, `SuccessExitStatus`, timeouts, the calendar `it.each`) and `install-ops.test.sh`
    (`UNITS`, the `systemd-analyze verify` list, the calendar and timer-line loops). The "not enabled" `find`
    covers the new timer with no change.
- **Wrapper `deploy/systemd/ai-digest-run.sh`:**
  - `weekday_gate`: parameterise it, `tuesday` → 2–4 and `friday` → 5–7, and name the slot in the `missed` text.
  - `mode_friday` becomes shared with `$MODE` in the echo lines.
  - `step` calls `friday_alerts` for `friday|tuesday`.
  - Mode dispatch, `usage`, header and `record_run` `case` gain `tuesday`.
  - `mode_alert` allow-list gains `ai-digest-tuesday.service`.
  - `mode_manual` busy and schedule-soon lists gain `tuesday` (a disabled timer has `"next":null`, so it is safe).
  - `mode_check`:
    - Tue–Thu: `check-sent --slot tue` **only when `unit_enabled ai-digest-tuesday.timer`**, otherwise today's
      `--previous`.
    - Fri–Sun: `check-sent` (Friday).
    - Mon: `--previous`. Keep `previous=sent`.
  - `timer_line ai-digest-tuesday.timer` in check and guardian, gated on enabled (the `backup_enabled` pattern).
- **`scripts/prod-reinstall-local.sh`:**
  - `SERVICES` 5 → 6. `systemctl is-active` prints `inactive` for an absent unit, so this is safe.
  - `TIMERS` gains the Tuesday timer.
  - `timer_words` must query each timer separately (`systemctl is-enabled "$t" 2>/dev/null || true`, empty meaning
    `not-found`). The ops worker's reading of the repo's stub (`deploy/ops/ad-ops.test.ts`) is that a multi-unit
    call stops at the first missing unit. That would fail "exactly five lines" before the install.
  - The before/after equality allows exactly `not-found|"" → disabled` for `ai-digest-tuesday.timer`. Every other
    word must stay equal.
  - Window `day == 2 && 300 ≤ min < 555` beside Friday's.
  - Tests in `scripts/prod-reinstall-local.test.ts`: the five-word stubs and the window table. `20859` flips to
    refuse.
  - Uncertainty: the systemd 255 output for a missing unit is not observed. The per-timer query makes it moot.
- **`scripts/prod-deploy-local.sh`:** window `50[5-9]` gains `20[5-9]`; the busy list (4 services) gains Tuesday.
  Its tests skip on `/Friday/` with the real clock and need the same skip for the Tuesday message.
- **`deploy/ops/ad-ops-root`:**
  - `cmd_status` `for t in daily check friday` gains `tuesday` (`tuesday_timer=`).
  - `cmd_runs` timer loop and `for spec in … friday:12 …` gain `tuesday:12`. Without it, tuesday `run:` lines are
    dropped.
  - Pinned in `deploy/ops/ad-ops.test.ts` and `install-ops.test.sh`. No week word is parsed there.
- **Engine mode lists:**
  - `src/core/run-record-run.ts` `MODES` and `src/core/db/runs.ts` `RunMode`. Without them `record=failed`, and the
    check alarms `record-failed`.
  - `src/core/status/runs.ts` `STALE_AFTER_MS`.
  - `src/core/status/run-active.ts` `STALE_AGE_MS`.
  - `src/core/chat/guards.ts` `QUIET_WINDOWS`: the Friday flags become a weekday set incl. Tuesday.
  - `src/core/run-notify-failure.ts`: `INTRO["ai-digest-tuesday.service"]` („Wtorkowy run …”),
    `FRIDAY_REASONS_LINE_RE` → `mode=(friday|tuesday)`, the unit branch, the `FRIDAY_SENTENCE` week wording and the
    `ADVISORY_SENTENCE["guardian-timer"]` text. `UNIT` already accepts the name.
  - `src/app/dashboard/run-summary.tsx` / `manual-copy.ts` labels („Wtorkowy”).
- **Deploy order:** the image first, then the reinstall (`DEPLOY_CMD`). With the new image and the old wrapper,
  nothing calls `tuesday`, and the Friday lines still match the old EREs. With the old image and a new wrapper (a
  rollback that keeps the reinstall), `tuesday` would run the old `build-digest` on a Tuesday. While the timer is
  disabled, nothing triggers it. If the owner has enabled it, the old image builds and sends week W early (the
  week-level digest on Tuesday), and the claim-once rule still holds. The runbook's rollback note tells the owner to
  disable the Tuesday timer on rollback (`[human]`).

### 6. Portal (portal worker)

- Unchanged (grouping stays the ISO week):
  - `src/core/db/item-browse.ts` (`weeks()` groups `digest_items.week`);
  - `src/core/status/items.ts`, `item-query.ts` `WEEK`;
  - `src/app/items/filters.tsx`, `items-view.tsx` `groups()`, `query-links.ts`;
  - `src/core/status/format.ts` `formatWeekLabel`;
  - `tests/e2e/items.spec.ts` (`/^Tydzień \d+ · \d{4}$/`), `tests/e2e/support/items-expected.ts`, the seed
    (`engine-seed.ts` `saveDigest(thisWeek)`).

  The item page shows no digest membership.
- Changed:
  - `src/core/status/schedule.ts`: `SCHEDULE` gains `tuesdayAt`; `nextDigestAt` becomes the next Tue/Fri 06:00.
    Two `schedule.test.ts` cases change (`2026-11-14T10:00Z → Tue 11-17`, `2026-03-27T12:00Z → Tue 03-31`), and
    `firstCalendar` asserts the Tuesday timer.
  - Whether to show Tuesday before the owner enables the timer: the portal cannot see systemd. Proposal: show
    Tuesday only once `editions.db` holds a slot-2 edition. Before that the next digest is Friday, as today.
  - `src/core/status/dashboard.ts` `lastDigest` (today `digests.latest()`, the week row) reads the latest edition
    through a new `withEditionsRead` and falls back to the week row when the store is `none`.
    `src/app/dashboard/dashboard-view.tsx` `LastDigestTile`/`shortWeek` shows e.g. „W49 · wt”. `StatTileNext`
    detail copy is a DESIGN-GAP.
  - `next.config.ts` `outputFileTracingIncludes` gains `src/core/db/editions-migrations/*.sql`, and
    `scripts/image-smoke.sh` gains `PASS: editions track in the image`. The engine needs the track in the image
    anyway.
  - A readiness line is optional. No `plan_db=`/`guests_db=` precedent exists in
    `src/core/portal/readiness.ts` `optionalStoreLines`, and adding one means `ad-ops-root`/`prod-verify.sh` work.
    Recommendation: none.
- Read-only tolerance: `readOnlyHandle` enforces the exact track length per store. A rollback to an image without
  the track never opens it. The E2E seed deletes `editions.db*` like `usage.db*`/`plan.db*`, so the dashboard falls
  back to the week row.
- Tests that pin labels: `src/core/status/dashboard.test.ts` `lastDigest` (`week: "2026-W45"`) and
  `src/app/dashboard/dashboard-view.test.ts` (labels only). No E2E spec asserts „Następny digest”, „Ostatni digest”
  or a weekday (worker's grep of `tests/e2e`).

## Code References

- `src/core/db/digests.ts` `createDigestStore`, `sendState`, `eligible`, `beginSend`, `unsentOlder`, `latest`: the week store both images share.
- `src/core/db/migrations/0004_digests.sql`: the `digests.week` CHECK and the `digest_items` PK/FK.
- `src/core/db/open.ts` `openDatabase` (WAL, `foreign_keys = ON`), `migrate` (`DB_TOO_NEW`).
- `src/core/db/read-only.ts` `versionFailure`, `readOnlyHandle`: exact-track tolerance.
- `src/core/db/plan.ts` `recordPlanReadings` / `withPlanRead`, `usage.ts` `recordCall` / `withUsageRead`, `guests.ts`: the separate-store pattern.
- `src/core/run-build-digest.ts` `runBuildDigest`, `src/core/run-send.ts` `runSend` / `sendOneWeek` / `refuse`, `src/core/run-check-sent.ts` `runCheckSent`.
- `src/core/digest/week.ts` `isoWeek`, `previousIsoWeek`, `isoWeekRange`; `src/core/digest/render.ts` `renderDigest`; `src/core/mail/compose.ts` `WEEK_LABEL`, `PICK_SUFFIX`, `composeDigestMail`.
- `src/core/run-backup.ts` `WEEK_FILE`; `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`; wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE`.
- `deploy/engine-line-fixtures.ts` `BUILD_SKIPPED_ERE`, `SENT_REJECTED_ERE`, `SENT_REJECTED_ERE_PREVIOUS`, `NEW_SENT_LINES`.
- `deploy/systemd/ai-digest-run.sh` `weekday_gate`, `mode_friday`, `friday_alerts`, `mode_check`, `mode_daily` guardian, `mode_alert`, `mode_manual`, `record_run`.
- `scripts/prod-reinstall-local.sh` `SERVICES`, `TIMERS`, `timer_words`; `scripts/prod-deploy-local.sh` window `case`; `deploy/ops/ad-ops-root` `cmd_status`, `cmd_runs`.
- `src/core/status/schedule.ts` `SCHEDULE`, `nextDigestAt`; `src/core/status/dashboard.ts` `lastDigest`; `src/app/dashboard/dashboard-view.tsx` `LastDigestTile`, `StatTileNext`, `shortWeek`.

## Architecture Insights

- A rollback-safe change to engine state follows a repeated pattern: a new optional file the previous image's code
  never names, with `ai-digest.db` untouched. It is used by `settings.db`
  (`context/archive/2026-11-17-filters-prompts-model/plan.md`: "a separate file so the previous image never opens
  it"), `usage.db`, `plan.db` and `guests.db`. New here: the previous image must also *behave* correctly on shared
  week state. Hence the mirror of the week row's markers, which is the one cross-file invariant this slice adds.
- Error-atomicity across two SQLite files comes from nesting the second file's write inside the first file's
  immediate transaction, as its last statement. Crash-atomicity is not guaranteed. The repair rules (§ 2, rules 2–4)
  cover the residue.
- Keeping `week=` as the first token of engine lines lets parsers that predate the edition keep working. The same
  approach was used for `send:` tail fields (`list_missed=`, `rejected_idx=` placed before ` rejected=`).

## Historical Context (from prior changes)

- `context/archive/2026-11-12-source-health-and-blog-fixes/plan.md` (Migration Notes): the 0002–0008 precedent
  accepted the previous CLI's loud refusal. It predates the exact-track portal opener (`read-only.ts`, `7d18264`,
  2026-11-13). The orchestrator ruling supersedes it for this slice.
- `context/archive/2026-11-17-filters-prompts-model/plan.md`: separate `settings.db`; `runBackup` lists files
  explicitly, so a new file is simply absent from snapshots. Same here.
- `deploy/README.md` § 17 (usage paragraph): the template for a backup-regex rollout (wrapper + Pi in one sitting).
  This design avoids needing it.
- Triggered follow-ups (from `change.md`), with the verdict for this design:
  - `2026-11-11-audit-fixes-batch` #3 (SE-5) does not fire: no migration of `digests`.
  - #12 (Mon–Thu check rule) fires and is rewritten per edition, keeping `previous=sent`.
  - `digest-email-delivery` #1 / `failed-item-retries` #7 (`weekEntries` suffix): take it if phase 2 edits
    `entries` (it will, for edition entries).
  - `verdict-skim-narrowing` #1: take it if `render.ts` is edited (header range).
  - `wrapper-alarm-gaps` busy-retry count: optional; F4 `mv -f` does not fire (no stamp writer added; `place_stamp`
    already handles the main stamps).
  - `portal-login-readiness` OB-50 / db-offsite-backup #4 and `portal-backup-watch` #4, `run-and-source-status` #8:
    closed in substance. The only real remainder is the `tuesday:12` tail, which is in scope anyway.
  - `item-browse-and-page` #6 does not fire (no new week label on `/items`).
  - `digest-always-one-pick` runbook „Deploy disabled” wording: still open in § 13 (no `2026-11-27` or „wyłączony”
    in § 13). Take it in the docs phase.
  - `usage-metering` #6: already done on main.

## Related Research

Not applicable (no earlier research on editions).

## Open Questions

- `[human-review]` Accepting the rollback cost: after a rollback that follows a sent Tuesday edition, the previous
  image skips that Friday's mail and the items wait a week, silently. The alternatives are worse: no mirror means the
  previous image re-sends the Tuesday items, and mirroring only `send_started_at` means a false „uncertain” alarm
  whose instructions resend by hand.
- `[human-review]` Subject and header copy, the dashboard tile copy (DESIGN-GAP): proposals above.
- `[human-review]` Slot time Tuesday 06:00 + 07:30, read from FR-020's „05:00” as the morning run (change.md
  decision 3).
- `[human]` rows for the plan: the owner enables `ai-digest-tuesday.timer` after the reinstall; on rollback the owner
  disables it (runbook); the owner accepts the copy.
- Unobserved: `systemctl is-enabled` output for a missing unit on the server's systemd. The per-timer query in
  `timer_words` makes the answer irrelevant. The plan's test stub should model both forms.

## Proposed phase shape (for `/10x-plan`)

1. **`editions` store and slot rule**: `Driver: tdd`. `src/core/db/editions.ts` + `editions-migrations/0001`, the
   slot rule (pure, Warsaw, DST), membership and repair rules 2–4, the week-row mirror helpers. It includes
   rollback simulations: drive `createDigestStore` the way the previous image's build/send call it on a root the
   new code wrote, and assert no double claim and no resend. No UI.
2. **Engine commands per edition**: `Driver: tdd`. `run-build-digest.ts` (edition and cumulative week file, header
   range, sources since the previous edition), `run-send.ts` (edition labels, older-first, nested `editions.db`
   writes, mirror), `run-check-sent.ts` (`--slot`), `mail/compose.ts` subject, `render.ts`, edition line tokens plus
   the `engine-line-fixtures.ts` seam rows, `run-notify-failure.ts` copy and regex. Triggered `weekEntries`
   follow-up. No UI.
3. **Ops**: `Driver: impl`. New units, wrapper `tuesday` mode, gated check and guardian, `install-ops.sh` / tests,
   `ad-ops-root`, `prod-reinstall-local.sh` `timer_words` and windows, `prod-deploy-local.sh`, engine mode lists
   (`record-run`, `runs.ts`, `run-active.ts`, `chat/guards.ts`). Gate adds the Docker `install-ops.test.sh`,
   shellcheck and `systemd-analyze`. No UI.
4. **Portal dashboard**: `Driver: impl`; touches UI (`src/app/dashboard/`, `src/app/page.tsx`) and
   `next.config.ts`. `withEditionsRead`, `lastDigest` per edition, `nextDigestAt` Tue/Fri, run labels, image-smoke
   line, E2E seed deletes `editions.db*`. `Full e2e in phase gate: yes`; visual gate shot of the dashboard tiles.
5. **Docs and runbook**: `Driver: impl`. `deploy/README.md` §§ 7, 13 (Deploy-disabled wording), 15, 17 (Tuesday
   rows, windows, fourteen units, enable/disable commands, rollback note), AGENTS.md bullets, `[human]` rows.
   Before any e2e phase. There is none: no risk needs a browser beyond phase 4's full-suite gate.
