---
change_id: two-weekly-editions
title: Dwa wydania digestu w tygodniu (wtorek i piątek), z alarmem dla każdego
status: archived
created: 2026-11-29
updated: 2026-11-29
archived_at: 2026-11-29T06:57:56Z
---

## Notes

Roadmap slice S-06 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-06`),
PRD v4 FR-020 (modified), FR-014, FR-015, FR-016 (preserved), Open Questions 3 (`context/foundation/prd-v4.md`;
`context/foundation/prd.md` is v1, not the current PRD). Outcome: the digest goes out by itself on Tuesday and on
Friday; each edition holds the items gathered since the previous edition, every item reaches exactly one edition, and
the „nie wyszło” alarm works for each edition.

Run `2026-11-28-m3`, branch `feat/two-weekly-editions` cut from `main` at `3d0a8d8` (merge of #138, S-05
`item-chat-below`). HOW FAR: full ship (profile § 5). An engine + ops slice. **Slice-id trap:** M-1's S-06 was
`digest-email-delivery` (its own follow-ups file is titled „(S-06)”) and M-1 follow-ups saying „Trigger: S-06” mean
that slice, not this one (table under „Triggered follow-ups”). No `lessons.md` in the foundation folder (nothing to
apply).

## Source

- PRD v4 FR-020 (must-have, modified): „Digest wychodzi sam we wtorek i w piątek o 05:00; każde wydanie zbiera
  pozycje od poprzedniego wydania, a alarm „nie wyszło” działa dla każdego wydania. Było: jeden tygodniowy digest w
  piątek.” Business rule (PRD v4 § Business Logic Changes): „od poprzedniego digestu” becomes „od poprzedniego
  wydania”; every item reaches exactly one edition.
- FR-014 (each edition built and sent from the schedule without the portal), FR-015 (CLI stays the emergency entry and
  calls the same operations), FR-016 (existing items, summaries and digests survive every database change).
- PRD v4 Constraints: database changes forward-only and tolerated by the previous image on rollback; „Główne ryzyko:
  tożsamość wydania (dziś kluczem digestu jest tydzień ISO)”. Shape notes: deploys avoid the scheduled windows
  („today Friday 05:00–09:15; with two editions also Tuesday”).
- Owner's data and direction: `context/ideas/m3-scope.md` `### M3-05` (2026-11-26: publication days Mon–Fri even,
  weekend quiet; recommendation Tue + Fri, Tuesday collects Fri–Mon ≈ 15/week, Friday Tue–Thu ≈ 17/week; owner:
  „prawie oczywista sprawa, że trzeba to podzielić na dwa”, because volume grows with sources).
- S-08 `newsletter-delivery` (proposed, prerequisite S-06 + S-07) sends both editions to subscribers after the owner's
  mail: the edition identity chosen here is what S-08 keys its list send on.

## Claims checked against the repo (2026-11-29, branch at `3d0a8d8`)

| Roadmap / PRD claim (plan-time) | Repo now | Correction |
|---|---|---|
| „wychodzi sam we wtorek i w piątek o 05:00” | `deploy/systemd/ai-digest-daily.timer` is `05:00` (fetch → transcripts → summarise); the digest is `ai-digest-friday.timer` `Fri 06:00` with retry `Fri 07:30` (`ai-digest-run friday`: build-digest, send); `src/core/status/schedule.ts` `SCHEDULE = { dailyAt: "05:00", fridayAt: "06:00" }`, kept equal to the timers by `schedule.test.ts` | „05:00” is the morning run, not the edition slot. Reading (decision 3): Tuesday mirrors Friday — 06:00 with a 07:30 retry, after the 05:00 daily run summarised the night's items. `[human-review]` |
| „każde wydanie zbiera pozycje od poprzedniego” | `src/core/db/digests.ts` `createDigestStore`: membership is „since the previous digest” by claims in `digest_items` (`item_id` PRIMARY KEY, so an item is claimed once), `previousBuiltAt(week)` = `max(built_at)` of earlier weeks; a rebuild in the same week appends to the same row/file, a sent week takes nothing (`already sent; nothing added`) | The claim rule already guarantees „exactly one digest”; what changes is the key the claims and rows use (week → edition) and the „already sent / append” rule per edition. |
| „alarm „nie wyszło” działa dla każdego wydania” | `deploy/systemd/ai-digest-run.sh` `mode_check` (09:15 daily): `check-sent` Fri–Sun, `check-sent --previous` Mon–Thu (`previous=sent` / `missed`); `weekday_gate` lets `friday` run only Fri–Sun (Mon–Thu prints `missed … after the Friday slot`, exit 1); `src/core/run-check-sent.ts` asks one ISO week (`isoWeek` / `previousIsoWeek`) | The weekday logic is week-shaped: Tue–Thu must ask about Tuesday's edition, Fri–Mon about Friday's. The `friday` mode's weekday gate and its `missed` text must learn Tuesday (new mode, or `friday` generalised). |
| „Prerequisites: —”, parallel with S-01…S-07 | S-01, S-02, S-04, S-05 shipped; none touches the digest key. S-07 (`newsletter-signup`) is next in this run and only stores subscribers | Confirmed. |
| „Note: nowy harmonogram wtorkowy włącza właściciel” | `deploy/ops/install-ops.sh` installs units, never enables; `scripts/prod-reinstall-local.sh` refuses when any timer's `is-enabled` word changes across the install (`TIMERS` list of five, `timer_words` „exactly five lines”) | A new Tuesday timer must be added to `TIMERS` (six words) and its `not-found → disabled` transition must not trip the before/after equality, or the reinstall refuses at ship. Enabling it is a `[human]` row (contract). |
| „Risk: zmiana zapisu danych musi być czytelna dla poprzedniej wersji” | `src/core/db/open.ts` `migrate` throws `DB_TOO_NEW` when `user_version` > shipped files: the previous image's CLI refuses a migrated `ai-digest.db` on every command (exit 2). Precedent 0002–0008 accepted that loud refusal („a rollback before the first post-deploy engine run is clean”, `context/archive/2026-11-12-source-health-and-blog-fixes/plan.md` Migration Notes). The portal opener `src/core/db/read-only.ts` accepts exactly its own track length (`versionFailure`: `DB_TOO_OLD` / `DB_TOO_NEW` → „unavailable”) | Any migration of `ai-digest.db` is NOT readable by the previous image's CLI; „tolerated” is only possible with a separate store or no schema change. And this is **the first engine migration since the exact-track portal opener exists** (0008 landed 2026-11-12 in `63cc6a6`; `read-only.ts` 2026-11-13 in `7d18264`). See „Migration and rollback”. |
| „Unknowns: tożsamość wydania, temat maila, wtorek po weekendzie (OQ3)” | Open | Options below; the decision is the plan's, `[human-review]`. |

## Where the ISO week is the key today (the slice's change surface)

Engine (`src/core/`):
- `db/migrations/0004_digests.sql`: `digests.week TEXT PRIMARY KEY CHECK (week GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]')`
  and `digest_items.week REFERENCES digests (week)` + index `digest_items_week`; 0006 adds `send_started_at`. The
  `CHECK` rejects any non-`YYYY-Www` label: a new label (`2026-W49a`, a date) needs a table rebuild in SQLite.
- `db/digests.ts` `createDigestStore`: every method keyed by `week` — `saveDigest`, `claim`, `entries`,
  `previousBuiltAt` (`WHERE week < ?`, lexical order), `digest`, `beginSend`, `markSent`, `restoreSendStarted`,
  `latest` (`ORDER BY week DESC`), `unsentOlder` (`week < ? AND sent_at IS NULL`). Lexical order of labels is load-bearing.
- `digest/week.ts`: `isoWeek`, `previousIsoWeek`, `isoWeekRange` (the digest header's Monday–Sunday range).
- `run-build-digest.ts`: label `isoWeek(now)`, file `digest/${week.label}.md`, „already sent; nothing added”, the
  `build-digest: week=<label> …` line.
- `run-send.ts`: `USAGE = "usage: send [<YYYY-Www>]"`, `WEEK = /^\d{4}-W\d{2}$/`, current week `isoWeek(now)`, older
  unsent weeks first, every `send: week=<label> …` line.
- `run-check-sent.ts`: `check: week=<label> sent at|not built|built, not sent|uncertain`, `--previous`.
- `mail/compose.ts`: `WEEK_LABEL = /-W(\d{2})$/` → subject `AI Digest W<ww> — <n> warto obejrzeć`; `PICK_SUFFIX`
  anchored to the digest summary line (unchanged by the label, but the subject builder throws on a label the regex
  does not match).
- `run-backup.ts` `WEEK_FILE = /^\d{4}-W\d{2}\.md$/`: a new file name is silently left out of the snapshot.
- `run-notify-failure.ts` copy: „Piątkowy run (build-digest → send)…”, the check intro „digest nie wyszedł”.
- `status/schedule.ts` `SCHEDULE.fridayAt` + next-Friday helper; `status/dashboard.ts` `lastDigest.week`;
  `status/item-query.ts` `WEEK = /^\d{4}-W\d{2}$/` (the `/items?week=` filter); `db/item-browse.ts` groups by
  `digest_items.week`; `db/week-cost.ts` and `status/usage.ts` (cost of an ISO week of summaries — a calendar week,
  not a digest; likely unchanged).

Ops (`deploy/`, `scripts/`):
- `deploy/systemd/ai-digest-friday.{service,timer}`, `ai-digest-check.timer` (09:15 daily), `ai-digest-run.sh`
  `weekday_gate`, `mode_friday`, `friday_alerts` (three EREs `^build-digest: week=[0-9]{4}-W[0-9]{2} …`,
  `^send: week=[0-9]{4}-W[0-9]{2} sent …`), `mode_check` (Fri–Sun vs Mon–Thu, `previous=sent`, `missed`), the
  guardian `timer_line ai-digest-friday.timer`, `SNAP_FILE_RE` / `SUMS_LINE_RE` (`digest/[0-9]{4}-W[0-9]{2}\.md`),
  usage line and alert unit allow-list (`ai-digest-friday.service`), manual run unit list.
- `deploy/engine-line-fixtures.ts`: `SENT_REJECTED_ERE`, `SENT_REJECTED_ERE_PREVIOUS`, `BUILD_SKIPPED_ERE` and the
  `send: week=2026-W47 …` fixture lines (seam with `ai-digest-run.test.ts`).
- `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` (same week file pattern) — **on the owner's home device**: a new
  file name needs the owner to copy the script to the Pi in the same sitting as the reinstall (`[human]` row), or the
  pull refuses every snapshot.
- `deploy/ops/ad-ops-root`: `cmd_status` `for t in daily check friday` (`<t>_timer=`), `cmd_runs` timer list
  (`ai-digest-{daily,friday,check,backup}.timer`) and mode tails (`friday:12`). No week word is parsed there.
- `deploy/ops/install-ops.sh` `UNITS`; `deploy/systemd/units.test.ts`; `scripts/prod-reinstall-local.sh` `SERVICES` /
  `TIMERS` / windows („Friday 05:00–09:15”, 15 min before 03:30/05:00/09:15); `scripts/prod-deploy-local.sh`
  Friday window `50[5-9]` and its busy-unit list (four services); `deploy/README.md` §§ 7, 13, 15, 17.
- After the change: a reinstall of `deploy/` at ship (`DEPLOY_CMD` already runs `prod-reinstall-local.sh`); the Pi
  pull script if the file pattern changes; enabling the Tuesday timer stays with the owner.

## Portal and design (profile § 6)

No new view. Portal surfaces that show the week label or the Friday schedule and must stay correct:
- dashboard „Przegląd” (`src/app/dashboard/dashboard-view.tsx`): „Ostatni digest” (`shortWeek` = `/-(W\d{2})$/`, the
  label itself for any other shape), „Następny digest” (`SCHEDULE.fridayAt`, next Friday), „Do następnego digestu”;
- `/items` (`src/app/items/filters.tsx` „Tydzień” select, `items-view.tsx` week group headings „Tydzień 45 · 2026”
  via `formatWeekLabel`, `query-links.ts` chips) and `src/core/status/item-query.ts` `WEEK`;
- `tests/e2e/items.spec.ts`, `tests/e2e/support/items-expected.ts` and the seed (`tests/e2e/support/engine-seed.ts`)
  use week labels (`formatWeekLabel` in `src/core/status/format.ts`).
The kit (`designs/signal/`) binds the dashboard and items views but has no edition concept → **DESIGN-GAP**: how an
edition is named in „Ostatni digest”, „Następny digest” (Tuesday or Friday) and the items grouping/filter. Smallest
reading: keep the views, feed them the edition's own label and the next edition's day; any new copy is a DESIGN-GAP
proposal with a `[human]` acceptance row. A rendered-UI change means the plan sets `Full e2e in phase gate: yes` for
that phase and a visual gate shot of the dashboard tiles.

## Migration and rollback (profile § 4, AGENTS.md § Database access)

Options for the plan (research to cost them):
- **A. Migration 0009 on `ai-digest.db`** rebuilding `digests` / `digest_items` with an edition key (or a relaxed
  `CHECK`), populated-table proof test. Previous image: refuses the file (`DB_TOO_NEW`, exit 2, every command) —
  the 0002–0008 precedent, loud; a rollback is clean only before the first post-deploy engine run, else restore the
  file from the nightly snapshot. Against the contract's literal „readable by the previous image” → `[human-review]`.
- **B. Additive 0009** (new column/table, existing `week` kept for the Friday edition): same `DB_TOO_NEW` refusal —
  the version gate is strict, additive or not; no rollback gain over A.
- **C. No engine migration**: `digests.week` stays the ISO week (one row per week, both editions append to it, so
  the previous image still sees every claim and never re-sends an item), and the edition split plus per-edition send
  state live in a separate store (`data/editions.db`, the settings/usage pattern, created by the first write, the
  previous image never opens it). Rollback-tolerant; cost: per-edition send markers outside the `digests` row, a
  cross-file invariant, the old image after rollback sends the week once more on Friday unless guarded.
- **D. No schema at all**: Tuesday edition label squeezed into `YYYY-Www` — rejected here (no distinct value fits
  the `CHECK`).
Deploy order with A/B (first engine migration under the exact-track portal opener): the new image's portal expects
track length 9; until an engine command migrates the file (the next 05:00 daily run, or a manual run from the
spool), the portal reads `DB_TOO_OLD` → dashboard and `/items` „niedostępne”, readiness `engine_db=DB_TOO_OLD`
(informational, not `ready=`), and the 09:15 check alarms `engine-db` if no engine run happened before it. The plan
must order it: deploy outside every window, then migrate at once (e.g. a manual run, or a migrate-only CLI/ops step),
and say what `prod-verify.sh` reads meanwhile. A rollback after migration leaves the old portal on `DB_TOO_NEW`
(„unavailable”) and the old CLI refusing.

## Open question PRD v4 OQ3 (decision is the plan's, `[human-review]`)

1. **Edition identity**: (a) `2026-W49a` / `2026-W49b` (week + letter: lexical order still works, short subject
   `W49a`; Tuesday before Friday in the same ISO week); (b) `2026-W49-2` / `2026-W49-5` (week + ISO weekday);
   (c) a Warsaw date `2026-12-01` (unique, readable, sorts; loses the week grouping on `/items`); (d) ISO week kept as
   the row, edition as a second key (option C above). File name follows the label (backup/pull regex impact).
2. **Mail subject**: `AI Digest W49 (wtorek) — <n> warto obejrzeć` / `… (piątek) …`, or `AI Digest 1 grudnia — …`,
   or `AI Digest W49a — …`. `PICK_SUFFIX` tail unchanged either way.
3. **What Tuesday holds after the weekend**: everything claimed since Friday's edition (Fri 06:00 → Tue 06:00:
   Friday-day items after the build, the quiet weekend, Monday) — follows from „since the previous edition” with no
   date cut; alternative: a date window (Fri–Mon by publication) — rejected direction, it can orphan or duplicate
   items and contradicts the claim rule.
4. **Header range**: today Monday–Sunday of the ISO week (`isoWeekRange`); per edition it should be the span since
   the previous edition (or the items' dates, `polishRange`).

## Triggered follow-ups (archived `follow-ups/review-fixes.md`)

| Source | Item | Trigger hits? | Take |
|---|---|---|---|
| `2026-11-11-audit-fixes-batch` #3 (SE-5) | `markSent` overwrites `sent_at`; no send count/history | „the next migration touching `digests`” — yes if A/B | In scope only if the plan picks A/B and rebuilds `digests` anyway (a `send_count`/`first_sent_at` is cheap then); else stays. |
| `2026-11-11-audit-fixes-batch` #7 / `automatic-friday-run` #12 | 06:00 run taking the lock late merges the 07:30 retry | condition („a Friday whose 06:00 run started after 07:15”) — not hit | Out of scope; the Tuesday timer copies the same shape, so note it applies to both slots. |
| `2026-11-11-audit-fixes-batch` #9 (SE-7 rest) | no command to abandon an older unsent week | condition — not hit | Out of scope; per-edition `unsentOlder` keeps the same behaviour. |
| `2026-11-11-audit-fixes-batch` #12 | Mon–Thu check rule (`--previous`, A5) | rests on the week-shaped check this slice rewrites | In scope as a rewrite: the check's day rule becomes per edition; keep `previous=sent` semantics. |
| `digest-email-delivery` #1 / `failed-item-retries` #7 / `source-health-and-blog-fixes` #4 | by-id summarised exhausted failure loses its `summaryFailed` suffix on rebuild | „next edit of `render.ts` or `weekEntries`” — yes if `entries`/`render.ts` are edited | Fix only if `weekEntries` is rewritten for the edition key (small, same query); otherwise leave. M-1 „Trigger: S-06” is the old slice. |
| `2026-11-26-summarise-failure-visibility` #2 | stored claim cause | „`render.ts`/`weekEntries` together with a migration on `digest_items`” — yes only under A/B | Out of scope (new feature), restate trigger. |
| `2026-11-26-verdict-skim-narrowing` #1 | `verdictOf` files an unreadable summary under „Przejrzeć” | „next edit of `render.ts`” — yes if the header range changes | Small; take it only if `render.ts` is edited (plan decides). |
| `2026-11-23-engine-store-faults` (OB-221 half) | Friday-check alarm on repeated `settings-store` | „next change touching `mode_check` stamps” — only if stamps are touched | Out of scope unless the plan adds an edition stamp. |
| `2026-11-23-wrapper-alarm-gaps` „Retry count on `send: recipients=`” | busy retries invisible | „next change touching `run-send.ts`” — yes | Small, take it if `run-send.ts` lines change anyway; else restate. |
| `2026-11-23-wrapper-alarm-gaps` F4 | `mv -f` → `mv -fT` for stamps | „next change touching a stamp writer” — only if stamps are touched | Same as above. |
| `2026-11-13-portal-backup-watch` / `run-and-source-status` #28 | `cmd_runs` items | „next edit of `cmd_runs`” — yes (timer list, mode tail) | Read both at research; take the ones that are one-liners. |
| `2026-11-13-portal-login-readiness` (cmd_status) | `cmd_status` item | „next change to `cmd_status`” — yes (`<t>_timer` loop) | Same. |
| `2026-11-13-item-browse-and-page` #6 | „Jeszcze nie w digeście” / week labels written in several places | „a later slice adds another … week label” — yes if the items view shows edition labels | In scope if `/items` changes its label; export once. |
| `2026-11-27-digest-always-one-pick` (runbook Deploy-disabled wording) | runbook describes `Deploy` as live | „next change touching `deploy/README.md`” — yes | Take: one paragraph fix in §§ 13 header while editing §§ 7/15. |
| `2026-11-17-usage-metering` #6 | week cost `known` count | `week-cost.ts`/`usage-card.tsx` edits | Already done on main (`usage: week=` ends ` known=<n>`, card „koszt znany dla”); research confirms and leaves it. |

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research — the step prompt fixes it,
   and the change surface spans the store, five CLI commands, the wrapper, the installer, the Pi pull script and two
   portal views. Would change: nothing (prompt-fixed).
2. **Title in Polish** (user-facing artefacts in Polish, like the previous slices). Rejected: the bare slug.
3. **Edition slot = 06:00 with a 07:30 retry on Tuesday, mirroring Friday; PRD's „05:00” read as the morning run**
   `[human-review]`. Rejected: moving the editions to 05:00 (would race the 05:00 daily summarise and change Friday's
   known time). Why: the repo's Friday digest is 06:00 after the daily run; FR-020 calls the whole morning „05:00”.
   Would change: the owner saying the mail must leave at 05:00 sharp.
4. **OQ3 left open for the plan**, options recorded above `[human-review]`. Lean (not binding): week + letter
   (`2026-W49a`/`b`) or option C, whichever research shows survives the rollback rule with the least ops churn;
   Tuesday = everything claimed since Friday's build (no date window). Would change: the owner naming a label or
   subject.
5. **Migration shape not chosen here**: A/B break the previous image's CLI (loud, precedent 0002–0008) against the
   contract's literal „readable by the previous image”; C keeps it. The plan picks and tags `[human-review]` if A/B.
   Would change: research finding C's cross-file invariant unsafe, or the owner accepting the 0002–0008 precedent.
6. **M-1 „Trigger: S-06” lines treated as not this slice** (M-1 S-06 = `digest-email-delivery`); only their
   „next edit of …” conditions count. Would change: nothing.

## DESIGN-GAP (plan, 2026-11-29)

No edition concept in `designs/signal/`. Proposed copy, each with a `// DESIGN-GAP:` comment in code and accepted by
the owner in plan row 4.13: mail subject `AI Digest W49 · wtorek — <n> warto obejrzeć` / `· piątek`
(`src/core/mail/compose.ts`), edition header `# AI Digest — tydzień 2026-W49 · wtorek (<zakres>)`
(`src/core/digest/render.ts`), „Ostatni digest” `W49 · wt` / `W49 · pt`, „Następny digest” detail
`wtorek 06:00 · pobieranie codziennie o 05:00`, runs row „Wtorkowy”, `BUILD_HELPER` „Budowanie zapisuje bieżące
wydanie digestu. Wysyłka wymaga osobnej akcji.” (`src/app/dashboard/`).
