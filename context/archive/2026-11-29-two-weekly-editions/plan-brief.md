# Two weekly editions (Tuesday + Friday) — Plan Brief

> Full plan: `context/changes/two-weekly-editions/plan.md`
> Research: `context/changes/two-weekly-editions/research.md`

## What & Why

PRD v4 FR-020: the digest goes out by itself on Tuesday and on Friday. Each edition holds what became ready since the
previous edition, every item reaches exactly one edition, and the „nie wyszło” alarm works per edition. The owner
asked for the split because the volume grows with the sources (≈ 15 + 17 items a week).

## Starting Point

Today the ISO week is the key of everything:
- `digests` has one row per week, and its `week` CHECK refuses any other label.
- `digest_items` claims each item once.
- The commands are week-keyed: build-digest, send, check-sent.
- One Friday timer (06:00 + 07:30) and a 09:15 check that asks about the current or the previous week.
- The previous image decides „already sent” from the week row only.

## Desired End State

- `build-digest`/`send` build and mail the current week's Friday edition `2026-W49-5` with no argument (every day, as
  today), and the Tuesday edition `2026-W49-2` with `--tuesday` (the wrapper's `tuesday` mode only); the subject is
  `AI Digest W49 · wtorek — …` / `· piątek` only once the week has a Tuesday edition (plan-review F1). Tuesday runs
  are recorded in `runs.db` as `friday`-mode rows started Tue–Thu (F2, no `runs.db` migration).
- `check-sent --tuesday` / no flag / `--previous` asks per edition.
- `ai-digest-tuesday.timer` is installed, disabled, and enabled by the owner.
- The dashboard shows the last edition and the next Tuesday or Friday.
- A rollback to the previous image on the same root never sends an item twice and never loses one. A test proves it.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Rollback-safe store | No `ai-digest.db` migration; new `data/editions.db` (own track) + week-row marker mirror | Any 0009 makes the previous CLI and both portals refuse the file; the mirror keeps the previous image from re-sending | Research |
| Edition identity (OQ3) | `YYYY-Www-d`, d = slot weekday (2/5) `[human-review]` | Sorts lexically, keeps the week prefix that `digest_items.week` needs | Research |
| Tuesday contents | Every ready, unclaimed item at its build; no date window | The claim rule already gives „exactly one edition” | Research |
| Slot time | Tue 06:00 + 07:30, like Friday; PRD's „05:00” read as the morning run `[human-review]` | 05:00 is the summarise run that fills the edition | Change / Plan |
| Subject and header | `AI Digest W49 · wtorek — <n> warto obejrzeć`; header `tydzień <W> · wtorek (<span>)` `[human-review]` | Short, keeps the week number, DESIGN-GAP | Research / Plan |
| Rollback cost | After a sent Tuesday, the previous image skips that Friday; items wait a week `[human-review]` | The alternatives re-send or raise a false „uncertain” | Research |
| „Sent by the week” rule | Narrowed: only when the week row's `sent_at` matches no edition's own `sent_at` | As written, a failed Tuesday counted as sent once Friday mirrored | Plan |
| Check CLI | `check-sent [--previous \| --tuesday]` | Existing flags keep their meaning (the Friday edition) | Plan |
| Check and guardian | Ask Tuesday only while its timer is enabled | A disabled owner timer must not alarm | Research |
| Backup | Edition files and `editions.db` stay out; no regex or Pi change | Rule 4 makes the loss harmless; widening breaks the old wrapper/Pi | Research |
| Line grammar | `week=` stays first; ` edition=` after `sent` / after `week=` | Every wrapper ERE and the old wrapper keep matching | Research |
| Portal | Dashboard only; Tuesday shown once a Tuesday edition exists | The portal cannot see systemd | Research / Plan |

## Scope

**In scope:**
- the editions store and the slot and membership rules;
- per-edition build, send and check-sent;
- the subject and header;
- line tokens and seam rows;
- the rollback test;
- the Tuesday units and the wrapper mode, with the per-edition check;
- the reinstall and deploy windows, `ad-ops-root`;
- the engine mode lists and the alert mail;
- the dashboard tiles;
- AGENTS.md and the runbook;
- follow-ups `weekEntries` suffix, `verdictOf`, runbook Deploy wording and `tuesday:12`.

**Out of scope:**
- any `ai-digest.db` migration;
- `/items` grouping;
- backups of editions;
- a readiness line;
- a new manual-run kind;
- enabling the timer;
- the busy-retry count, the claim cause, SE-5 (restated with triggers).

## Architecture / Approach

Both images share the week row and the claims in `ai-digest.db`. The new image adds `editions.db`, which records
which edition each claim belongs to and carries per-edition send markers. Every `editions.db` write runs inside the
open `ai-digest.db` immediate transaction as its last statement, so an error rolls both back. Repair rules cover the
crash residue:
- unattributed claims go to the open edition;
- „sent by the week” covers a send by the previous image;
- an absent store means legacy weeks.

The edition file is the mail body. The cumulative `digest/<week>.md` stays `digests.path` for the previous image and
the backup.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Editions store, slot rule and membership rules (tdd) | `editions.db` track, `editionFor`, membership/send-state rules, image line | The by-the-week rule misfiring |
| 2. Engine commands per edition and the rollback proof (tdd) | build/send/check-sent per edition, subject, header, seam rows, `editions-rollback.test.ts` | Cross-file ordering; mirror correctness |
| 3. Ops (impl) | Tuesday units, `tuesday` mode, per-edition check, reinstall/deploy windows, mode lists, alert mail | Reinstall `timer_words` on a missing unit |
| 4. Dashboard, docs and the seam sweep (impl, full E2E) | Tiles, schedule, seed, AGENTS.md and runbook, follow-ups file | Copy (DESIGN-GAP) |

**Prerequisites:** none. The branch is cut from `main` at `3d0a8d8`. The baseline is unit 229 files / 4256 tests and
e2e 128.
**Estimated effort:** ~4 implement sessions, plus impl-review, the visual gate and the ship (deploy, then reinstall).

## Open Risks & Assumptions

- A restore that loses `editions.db` after a mirrored Tuesday makes that week's Friday check read the legacy row
  (`sent`) until Friday's edition is built. This is accepted as rare.
- The `systemctl is-enabled` output for a missing unit is unobserved. The per-timer query makes it moot.
- The first Tuesday after enabling is not announced by „Następny digest”.

## Success Criteria (Summary)

- On a Tuesday after enabling, the owner gets a Tuesday mail with only the items since Friday, and Friday's mail
  repeats none of them.
- A missed edition raises the 09:15 alarm on its own days.
- A rollback leaves no item sent twice or lost.
