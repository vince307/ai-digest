---
change_id: audit-s09-fixes
title: Poprawki z audytu S-09 — zgubione zgłoszenie testera, rozjazd originu, wydania po odtworzeniu, zdania alarmów
status: archived
created: 2026-12-01
updated: 2026-12-01
archived_at: 2026-12-01T21:31:26Z
---

## Notes

NON-ROADMAP change `fix:audit-s09-fixes` (run `2026-12-01-audit-s09-fixes`, the run's only change), branch
`feat/audit-s09-fixes`, cut from `main` at `350d342` (merge of #147; code tree = `2bbc66d`, S-09 `tester-request-form`,
= production; only `context/` changed since). Not in `context/foundation/roadmap.md`: no roadmap status edit. HOW FAR:
full ship (profile § 5).

Sources (all on `main`):

- `context/audits/observability/2026-11-30_tester-request-form.md` (written on `2bbc66d`): OB-407 (high), OB-408
  (medium), OB-409–OB-411 (low).
- `context/audits/observability/2026-11-30_verify-newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md`
  (verify of OB-389–OB-406 on `2bbc66d`: 0 fixed, 1 partial, 17 open); the finding rows themselves are in
  `2026-11-29_newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md` § 5.
- `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` follow-up 4 (the `verdict-skew`
  sentence still calls the one-pick rule „planowana”; owner decision H-228, 2026-12-01).
- Owner decisions: `context/foundation/human-ledger.md` session 2026-12-01 (H-228, H-253, H-254, H-257/H-281…H-291).

Lesson applied (`lessons.md`, the only lesson): a retry-only pass is accepted only for a known flaky with an open
issue — binds the implement, impl-review and ship steps of this change.

## Scope

**In:** OB-407 (alarm side only), OB-408 (with the older OB-386: one signal for both public doors), OB-389, follow-up 4
(the `verdict-skew` sentence), and on the same lines OB-411 + the open half of OB-402 (the `portal-errors` sentence
names the doors), OB-391 + OB-404 (the check and the fixture that read the orphaned-edition words OB-389 makes fire
after a restore), OB-396 (conditional, see the table below), tester-request-form follow-up 2 (door helpers, its trigger
fires when this change edits a door).

**Out:** OB-409 (owner H-253: stays in the audit batch, no new alarm), OB-410, and every other open finding of the
verify report (table below).

Expected coarse phases (the plan fixes them, ≤ 6): (1) tester lost-request count at threshold 1 + the `portal-errors`
sentence naming the doors; (2) origin-mismatch signal for both doors (+ door helpers); (3) a lost-Tuesday signal that
survives a restore (OB-389) + runbook sentence; (4) the check's `edition-orphaned` reason and the fixture (OB-391,
OB-404); (5) `verdict-skew` sentence + docs/seam sweep (AGENTS.md, `deploy/README.md`). No UI phase.

## Findings checked against the repo (`feat/audit-s09-fixes` at `350d342`, 2026-12-01)

Every claim below is a report-time claim (report written on `2bbc66d`); `git diff 2bbc66d..350d342 -- src deploy
scripts` is empty, so none was fixed since. Each was re-read in code now.

| Finding (weight) | Claim (report) | Repo now (still true? cite symbol) | Correction |
|---|---|---|---|
| **OB-407** (high) lost tester request never alarms | `uncertain` answers 202 „Prośba wysłana”; the line counts only in `faults=` (threshold 3); `door_failed=` (threshold 1) counts only `newsletter_unsubscribe=failed` | **True.** `src/core/tester/door.ts` `handleTesterRequest`: the catch logs `testerLog("uncertain", …)` and `return accepted()`; certain failure `testerLog("failed", …)` → 502. `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` = `^portal: newsletter_unsubscribe=failed( \|$)`, `fault` holds `tester_request=(failed\|uncertain)`; wrapper `portal_errors_line` same (`door_failed="$(portal_count '^portal: newsletter_unsubscribe=failed( \|$)')"`, `PORTAL_DOOR_FAILED_MAX=1`) | **Alarm side only.** `tester_request=(failed\|uncertain)` joins a threshold-1 count (direction: widen `doorFailed` in both ERE copies + seam, so the daily line keeps its 13 fields; a separate field only if research shows the 13-field line has a reader that needs it). **Visitor copy unchanged**: owner H-254 kept „Prośba wysłana” on a lost reply and no address store — the report's „rozważyć odpowiedź niepewne” is rejected by that decision |
| **OB-408** (medium, + OB-386) Origin mismatch closes both public forms silently | `refused reason=origin` is a state for both doors; readiness stays `yes` | **True.** `src/core/tester/door.ts` and `src/core/newsletter/door.ts` `handleSubscribe` both call `originAllowed(…, { required: true })` → `refused reason=origin` (403); `src/core/portal/public-form.ts` `originAllowed` returns `false` alike for an absent header, `"null"` and a different origin; no ERE counts `refused` | One signal for both doors. Key fact for research: a missing/`null` Origin (curl, bots) and a **present but different** Origin (a real browser on `www.`/another scheme: the config case) are one word today, so counting `reason=origin` as is would alarm on scanners. Direction: tell the two apart in the journal word (e.g. `reason=origin cause=absent\|mismatch`, fixed words, never the header value) and count only the mismatch (daily count with a threshold, advisory `portal-errors`). Readiness self-check rejected (the container cannot see the public origin Caddy serves) |
| OB-409 (low) scripted requests exhaust the 5/h window | `capped` uncounted | True (`public-form.ts` `TABLE.tester`, `testerLog` `dedup: false`) | **Out**: owner H-253 (2026-12-01) — 5/h stays, the address in the limit line is the way around, „OB-409 stays in the audit batch, no new alarm” |
| OB-410 (low) no `accepted` count to reconcile with the inbox | — | True (`accepted` uncounted; `cmd_runs` tail only) | **Out** (informational field; would change if the plan adds a daily field anyway — then `tester=<accepted>` is one more word on it) |
| **OB-411** (low) + OB-402 (low, partial) `portal-errors` mail sentence is generic | `ADVISORY_SENTENCE["portal-errors"]` names no door | **True.** `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]` = „Portal zapisał w ostatnich 24 h błędy ponad próg …; szczegóły: `ssh ad-ops runs`, runbook § 16.” (AGENTS.md half of OB-402 is fixed: „thirteen fields”) | **In** (same reason, same edit as OB-407): the sentence says that a `door_failed=` above 0 means a visitor's unsubscribe or tester request was lost. Static sentence (the mail has no per-field input today; research checks whether the `run: mode=daily portal_errors=` line reaches `notify-failure` — if so, a conditional clause is possible). DESIGN-GAP copy |
| **OB-389** (high) a restore hides a lost Tuesday edition | `run-backup.ts` `WEEK_FILE` takes only `YYYY-Www.md`; `orphanedEditions` needs `digest/<week>-2.md`; runbook says editions are restored from `digest/<etykieta>.md` | **True.** `src/core/run-backup.ts` `WEEK_FILE = /^\d{4}-W\d{2}\.md$/`; `src/core/digest/edition.ts` `orphanedEditions` returns 1 only when `files.includes(\`${week}-2.md\`)`; wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE` and `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` accept only `digest/[0-9]{4}-W[0-9]{2}\.md`; `deploy/README.md` § 7 (Wydania paragraph) ends „wydania odtwarza się z plików `digest/<etykieta>.md`” while § 17 says those files are out of the snapshot by design | A signal that survives a restore **without changing the snapshot file set** (the Pi pull script is an owner step, H-220 still open; adding names would make the installed pull script refuse every snapshot). Direction: `ai-digest.db` itself — `src/core/db/digests.ts` `createWeekMirror.sent` sets `digests.sent_at` on the Tuesday send and does not overwrite it on Friday (`row.s !== ownPrevious` with the Friday edition's own `sentAt` null), so a week whose `sent_at` falls on Tue–Thu (Warsaw) of that ISO week with no edition rows is an orphan even with no `-2.md` file. Research proves the claim and the false-positive cases (manual legacy sends; a late `send <week>` happens in the next week). Runbook sentence corrected. Rejected: edition files in snapshots (pull-script change on the Pi), a stamp outside `root/data` (not in the backup either) |
| OB-391 (medium) orphaned week in the daily check reads as „previous week not sent” | `run-check-sent.ts` exits 1 on orphaned; `mode_check` has no grep for `by=week orphaned=` | **True.** `deploy/systemd/ai-digest-run.sh` greps `by=week orphaned=` only inside `friday_alerts` (`^(build-digest\|send):` lines); the check maps the exit to `check-sent[-previous]-exit1` | **In**: OB-389 makes this path fire after every restore; a `^check: .* by=week orphaned=[1-9]` grep gives the check reason `edition-orphaned` instead of the „not sent” words |
| OB-404 (low) fixture line the code cannot print | `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` carries `edition=2026-W47-5` | **True.** `deploy/engine-line-fixtures.ts` `FRIDAY_OUTCOME_LINES["edition-orphaned"]` | **In** (same fixtures as OB-391): real `send:` and `build-digest:` lines as fixtures |
| OB-396 (low) busy unsubscribe uncounted | `door_failed` counts only `failed` | **True** (`doorFailed` ERE) | **Conditional in** (same ERE as OB-407): `newsletter_unsubscribe=busy` joins `doorFailed` unless research shows the nightly `newsletter-prune` or the CLI routinely holds the writer > 5 s while a visitor can click — then it stays out |
| Follow-up 4 (summarise-failure-visibility) | `ADVISORY_SENTENCE["verdict-skew"]` ends „osobna reguła gwarantująca jeden wybór jest planowana” | **True.** `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["verdict-skew"]`; `run-notify-failure.test.ts` asserts the old clause | Owner H-228: rule and threshold stay; the sentence ends with a pointer to „⭐ Wybór automatyczny” (shipped `digest-always-one-pick`, #132). Wording proposed by the fix (DESIGN-GAP), owner accepts it in a `[human]` row |

### Other still-open findings of the verify report (OB-390–OB-406)

| Finding | Take |
|---|---|
| OB-390 (medium) emitter scan blind to template words | Out (scan redesign); new words this change adds go into `journal-emitters-scan.test.ts` `TEMPLATES`/`STATE_WORDS` as today |
| OB-392 (medium) uncertain edition re-listed forever | Out (needs a `send --confirm` path; own slice) |
| OB-393, OB-394 (medium) plan parser / `plan_unparsed` unconsumed | Out (plan meter, different files) |
| OB-395 (medium) subscriber admin lines without cause | Out (settings actions, different lines) |
| OB-397 (low) two counted lines per door store fault | Out (needs a counting rule change for `fault`; noted with OB-396) |
| OB-398 (low) `guests_db=error` for busy | Out (`login.ts`) |
| OB-399 (low) cut/refused/empty chat counted as error | Out (chat, DESIGN-GAP copy) |
| OB-400 (low) `withUsageRead` without `head` | Out |
| OB-401 (low) stamp ages / `editions-configured` | Out (`ad-ops-root`, different keys) |
| OB-402 (low, partial) | In with OB-411 (above) |
| OB-403 (low) `edition-uncertain` sentence | Out: the five Friday sentences were accepted by the owner 2026-12-01 (H-257 group) |
| OB-405 (low) `send-error` mixes two causes | Out (report: acceptable) |
| OB-406 (low) `DB_TOO_OLD` silent forever | Out |

### Migration

**None expected** (profile § 4). Every fix is an ERE, a journal word, a pure rule over existing rows (`digests.sent_at`,
edition rows), a wrapper reason or a sentence. `ai-digest.db` track stays at 8, `editions.db` unchanged. Would change: a
lost-Tuesday signal that cannot be read from existing columns — then a forward-only migration the previous image
tolerates, and this section is rewritten.

### `deploy/` change and reinstall

**Yes**: `deploy/engine-line-fixtures.ts` (`doorFailed`, an origin ERE, orphaned fixtures), `deploy/systemd/ai-digest-run.sh`
(`portal_errors_line` copies, `mode_check` orphaned grep), possibly `deploy/ops/ad-ops-root` (only if a new journal word
must pass `cmd_runs`; `tester_request=` and `newsletter_signup=` already pass), `deploy/README.md` (§§ 7, 15–17).
Reaches the server through `scripts/prod-reinstall-local.sh <sha>` inside `DEPLOY_CMD`. The previous image's lines must
still parse (fixtures for both images). The Pi pull script does **not** change.

### Design source and copy (profile § 6)

- **No screen changes.** The tester form keeps every visitor state (`src/lib/tester-request.ts` `TESTER_COPY`,
  `statusFor`; owner H-251/H-254); the newsletter form keeps its copy (H-207…H-212). No E2E spec reads changed copy.
- **DESIGN-GAP (expected, owner-facing mail copy, no kit view)**: `ADVISORY_SENTENCE["portal-errors"]` (doors named),
  `ADVISORY_SENTENCE["verdict-skew"]` (pointer to „⭐ Wybór automatyczny”), and a sentence only if the origin signal
  gets its own advisory reason (direction: reuse `portal-errors`, no new reason). Proposed with a `// DESIGN-GAP`
  comment and a `[human]` row each, like the earlier alarm sentences.

### Open follow-ups whose `Trigger:` names this fix, an audit-fix slice or an edited file

Swept every `context/archive/*/follow-ups/review-fixes.md` (2026-12-01).

| Archive · entry | Trigger (short) | Take |
|---|---|---|
| `2026-11-26-summarise-failure-visibility` · 4 (skew sentence) | fix:<next audit or alarm fix slice> | **In** (source of this change) |
| `2026-11-30-tester-request-form` · 2 (door helpers `NO_STORE`, `JSON_TYPE`, `answer`, 202 builder duplicated) | next change that edits either `door.ts` | **In if fired**: the origin phase edits both doors → move the helpers to `public-form.ts`, behaviour byte-identical |
| `2026-11-29-audit-m3-fixes` re-armed · `readBoundedBody` (public-form) | next change to `src/core/portal/public-form.ts` | **Fires only if** the origin split edits `public-form.ts`; then the plan decides; the four owner routes (`2026-11-30-tester-request-form` · 1) stay out (their trigger is an edit of those routes) |
| `2026-11-24-daily-guardian` · OB-258 counting half, F4/F5 refused, OOM read | next edit of `portal_errors_line` | Fires (this change edits it) but **already closed** by `portal-error-counting` (`db error` in `fault`, `refused=`, `oom=`) — nothing left |
| `2026-11-23-portal-client-errors` · 7 (`cmd_runs` crowded by anon lines; = OB-348) | `fix:engine-store-faults` or crowding seen | Out (not fired; OB-348/OB-409 stay in the batch) |
| `2026-11-16-chat-share-obs-fixes` deferred table, `2026-11-23-portal-client-errors` · 3 | periodic review of all audits / next chat or share audit | Out (different files) |
| `2026-11-13-portal-readiness-classify` OB-74, OB-67; `2026-11-13-portal-login-readiness` OB-48, OB-50, OB-46 | next portal-supervision fix slice | Out: this is not a supervision fix (no readiness, health or `ad-deploy-root` edit) |
| `2026-11-29-two-weekly-editions` · 5 (backup set; `editions.db`/edition files out by design) | — | Context for OB-389: the snapshot set stays unchanged |
| `2026-11-11-failed-item-retries` · 3, `2026-11-17-filters-prompts-model` · 7 | observability-fixes #21 / owner asks for an audit trail | Out (matched only on words) |

### Owner decisions that constrain this change

- **H-254**: a lost SMTP reply keeps „Prośba wysłana” and there is no address store; OB-407 changes only the alarm side.
- **H-253**: OB-409 stays in the batch; no alarm on `capped`.
- **H-257 / H-281…H-291**: `door_failed=` threshold 1 accepted for a failed unsubscribe — the same field and threshold
  are the proposed home of the tester lost request (`[human-review]` below).
- **H-228**: `verdict-skew` rule and threshold stay; only the sentence changes.
- **H-145** (rollback cost accepted) and **H-177** (Tuesday morning refusals) stand: no rollback alarm, no change to
  `QUIET_WINDOWS` or the Tuesday deploy window.

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Why: the step prompt fixes it, and three
   directions need proof in code before a plan (the `sent_at` rule of OB-389, the Origin header split of OB-408, the
   busy frequency of OB-396). Would change: a cut to OB-407 + follow-up 4 only.
2. **OB-407: threshold 1 through the existing `door_failed=` field** `[human-review]`. Chosen: widen `doorFailed` to
   `newsletter_unsubscribe=failed|tester_request=(failed|uncertain)` (a visitor's request lost or not honoured), both
   ERE copies and the seam; the line keeps 13 fields. Rejected: a new field `tester_lost=` (one more field in the
   wrapper, fixtures, `ad-ops`, README, for the same threshold); a visitor-facing „niepewne” reply (owner H-254). Note:
   the H-254 entry says „its alarm side is already the daily `faults=`” — the step prompt and the report's
   recommendation 1 put the threshold-1 count in scope anyway; the owner confirms. Would change: the owner saying
   `faults` 3 is enough (then only the sentence changes), or research finding a reader that needs a separate field.
3. **OB-408: count only a present, different Origin** `[human-review]` (threshold proposed by the plan, advisory
   `portal-errors`, no new reason). Rejected: counting every `reason=origin` (scanners without Origin would alarm);
   a readiness self-check (the container cannot see the public origin). Would change: research showing browsers can
   omit Origin on these `fetch` POSTs (then absent also counts, with a higher threshold).
4. **OB-389: a restore-surviving rule over `digests.sent_at`, no snapshot change.** Rejected: edition files in the
   snapshot (Pi pull-script copy is an owner step still open, H-220; the installed script would refuse every snapshot),
   a stamp file (not backed up). Would change: research showing the Friday send overwrites the week's `sent_at`, or
   real legacy weeks sent on Tue–Thu of their own week (false positives) — then the plan chooses between a narrower
   rule and an opt-in snapshot name with the pull-script copy as a `[human]` row.
5. **OB-391 and OB-404 join** (same orphan words OB-389 makes fire after a restore); **OB-396 joins conditionally**;
   every other open finding waits for the periodic batch (memory rule „audit findings batched”). Would change: research
   showing one of them is a different edit after all.
6. **No visitor-facing copy changes; two (maybe three) owner-facing mail sentences as DESIGN-GAP** with `[human]` rows.
   Would change: the owner asking for a different alarm reason per door.
7. **Migration: none.** Would change: see § Migration.
