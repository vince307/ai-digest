---
date: 2026-12-01T21:25:50+0100
researcher: Claude (autonomous run 2026-12-01-audit-s09-fixes, research step)
git_commit: dd20cdda4097ac9b3ecd5a7db409433704cd5e5a
branch: feat/audit-s09-fixes
repository: ai-digest
topic: "audit-s09-fixes — prove the directions of change.md (OB-407, OB-408, OB-389, OB-391, OB-396, OB-404, OB-411, follow-up 4) and map every seam"
tags: [research, observability, wrapper, public-doors, editions, notify-failure]
status: complete
last_updated: 2026-12-01
last_updated_by: Claude (research step)
---

# Research: audit-s09-fixes

**Date**: 2026-12-01T21:25:50+0100
**Researcher**: Claude (research step of run 2026-12-01-audit-s09-fixes)
**Git Commit**: dd20cdd (code tree = 2bbc66d, production)
**Branch**: feat/audit-s09-fixes
**Repository**: ai-digest

## Research Question

From `change.md` (scope, decisions 2–5) and `handoff.md` § 5: prove or refute, with code evidence,

1. OB-389: does `createWeekMirror.sent` keep the Tuesday `sent_at` on the Friday send, and what false positives has a
   rule „week row sent before the Friday slot of its own ISO week, no edition rows ⇒ orphaned”?
2. OB-408: do browsers always send `Origin` on the two landing forms' same-origin `fetch` POSTs (under Caddy's
   site-wide `Referrer-Policy: no-referrer`)? Can a present-but-different Origin be told apart from absent/`null`?
3. OB-396: can `newsletter_unsubscribe=busy` happen routinely?
4. Does the `run: mode=daily portal_errors=` line reach `notify-failure` (conditional clause in the `portal-errors` sentence)?
5. Every seam a new word, count or reason must touch (wrapper, fixtures, notify-failure, ad-ops-root, seam tests).
6. Phase shape (≤ 5 coarse phases) and which touch UI or routes.

Lesson applied (`lessons.md`, the only entry): retry-only passes need a known flaky with an open issue — binds the later
implement / impl-review / ship steps, not this one.

## Summary

- **OB-389 direction holds.** `src/core/db/digests.ts` `createWeekMirror.sent` writes `digests.sent_at` only when it is
  null or equals `ownPrevious`; `src/core/run-send.ts` `sendOne` passes the edition's own previous `ed.sentAt`, which is
  null for a fresh Friday edition, so the Tuesday time stays in the week row after Friday. A restore (snapshot has
  `ai-digest.db`, no `editions.db`, no `digest/<label>.md`) therefore leaves a week row whose `sent_at` lies Mon–Thu of
  its own ISO week. On the current image every build writes edition rows, so the rule fires only when the rows are gone
  (restore, lost `editions.db`) or the previous image sent mid-week by hand. No migration needed.
- **OB-408 direction holds, with spec proof.** Fetch Standard „append a request `Origin` header”: step 3 appends the
  real origin when response tainting is `cors`; step 4 (non-GET/HEAD) applies the referrer-policy switch (which turns
  `no-referrer` into `null`) **only „if request's mode is not "cors"”**. `fetch()` defaults to mode `cors`, so the two
  landing forms (`src/app/landing/newsletter-form.tsx`, `tester-form.tsx`, plain `fetch(…, { method: "POST" })`) send
  the real page origin even under Caddy's `Referrer-Policy no-referrer`. A missing or `null` Origin on these routes is
  therefore never the landing page in a current browser; a present, different Origin is (the `www.`/scheme/domain case)
  — or a script forging it. Counting only `cause=mismatch` is sound. No production sample exists yet
  (`ssh ad-ops runs` 2026-12-01: `newsletter_db=absent`, no `tester_request=` line).
- **OB-396 joins.** The newsletter writer uses `busy_timeout = 5000` (`src/core/db/open.ts` `openDatabase`); the only
  scheduled writer is `pruneNewsletter` → `prune` (two DELETEs in one IMMEDIATE transaction over tables capped at
  100 subscriber rows and ≤ 20 mails/24 h). No inspected path holds the writer near 5 s, so
  `newsletter_unsubscribe=busy` is not routine and is a visitor's removal not honoured (PRD v4 FR-025).
- **Q4: yes.** `ai-digest-alert@.service` → `ai-digest-run alert` → `mode_alert` pipes the failed invocation's
  journal (`journalctl _SYSTEMD_INVOCATION_ID=…`, tail 5000) into `notify-failure`; `portal_errors_line` prints in that
  same daily invocation, and `runNotifyFailure` keeps every line in `allLines`. A conditional clause read from the last
  `^run: mode=daily portal_errors=` line is possible.
- **OB-404 confirmed**: `send` prints the orphan suffix only for a week-keyed target, whose tag has no ` edition=`
  (`run-send.ts` `tagOf`, `current = … { week }`); the fixture's `send: week=2026-W47 edition=2026-W47-5 … orphaned=1`
  cannot occur. **OB-391 confirmed**: the check maps the orphan exit to `check-sent[-previous]-exit1` and
  `check_previous` prints „previous week not sent”.

## Detailed Findings

### 1. OB-389 — a lost Tuesday edition that survives a restore

- `src/core/db/digests.ts` `createWeekMirror`: `start` and `sent` return early when the row's marker is non-null and
  differs from `ownPrevious`. Interface doc `WeekMirror.sent`: „Sets `sent_at` … when it is null or equals `ownPrevious`.”
- `src/core/run-send.ts` `sendOne`, edition branch of the transaction: `mirror.start(week, now, ed.sendStartedAt)` and
  `markSent: … mirror.sent(week, at, ed.sentAt)`. Friday edition fresh ⇒ `ed.sentAt` null; Tuesday time in the row ⇒ no
  write. Proven by reading; the existing mirror tests are the pattern for a proof test.
- Exception (false negative, not positive): an explicit resend of the Tuesday edition (`send <w>-2`) passes its own
  previous `sentAt`, equal to the row, so the row moves to the resend time — possibly in a later week. After such a
  resend plus a restore the rule stays silent. Accept and document.
- After a restore: `run-build-digest.ts` (closed-state block) with no edition rows uses `legacyState(weekRow)` =
  `sent` ⇒ `already sent; nothing added` — the Friday edition is never built. `orphanedEditions` in
  `src/core/digest/edition.ts` returns 1 only when `digest/<week>-2.md` exists, which a snapshot never carries
  (`src/core/run-backup.ts` `WEEK_FILE`). Hence the silent loss.
- Callers of `orphanedEditions` (exact set, grep of `src/`): `run-check-sent.ts` `runCheckSent` (slot-5, no-rows,
  `sent` case), `run-build-digest.ts` (closed state), `run-send.ts` `refuse` (week-keyed target). Each already has the
  week row (`weekRow` / `store.digest(week)` / `v.sentAt`), so the rule needs one more input: the row's `sentAt`.
- Proposed rule (pure, in `edition.ts`): no edition rows for the week AND (`<week>-2.md` exists OR the row's `sentAt`
  has a Warsaw date in the same ISO week (`src/core/digest/week.ts` `isoWeek(new Date(sentAt)).label === week`) with
  ISO weekday 1–4). Weekday window: change.md says Tue–Thu; research recommends **Mon–Thu** („before the Friday slot”):
  a manual `send --tuesday` on Monday is possible (`weekday_gate` only gates the timer modes) and no inspected path
  sends a Friday edition before Friday without edition rows. Plan decides; both are one constant.
- False positives (rule fires, nothing lost), exact cases found:
  1. The previous image (no editions) sends a week by hand Mon–Thu of that week — the timer modes cannot
     (`deploy/systemd/ai-digest-run.sh` `weekday_gate`: Friday mode only weekdays 5–7). Rare, owner-made; the alarm
     sentence says „check”.
  2. On the current image a Friday-edition send Mon–Thu (manual `send`) — but the preceding build wrote edition rows,
     so `orphanedEditions` returns 0 (first guard). Not a false positive unless rows are also lost.
  - Not false positives: an older unsent week sent by the next week's auto `send` (its `sent_at` falls in the next ISO
    week); legacy weeks (only the current/previous week is ever evaluated: check-sent `isoWeek`/`previousIsoWeek`,
    build and send of the current week). Production W48 was sent Friday 2026-11-27 (`ssh ad-ops runs`).
- Snapshot set unchanged (owner constraint, H-220 open): no change to `WEEK_FILE`, `SNAP_FILE_RE`, `SUMS_LINE_RE`,
  `deploy/home/ai-digest-pull.sh`.
- Runbook: `deploy/README.md` § 7 „Wydania” paragraph ends „wydania odtwarza się z plików `digest/<etykieta>.md`”, while
  § 17 says those files are out of the snapshot by design — contradictory; rewrite the § 7 tail (restore ⇒ the week reads
  as sent, `by=week orphaned=1` from the `sent_at` rule, the Friday edition is not built; manual recovery steps).
- Restore from a snapshot taken before the Tuesday send (03:30 Tue) is a different failure (claims lost ⇒ items repeat),
  out of scope.
- PRD: v4 FR-020 („alarm „nie wyszło” działa dla każdego wydania”) and § Business Logic („niewysłane wydanie podnosi
  alarm jak dziś”); FR-016 (data survives). The PRD is silent on restores; the recommendation follows FR-020.

### 2. OB-408 — Origin on the two public forms

- `src/core/portal/public-form.ts` `originAllowed`: `null` header and literal `"null"` both return `!required`; any other
  value must equal `new URL(publicUrl).origin`. Callers with `required: true`: `src/core/newsletter/door.ts`
  `handleSubscribe` (`signupLog("refused", "reason=origin")`) and `src/core/tester/door.ts` `handleTesterRequest`
  (`testerLog("refused", "reason=origin")`); `required: false`: `handleDoor` (confirm/unsubscribe).
- Fetch Standard § 3.2 „append a request `Origin` header” (fetched 2026-12-01): step 3 appends for response tainting
  `cors`; step 4 (method not GET/HEAD) — „If request's mode is not "cors", then switch on request's referrer policy”
  (`no-referrer` ⇒ `null`), then append. Same-origin `fetch()` has mode `cors` (tainting `basic`), so it skips the
  switch: the header is the page's real origin. Caddy's site-wide `Referrer-Policy no-referrer`
  (`deploy/caddy/sites/ai-digest-portal.caddy`) does not null it. This also confirms the newsletter plan-review F1
  premise („the sign-up is unaffected”), whose stated reason (mode `cors`) is the right one.
- Native form POSTs (confirm/unsubscribe pages, mode `navigate`) do get `Origin: null` under the proxy's
  `Referrer-Policy: no-referrer` (`src/proxy.ts` `proxy`) — consistent with `required: false`. In the config-mismatch case
  those pages POST `null` and pass, so they are not part of OB-408; a present foreign Origin there is a cross-site post.
- Cross-site browsers cannot produce a counted mismatch: the door order is type → size → body → config → Origin
  (`handleTesterRequest`, `handleSubscribe`); a cross-site JSON POST needs a CORS preflight the routes do not answer,
  and a simple-type POST is refused at `bad_type` first. So a counted `mismatch` is either the config case (real
  visitors on another host/scheme) or a script forging `Origin` with JSON.
- Direction: a pure `originCause(header, publicUrl) → "ok" | "absent" | "null" | "mismatch"` beside `originAllowed` in
  `public-form.ts`; the two required doors log `refused reason=origin cause=<absent|null|mismatch>` (fixed words, never
  the header). Count `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)`. The previous
  image prints no `cause=` and is not counted (silent, acceptable).
- Counting home: a new 14th field `origin_mismatch=<n>` at the end of the daily line (recommended; distinct meaning from
  `door_failed`, lets the mail clause name the cause) vs folding into `door_failed` (no new field). Threshold: 1
  recommended (each hit is a refused visitor or a forging script; volume is low) — `[human-review]` in the plan.
  Advisory reason stays `portal-errors`.
- Readiness self-check stays rejected (container cannot see the public origin; change.md decision 3).

### 3. OB-407 and OB-396 — `door_failed=`

- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` = `^portal: newsletter_unsubscribe=failed( |$)`;
  wrapper `portal_errors_line` has the same literal, `PORTAL_DOOR_FAILED_MAX`.
- `src/core/tester/door.ts` `handleTesterRequest`: `uncertain` ⇒ `testerLog("uncertain", …)` + `accepted()` (202);
  certain failure ⇒ `failed` + 502. Both already in `fault` (threshold 3). Visitor copy unchanged (owner H-254).
- `newsletter_unsubscribe=busy` is emitted by `handleDoor` → `doorLog(kind, result, reason)` with `result === "busy"`
  (`STATE.unsubscribe.busy = "error"` page). Busy needs another writer to hold the lock > 5 s
  (`openDatabase` `busy_timeout = 5000`): the scheduled writer `pruneNewsletter` / `prune` (`src/core/db/newsletter.ts`
  `pruneRows`, two DELETEs) and the CLI `newsletter remove` are tiny; `backup` uses `VACUUM INTO` read-only (WAL
  readers do not block the writer). Verdict: not routine ⇒ include.
- Widened ERE: `^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain))( |$)`. The 13-field
  line keeps its shape (no reader needs a separate tester field: the line is parsed only by the wrapper's own
  threshold and the wrapper test; `deploy/ops/ad-ops-root` `cmd_runs` prints `run:` lines whole up to 330 chars).
- Note: `newsletter_confirm=busy` stays out (confirm can be retried by the visitor; not a removal).

### 4. `notify-failure` sentences (OB-411 / OB-402, follow-up 4)

- `src/core/run-notify-failure.ts` `runNotifyFailure`: for `ai-digest-daily.service` with status 2 and every token in
  `ADVISORY_REASONS`, the intro is `ADVISORY_INTRO` + `ADVISORY_SENTENCE[t]` per token. `allLines` is the whole redacted
  stdin. The journal comes from `deploy/systemd/ai-digest-run.sh` `mode_alert` (`journalctl _SYSTEMD_INVOCATION_ID=$id`,
  tail 5000), the daily invocation that printed `run: mode=daily portal_errors=…`.
- Conditional clause: parse the last `^run: mode=daily portal_errors=` line for `door_failed=([1-9][0-9]*)` (and
  `origin_mismatch=` if added); when present, append a clause naming the doors (unsubscribe or tester request lost) /
  the origin mismatch (`PORTAL_PUBLIC_URL` vs the address visitors use). Base sentence stays for other counts. Copy is a
  DESIGN-GAP (owner-facing mail, no kit view) ⇒ `// DESIGN-GAP` comment + `[human]` row.
- `ADVISORY_SENTENCE["verdict-skew"]` ends „osobna reguła gwarantująca jeden wybór jest planowana”;
  `run-notify-failure.test.ts` asserts that clause (the `verdict-skew and summarise-exhausted are advisory` case). New
  ending points at „⭐ Wybór automatyczny” (shipped `digest-always-one-pick`, PRD v4 FR-009 / H-246, owner H-228). DESIGN-GAP
  + `[human]` row.

### 5. OB-391 / OB-404 — the check and the fixtures

- Wrapper `step` calls `friday_alerts` only for modes friday/tuesday; `mode_check` runs `check-sent` (Fri–Sun),
  `check-sent --tuesday` (Tue–Thu with the Tuesday timer enabled) or `check_previous` (`check-sent --previous`), each
  mapping any non-zero exit to `check-sent[-previous|-tuesday]-exit<rc>`; `check_previous` prints „missed … previous week
  not sent” on exit 1.
- `run-check-sent.ts` prints the orphan suffix only on the slot-5, no-rows path:
  `check: week=<w> sent at <ts> by=week orphaned=<n>` (no ` edition=`). `--tuesday` with no rows goes through
  `missingEditionState` and prints `sent` without a suffix (correct: the Tuesday edition did go out).
- Direction: a `check_alerts` hook in `step` for `MODE == check` (the capture file `OUT_FILE` lives only inside `step`)
  that greps `^check: week=[0-9]{4}-W[0-9]{2} sent at [^ ]+ by=week orphaned=[1-9]` and sets a flag; the callers record
  `check_fail edition-orphaned` instead of the `-exit1` word, and `check_previous` prints a non-„not sent” line. New ERE
  in `deploy/engine-line-fixtures.ts` (e.g. `CHECK_ORPHANED_ERE`) with real fixture lines; the wrapper test asserts the
  script contains it (pattern: `FRIDAY_OUTCOME_EREs` containment test).
- The sentence-key test (`ai-digest-run.test.ts`: „every literal check_fail word of friday_alerts and mode_friday has a
  FRIDAY_SENTENCE entry”) reads only those two function bodies; a separate `check_alerts` function keeps it unchanged.
  The check mail lists tokens only (`CHECK_REASONS_LINE_RE`), so no new sentence is required.
- OB-404: replace `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` with the real send line
  `send: week=2026-W47 already sent at …; nothing sent by=week orphaned=1` and add the build line (which does carry
  `edition=`: `run-build-digest.ts` tag `week=… edition=…`).

### 6. Seam map — every place a word/count/reason must be added

| Item | Places |
|---|---|
| `doorFailed` widened | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed`; wrapper `portal_errors_line` literal (containment test in `ai-digest-run.test.ts` reads `Object.values(PORTAL_ERROR_EREs)`); `src/core/portal/journal-seam.test.ts` („`doorFailed` matches only a failed unsubscribe” → new positives/negatives); `ai-digest-run.test.ts` „door_failed counts … never a confirm, busy or unknown line” (busy flips for unsubscribe only) |
| Origin cause word | `public-form.ts` (`originCause`), both doors' `refused` lines, door tests (`door.test.ts` files); `journal-emitters-scan.test.ts` needs nothing (`refused` is no failure word; the CALL regex already reads `doorLog`/`portalLog` templates); `ad-ops-root` `cmd_runs` already passes `newsletter_signup=` and `tester_request=` |
| `origin_mismatch=` field (if chosen) | new `PORTAL_ERROR_EREs.originMismatch`; wrapper `portal_errors_line` (count, echo order: append after `door_failed=`, new `PORTAL_ORIGIN_MISMATCH_MAX`, threshold condition); `ai-digest-run.test.ts` 13-field regex and every exact `tail(...)` fixture; journal-seam rows; `run-notify-failure.ts` clause; AGENTS.md („thirteen fields”), `deploy/README.md` § 16 |
| Daily advisory sentence | `run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`, `["verdict-skew"]` + `run-notify-failure.test.ts`; `ADVISORY_REASONS` unchanged (no new reason) |
| Orphan rule | `edition.ts` `orphanedEditions` (+ `edition.test.ts`), its three callers, tests of build/send/check-sent with a restored root (temp dirs only) |
| Check reason | wrapper `step` + new `check_alerts`, `mode_check`, `check_previous`; fixtures `CHECK_ORPHANED_ERE`; `ai-digest-run.test.ts`; `deploy/README.md` § 15 check words |
| Runbook / AGENTS | `deploy/README.md` §§ 7 (orphan/restore), 15 (check `edition-orphaned`), 16 (`door_failed=`, origin), 17 untouched (snapshot set); AGENTS.md observability and newsletter/tester bullets |
| Reinstall | `deploy/` changes reach the server only via `scripts/prod-reinstall-local.sh <sha>` after the deploy |

Not touched: `deploy/ops/ad-ops-root` (words already pass), `scripts/prod-verify.sh`, readiness, `deploy/home/ai-digest-pull.sh`,
visitor copy (`src/lib/tester-request.ts`, `src/lib/newsletter-signup.ts`).

### 7. Follow-ups that fire

- `2026-11-30-tester-request-form` follow-up 2 (door helpers `NO_STORE`, `JSON_TYPE`, `answer`, 202 builder duplicated
  in `newsletter/door.ts` and `tester/door.ts`; trigger: the next change that edits either door) — **fires** (both
  doors change their origin line). Move them to `public-form.ts`, responses byte-identical. Note the two `answer` differ:
  the newsletter one takes `extra` headers; keep the superset.
- `2026-11-29-audit-m3-fixes` re-armed `readBoundedBody` entry / tester-request-form follow-up 1 — trigger is an edit of
  the four owner routes; this change does not edit them ⇒ does **not** fire.

## Code References

- `src/core/db/digests.ts` `createWeekMirror`, `WeekMirror` — week-row mirror, null-or-own-previous rule
- `src/core/run-send.ts` `sendOne` (`mirror.sent(week, at, ed.sentAt)`, `refuse`), `tagOf`, `current` target
- `src/core/digest/edition.ts` `orphanedEditions`, `legacyState`, `missingEditionState`, `sentByTheWeek`
- `src/core/run-build-digest.ts` closed-state block; `src/core/run-check-sent.ts` `runCheckSent`
- `src/core/digest/week.ts` `isoWeek`, `previousIsoWeek`, `DIGEST_TZ`
- `src/core/run-backup.ts` `WEEK_FILE`
- `src/core/portal/public-form.ts` `originAllowed`; `src/core/newsletter/door.ts` `handleSubscribe`, `handleDoor`,
  `doorLog`, `signupLog`, `onStoreFault`, `STATE`; `src/core/tester/door.ts` `handleTesterRequest`, `testerLog`
- `src/app/landing/newsletter-form.tsx`, `src/app/landing/tester-form.tsx` — `fetch` POST, `credentials: "same-origin"`
- `deploy/caddy/sites/ai-digest-portal.caddy` — site-wide `Referrer-Policy no-referrer`; `src/proxy.ts` `proxy`
- `src/core/db/open.ts` `openDatabase` (`busy_timeout = 5000`); `src/core/db/newsletter.ts` `prune`, `pruneRows`;
  `src/core/newsletter/operations.ts` `pruneNewsletter`
- `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`, `ADVISORY_REASONS`, `FRIDAY_SENTENCE`, `CHECK_REASONS_LINE_RE`,
  `runNotifyFailure`
- `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, `step`, `friday_alerts`, `mode_friday`, `weekday_gate`,
  `mode_check`, `check_previous`, `mode_alert`; `deploy/systemd/ai-digest-alert@.service`
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`, `FRIDAY_OUTCOME_EREs`, `FRIDAY_OUTCOME_LINES`
- `deploy/ops/ad-ops-root` `cmd_runs` portal word list
- Tests: `src/core/portal/journal-seam.test.ts`, `src/core/portal/journal-emitters-scan.test.ts`,
  `deploy/systemd/ai-digest-run.test.ts`, `src/core/run-notify-failure.test.ts`

## Architecture Insights

- Wrapper words live twice (fixture ERE in TS + literal in the shell) and a containment test ties them; any new count
  follows that pattern. Sentences live only in `src/core/run-notify-failure.ts` (the image ships no `deploy/`).
- Edition state is derived, never stored twice: the week row mirrors the first edition's send, which is exactly what
  makes a restore-surviving rule possible without a migration.
- Every new journal detail is fixed words (`reason=`, `cause=`), never a header value or address.

## Historical Context (from prior changes)

- `context/archive/2026-11-29-newsletter-signup/reviews/plan-review.md` F1 — door accepts `null` Origin (native form POST
  under no-referrer); sign-up refuses `null` because `fetch` is `cors` mode. Supported by the spec text above.
- `context/archive/2026-11-29-audit-m3-fixes` — introduced `door_failed=` (OB-345), `edition-orphaned` (Friday), the
  `-2.md` orphan rule; owner confirmed threshold 1 (H-257 group).
- `context/archive/2026-11-29-two-weekly-editions` follow-up 5 — `editions.db` and edition files out of the snapshot by
  design (still true; this change keeps it).
- `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` 4 — the skew sentence.

## Related Research

- `context/archive/2026-11-29-newsletter-signup/research.md` (Origin behind Caddy)
- `context/audits/observability/2026-11-30_tester-request-form.md`,
  `context/audits/observability/2026-11-30_verify-newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md`

## Proposed phase shape (for `/10x-plan`)

1. **Public doors: lost and mis-originated requests counted** — Driver `tdd`. `originCause` + door helpers moved to
   `public-form.ts` (follow-up 2), `cause=` on both required doors, `doorFailed` widened (tester failed/uncertain,
   unsubscribe busy), optional `origin_mismatch=` field + threshold, fixtures, seam and wrapper tests. Touches route
   modules' core (`/api/newsletter/subscribe`, `/api/tester-request` — status codes byte-identical) ⇒ routes **yes**,
   UI no; `Full e2e in phase gate: yes` (landing form specs exercise these routes).
2. **Daily mail sentences** — Driver `tdd`. `portal-errors` conditional clauses (parse the daily line), `verdict-skew`
   pointer; DESIGN-GAP comments + `[human]` rows. UI/route no.
3. **Lost Tuesday survives a restore + the check names it** — Driver `tdd`. `orphanedEditions` `sent_at` rule and its
   three callers, OB-404 fixture lines, `check_alerts`/`edition-orphaned` in `mode_check` and `check_previous`,
   `CHECK_ORPHANED_ERE`. UI/route no.
4. **Docs and seams sweep** — Driver `impl`. AGENTS.md, `deploy/README.md` §§ 7, 15, 16 (fields, orphan/restore text),
   reinstall note. UI/route no.

## Open Questions

- Threshold and home of the origin count (`origin_mismatch=` threshold 1 vs folding into `door_failed`) — recommend a
  separate field, threshold 1; `[human-review]` in the plan.
- Weekday window of the `sent_at` rule (Mon–Thu recommended vs change.md's Tue–Thu) — plan decision, one constant.
- Mail copy for the two sentences and the clauses — DESIGN-GAP, owner `[human]` rows.
- No production sample of a real browser POST yet (no sign-up or tester request in the journal); the spec text is the
  evidence. A first real sign-up (H-222) would confirm `accepted` behind Caddy.
