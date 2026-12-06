# two-weekly-editions Implementation Plan

## Overview

Slice S-06 of milestone M-3 (`context/foundation/roadmap.md` `### S-06`; PRD v4 FR-020 modified, FR-014, FR-015,
FR-016 preserved, Open Questions 3), run `2026-11-28-m3`, branch `feat/two-weekly-editions` from `main` at `3d0a8d8`.
The digest goes out by itself on Tuesday and on Friday. Each edition holds the items that became ready since the
previous edition, every item reaches exactly one edition, and the „nie wyszło” check asks about each edition.

Approach (research option C, adopted): `ai-digest.db` gets **no migration**. The week row of `digests` and the
claim-once rule of `digest_items` stay where the previous image reads them. The edition split and the per-edition send
markers live in a new optional `data/editions.db` with its own forward-only track. The new image also keeps the week
row's two send markers as a **mirror**, set by the week's first edition, so after a rollback the previous image never
re-sends Tuesday's items. The Tuesday unit pair ships installed and never enabled. The owner enables it.

Binding rules applied:
- Forward-only data change that the previous image tolerates (PRD v4 Constraints; AGENTS.md § Database access; profile § 4).
- Journal words move with their parser and seam test in the same phase (run contract).
- Timers stay with the owner: the unit ships disabled and the owner step is a `[human]` row (run contract).
- Polish copy with no source in `designs/signal/` gets a `DESIGN-GAP` comment, a `change.md` note and a `[human]` row (profile § 6).
- AGENTS.md and the runbook describe every new command word, line token and unit in the last impl phase (step prompt).

`context/foundation/lessons.md` does not exist (checked), so no lesson applies.

## Current State Analysis

From `research.md` (commit `e9a9070`, code identical to `3d0a8d8`). Symbols re-read for this plan:

- `src/core/db/digests.ts` `createDigestStore` (shared contract with the previous image):
  - `eligible` is claim-based (`NOT EXISTS … digest_items`).
  - `saveDigest` upserts the week row and moves `built_at` only.
  - `claim` inserts into `digest_items` (`item_id` PRIMARY KEY).
  - `weekEntries` feeds `entries(week)`.
  - `previousBuiltAt` is `max(built_at) WHERE week < ?`.
  - `beginSend` is immediate; `auto` refuses `sent` or `uncertain`.
  - `markSent`, `restoreSendStarted`; `latest` is `ORDER BY week DESC`; `unsentOlder` is `week < ? AND sent_at IS NULL`.
- `src/core/db/migrations/0004_digests.sql`: `digests.week` has a `GLOB '…-W[0-9][0-9]'` CHECK, so no edition label
  fits the week row.
- `src/core/run-build-digest.ts` `runBuildDigest`:
  - label `isoWeek(now)`, file `digest/<week>.md`;
  - closed on `sentAt`/`sendStartedAt` (`already sent; nothing added`, `send started … not confirmed`);
  - the `build-digest: week=…` line.
- `src/core/run-send.ts`:
  - `USAGE`, `WEEK`, automatic older-first then the current week;
  - `sendOneWeek` composes from `digests.path` inside the `beginSend` transaction;
  - the `send: week=<W> …` lines, the sent line at `ctx.listMissed`/`rejected_idx`/`rejected`.
- `src/core/run-check-sent.ts`: `check: week=<W> sent at|not built|built, not sent|uncertain`, `--previous`. Only the
  exit code is read by the wrapper (grep: no parser of `check:` lines).
- `src/core/mail/compose.ts` `composeDigestMail({week, markdown})`:
  - `WEEK_LABEL = /-W(\d{2})$/` throws on any other label;
  - `PICK_SUFFIX` reads the summary line.
- `src/core/digest/render.ts`:
  - header `# AI Digest — tydzień ${week} (${isoWeekRange(buildDate)})`;
  - `verdictOf` falls back to `skim` for an unreadable entry (follow-up `verdict-skim-narrowing` #1).
- Ops:
  - `deploy/systemd/ai-digest-run.sh` `weekday_gate`, `mode_friday`, `friday_alerts`, `mode_check` (Fri–Sun
    `check-sent`, Mon–Thu `check-sent --previous`, `previous=sent`), the guardian `timer_line`, `mode_alert`,
    `mode_manual`, `record_run`;
  - `scripts/prod-reinstall-local.sh`: `SERVICES` and `TIMERS` (five each), `timer_words` („exactly five lines”);
  - `scripts/prod-deploy-local.sh`: window `50[5-9]`;
  - `deploy/ops/ad-ops-root`: `cmd_status`, `cmd_runs`.
- Engine mode lists:
  - `src/core/db/runs.ts` `RunMode = "daily" | "friday" | "check" | "backup"`;
  - `src/core/run-record-run.ts` `MODES`;
  - `src/core/status/runs.ts` `STALE_AFTER_MS`;
  - `src/core/status/run-active.ts` `STALE_AGE_MS`;
  - `src/core/chat/guards.ts` `QUIET_WINDOWS` (`friday?: boolean` flags);
  - `src/core/run-notify-failure.ts` `INTRO`, `FRIDAY_REASONS_LINE_RE`, `FRIDAY_SENTENCE`.
- Portal:
  - `src/core/status/schedule.ts` `SCHEDULE = { dailyAt: "05:00", fridayAt: "06:00" }`, `nextDigestAt`;
  - `src/core/status/dashboard.ts` `lastDigest` (`digests.latest()`);
  - `src/app/dashboard/dashboard-view.tsx` `LastDigestTile`, `shortWeek`, `StatTileNext`;
  - `src/app/dashboard/run-summary.tsx` mode rows (E2E filters `hasText: "Piątkowy"`);
  - `manual-copy.ts` `SCHEDULED_WORDS`, `BUILD_HELPER`.
- E2E: no spec asserts „Ostatni digest”, „Następny digest” or a weekday; `tests/e2e/support/engine-seed.ts` deletes
  `usage.db*`/`plan.db*`.

## Desired End State

- `pnpm run build-digest` builds the **caller's edition** (plan-review F1: the slot is never derived from the weekday):
  - with no argument (the Friday unit, the manual-run kind, a hand run), on any day, the current ISO week's
    (`isoWeek(now)`, as today) Friday edition `YYYY-Www-5`;
  - with `--tuesday` (passed only by the wrapper's `tuesday` mode, or by hand), the current ISO week's Tuesday edition
    `YYYY-Www-2`. The previous image refuses the flag (exit 2, `usage: build-digest`), so a rollback with the Tuesday
    timer still enabled fails loudly instead of mailing the week on Tuesday.
  - It claims every ready, unclaimed item into that edition.
  - **While no Tuesday edition exists** (the default after deploy, Tuesday timer off), the Friday edition file, its
    mail subject and its header are byte-identical to today's week digest; only journal lines gain ` edition=`.
  - It writes the edition file `digest/<label>.md` and re-renders the cumulative week file `digest/<week>.md`, which
    is still `digests.path`.
  - A closed edition prints `already sent; nothing added`.
- `pnpm run send [--tuesday]` sends the older unsent editions (and older unsent legacy weeks) oldest first, then the
  current edition (Friday's, or Tuesday's with `--tuesday`). The subject is `AI Digest W49 · wtorek — <n> warto
  obejrzeć` (or `· piątek`) only when the edition's week has a Tuesday edition row; a Friday edition alone and a
  legacy week keep today's subject.
  - `send <YYYY-Www-d>` sends one edition, also an already sent one.
  - `send <YYYY-Www>` is accepted only for a week with no editions.
- `pnpm run check-sent [--previous | --tuesday]` answers the current week's Friday edition, the previous week's Friday
  edition, or the current week's Tuesday edition. Exit codes are unchanged.
- Engine lines keep `week=<YYYY-Www>` as the first token:
  - ` edition=<label>` follows `week=` on most lines;
  - on the `send: … sent` line it follows `sent`;
  - every wrapper ERE still matches.
- `ai-digest-tuesday.{service,timer}` (Tue 06:00 + 07:30 Europe/Warsaw, `Persistent=true`) are installed and never
  enabled. Wrapper mode `tuesday` runs `build-digest --tuesday` then `send --tuesday` with weekday gate Tue–Thu.
- The 09:15 check:
  - asks `--tuesday` Tue–Thu only while the Tuesday timer is enabled;
  - otherwise asks `--previous`, as today;
  - asks Friday on Fri–Sun and `--previous` on Monday.
- The reinstall accepts the new timer's `not-found → disabled` transition only.
- After a rollback to the previous image on the same root, no item is sent twice and none is lost. This is proven by
  an automated test.
- The dashboard:
  - „Ostatni digest” shows the latest edition („W49 · wt”), or the week row when `editions.db` is absent.
  - „Następny digest” shows the next Tuesday or Friday. Tuesday appears only once a Tuesday edition exists.
  - The runs card gains a „Wtorkowy” row once a Tuesday run is recorded (a `friday`-mode row of `runs.db` started
    Tue–Thu Warsaw; plan-review F2).

### Key Discoveries:

- `digests.week` CHECK (`0004_digests.sql`) and `open.ts` `migrate` `DB_TOO_NEW` mean that any 0009 breaks the
  previous image's CLI and both portals' exact-track opener (`read-only.ts` `versionFailure`). Only a separate store
  stays rollback-tolerant (research § 2).
- The previous image decides „closed / already sent” from the week row only, so the mirror of
  `send_started_at`/`sent_at` is what stops it re-sending Tuesday's items (research § 3).
- A gap in research rule 3 was found while planning. Suppose Tuesday's send failed certainly and Friday's then
  succeeded: the mirrored week `sent_at` (Friday) ≥ Tuesday's `built_at`, so rule 3 as written counts Tuesday as „sent
  by the week”. That is false. The rule is narrowed here (Phase 1 § 3): a week row's `sent_at` counts for an edition
  only when it differs from every edition's own `sent_at` of that week. Only then did another image send the week file.
- No parser reads `check:` lines (grep of `deploy/`, `scripts/`, `src/`). The wrapper uses the exit code and echoes
  `previous=sent` itself, so check lines can gain ` edition=` freely.
- `deploy/engine-line-fixtures.ts`:
  - `SENT_REJECTED_ERE` and `…_PREVIOUS` (`^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=`), the wrapper's
    recipients-ignored grep (`^send: week=… sent`) and `BUILD_SKIPPED_ERE` (`^build-digest: week=… .* skipped=`) all
    match when ` edition=` sits after `sent` / after `week=`.
  - An edition token between `week=` and `sent` would break the first two.
- The backup regexes `run-backup.ts` `WEEK_FILE`, wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE` and the Pi's
  `ai-digest-pull.sh` `SUMS_LINE_RE` only ever see the cumulative week file. Edition files are left out silently, so
  nothing changes and no Pi copy is needed.

## What We're NOT Doing

- No migration of `ai-digest.db`. No change to the SQL or semantics of any existing `DigestStore` method, because
  they are the previous image's contract. New reads may be added beside them.
- No backup of `editions.db` and no backup of edition files. Repair rule 4 makes the loss of `editions.db` harmless.
  Its only cost is in Known risks.
- No change to `/items` grouping, the `?week=` filter or `formatWeekLabel`. `digest_items.week` stays the ISO week.
- No readiness line for `editions.db` (no `plan_db=`/`guests_db=` precedent; `ad-ops-root`/`prod-verify.sh` would change).
- No new manual-run kind. The existing `build-digest` kind builds the slot's edition through the same command.
- No date window for Tuesday. Membership stays the claim, never a timestamp.
- No enabling of any timer, and no edit of secrets, Caddy or the home device.
- Out-of-scope follow-ups, restated in the seam sweep with their trigger:
  - the send-recipients busy-retry count (`wrapper-alarm-gaps`);
  - the stored claim cause (`summarise-failure-visibility` #2, needs a `digest_items` migration);
  - SE-5 send history (fires only with a `digests` migration);
  - the late-06:00 retry merge (audit-fixes #7: the same shape now applies to Tuesday, noted in the runbook);
  - `db-offsite-backup` #1 „backup timer never enabled stays silent” (`Trigger: S-04 or S-06 planning`): the backup
    set does not change here, and `backup=not-enabled after-setup` already alarms once § 17 was started (decided at
    review, as `portal-sources` did for S-04).

## Implementation Approach

Four phases, each green on its own:
1. The store and the pure rules (tdd).
2. The engine commands that use them, with the rollback proof (tdd).
3. Ops (impl), so that the `tuesday` mode exists only after the engine understands editions.
4. The portal dashboard, the docs and the seam sweep (impl, full E2E).

The deploy order at ship is the image first, then the reinstall (`DEPLOY_CMD`). A new image with the old wrapper never
calls `tuesday`, and its Friday lines still match the old EREs.

## Critical Implementation Details

- **Cross-file write order.**
  - Every `editions.db` write runs **inside** the open `ai-digest.db` immediate transaction (build: around
    `saveDigest`/`claim`; send: around `beginSend`, the mirror and `markSent`/restore), as its last statement before
    the commit.
  - An `editions.db` error throws and rolls the `ai-digest.db` transaction back.
  - A crash between the two commits leaves only residue that repair rules 2 and 3 tolerate.
  - Do not ATTACH.
- **Mirror rule.**
  - The week row's `send_started_at` is set only when it is null.
  - Its `sent_at` is set when it is null **or when it equals this edition's previous own `sent_at`** (an explicit
    resend of the edition that set the mirror), always with the identical ISO string written to the edition's own
    `sent_at`. Invariant: the week row's `sent_at` equals some own edition `sent_at` iff the new image wrote it, which
    is what the narrowed rule 3 reads (plan-review F3: without the second clause an explicit `send <W>-2` resend makes
    the stale week `sent_at` match no edition, so an unsent Friday edition built before it reads as „sent by the week”).
  - A certain failure restores both to their previous values (the week row's only if this send set it).
- **Edition entries come from `entries(week)`**, filtered by the membership rule. The edition renderer and the
  cumulative week renderer are the same `renderDigest`, called twice.

## Phase 1: Editions store, slot rule and membership rules

Driver: tdd
Driver why: the store, the slot rule and the membership/send-state rules are absent and pure or temp-file rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (new track in the image). **`deploy/` affected: no.** There is no rendered UI and no
route. Nothing calls the new code yet.

### Changes Required:

#### 1. The track

**File**: `src/core/db/editions-migrations/0001_editions.sql` (new)

**Intent**: an optional second database that the previous image never names, created only by the first write.

**Contract**:
- `editions(label TEXT PRIMARY KEY CHECK (label GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]-[25]'), week TEXT NOT NULL
  CHECK (week = substr(label, 1, 8)), slot INTEGER NOT NULL CHECK (slot IN (2, 5) AND slot = CAST(substr(label, 10, 1)
  AS INTEGER)), path TEXT NOT NULL, created_at TEXT NOT NULL, built_at TEXT NOT NULL, send_started_at TEXT, sent_at
  TEXT)`.
- `edition_items(item_id TEXT PRIMARY KEY, edition TEXT NOT NULL REFERENCES editions (label), added_at TEXT NOT NULL)`.
- Index `edition_items_edition`.
- `IF NOT EXISTS` throughout, with a header comment as in `usage` 0001: ISO UTC text, ids and fixed words only.

#### 2. The store

**File**: `src/core/db/editions.ts` (new), test `src/core/db/editions.test.ts` (new)

**Intent**: write and read editions with the `plan.ts`/`usage.ts` handle discipline.

**Contract**:
- `editionsMigrationsDir`, `editionsDbPath(root)` (`<root>/data/editions.db`), `openEditionsWriter(root)` (one
  read-write handle per path, creates the file), `withEditionsRead(env, fn)` → `{ok:true,value} | {ok:false,
  state:"none"|"busy"|"unavailable"}` (read-only, never creates or migrates, through `readOnlyHandle`), and
  `closeEditionsDbs()`.
- `createEditionStore(db)`: `edition(label)`, `editionsOfWeek(week)` (ascending), `latest()`, `attributions(week)`
  (`item_id → edition`), `saveBuilt(label, path, now)` (insert or move `built_at`), `attribute(label, itemIds, now)`,
  `beginSend(label, at, mode)` (same `BeginSendResult` shape as the week store), `markSent`, `restoreSendStarted`, and
  `unsentBefore(label)` (labels `< label` with `sent_at` null, ascending).

#### 3. Slot rule and the membership/send-state rules

**File**: `src/core/digest/edition.ts` (new), test `src/core/digest/edition.test.ts` (new)

**Intent**: one pure place that names editions and decides membership and send state over rows of both files.

**Contract**:
- `EDITION_LABEL = /^(\d{4}-W\d{2})-([25])$/`, `type Slot = 2 | 5`.
- `editionFor(now, slot: Slot = 5): { week; slot; label }`: the week is always `isoWeek(now)` (Warsaw, DST-safe, the
  same label today's commands use on every weekday, Monday included); the slot comes only from the caller (the
  `--tuesday` flag), never from the weekday (plan-review F1). `parseEdition(label)`, and `SLOT_WORD = { 2: "wtorek",
  5: "piątek" }` with the short `{ 2: "wt", 5: "pt" }`. `hasTuesday(weekEditions)` decides the slot-word copy
  (subject, header): none for a week with only a Friday edition.
- `membership(claims: string[], attributions, editions)`: rule 2. A claim with no attribution belongs to the week's
  open edition (the latest without `send_started_at`/`sent_at`), else to its latest edition.
- `editionSendState(edition, weekRow, weekEditions)` → `fresh | sent | uncertain`:
  - The edition's own markers come first.
  - Otherwise it is `sent` „by the week” only when `weekRow.sentAt` is set, `≥ edition.builtAt`, and differs from
    every own `sentAt` of `weekEditions`. This is rule 3, narrowed; see Key Discoveries.
- `missingEditionState(slot, weekRow, weekEditions)` → `not_built | sent`. It is `sent` only under the same „by the
  week” condition, when the week row was sent by another image after the week's last edition was built.
- `legacy` (rule 4): when `editions.db` is absent, or a week has no edition rows, the week row's markers stand for the
  week's one implicit edition.

#### 4. Image

**File**: `next.config.ts`, `scripts/image-smoke.sh`

**Intent**: ship the track in the portal bundle and the image.

**Contract**:
- `"src/core/db/editions-migrations/*.sql"` in `outputFileTracingIncludes["/*"]`.
- An image-smoke twin of the usage check printing `PASS: editions track in the image`.

### Success Criteria:

#### Automated Verification:

- `editions.test.ts`:
  - absent file → `none`, and the reader creates nothing;
  - the first write creates the file, and re-applying 0001 is a no-op;
  - a newer `user_version` → `unavailable`;
  - CHECKs refuse `2026-W49-3`, `2026-W49`, a week that differs from the label prefix, and a slot that differs from the suffix;
  - `beginSend` auto refuses `sent`/`uncertain`;
  - `unsentBefore` is ascending and crosses weeks.
- `edition.test.ts`:
  - `editionFor` for each Warsaw weekday, default slot (Friday of `isoWeek(now)`, Monday included) and slot 2;
  - the hour before and after Warsaw midnight;
  - both DST Sundays;
  - Monday of ISO W01 → that W01's edition, and a 53-week year;
  - lexical order `W49-2 < W49-5 < W50-2`;
  - `hasTuesday` false for a Friday-only week.
- `edition.test.ts` membership and send state:
  - unattributed claims → open edition, else latest;
  - own markers win;
  - Tuesday certain failure + Friday sent → Tuesday still `fresh` (the narrowed rule);
  - previous-image send (week `sent_at` matches no edition) → earlier editions `sent`;
  - missing Friday after a previous-image send → `sent`, else `not_built`;
  - legacy week.
- Deliberate breaks, each turning a named row red and then restored, with the meta-check recorded in handoff §3:
  - drop the „differs from every own `sentAt`” clause;
  - derive the default slot from the weekday (Tue–Thu → 2);
  - let the reader open through `openDatabase`.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the editions track line, twin of the line `PASS: usage track in the image` seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 image` — regex `^PASS: editions track in the image$` in the merge sha's image log

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Engine commands per edition and the rollback proof

Driver: tdd
Driver why: build-digest, send and check-sent are week-keyed today and temp-root command rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes.** **`deploy/` affected: yes** (seam fixtures only; no wrapper change). There is no
rendered UI. After this phase the Friday timer produces the Friday edition, byte-identical in file, subject and header
to today's week digest, and a Tuesday edition arises only from `build-digest --tuesday` by hand, because no Tuesday
unit exists yet.

### Changes Required:

#### 1. build-digest per edition

**File**: `src/core/run-build-digest.ts`, test `src/core/run-build-digest.test.ts`

**Intent**: build the slot's edition, keep the week row and the cumulative week file the previous image reads, and
take the header range from the previous edition.

**Contract**:
- `USAGE = "usage: build-digest [--tuesday]"`; any other argument exits 2 as today.
- `editionFor(now, flag ? 2 : 5)` gives the edition E of week W. Inside the existing immediate transaction:
  - E is closed by `editionSendState` (own markers or „by the week”). Its line is
    `build-digest: week=<W> edition=<E> already sent; nothing added`, or `… send started at <ts> not confirmed;
    nothing added (run send to check)`.
  - Otherwise: `saveDigest(W, "digest/<W>.md")`, `claim(W, ready)`, then as the last statement
    `saveBuilt(E, "digest/<E>.md")` and `attribute(E, readyIds)`.
- Files: `digest/<E>.md` from `renderDigest` over E's members, with a header naming the slot and the span since the
  previous edition's `built_at` (editions first, else `previousBuiltAt(W)`) — but when W has no Tuesday edition row
  (`hasTuesday` false), without the `edition` model, so the file is byte-identical to the week file. `digest/<W>.md`
  is re-rendered from `entries(W)` with today's header.
- `source_health.failing(since)` uses the same previous-edition time.
- The `build-digest:` summary line gains ` edition=<E>` right after `week=<W>`, and every other token stays in place.
- The week row stays unclosed while it is mirrored, because the new image decides closedness per edition.

#### 2. Render and the triggered follow-ups

**File**: `src/core/digest/render.ts`, `src/core/db/digests.ts` `weekEntries`/`entries`, tests

**Intent**: the edition header, and the two follow-ups whose trigger („next edit of `render.ts` / `weekEntries`”) fires here.

**Contract**:
- `RenderModel` gains an optional `edition: { slot; since: Date | null }`. With it the header is `# AI Digest —
  tydzień <W> · <wtorek|piątek> (<polishRange(since, buildDate)>)`, with `isoWeekRange` when `since` is null. Without
  it the header is byte-identical to today's. `// DESIGN-GAP:` comment.
- `verdictOf`: an unreadable entry with no valid column hint goes to `skip`, not `skim` (`verdict-skim-narrowing` #1).
- `entries`: a `no_transcript` claim whose item now has an `ok` transcript keeps `summaryFailed: true`
  (`failed-item-retries` #7 / `digest-email-delivery` #1). The read is added beside the existing SQL. The claim
  semantics are unchanged.

#### 3. send per edition, with the mirror

**File**: `src/core/run-send.ts`, `src/core/mail/compose.ts`, tests `src/core/run-send.test.ts`, `src/core/mail/compose.test.ts`

**Intent**: send editions oldest first, keep the week-row mirror, and keep every legacy path.

**Contract**:
- `USAGE = "usage: send [--tuesday|<YYYY-Www-d>|<YYYY-Www>]"`.
- Automatic mode (no argument: current E = `W-5`; `--tuesday`: `W-2`) sends `unsentBefore(current E)` plus older
  legacy weeks (week rows `< W` with `sent_at` null and no edition rows), oldest label first, then the current E.
  `not built` applies when E has no row.
- A label `YYYY-Www-d` sends that edition (explicit mode, also when sent). A bare week is accepted only for a week with
  no edition rows. Otherwise it exits 2 with `send: week=<W> has editions; name one: <labels>`.
- In `sendOneWeek`'s transaction, an edition is composed from `editions.path`, then:
  - the week row's `send_started_at` is set if null;
  - the edition's `beginSend` runs last.
  - On confirm, `markSent` sets the edition and the week row per the mirror rule (null, or equal to this edition's
    previous own `sent_at`) with the same ISO string.
  - On a certain failure, both are restored.
- Lines:
  - `send: week=<W> sent edition=<E> message_id=…` (the token right after `sent`);
  - every other edition line is `send: week=<W> edition=<E> …`;
  - the `uncertain` hint names `send <E>`;
  - legacy-week lines are byte-identical to today's.
- `composeDigestMail({ week, slot?, markdown })`: with `slot` the subject is `AI Digest W<ww> · <wtorek|piątek> —
  <n> warto obejrzeć[, 1 wybór automatyczny]`, and without it the subject is today's. `sendOneWeek` passes `slot`
  only when the edition's week has a Tuesday edition row (`hasTuesday`), so a Friday-only week mails today's
  subject. `// DESIGN-GAP:` comment.

#### 4. check-sent per edition

**File**: `src/core/run-check-sent.ts`, test `src/core/run-check-sent.test.ts`

**Intent**: the per-edition question the 09:15 check asks.

**Contract**:
- `usage: check-sent [--previous|--tuesday]`. No flag is the current week's Friday edition. `--previous` is the
  previous week's Friday edition. `--tuesday` is the current week's Tuesday edition.
- Edition weeks print `check: week=<W> edition=<E> sent at <ts> | not built | built, not sent | uncertain (send
  started <ts>)` through `editionSendState`/`missingEditionState`.
- Legacy weeks print today's line.
- Exit codes are unchanged (0 sent, 1 otherwise, 2 usage or open failure).

#### 5. Seam rows

**File**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts` (fixture rows only), `src/core/portal/journal-seam.test.ts` if it lists send lines

**Intent**: prove that today's EREs match the new lines.

**Contract**:
- `NEW_SENT_LINES` gains edition sent lines: plain, `list_missed=yes rejected_idx=1 rejected=1`, and `rejected=2`.
- A `build-digest: week=… edition=… … skipped=1` fixture.
- Existing rows are unchanged.

#### 6. The rollback proof

**File**: `src/core/editions-rollback.test.ts` (new)

**Intent**: research § 3 as an automated walk. The new commands write a temp root, then the **previous image's**
decisions are driven through the unchanged week store. Those decisions are the `3d0a8d8` `runBuildDigest`/`runSend`
sequence, re-stated in the test with the symbols cited: closed on `sentAt`/`sendStartedAt`, else `saveDigest` +
`claim(eligible.ready)`; `beginSend(week, at, "auto")`.

**Contract**: one row per walk-through situation, asserting no item is claimed twice and no week mail repeats an
already sent item:
- Tuesday sent → previous Friday `already sent`, items wait for the next week's claim;
- Tuesday certain failure → previous Friday sends the cumulative week;
- Tuesday uncertain → previous `uncertain`;
- roll forward after the previous image built and sent the week → no resend, and the next edition proceeds;
- `editions.db` deleted (restore) → the current week's unsent claims go to the open edition, and nothing is re-sent;
- Tuesday sent, explicit `send <W>-2` resend, Friday edition built earlier (a Monday manual build) → Friday still
  `fresh` and sent on Friday (the F3 mirror clause);
- Tuesday timer off (no `--tuesday` ever): a Wednesday manual build and the Friday run give one Friday mail with
  today's subject and header and every item, exactly as the `3d0a8d8` sequence would (plan-review F1).

Also a cross-file fault row: an injected `editions.db` write error leaves `ai-digest.db` without the claim or the
marker.

### Success Criteria:

#### Automated Verification:

- `run-build-digest.test.ts`:
  - no flag picks `W-5` on Mon/Tue/Fri/Sat, `--tuesday` picks `W-2`, another argument exits 2;
  - the edition file and the cumulative week file are written, and the week file is byte-identical to a pre-slice
    render of the same entries; a Friday-only week's edition file equals the week file;
  - a closed edition prints `already sent; nothing added`;
  - Friday after a sent Tuesday claims only the new items;
  - the header since the previous edition;
  - `sources_failing` since the previous edition;
  - ` edition=` on the summary line.
- `render.test.ts`: the edition header, a legacy header byte-identical, unreadable entry → „Pomiń”, and the
  `summaryFailed` suffix kept after a by-id summary.
- `run-send.test.ts`:
  - older editions and legacy weeks first;
  - explicit edition, a bare week refused when the week has editions, and a legacy week accepted;
  - `--tuesday` sends `W-2` and never `W-5`;
  - the mirror (first edition sets the week row, a second edition leaves it, an explicit resend of the first moves it);
  - certain failure restores both, an uncertain marker kept;
  - the edition subject, and today's subject for a Friday-only week;
  - legacy lines byte-identical.
- `run-check-sent.test.ts`: `--tuesday`, `--previous`, no flag, missing edition, by-the-week, legacy week, and the usage exit 2.
- `editions-rollback.test.ts`: the seven walk-through rows and the cross-file fault row.
- Seam: `ai-digest-run.test.ts` and the fixtures' ERE rows match every new edition line.
- Deliberate breaks, each red and then restored, with the meta-check recorded in handoff §3:
  - put ` edition=` between `week=` and `sent`;
  - write the mirror's `sent_at` on every edition;
  - move the `editions.db` write before the claim.
- `deploy/systemd/ai-digest-run.sh` unchanged (`git diff --quiet` on it).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Ops — Tuesday units, wrapper mode, check, installer and scripts

Driver: impl
Driver why: shell, units and pinned ops lists across many files whose tests are list updates around a known shape, not test-led logic.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (mode lists, notify copy). **`deploy/` affected: yes** (a reinstall at ship, which
`DEPLOY_CMD` performs). There is no rendered UI change. The run-summary row and the copy maps move in Phase 4. If
`RunMode` forces a label map to type-check, only the key is added here.

### Changes Required:

#### 1. Units

**File**: `deploy/systemd/ai-digest-tuesday.service`, `ai-digest-tuesday.timer` (new), `ai-digest-check.service`, `deploy/ops/install-ops.sh`, `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.test.sh`

**Intent**: a Tuesday twin of the Friday pair, installed and never enabled.

**Contract**:
- The service copies Friday's: `ExecStart=… ai-digest-run tuesday`, the same `TimeoutStartSec`, `SuccessExitStatus`
  and `OnFailure=ai-digest-alert@%n.service`.
- The timer is `OnCalendar=Tue *-*-* 06:00:00 Europe/Warsaw` and `Tue *-*-* 07:30:00 Europe/Warsaw`, with `Persistent=true`.
- The check service `After=` gains the Tuesday service.
- `UNITS` goes from twelve to fourteen in all three lists. `systemd-analyze verify` and „not enabled” cover them.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh`, test `deploy/systemd/ai-digest-run.test.ts`

**Intent**: mode `tuesday` shares the Friday body, and the check and the guardian learn the Tuesday timer only while
it is enabled.

**Contract**:
- `weekday_gate`: `tuesday` allows 2–4 and `friday` allows 5–7. The `missed` text names the slot.
- `mode_friday` becomes the shared body with `$MODE` in its lines (also the `run: mode=friday store_fault=` line of
  `friday_alerts`). In `tuesday` mode both steps get `--tuesday` (`build-digest --tuesday`, `send --tuesday`).
  `step` runs `friday_alerts` for both modes.
- Dispatch, `usage` and header comment gain `tuesday`. `record_run` accepts `tuesday` and passes
  `record-run --mode friday` for it (plan-review F2: `runs-migrations/0001_runs.sql` has `CHECK (mode IN ('daily',
  'friday', 'check', 'backup'))`, so a `tuesday` row fails the insert, and a `runs.db` 0002 would make the previous
  image's `record-run` and both portals' exact-track reader refuse the file). `mode_alert` allows
  `ai-digest-tuesday.service`. `mode_manual` busy and schedule-soon lists gain the Tuesday units.
- `mode_check`:
  - Tue–Thu: `check-sent --tuesday` when `unit_enabled ai-digest-tuesday.timer`, else `check-sent --previous` with
    today's `previous=sent` echo.
  - Fri–Sun: `check-sent`.
  - Mon: `--previous`.
- `timer_line ai-digest-tuesday.timer` runs in the check and the guardian only when the timer is enabled (the
  `backup_enabled` pattern). Alarm words are `tuesday-timer` (check) and `guardian-timer` (daily, advisory).
- `ADVISORY_REASONS` matches the script's case list.

#### 3. Engine mode lists and the alert mail

**File**: `src/core/db/runs.ts`, `src/core/run-record-run.ts`, `src/core/status/runs.ts`, `src/core/status/run-active.ts`, `src/core/chat/guards.ts`, `src/core/run-notify-failure.ts`, tests

**Intent**: a Tuesday run is recorded, aged, pauses chat and gets its alert mail like Friday's.

**Contract**:
- `RunMode`, `MODES` and `runs.db` stay unchanged (no `tuesday` value, no migration; F2). A Tuesday run is a
  `friday`-mode row whose `started_at` falls on Warsaw Tue–Thu (the two weekday gates make this exact). `runs.ts`
  gains a read beside `latestByMode` that returns the newest `friday` row per slot (Fri–Sun, Tue–Thu by Warsaw
  weekday of `started_at`); `latestByMode` itself keeps its SQL (the previous portal's contract). The `friday` prune
  `keep` doubles so both slots keep their history. `src/core/status/runs.ts` exposes the two slot rows with the
  Friday `STALE_AFTER_MS` (8 days) each; the Phase 4 runs card reads them.
- The run-active marker keeps `mode=tuesday` (journal and marker only): `STALE_AGE_MS.tuesday` follows Friday's.
- `QUIET_WINDOWS` `friday?: boolean` becomes `days?: number[]`: the two Friday windows apply to `[2, 5]`.
- `INTRO["ai-digest-tuesday.service"]` is „Wtorkowy run (build-digest → send) …”. `FRIDAY_REASONS_LINE_RE` becomes
  `mode=(?:friday|tuesday)`. `FRIDAY_SENTENCE` week wording is per edition. The check intro says „wydanie”.

#### 4. Ops accounts and scripts

**File**: `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`, `scripts/prod-reinstall-local.sh`, `scripts/prod-reinstall-local.test.ts`, `scripts/prod-deploy-local.sh`, `scripts/prod-deploy-local.test.ts`

**Intent**: the status, runs, reinstall and deploy guards know the Tuesday units.

**Contract**:
- `cmd_status` loop gains `tuesday` (`tuesday_timer=`).
- `cmd_runs` timer list gains the Tuesday timer, and the tails gain `tuesday:12`.
- Reinstall:
  - `SERVICES` and `TIMERS` six each.
  - `timer_words` queries each timer separately (`systemctl is-enabled "$t" 2>/dev/null || true`, empty →
    `not-found`) and expects exactly six lines.
  - Before/after equality allows only `ai-digest-tuesday.timer` `not-found → disabled`.
  - Window Tuesday 05:00–09:15, plus the 15-minute rule.
  - The stub models both systemd forms for a missing unit (empty with exit 1, and `not-found`).
- Deploy window `20[5-9]` beside `50[5-9]`. The busy list gains the Tuesday service. The real-clock test skip covers
  the Tuesday message.

### Success Criteria:

#### Automated Verification:

- `units.test.ts`: fourteen units, the Tuesday calendar pair, `Persistent=true`, Tuesday `OnFailure`, and „no unit
  names a week label or gives send an argument” still true.
- `ai-digest-run.test.ts`:
  - `tuesday` runs build-digest then send on Tue–Thu, refuses Mon/Fri–Sun with the slot's `missed` text;
  - `friday_alerts` fires for `tuesday`;
  - the check Tue–Thu with the timer enabled asks `--tuesday`, and disabled asks `--previous`;
  - Fri–Sun no flag, Mon `--previous`;
  - Tuesday `timer_line` only when enabled;
  - alert unit accepted, manual busy list.
- `ad-ops.test.ts`: `tuesday_timer=` and a kept `run: mode=tuesday` tail.
- `prod-reinstall-local.test.ts`: six words, `not-found → disabled` accepted for Tuesday only, any other change
  refused, both stub forms, Tuesday window rows (`20859` refuses).
- `prod-deploy-local.test.ts`: the Tuesday window.
- `run-record-run`, `runs`, `run-active`, `guards`, `run-notify-failure` tests: `record-run --mode tuesday` still
  exits 2; the slot read splits `friday` rows by Warsaw weekday (incl. a DST Sunday); the wrapper's `tuesday` record
  call carries `--mode friday`; run-active, guards and notify-failure `tuesday` rows. The Friday rows are unchanged.
- Docker: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`. The shellcheck command of AGENTS.md is clean (sandbox disabled).
- Deliberate breaks, each red and then restored, with the meta-check recorded in handoff §3:
  - drop the enabled gate in `mode_check`;
  - let `timer_words` query all timers in one call against the missing-unit stub;
  - let `record_run` pass `--mode tuesday` (the wrapper test asserting `--mode friday` goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: shellcheck, `systemd-analyze verify` and the installer container test stay green with fourteen units — line `ALL PASSED` seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 ops-check` (regex `^ALL PASSED$`), together with `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Dashboard editions, docs and the seam sweep

Driver: impl
Driver why: server-component tiles and copy over a finished read side, plus documentation, not test-led logic.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes.** **`deploy/` affected: yes** (runbook only). This phase touches rendered UI on `/`.

### Changes Required:

#### 1. Read side and schedule

**File**: `src/core/status/dashboard.ts`, `src/core/status/schedule.ts`, tests

**Intent**: the last edition and the next slot, read-only and never throwing.

**Contract**:
- `lastDigest` gains `edition: string | null` and `slot: 2 | 5 | null`, read through `withEditionsRead`
  (`latest()` + `editionSendState` against the week row). `none` falls back to the week row as today.
  `busy`/`unavailable` also fall back to the week row; when they do, the tile makes no edition claim.
- `SCHEDULE.tuesdayAt = "06:00"`. `nextDigestAt(now, { tuesday: boolean })` is the next Tue or Fri slot, or Fri only
  without `tuesday`.
- `tuesday` is true when `editions.db` holds any slot-2 edition. `schedule.test.ts` asserts the Tuesday timer equals
  `tuesdayAt`.

#### 2. Tiles and copy

**File**: `src/app/page.tsx`, `src/app/dashboard/dashboard-view.tsx`, `run-summary.tsx`, `manual-copy.ts`, tests

**Intent**: show editions without a new component.

**Contract**:
- `LastDigestTile` value is `W49 · wt` / `W49 · pt` for an edition and `W49` for a legacy week.
- `StatTileNext` detail is `<wtorek|piątek> <06:00> · pobieranie codziennie o 05:00`.
- `run-summary.tsx` lists „Wtorkowy” only when a Tuesday-slot `friday` record exists (the Phase 3 slot read), and
  „Piątkowy” shows the newest Fri–Sun record, never a Tuesday one. „Piątkowy” stays.
- `SCHEDULED_WORDS.tuesday = "Wtorkowy"` (the run-active marker word). `BUILD_HELPER` becomes „Budowanie zapisuje
  piątkowe wydanie digestu. Wysyłka wymaga osobnej akcji.” (the manual kind runs `build-digest` with no flag, F1).
- Each new string gets a `// DESIGN-GAP:` comment. No literal colour.

#### 3. E2E seed

**File**: `tests/e2e/support/engine-seed.ts`

**Intent**: a fresh suite starts with the store absent (legacy fallback), like `usage.db*`/`plan.db*`.

**Contract**: delete `editions.db*`.

#### 4. Docs and the seam sweep

**File**: `AGENTS.md`, `deploy/README.md`, `context/changes/two-weekly-editions/follow-ups/review-fixes.md` (new)

**Intent**: every new command word, line token, unit and owner step written once, matching the code.

**Contract**:
- AGENTS.md:
  - an „Editions (`two-weekly-editions`)” bullet: `data/editions.db`, own track, created by the first writer, readers
    answer absent, not backed up, the previous image never opens it, the mirror rule;
  - `src/core/digest/edition.ts`;
  - the `next.config.ts` track list names `editions-migrations`;
  - the `image-smoke` PASS line;
  - the `build-digest`, `send` and `check-sent` command entries;
  - the fourteen units, and the `tuesday` mode in the systemd and `ad-ops` paragraphs.
- `deploy/README.md`:
  - § 7: the Tuesday slot;
  - § 13: Deploy-disabled wording, follow-up `digest-always-one-pick`;
  - § 13/§ 15 windows: Tuesday 05:00–09:15;
  - § 15: fourteen units, the enable command `systemctl enable --now ai-digest-tuesday.timer` (on Friday–Monday: an
    enable on Tue–Thu after 07:30 makes that day's 09:15 check ask `--tuesday` for an edition never built, F5), and
    the rollback note
    „przed wycofaniem poniżej tego slice'a: `systemctl disable --now ai-digest-tuesday.timer`”;
  - the late-06:00 retry note for both slots;
  - § 17: edition files and `editions.db` stay out of snapshots by design.
- Seam sweep greps:
  - one `EDITION_LABEL`, one `editionFor`;
  - `editions.db` named only in `src/core/db/editions.ts` (plus tests and docs);
  - no stale „tydzień”/„week” comment on an edition path;
  - `ADVISORY_REASONS` equals the wrapper case list.
- The follow-ups file restates every out-of-scope item from „What We're NOT Doing” with its `Trigger:`.

### Success Criteria:

#### Automated Verification:

- `dashboard.test.ts`:
  - latest edition with send state;
  - store absent → week row;
  - busy/unavailable → week row with no edition;
  - Tuesday sent with Friday unsent shows the Friday edition as unsent once it exists.
- `schedule.test.ts`: next slot from Mon/Tue 06:01/Thu/Fri 06:01/Sun, with and without `tuesday`, DST, and the Tuesday
  timer equality.
- `dashboard-view.test.ts`: `W49 · wt`, `W49 · pt`, legacy `W49`, the Tuesday/Friday next detail, and the run-summary
  Tuesday row only with a record.
- `ui-literals.test.ts` and `manual-imports.test.ts` green.
- Seam sweep greps as listed in § 4, recorded in handoff §3.
- Deliberate break: show Tuesday in `nextDigestAt` without a slot-2 edition. A named row goes red and is then
  restored, with the meta-check recorded.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (128).

#### Manual Verification:

- [visual] Dashboard tiles „Ostatni digest” and „Następny digest” in four states (Tuesday next, Friday next, last edition `W49 · wt` sent, store absent → legacy `W49`), both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal` gate shots
- [reviewer] Seam sweep: duplicated helpers, stale „week” comments, AGENTS.md and `deploy/README.md` match the code for every new command word (`send <YYYY-Www-d>`, `check-sent --tuesday`), line token (` edition=`), unit (`ai-digest-tuesday.*`) and mode (`tuesday`); follow-ups file written
- [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `127 passed (3.3m)` (plus `1 flaky`) seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 0
- [human] Owner enables the Tuesday timer after the ship's reinstall: `systemctl enable --now ai-digest-tuesday.timer` (runbook § 15), then `ssh ad-ops status` shows `tuesday_timer=enabled`
- [human] Owner accepts the rollback cost: after a rollback that follows a sent Tuesday edition, the previous image prints `already sent; nothing added` on Friday and the Wednesday–Friday items wait one week with no alarm; and before any rollback below this slice the owner disables the Tuesday timer (runbook § 15)
- [human] Owner accepts the copy: subject `AI Digest W49 · wtorek — <n> warto obejrzeć` / `· piątek`, edition header `# AI Digest — tydzień 2026-W49 · wtorek (<zakres>)`, tiles `W49 · wt`, `wtorek 06:00 · …`, „Wtorkowy”, the new `BUILD_HELPER`
- [human] Owner confirms the Tuesday slot 06:00 with a 07:30 retry against PRD v4 FR-020's literal „05:00” (decision `[human-review]` below)
- [human] First real Tuesday edition after enabling: the mail arrives with the Tuesday subject and only the items since Friday's edition, the 09:15 check line shows `check-sent --tuesday` exit 0, and the following Friday's edition holds none of Tuesday's items

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Testing Strategy

### Unit Tests:

- Pure slot rule and the membership and send-state rules (Phase 1), including the narrowed „by the week” clause.
- Copy and labels (compose subject, render header, tiles).

### Integration Tests:

- Temp-root command tests for build-digest, send (in-process `smtp-server`) and check-sent (Phase 2).
- The rollback walk `editions-rollback.test.ts`: new commands write, the previous image's week-store sequence reads
  (risk #2 and #6 of the test plan: every item in exactly one mail, a repeated run sends nothing).
- Wrapper tests with stubbed `systemctl` and engine, and the installer container test (Phase 3).

### Manual Testing Steps:

1. After the ship's reinstall, `ssh ad-ops status` shows `tuesday_timer=disabled`, and the owner enables it.
2. The first Tuesday: the mail, the 09:15 check, and the dashboard tiles.
3. The following Friday: no Tuesday item repeats.

## Performance Considerations

There is one extra small SQLite file and one extra render per build. This is negligible.

## Migration Notes

- `ai-digest.db` is unchanged (track length 8). `editions.db` is created by the first build of the new image.
- Existing weeks are legacy weeks (rule 4).
- Rollback:
  - safe before or after any edition (research § 3, proven by `editions-rollback.test.ts`);
  - the owner disables the Tuesday timer first (runbook);
  - the one accepted cost is `[human-review]`.
- At ship, `DEPLOY_CMD` deploys the image, then `prod-reinstall-local.sh` installs fourteen units. The Tuesday timer
  goes `not-found → disabled`.

## References

- Research: `context/changes/two-weekly-editions/research.md` (§§ 2–6); change identity `change.md`.
- PRD v4 FR-020, FR-014, FR-015, FR-016, OQ3 (`context/foundation/prd-v4.md`); test plan risks #2, #6.
- Store pattern: `src/core/db/plan.ts`, `src/core/db/usage.ts`; format example
  `context/archive/2026-11-28-plan-usage-meter/plan.md`.
- Week store: `src/core/db/digests.ts` `createDigestStore`; commands `src/core/run-build-digest.ts`, `run-send.ts`,
  `run-check-sent.ts`.

## Open Risks & Assumptions

- After a restore with `editions.db` lost while a week's Tuesday edition was already mirrored as sent, `check-sent`
  for that week's Friday reads the legacy week row (`sent`) until Friday's edition is built. A failed Friday build in
  that week would not alarm through `check-sent`. The wrapper's own build failure still mails. This is accepted as rare.
- The ops worker's reading that a multi-unit `systemctl is-enabled` stops at the first missing unit is unobserved. The
  per-timer query makes it moot.
- „Następny digest” shows Tuesday only after the first Tuesday edition exists, so the first Tuesday after enabling is
  not announced by the tile.

## Known risks

- (plan-review F4) `QUIET_WINDOWS` with `days: [2, 5]` pauses chat on Tuesday 05:50–08:30 and 09:05–09:30 even while
  the Tuesday timer is off: the portal cannot see systemd. Accepted: about three morning hours a week, the run-active
  marker remains the real guard; revisit if the owner keeps Tuesday off.
- (plan-review F1) With the Tuesday timer on, a manual `build-digest` (dashboard kind, no flag) on Monday or on
  Tuesday before 06:00 claims ready items into that week's Friday edition, so they skip Tuesday's mail and go out on
  Friday. No item is lost or repeated; the runbook names it.
- (plan-review F5) „Następny digest” keeps announcing Tuesday after the owner disables the timer again, because a
  slot-2 edition exists. Cosmetic.
- (plan-review F7) Phase 3 is the largest phase (units, the wrapper, engine mode lists, `ad-ops-root`, two scripts),
  but every change is a list or a known shape with its test file named; a fresh agent nearing the context limit
  hands off per the contract.
- Phase 2 changes the commands the E2E manual-run fake pickup and the seed rely on only through the store. The first
  full E2E is Phase 4's gate, and a red there in `manual-run` or `run-and-source-status` is attributed to Phases 2–3
  first.

## Autonomous decisions

1. **Store: separate `data/editions.db` + week-row mirror (research option C).**
   - Rejected: A/B (a 0009 makes the previous CLI refuse `ai-digest.db` and both portals' exact-track opener show
     „niedostępne”); D (no Tuesday value fits the `digests.week` CHECK).
   - Would change: the owner accepting the 0002–0008 loud-refusal precedent.
2. **Edition identity (OQ3): `YYYY-Www-d`, d = ISO weekday of the slot (`2026-W49-2`, `2026-W49-5`)** `[human-review]`.
   - Rejected: `W49a/b` (less meaning); a Warsaw date (loses the week prefix `digest_items.week` needs); plain `YYYY-Www`
     for Friday (sorts before `-2`).
   - Would change: the owner naming another label before S-08 keys its list send on it.
3. **Tuesday holds every ready, unclaimed item at its build** (Friday after 06:00, the weekend, Monday, Tuesday's
   05:00 summarise), with no date window.
   - Rejected: a publication-date window (orphans or duplicates items, contradicts the claim rule).
   - Would change: nothing short of a PRD change.
4. **Slot time Tuesday 06:00 + 07:30, mirroring Friday, against FR-020's literal „05:00”** `[human-review]`.
   - Why: 05:00 is the daily fetch/summarise run that fills the edition. Rejected: 05:00 (races summarise and moves Friday).
   - `[human]` row 4.14.
   - Would change: the owner wanting the mail at 05:00 sharp (then the daily run moves earlier).
5. **Subject `AI Digest W49 · wtorek — <n> warto obejrzeć` / `· piątek`, legacy weeks unchanged; header `tydzień <W> ·
   <dzień> (<span since the previous edition>)`** `[human-review]`, DESIGN-GAP. `[human]` row 4.13.
6. **Rollback cost accepted: a sent Tuesday edition makes the previous image skip that Friday's mail; items wait one week, no alarm** `[human-review]`.
   - Rejected: no mirror (the previous image re-sends Tuesday's items); mirroring only `send_started_at` (a false
     „uncertain” alarm whose instructions resend by hand).
   - `[human]` row 4.12.
7. **Research rule 3 narrowed**: „sent by the week” only when the week row's `sent_at` differs from every own
   edition `sent_at`.
   - Why: as written it counts a failed Tuesday as sent once Friday's mirror is written (Key Discoveries).
   - Would change: plan-review finding a case where the string equality misfires; then fall back to a per-week mirror
     record in `editions.db`.
8. **`check-sent [--previous|--tuesday]`** instead of research's `--slot tue|fri`.
   - Why: no flag and `--previous` keep their meaning (the Friday edition), and one new flag covers the only new
     question.
   - Would change: a third slot.
9. **The check asks `--tuesday` only while the Tuesday timer is enabled; the guardian watches that timer only then.**
   - Why: a disabled, owner-controlled timer must not alarm.
   - Would change: the owner wanting a reminder that Tuesday is off.
10. **No backup of `editions.db` or edition files; no backup regex change, no Pi copy.**
    - Why: rule 4 makes the loss harmless, and widening the regexes breaks the old wrapper or Pi.
    - Would change: the owner wanting editions in snapshots (the § 17 usage rollout).
11. **Line grammar keeps `week=` first; ` edition=` after `sent` on the sent line, after `week=` elsewhere.**
    - Why: every wrapper ERE and the old wrapper keep matching. Rejected: rewriting every ERE.
12. **Dashboard only; Tuesday in „Następny digest” once a slot-2 edition exists; a „Wtorkowy” runs row once recorded.**
    - Why: the portal cannot see systemd, and a disabled timer must not show a permanent „Jeszcze nie uruchomiono”.
    - Would change: the owner wanting Tuesday shown before the first edition.
13. **Follow-ups in:** `weekEntries` `summaryFailed` suffix, `verdictOf` fallback to „Pomiń”, the runbook Deploy-disabled
    wording, `tuesday:12`, and the Mon–Thu check rule rewrite.
    - **Out:** the send-recipients busy-retry count, the claim cause, SE-5 and the late-retry merge. Each is restated
      with its trigger in Phase 4.
14. **Four phases.** Research's five with the docs phase merged into the last impl phase (step prompt).
    - There is no `e2e` phase: no rendered risk needs a browser beyond Phase 4's full suite.
    - Would change: plan-review naming one.
15. **Roadmap**: S-06 `Status: ready → planning` (At a glance row and the `### S-06` block), committed with this plan.
16. **(plan-review F1) The slot is the caller's flag, not the weekday.** `build-digest`/`send` with no argument
    build and send the current ISO week's Friday edition on every day; `--tuesday` (the wrapper's `tuesday` mode)
    the Tuesday one; a week with no Tuesday edition mails today's subject, header and file.
    - Why: with a weekday-derived slot, a manual Wednesday build while the Tuesday timer is off created `W-2` and the
      Friday run then mailed twice with new subjects, and a Monday build closed on last week's sent Friday — both
      change today's Friday behaviour before the owner enables Tuesday. The flag also makes a rollback with the
      Tuesday timer on fail loudly (the previous CLI refuses `--tuesday`, exit 2) instead of mailing the week on
      Tuesday.
    - Rejected: the weekday rule (above); a stamp telling the engine whether the timer is enabled (more ops state).
    - Would change: a third slot, or the owner wanting a manual build to target Tuesday.
17. **(plan-review F2) Tuesday runs are recorded as `friday`-mode rows**, told apart by the Warsaw weekday of
    `started_at`. Rejected: a `runs.db` 0002 widening the mode CHECK (the previous image's `record-run` and the exact-
    track portal reader would refuse `runs.db`, so a rollback alarms `record-failed` for 7 days and blanks the runs
    card). Would change: the next `runs.db` migration for another reason, which could add `tuesday` then.
18. **(plan-review F3) Mirror clause for an explicit resend** (decision 7's „would change” case, fixed in the rule
    rather than by a per-week mirror record).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Editions store, slot rule and membership rules

#### Automated

- [x] 1.1 editions.test.ts: absent/none, lazy create, idempotent 0001, too-new reader, CHECKs, beginSend auto, unsentBefore order — 7faf7bd
- [x] 1.2 edition.test.ts slot rule: each weekday with the caller's slot, Warsaw midnight, both DST Sundays, W01 Monday, 53-week year, label order, hasTuesday — 7faf7bd
- [x] 1.3 edition.test.ts membership and send state: open edition, own markers, narrowed by-the-week rule, missing edition, legacy week — 7faf7bd
- [x] 1.4 Deliberate breaks (by-the-week clause, weekday-derived slot, reader opener) red then restored, meta-check recorded — 7faf7bd
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 7faf7bd

#### Manual

- [x] 1.6 [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the editions track line, twin of the line `PASS: usage track in the image` seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 image` — regex `^PASS: editions track in the image$` in the merge sha's image log — done 2026-11-29: `PASS: editions track in the image` in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 image` — CI ci-local@39c9dd2

### Phase 2: Engine commands per edition and the rollback proof

#### Automated

- [x] 2.1 run-build-digest.test.ts: flag-chosen editions, Friday default every weekday, edition and byte-identical week files, closed edition, header and sources since the previous edition, edition token — 1a6b910
- [x] 2.2 render.test.ts: edition header, legacy header unchanged, unreadable entry to Pomiń, summaryFailed suffix kept — 1a6b910
- [x] 2.3 run-send.test.ts: older first, --tuesday, explicit edition, bare week rules, mirror incl. resend, restore, edition and Friday-only subject, legacy lines unchanged — 1a6b910
- [x] 2.4 run-check-sent.test.ts: --tuesday, --previous, no flag, missing edition, by-the-week, legacy, usage exit 2 — 1a6b910
- [x] 2.5 editions-rollback.test.ts: seven walk-through rows and the cross-file fault row — 1a6b910
- [x] 2.6 Seam: wrapper ERE rows match every new edition line — 1a6b910
- [x] 2.7 Deliberate breaks (token placement, mirror on every edition, editions write before the claim) red then restored, meta-check recorded — 1a6b910
- [x] 2.8 Wrapper unchanged in this phase — 1a6b910
- [x] 2.9 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 1a6b910

### Phase 3: Ops — Tuesday units, wrapper mode, check, installer and scripts

#### Automated

- [x] 3.1 units.test.ts: fourteen units, Tuesday calendar pair, Persistent, OnFailure, no week label in units — dbbfaf7
- [x] 3.2 ai-digest-run.test.ts: tuesday mode and gate, friday_alerts, check per edition with the enabled gate, Tuesday timer line, alert and manual lists — dbbfaf7
- [x] 3.3 ad-ops.test.ts: tuesday_timer= and the tuesday runs tail — dbbfaf7
- [x] 3.4 prod-reinstall-local.test.ts: six words, Tuesday not-found to disabled only, both stub forms, Tuesday window — dbbfaf7
- [x] 3.5 prod-deploy-local.test.ts: Tuesday window — dbbfaf7
- [x] 3.6 Engine mode-list tests: record-run refuses tuesday, runs slot read by weekday, run-active, guards, notify-failure tuesday rows — dbbfaf7
- [x] 3.7 Docker installer test ALL PASSED and shellcheck clean — dbbfaf7
- [x] 3.8 Deliberate breaks (enabled gate, single-call timer_words, record mode) red then restored, meta-check recorded — dbbfaf7
- [x] 3.9 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — dbbfaf7

#### Manual

- [x] 3.10 [reviewer] (CI at ship) ci-local ops-check: shellcheck, `systemd-analyze verify` and the installer container test stay green with fourteen units — line `ALL PASSED` seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 ops-check` (regex `^ALL PASSED$`), together with `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer` — done 2026-11-29: `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer` in the ops-check log of 39c9dd2884df9e3a01e495ae778752dcd8263773 — CI ci-local@39c9dd2

### Phase 4: Dashboard editions, docs and the seam sweep

#### Automated

- [x] 4.1 dashboard.test.ts: latest edition, absent store fallback, busy/unavailable fallback, Friday unsent after a sent Tuesday — d2a1d3e
- [x] 4.2 schedule.test.ts: next slot with and without tuesday, DST, Tuesday timer equality — d2a1d3e
- [x] 4.3 dashboard-view.test.ts: edition and legacy labels, next detail, Tuesday runs row only with a record — d2a1d3e
- [x] 4.4 ui-literals.test.ts and manual-imports.test.ts green — d2a1d3e
- [x] 4.5 Seam sweep greps recorded in handoff §3 — d2a1d3e
- [x] 4.6 Deliberate break (Tuesday shown without a slot-2 edition) red then restored, meta-check recorded — d2a1d3e
- [x] 4.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — d2a1d3e

#### Manual

- [x] 4.8 [visual] Dashboard tiles „Ostatni digest” and „Następny digest” in four states (Tuesday next, Friday next, last edition `W49 · wt` sent, store absent → legacy `W49`), both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal` gate shots — done 2026-11-29: `reviews/visual-review.md` (19 frames, VISUAL: PASS, W48 on the run date)
- [x] 4.9 [reviewer] Seam sweep: duplicated helpers, stale „week” comments, AGENTS.md and `deploy/README.md` match the code for every new command word (`send <YYYY-Www-d>`, `check-sent --tuesday`), line token (` edition=`), unit (`ai-digest-tuesday.*`) and mode (`tuesday`); follow-ups file written — done 2026-11-29 (ship step, checked against the code): one `EDITION_LABEL`/`editionFor` (`src/core/digest/edition.ts`), one `slotOf` (`src/core/db/runs.ts`), `editions.db` named by path only in `src/core/db/editions.ts`; `build-digest [--tuesday]`, `send [--tuesday|<YYYY-Www-d>|<YYYY-Www>]`, `check-sent [--previous|--tuesday]` in `cli.ts` usage, `run-send.ts`, `run-check-sent.ts` match AGENTS.md; units `ai-digest-tuesday.{service,timer}`, wrapper mode `tuesday`, `ad-ops-root` `tuesday:12` tail and timer loop match runbook §§ 7/15; `PASS: editions track` in `image-smoke.sh`, `editions-migrations` in `next.config.ts`; one known wording gap kept as follow-up #12 (`prod-deploy-local.sh` refuses Tuesday hours 05–09, its message and the docs say 09:15); follow-ups file written — CI ci-local@39c9dd2
- [x] 4.10 [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `127 passed (3.3m)` (plus `1 flaky`) seen in `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 0 — done 2026-11-29: `128 passed (2.8m)`, no flaky, in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 e2e` (baseline + 0) — CI ci-local@39c9dd2
- [x] 4.11 [human] Owner enables the Tuesday timer after the ship's reinstall: `systemctl enable --now ai-digest-tuesday.timer` (runbook § 15), then `ssh ad-ops status` shows `tuesday_timer=enabled` — decyzja właściciela 2026-12-06: timer włączony po reinstalacji 1ab0cab; `ssh ad-ops status` `tuesday_timer=enabled`, pierwsze wydanie wtorkowe 08.12
- [x] 4.12 [human] Owner accepts the rollback cost: after a rollback that follows a sent Tuesday edition, the previous image prints `already sent; nothing added` on Friday and the Wednesday–Friday items wait one week with no alarm; and before any rollback below this slice the owner disables the Tuesday timer (runbook § 15) — decyzja właściciela 2026-11-29: koszt wycofania przyjęty: po wysłanym wydaniu wtorkowym poprzedni obraz pomija piątkowy mail, pozycje czekają tydzień (H-145)
- [x] 4.13 [human] Owner accepts the copy: subject `AI Digest W49 · wtorek — <n> warto obejrzeć` / `· piątek`, edition header `# AI Digest — tydzień 2026-W49 · wtorek (<zakres>)`, tiles `W49 · wt`, `wtorek 06:00 · …`, „Wtorkowy”, the new `BUILD_HELPER` — decyzja właściciela 2026-11-29: teksty przyjęte, w tym kafelki „W49 · pt” także przy wyłączonym timerze wtorkowym (H-155)
- [x] 4.14 [human] Owner confirms the Tuesday slot 06:00 with a 07:30 retry against PRD v4 FR-020's literal „05:00” (decision `[human-review]` below) — decyzja właściciela 2026-11-29: wtorek 06:00 z ponowieniem 07:30 przyjęty; brzmienie FR-020 poprawić na 06:00 przez /10x-prd przy następnej rewizji PRD, follow-up 13 (H-168)
- [ ] 4.15 [human] First real Tuesday edition after enabling: the mail arrives with the Tuesday subject and only the items since Friday's edition, the 09:15 check line shows `check-sent --tuesday` exit 0, and the following Friday's edition holds none of Tuesday's items
