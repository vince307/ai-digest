---
change_id: audit-m3-fixes
title: Poprawki z audytu M-3 — wypis newslettera, lista błędów alarmu, brakujące magazyny, wydania, czat
status: archived
created: 2026-11-29
updated: 2026-11-29
archived_at: 2026-11-29T21:48:33Z
---

## Notes

NON-ROADMAP change `fix:audit-m3-fixes` (run `2026-11-29-audit-fixes`, the run's only change), branch
`feat/audit-m3-fixes`, cut from `main` at `a6743ad` (merge of #140, S-07 `newsletter-signup`, = production). Not in
`context/foundation/roadmap.md`: no roadmap status edit. HOW FAR: full ship (profile § 5).

Source (owner 2026-11-29: „zaczynaj”): the closing observability audit of run `2026-11-28-m3`, PR #141, file
`context/audits/observability/2026-11-29_plan-usage-meter-guest-access-action-messages-item-chat-below-two-weekly-editions-newsletter-signup.md`
on branch `docs/observability-audit-2026-11-28-m3` (not on `main`; read with `git show <branch>:<path>`; PR #141 is
neither merged nor edited by this change). The verify report beside it
(`2026-11-29_verify-verdict-assignment-summarise-failures-digest-mail.md`) is context only.

Scope: the one **critical** OB-345 and the ten **high** findings OB-346, OB-353, OB-354, OB-359, OB-360, OB-369,
OB-376, OB-377, OB-382, OB-383 (front matter `findings: { critical: 1, high: 10 }`; checked one by one in § 5 of the
report: all eleven are marked **high**/**critical** there). **OB-347 is medium in the report** (§ 5.7) and is kept in
scope anyway: the owner was told the readiness gap for the four new stores is part of this fix. Every other
medium/low finding is out of scope unless a fix below touches the same lines (table „Medium/low on the same lines”).

`lessons.md` is not in the foundation folder on `main` (it arrives with PR #142, branch
`docs/human-decisions-2026-11-29`, not merged). Its one lesson (accept a retry-only pass only for a known flaky with
an open issue) binds the implement and impl-review steps of this change all the same.

## Findings checked against the repo (`feat/audit-m3-fixes` at `a6743ad`, 2026-11-29)

All eleven in-scope findings plus OB-347 are **still true**; nothing was fixed since the audit (the audit was written
on the same commit `a6743ad`).

| Finding (weight) | file:symbol in the report | Repo now (still true? cite) | Correction |
|---|---|---|---|
| **OB-345** (critical) unsubscribe/confirm store fault swallowed | `src/core/newsletter/operations.ts` `withWriter`; `src/core/newsletter/door.ts` `handleDoor` (no `onFault`) | **True.** `operations.ts:115-121` `withWriter` catches and returns `isBusy(e) ? "busy" : "failed"` with no fault callback; `door.ts:180` calls the operation with `{ now }` only (no `onFault`), `door.ts:187` `doorLog(kind, result === "busy" ? "failed" : result)` folds busy into `failed`; the `fault` ERE (`deploy/engine-line-fixtures.ts:99`, wrapper copy `deploy/systemd/ai-digest-run.sh:844`) has no `newsletter_(confirm\|unsubscribe)=failed`, and `src/core/portal/journal-seam.test.ts` lists `portal: newsletter_confirm=failed` under `STATE` (:201) | `withWriter` takes `deps.onFault` (as `signup` already does); the door passes `onFault → portalLog("newsletter_db=error", …)` with ` \| Name CODE`; busy keeps its own word (`newsletter_db=busy`, not a fault — OB-388 on the same lines); `newsletter_(confirm\|unsubscribe)=failed` enters `fault` in both copies; the seam row moves from `STATE` to `FAULTS`. The page reply stays „Spróbuj ponownie” (no copy change). Threshold change („wypis z progiem 1”) only if research shows `faults` 3 hides a single failed unsubscribe — decided in the plan |
| **OB-346** (high) fault list behind the code | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault`; `ai-digest-run.sh` `portal_errors_line`; `journal-seam.test.ts` `STATE` | **True.** The ERE alternation is `(chat\|share\|settings\|usage\|engine)_db=error` (no `plan_db`), no `guest_admin=… result=failed` (`src/app/guests/actions.ts:23` emits it), no `source_add\|source_remove … result=failed` (`src/app/sources/actions.ts` `logEvent`), no `login_link … result=failed role=guest` (`src/core/portal/login.ts:271` `line`), no `newsletter_admin=… result=failed`, no `newsletter_db=unavailable`; `plan_db=error` is emitted by `src/core/usage/record.ts:70` | Add the missing failure words to both ERE copies and to seam `FAULTS` (moving them out of `STATE`), plus a seam test that scans `src/` for `*=failed` / `result=failed` / `*_db=error` emitters and fails on one the `fault` ERE does not match or an explicit state list does not name. Thresholds and `ADVISORY_REASONS` unchanged (report § 6 item 1). `newsletter_signup=rejected` stays a state (see OB-383). `test_mail=uncertain` follows the `share_send=uncertain` precedent (state) unless research finds a reason |
| **OB-347** (medium, kept) four stores missing in readiness | `src/core/portal/readiness.ts` | **True.** `readiness.ts` prints `engine_db=`/`runs_db=` (`:82-103`) and `chat_db=`/`share_db=`/`usage_db=`/`settings_db=` (`:109` doc and the function below it); no line for `plan.db`, `guests.db`, `newsletter.db`, `editions.db` | Four informational lines `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` with the same word rule (`absent \| ok version=<v>/<t> \| <word>`), never part of `ready=`; `ssh ad-ops status` keys `portal_<name>_db=` (`deploy/ops/ad-ops-root`, shared fixtures `deploy/readiness-fixtures.ts`), `prod-verify.sh` reading `DB_TOO_NEW` as a notice (the `portal_settings_db` rule); old image/old server tolerated both ways (missing key = notice) |
| **OB-353** (high) plan tiles flatten store state | `src/app/dashboard/usage-card.tsx` `PlanTiles`/`planDetail` | **True.** `PlanTiles` (`usage-card.tsx:42`) reads only `plan.windows`; `planDetail` (`:34`) answers „brak odczytu” for any unknown window; `readPlanStatus` (`src/core/status/plan.ts:16,27,43`) does return `state: busy\|unavailable` | Tile detail from `plan.state` for `busy\|unavailable` reusing the usage tile's shipped `PLACEHOLDER` copy („Silnik pracuje”, „Niedostępne”), and a wrapper attribute `data-plan-store=<state>`. OB-355 on the same lines (keep the `code`, one deduped `plan_db=<state> \| CODE` line) |
| **OB-354** (high) unparsed `rate_limit_event` silent | `src/core/usage/plan.ts` `planReadingsOf`; callers in `chat/agent.ts`, `summarise/agent.ts`, `settings/preview-agent.ts` | **True.** `planReadingsOf` (`plan.ts:30`) returns `[]` for any unknown shape (`:31`, `:48`); `summarise/agent.ts:108-109` and `chat/agent.ts:280` call `onPlan` only when `readings.length > 0` | Count events seen vs readings parsed: `plan_events=<n> plan_unparsed=<n>` on the nightly `summarise:` line (before ` tokens=`? the plan fixes the place; the wrapper greps must tolerate it) and on the portal turn lines. OB-357 on the same function (reject invalid dates and `utilization > 1.5` as unparsed) |
| **OB-359** (high) missing `guests.db` silent | `src/core/portal/login.ts` `openGuests`, `sessionRole`, `confirmLoginLink`, `requestLinkForAddress`; `guests/operations.ts` `listGuestsView` | **True.** `openGuests` (`login.ts:250-253`) returns `null` when the file is absent, and every caller treats `null` as „no guest” with no line (`sessionRole` `:343-344`, `confirmLoginLink` `:204-205`) | `guests_db=absent\|ok\|<w>` in readiness (with OB-347) and a daily alarm when the store disappears after an `ok` (the `settings-lost` pattern: stamp `guests-configured`, advisory reason). The login reply stays neutral (owner decision H-090) |
| **OB-360** (high) guest and portal store share words and the handle | `login.ts` `session_check`/`login_link`/`login_confirm`/`logout db error`; `confirmLoginLink` → `failed(e)` | **True.** `sessionRole` logs `session_check db error` for a guest-store fault (`login.ts:347`), the same word as the owner store (`:230`); `confirmLoginLink`'s catch (`:209-213`) calls `failed(e)`, which closes the **portal** handle (`:118-120`), while the guests handle is never released on a non-busy fault | Store identity on the line (` store=guests`, or a `guests_db=error \| Name CODE` word in `fault`); a separate `guestsFailed(e)` that drops the guests handle; the owner path's words unchanged |
| **OB-369** (high) truncated chat answer stored complete | `src/core/chat/agent.ts` `result` branch → `turn.ts` `case "complete"` | **True.** `agent.ts:292-315`: a `subtype: "success"` result goes to `record(usage, "ok")` and `kind: "complete", cause: "none"` without reading `stop_reason` or the earlier `assistantError` (`:228`, `:291`) | `stop_reason` other than `end_turn` (read from the pinned SDK's `.d.ts`, never guessed) or a set `assistantError` → `kind: "error"` with `cause=max_tokens\|refusal\|<w>`; existing error copy. OB-375 on the same lines (empty text → `error cause=empty`). Same rule checked for `share.ts` and `preview-agent.ts` if they share the branch |
| **OB-376** (high) lost `editions.db` reads the week as one sent edition | `src/core/run-build-digest.ts` `runBuildDigest` (`legacyState(weekRow)`); `db/digests.ts` `createWeekMirror.sent`; `run-send.ts` `refuse`; `run-check-sent.ts` | **True.** `run-build-digest.ts:77-81` falls back to `legacyState(weekRow)` when the week has no edition rows; `legacyState` (`src/core/digest/edition.ts:79-84`) answers `sent` from the mirrored `sentAt`; build/send/check print ordinary sent-week lines with exit 0 | On the current image only: detect a week whose mirror says sent while `editions.db` is absent/empty but an edition file (`digest/<YYYY-Www-d>.md`) of that week exists, and say so (`by=week orphaned=<n>` word, exit 1 or a Friday reason). Must **not** add an alarm for the previous image after a rollback (owner decision row 4.12, H-145, below) — the previous image lacks the code anyway; research checks that a roll-forward after a rollback (editions.db present) prints nothing new |
| **OB-377** (high) edition exits without `reasons=` | `run-send.ts` (`editions store`, `has no edition row`, `cannot start the send`), `editions.ts` `unsentBefore`; wrapper `mode_friday`, `friday_alerts` | **True.** `friday_alerts` (`ai-digest-run.sh:700-733`) knows `digest-skipped`, `recipients-store`, `recipients-rejected`, `recipients-ignored` only; `run-send.ts:249` (`has no edition row`), `:324` (`cannot start the send`), `run-check-sent.ts:53` (`editions store <state>`) and the uncertain older edition from `unsentBefore` (`run-send.ts:148`) end exit 1/2 with `alert=yes` and no reason | New Friday reasons (proposal: `editions-store`, `edition-uncertain`, `send-not-built`, `build-failed`) in `friday_alerts`, `FRIDAY_SENTENCE` of `src/core/run-notify-failure.ts`, the line fixtures and the seam, so `FRIDAY_REASONS_LINE_RE` and the wrapper agree. Report § 6 item 3 also names OB-337/OB-379 — out of scope except where the same `friday_alerts` lines change |
| **OB-382** (high) absent `newsletter.db` answers „Adres usunięty” | `operations.ts` `fileExists`, `withWriter` (`absent`); `door.ts` `STATE` (`unknown → done`) | **True.** `withWriter` returns the `absent` value `"unknown"` when the file does not exist or `newsletterDbPath` is `null` (`operations.ts:65-68`, `:116`, `:127`, `:133`); `STATE.unsubscribe.unknown = "done"` (`door.ts:149`) | A `null` path (no root) → `failed` (a fault, journal + alarm); an absent file → logged `newsletter_unsubscribe=unknown reason=no_store` (journal word; the visitor page wording for this case decided in the plan — the existing „error” page vs „done”; no new copy) |
| **OB-383** (high) sign-up SMTP failures without cause / relay-wide 550–554 uncounted | `operations.ts` `signup` `send` (only `responseCode`); `door.ts` `rejected` branch | **True.** `operations.ts:101-103` keeps only `smtpCode(e)`; ECONNREFUSED/ETIMEDOUT/EAUTH/TLS give bare `newsletter_signup=failed` (`door.ts:135`); `rejected` (550–554) is a seam `STATE` (`journal-seam.test.ts:195`, a plan-review F4 decision of S-07: a visitor chooses the recipient) | ` \| Name CODE` of the transport fault on `failed`; `rejected` stays out of `fault` (a visitor's bad address must not alarm, F4 kept), but a whole-relay refusal must become visible: the plan picks between a separate daily count with a threshold and telling a sender/relay refusal (`MAIL FROM`/auth-stage codes, or every sign-up rejected) from a recipient refusal. Privacy: codes and words only |

### Medium/low on the same lines (in scope only because a fix above edits them)

| Finding | Same lines as | Take |
|---|---|---|
| OB-388 (low) door `onFault` counts busy as `error` | OB-345 (`door.ts` `onFault`, `withWriter`) | In scope: busy gets `newsletter_db=busy`, the rest of OB-388 (admin tail, `reason=config`, `backup-people-off`) out |
| OB-387 (medium) `newsletter_db=unavailable` uncounted | OB-346 (the `fault` ERE) | In scope only for the ERE word; the counts view cause and „pełno” flag out |
| OB-361 / OB-290 (medium) `login_link … result=failed role=guest` and `login_link send failed` uncounted | OB-346 (the `fault` ERE) | In scope for the ERE words only (report § 1 names `login_link result=failed role=guest` in OB-346); the `after()` `.catch` out unless research shows it is the same line |
| OB-355 (medium) `readPlanStatus` drops the store code | OB-353 (`readPlanStatus` → tiles) | In scope (the tiles need the state; keeping `code` and one deduped line is the same edit) |
| OB-357 (medium) invalid date / percentage scale in `planReadingsOf` | OB-354 (`planReadingsOf`) | In scope: counted as `plan_unparsed` |
| OB-375 (low) empty answer stored `complete` | OB-369 (`agent.ts` `result` branch) | In scope: `error cause=empty` |
| OB-352 (medium) `withReadPass` logs every unknown fault as `engine_db=error` | OB-347 only if the new readiness lines go through `withReadPass` | Decided in research; otherwise out |
| OB-380, OB-379, OB-337, OB-356, OB-362–OB-365, OB-384–OB-386 and the rest | different lines | Out of scope (the periodic audit batch) |

### Migration

**None expected** (profile § 4). Every fix is a log word, an ERE, a readiness line, a wrapper reason or a branch in a
pure function; `editions.db`, `newsletter.db`, `guests.db`, `plan.db` and `ai-digest.db` schemas stay (engine track
`0008`). The OB-376 detection reads existing tables and the `digest/` directory only. A stamp file for OB-359
(`guests-configured`) is a wrapper file under `/opt/ai-digest`, not a database change. If research finds a fix that
needs a column, it is a forward-only migration on the store's own track, readable by the previous image, and this
section is rewritten.

### `deploy/` change and reinstall

**Yes, expected**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` (`portal_errors_line` ERE
copy, `friday_alerts` reasons, the OB-359 lost-store reason), `deploy/ops/ad-ops-root` (`portal_*_db` keys, maybe
`cmd_runs` words), `deploy/readiness-fixtures.ts`, `deploy/README.md` (§§ 15–17 words). They reach the server through
`scripts/prod-reinstall-local.sh <sha>` inside `DEPLOY_CMD` (authorised 2026-11-25). Each parser and its seam test
change in the same phase (agent contract). The previous image's lines must still parse (fixtures for both images).

### User-visible copy

- No new screen copy is expected: the plan tiles reuse the shipped „Silnik pracuje” / „Niedostępne”
  (`usage-card.tsx` `PLACEHOLDER`), the chat reuses the shipped error copy (`chat/status-copy.ts` `errorText`), the
  newsletter pages reuse their accepted `error`/`done` states (H-208/H-209).
- **DESIGN-GAP (expected)**: each new Friday reason of OB-377 needs a Polish sentence in
  `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE` (alarm mail), and the OB-359 lost-store reason needs one in
  `ADVISORY_SENTENCE` if it is advisory. The plan proposes them with the `// DESIGN-GAP` comment and a `[human]` row,
  as `digest-skipped` and `newsletter-prune` did; never invented silently.
- A distinct chat line for a truncated answer („Odpowiedź ucięta”) would be new copy → rejected unless the plan
  records it as a DESIGN-GAP.

### Owner decisions of 2026-11-29 that constrain this change (PR #142, branch `docs/human-decisions-2026-11-29`)

- **S-06 rollback cost stays accepted** (two-weekly-editions row 4.12, H-145): after a rollback that follows a sent Tuesday
  edition, the previous image prints `already sent; nothing added` on Friday and the items wait a week **with no
  alarm**. OB-376/OB-377 must not add an alarm for that case; they cover the current image only.
- **The chat pause and the deploy refusal on Tuesday mornings stay** (follow-up 12 keeps its trigger, H-177): no fix
  touches `QUIET_WINDOWS` or the 05:00–09:15 Tuesday refusal of `prod-reinstall-local.sh`/`prod-deploy-local.sh`.
- **The neutral „sent” login reply stays** (guest-access row 7.6, H-090: no enumeration): OB-359/OB-360 (and the
  OB-346 `login_link` words) keep failures in the journal and the alarms, never in the reply.
- Also binding: the newsletter page copy accepted as is (H-208, H-209), the guest numbers (H-083), the plan tile copy
  (H-065) — the fixes reuse it.

### Open follow-ups whose `Trigger:` names this fix, observability or an audit

Swept every `context/archive/*/follow-ups/review-fixes.md` (2026-11-29). Closed entries are counted, not listed
(automatic-friday-run 6, env-failures-and-unsent-week 2, audit-fixes-batch 1, blog-post-summaries 1,
item-browse-and-page 1, portal-login-readiness 2, portal-readiness-classify 1, chat-share-obs-fixes table 5,
audit-fixes-ob158 1, portal-client-errors 1, daily-guardian 3). Open ones:

| Archive · entry | Trigger (short) | Take |
|---|---|---|
| `2026-11-13-portal-readiness-classify` · OB-74 (a fixed word for every `unknown` cause in the `portal_ready` parsers) | next portal-supervision fix slice, or a second status word | **Adjacent, conditionally in scope**: the four new `*_db=` lines (OB-347) go through the same parsers; if they add a status word, check the wrapper and `ad-ops-root` parsers and `deploy/readiness-fixtures.ts` in the same phase. The general rework stays out |
| `2026-11-13-portal-readiness-classify` · OB-67 (`portal_restart` skips a `failed` portal) | next portal-supervision fix slice | Out: `ad-deploy-root`, not error words or readiness |
| `2026-11-13-portal-login-readiness` · OB-46 (health not armed before the first success) | re-deferred to „a hang before the first healthy check” | Out: no such hang seen |
| `2026-11-16-chat-share-obs-fixes` deferred table · OB-118, OB-120, OB-121–OB-124, OB-129, OB-131–OB-134, OB-139, OB-140, OB-144, OB-146 | the periodic review of all audits | Out (different files: run marker, turn deadline, chat settle, `chat-props.ts`, sources, share, backup). OB-146 (throws without `cause`) applies as a rule: new throws in this change carry `cause` |
| `2026-11-23-portal-client-errors` · #3 (the same deferred table re-armed) | next audit of the chat or the share flow | Duplicate of the row above; out |
| `2026-11-11-failed-item-retries` · #3 (mislabelled 403 `blocked`) | observability-fixes #21 | Out (transcripts) |
| `2026-11-17-filters-prompts-model` · #7 (settings history) | owner asks for an audit trail | Out (matched only on „audit”) |

Near misses (trigger names no audit, but the scope touches them):
- `2026-11-25-portal-error-counting` impl-review **F7**: `readiness.ts` `optionalStoreLines` prints `ok
  version=<v>/<t>` even for a store newer than the image; trigger „next change touching a store track or
  `optionalStoreLines`” — **fires if the OB-347 lines reuse `optionalStoreLines`: in scope then** (and it is exactly
  the `DB_TOO_NEW`-after-rollback case OB-347 names).
- `2026-11-25-portal-error-counting` impl-review **F9** (`src/core/portal/log.ts` `describeOne` drops a line when a
  getter throws): in scope only if this change edits `log.ts`.
- `2026-11-29-two-weekly-editions` **#9** (`EditionStore.unsentBefore` re-lists a legacy-sent week) and **#10**
  (`previousBuiltAt` reaches too far): editions topics next to OB-376/OB-377; research decides whether #9 is the
  same lines as the OB-377 „uncertain older edition every run” case; otherwise out.

## Autonomous decisions

1. **Next step is `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research. Rejected: plan
   directly. Why: eleven findings across the newsletter door, the login core, the chat adapter, the editions engine,
   the wrapper and `ad-ops-root`, each with a seam to keep; the step prompt fixes NEXT. Would change: a scope cut to
   OB-345 + OB-346 only.
2. **OB-347 kept in scope although the report weighs it medium.** Chosen: keep. Why: the step prompt says the owner
   was told the readiness gap for the four new stores is in scope; OB-359's `guests_db=` word lives on the same lines.
   Would change: the owner dropping it.
3. **`newsletter_signup=rejected` stays out of `fault`** (OB-383 direction says „`rejected` w `fault` albo próg
   dzienny”). Chosen: keep the S-07 plan-review F4 rule (a visitor-chosen bad address is a state) and make a
   relay-wide refusal visible another way, picked in the plan. Rejected: adding `rejected` to `fault` (one typo by a
   visitor would count toward the owner's alarm; three would raise it). Would change: research showing the relay
   answers a sender/relay refusal with the same code class as a recipient refusal and no other signal exists — then a
   separate threshold count. `[human-review]`
4. **OB-376 covers the current image only.** Chosen: detect an orphaned edition week on the current image; no alarm
   path for the previous image after a rollback. Why: owner decision row 4.12 (rollback cost accepted). Would change:
   the owner revisiting row 4.12.
5. **Medium/low findings on the same lines join** (OB-388 busy word, OB-387/OB-361/OB-290 ERE words, OB-355,
   OB-357, OB-375); everything else waits for the periodic batch (memory rule „audit findings batched”). Would
   change: research showing one of them is a different edit after all — then it drops out.
6. **Migration: none.** Would change: a fix that cannot be expressed without a stored column (then forward-only on
   the store's own track).
