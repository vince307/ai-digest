---
date: 2026-12-04T18:13:00+01:00
researcher: Claude (autonomous run 2026-12-04-audit-batch, research step)
git_commit: 33a68bf1256eb81e4e0f07a5204d70d6eb510c44
branch: feat/audit-batch-2026-12
repository: ai-digest
topic: "audit-batch-2026-12: facts for OB-426…OB-432, OB-416/417/418, OB-392/403, OB-424 and the fired follow-ups"
tags: [research, wrapper, check-mode, newsletter, deliver, door, run-send, editions, run-notify-failure, runbook]
status: complete
last_updated: 2026-12-04
last_updated_by: Claude (research step)
---

# Research: audit-batch-2026-12

**Date**: 2026-12-04T18:13+01:00 · **Git Commit**: `33a68bf` (code tree = audited `3562af8`) · **Branch**: `feat/audit-batch-2026-12`

## Research Question

The question comes from `change.md` (finding table, in/deferred split, fired follow-ups, DESIGN-GAP list) and the four points the
`/10x-new` handoff asked research to settle:

1. OB-426: how the 09:15 check reads the stores, with which env file, within which time budget, and how it handles the 36 h window and a list run still in progress.
2. OB-416: option (a), reading the served domain, against option (b), a streak stamp.
3. OB-429: what the page form posts.
4. OB-424: whether the `deliveries` rows can answer "rejected K editions in a row".

It also covers how each other in-scope finding should be built, and a coarse phase grouping. Anchors are given as file + symbol. All code was read on this branch, whose code tree is byte-equal to `3562af8`.

## Summary

- **OB-426 (check question) is feasible with no migration and no `portal.env`.**
  - The check runs engine commands through `step <name> <secrets> …` in `deploy/systemd/ai-digest-run.sh` `step`. With `secrets=no` it passes no `--env-file`, and the store reads need none.
  - Missing today:
    - a read-only CLI question; `src/core/run-newsletter.ts` `USAGE` has only `counts | remove | prune | send`;
    - a read-only opener for `newsletter-sends.db`; the only opener is `openNewsletterSendsWriter`, which creates and migrates the file.
  - Both follow the existing `withNewsletterRead` pattern in `src/core/db/newsletter.ts` over `readOnlyHandle` and `withReadPass` (`src/core/db/read-only.ts`).
  - The time budget is the real constraint. The `mode_check` comment uses 595 of the 660 s of `TimeoutStartSec=11min`, and `deploy/systemd/units.test.ts` pins `11min`. A new step needs a short timeout plus a unit bump.
  - There is no race at 09:15. The list starts at about 06:0x or 07:3x, its loop deadline is `LIST_DEADLINE_MS` (15 min), and it shares the `lock`.
- **OB-416: option (a) as written rests on a false premise.**
  - Production uses runbook § 16 Variant A (shared Caddy). There, the drop-in carrying `AI_DIGEST_PORTAL_DOMAIN` „nie istnieje”. The domain is the literal first line of `/etc/caddy/sites/ai-digest-portal.caddy` (root, 644).
  - The wrapper runs as root (no `User=` in any unit) and so can read that file. It deliberately never parses `portal.env` (wrapper header: „Nothing in $APP_DIR is sourced”).
  - A deterministic variant, (a'), avoids parsing `portal.env`. The portal's own `PORTAL_PUBLIC_URL` host comes through `docker exec ai-digest-portal node -e` (the `portal_ready`/`portal_landing` pattern). It is compared with the host on the site file's first line. Recommended, with (b) as the fallback.
- **OB-429: the page form never puts `token` in the query.**
  - `src/app/newsletter/newsletter-page.tsx` `NewsletterPage` posts `<form method="post" action="/api/newsletter/<kind>">` with a hidden `token` field and no enctype.
  - A query token on a POST is therefore always a mail provider or a script. `via=` can be decided from the query alone, before any refusal.
- **OB-424 is answerable from existing rows.**
  - `deliveries` has primary key `(edition, subscriber_key)` and `state ∈ started|sent|rejected`. `RETAIN_MS` is 35 days, which keeps about 10 editions at two a week.
  - `subscriberKey` is the sha256 of the row's unsubscribe token. That token is stable while subscribed. An unsubscribe deletes the row (`DELETE FROM subscribers WHERE unsubscribe_token = ?`), so a re-signup starts a fresh history.
  - Stays in, as a signal only.
- **OB-418 is narrower than the audit's wording.**
  - `originCause`/`originAllowed` in `src/core/portal/public-form.ts`, with `required: false` on confirm/unsubscribe, already let `Origin: null`/absent through uncounted.
  - On those two doors only a present, foreign `Origin` counts, which is a script.
  - Narrowing the ERE to signup and tester removes script noise only. The two positive seam rows move to the negative list.
- **OB-392: `send --confirm <label>` is a small transaction over existing primitives**: `editions.markSent`, then `createWeekMirror(db).sent`.
  - Recommended `sent_at` = the row's `send_started_at`, so the 36 h list window counts from the real send.
  - The share flow's `confirmUncertain` is *not* a precedent: it allows a resend, it does not confirm without mail.
- **OB-431 and the runbook follow-up**: the § 15 sentence about the newsletter unit's start is false today (mode_friday raises `newsletter-start`, exit 1). Four runbook spots still present `Deploy` as live.
- **Scope**: no finding moves in or out. OB-424 is confirmed in (conditional resolved). No migration.

## Detailed Findings

### 1. OB-426 — the list after a manual send (check question + sentences)

**Where the list starts today.**
- `ai-digest-run.sh` `mode_friday`, which also serves Tuesday, holds the only `systemctl start --no-block ai-digest-newsletter.service`, inside `if ((send_ran == 1))`.
  - It prints `run: mode=<m> newsletter=started|start_failed`.
  - `start_failed` gives `check_fail newsletter-start`.
- `mode_newsletter`:
  - It skips with `skipped reason=no_portal_env`, exit 0, when `portal.env` is absent.
  - Otherwise it runs `lock 600`, then `step newsletter-send portal no 1200 newsletter send`.
- A manual `send` outside `mode_friday` starts nothing, and nothing asks later (audit OB-426, confirmed).

**What the list run picks and records** (`src/core/newsletter/deliver.ts` `deliverEdition`):
- The edition is `withEditionsRead(…latestSent())` (`src/core/db/editions.ts` `latestSent`: newest label with `sent_at` set). It is mailed only if `now - sentAt <= LIST_STALE_MS` (36 h).
- The subscribers are `withNewsletterRead(env, confirmedSubscribers)`.
- The sends store is opened only after `transport.verify()`. A `started` row is inserted per subscriber by `begin` just before its mail. Afterwards it becomes `sent`/`rejected`, or `forget` deletes it on a certain failure.
- So a run that stopped at verify or at the store open leaves **zero rows** for the edition. That is exactly the state the new question must flag.
- Edge: every subscriber `gone` mid-run also leaves zero rows; this is rare, and the confirmed count changes with it.

**How the check runs things** (`mode_check`):
- `step <name> no no <tmo> <args>` gives no `--env-file`, mounts only `$APP_DIR/root:/srv/ai-digest`, and is bounded by `timeout --kill-after=30`.
- The `check-sent` variants:
  - Fri–Sun: `check-sent`.
  - Tue–Thu with the Tuesday timer enabled: `check-sent --tuesday`.
  - Otherwise: `check_previous`.
- `check_alerts` greps only the orphan line (`CHECK_ORPHANED_ERE`).
- Reasons accumulate in `RUN_REASONS` through `check_fail`. The run ends `run: mode=check alert=yes|no reasons=…`.
- The check never passes `portal.env`. The portal-side checks run *inside* the portal container through `docker exec` (`portal_ready` with timeout 50, `portal_landing` with timeout 15).

**Budget.**
- The comment above `mode_check` itemises 595 s of `TimeoutStartSec=11min` (660 s): lock 300 + a 120 s step + 30 s kill-after + portal 60 + readiness 50 + record 20 + landing 15.
- `deploy/systemd/units.test.ts` pins `["11min"]` for `ai-digest-check.service`.
- Recommendation:
  - a new step with a 30 s timeout (+30 s kill-after = 60 s);
  - `TimeoutStartSec=13min`, which also covers OB-416's ~15 s exec;
  - the comment sum and the units test updated in the same phase.

**Timing.**
- The check runs at 09:15. The list starts at about 06:0x or 07:3x and is bounded by `LIST_DEADLINE_MS` (15 min) and the 1200 s step. The check queues behind the shared `$APP_DIR/.run.lock` (`lock 300`), so a list still running at 09:15 is not a realistic case.
- The 36 h window, assuming `sentAt` at about 06:00:
  - From a Friday send, the Friday (~3 h) and Saturday (~27 h) checks ask; Sunday (~51 h) does not.
  - From a Tuesday send, the Tuesday and Wednesday checks ask.
- So a missed list alarms at most twice. After that, `deliverEdition` would refuse the edition as `stale` anyway, and the alarm becomes moot.

**Recommended engine question.**
- Command: `pnpm run newsletter check`, i.e. `runNewsletter` subcommand `check` in `src/core/run-newsletter.ts`. It is read-only, needs no transport or `PORTAL_PUBLIC_URL`, and uses three read-only passes:
  - `withEditionsRead(latestSent)`;
  - `withNewsletterRead` for the confirmed count (`counts` in `src/core/db/newsletter.ts`);
  - a new `withNewsletterSendsRead(root, fn)` in `src/core/db/newsletter-sends.ts`. It mirrors `withNewsletterRead`: absent → `none`, `readOnlyHandle(path, newsletterSendsMigrationsDir)`, `withReadPass`. It counts `deliveries` rows of the edition.
- One fixed line: `newsletter: check edition=<label|none> confirmed=<n> rows=<n> result=<ok|missing|skipped> [reason=<no_edition|stale|no_store|no_subscribers>]`.
  - `missing` means `confirmed > 0` and `rows = 0` inside the 36 h window.
  - Exit 0 for ok/skipped, 1 for missing, 2 for a store fault or usage.
- Wrapper:
  - `step newsletter-check no no 30 newsletter check` in `mode_check`.
  - Exit 1 together with the `result=missing` line gives `check_fail newsletter-missing`.
  - Usage exit 2 (an image that predates `check`, e.g. after a rollback): `newsletter_check=predates`, no alarm. This mirrors `NEWSLETTER_USAGE_PREDATES` in `deploy/engine-line-fixtures.ts`.
  - A store fault: `newsletter_check=<fault>`, no alarm (the other store words already alarm on the portal side).
  - The ERE goes in `deploy/engine-line-fixtures.ts` with the `toContain` equality test in `deploy/systemd/ai-digest-run.test.ts`, the `CHECK_ORPHANED_ERE` pattern.
- An absent `portal.env` needs no special case. Subscribers exist only through the portal, so `newsletter.db` absent gives `skipped reason=no_store`.

**Sentences** (`src/core/run-notify-failure.ts`):
- `FRIDAY_SENTENCE["send-error"]` and `["send-not-built"]` today name no list. They gain the hint „po ręcznym `send` uruchom `systemctl start ai-digest-newsletter.service`” (DESIGN-GAP).
- The check branch has **no per-reason sentence map**. It appends `Powody: …` from `CHECK_REASONS_LINE_RE` and special-cases only `edition-orphaned`, by appending `FRIDAY_SENTENCE["edition-orphaned"]`.
- Recommendation: a `CHECK_SENTENCE` map with keys `newsletter-missing`, `edition-orphaned` (OB-417) and `portal-url` (OB-416). Each sentence is a DESIGN-GAP proposal.
- `deploy/systemd/ai-digest-run.test.ts` has a key-equality test, „every literal check_fail word of friday_alerts and mode_friday has a FRIDAY_SENTENCE entry, and no other entry exists”. It scans only `friday_alerts` and `mode_friday`, so a new check map needs its own test: the check words that have a sentence ⊆ the literal `check_fail` words of `mode_check`.

### 2. OB-427 / OB-428 / OB-424 — words of the list run

**OB-427.**
- `deliverEdition`'s `summary()` prints `newsletter: send held edition= sent= rejected= started=` (only when `held() > 0`), then the counts line.
- `code()` is `stopped==="store" ? 2 : (stopped || uncertain>0) ? 1 : 0`. A held `started` row is skipped by `continue` and never re-counted.
- The wrapper's `step` greps `tail -n 1` of `OUT_FILE` for `NEWSLETTER_SEND_ERE`, which is anchored `^newsletter: send edition=` … `$`, and for `NEWSLETTER_OUTCOME_ERE`. `held=` is matched but not copied.
- A new copy line in `mode_newsletter` is safe:
  - The test that filters `run: mode=newsletter edition=` lines would not collide with a line of another shape.
  - `src/core/run-notify-failure.ts` parses no `run: mode=newsletter` line; it only holds the intro for `ai-digest-newsletter.service`.
- Cost: `deploy/ops/ad-ops-root` `cmd_runs` keeps `newsletter:12` lines. One extra line per run reduces the depth from about 3 runs to about 2. Raising it to `newsletter:18` is one token, and it ships with the same reinstall.

**OB-428.**
- `storeFault` in `deliver.ts` prints `newsletter: send store=<busy|unavailable>[ | code]` to stderr for all three stores, with no store name.
- The editions path calls `storeFault(ed.state)` without a code because `withEditionsRead` drops `handle.code`/`pass.code`, unlike `withNewsletterRead`.
- Before the loop, no counts line is printed. `WORST=2` suppresses `result=none`, so the `run:` journal has no word for it.
- Recommendation: `newsletter: send store=<w> db=<editions|newsletter|sends>[ | code]`, and pass the code through `withEditionsRead`. The wrapper copies `run: mode=newsletter store=<w> db=<d>` when that line is present, through a new ERE in the fixtures.

**OB-424.**
- Schema: `deliveries(edition, subscriber_key, state, started_at, ended_at, smtp)`, primary key `(edition, subscriber_key)` (`src/core/db/newsletter-sends-migrations/`).
- `prune` deletes rows older than `RETAIN_MS` (35 days) at each send's start, which leaves about 10 editions. No reader groups by `subscriber_key` today.
- A per-run count works with no migration: confirmed subscribers whose last K rows, by `edition` label order, are all `rejected` (K = 3, about 1.5 weeks).
- Recommendation: K = 3, printed only when > 0 on a separate engine line (e.g. `newsletter: send dead=<n> editions=3`), never on the anchored counts line, and copied into the same extra `run: mode=newsletter …` line as OB-427.
- The exit code is unchanged by default `[human-review]`. Removing the subscriber automatically stays out (follow-up #1 of `2026-12-03-newsletter-delivery-audit-fixes` asks the owner).

**Deploy order.**
- The counts line and `NEWSLETTER_SEND_ERE` stay byte-equal, as in change.md decision 4.
- `prod-reinstall-local.sh` refuses unless production already runs the sha. So a new wrapper always meets a new image, except after a rollback; there, the new copy lines simply find nothing.

### 3. OB-432 — owner sections in the list mail

- `src/core/mail/list-mail.ts` `stripOwnerSections` matches exact `## <title>` lines and cuts until the next `## ` line.
- `src/core/digest/render.ts` `renderDigest`'s inner `section()` writes `` `## ${title}` `` for `NO_TRANSCRIPT_TITLE` and `SOURCES_FAILING_TITLE`.
- `list-mail.test.ts` builds its Markdown by hand.
- The fix is a test that renders a digest through `renderDigest`, with one no-transcript entry and one `FailingSource`, then asserts `composeListMail` drops both sections and keeps the rest.
- `render.test.ts` helpers (`sum`, `entry`) are local, not exported, and no fixture has `sources: []` non-empty. The test builds its own `RenderModel`.

### 4. OB-429 / OB-430 / OB-418 — doors and daily counters

**OB-429.** The order of checks in `src/core/newsletter/door.ts` `handleDoor` (unsubscribe):
1. content type (`bad_type`);
2. `readBoundedBody` (`too_large`);
3. `readSessionConfig` (`config`);
4. `originAllowed(…, {required:false})` (`origin`);
5. then `queryToken`/`oneClick`, the multipart-without-field refusal, the operation, the window (`window`), and the final `doorLog` with `via=`.
- Only that final line carries `via`.
- The page form (`NewsletterPage`) posts without a query string, and the `List-Unsubscribe` header (`list-mail.ts`) is `/api/newsletter/unsubscribe?token=…`.
- Rule: compute `via` from `searchParams.has("token")` right after `kind`, and pass it to every unsubscribe `doorLog`, refusals included.
- When there is a query token but `oneClickField` is false, add `reason=no_one_click_field`. `oneClick` (token AND field) still chooses the token source and the 200/503 answer.
- The new word may need a `TEMPLATES`/`STATE_WORDS` row in `src/core/portal/journal-emitters-scan.test.ts` (not verified).

**OB-430.**
- `DOOR_FAILED_CLAUSE` in `run-notify-failure.ts` (DESIGN-GAP) names `newsletter_unsubscribe=failed|busy`.
- `PORTAL_ERROR_EREs.doorFailed` ends `( |$)`, so a `via=` tail still matches. `PORTAL_DOOR_FAILED_MAX=1`.
- Copy only: the clause adds „jeśli po `busy via=one_click` jest późniejsza linia `newsletter_unsubscribe=ok via=one_click`, dostawca ponowił wypis” (DESIGN-GAP). Counting is unchanged (H-300…H-321).

**OB-418.**
- `PORTAL_ERROR_EREs.originMismatch` = `^portal: (newsletter_(signup|confirm|unsubscribe)|tester_request)=refused reason=origin cause=mismatch( |$)`. Its wrapper copy is in `portal_errors_line`, kept equal by the `Object.values(PORTAL_ERROR_EREs)` `toContain` loop in `ai-digest-run.test.ts`.
- `originAllowed` lets `absent|null` through on `required:false`. So confirm/unsubscribe refuse only a present, different `Origin`, which a browser behind the page's `Referrer-Policy: no-referrer` does not send.
- Narrowing to `(newsletter_signup|tester_request)=refused …` affects three places:
  - two positive rows of `journal-seam.test.ts` („`originMismatch` matches only a present, different Origin on the four doors”) move to the negative list;
  - `ORIGIN_MISMATCH_CLAUSE` drops „potwierdzenie lub wypis z linku w mailu” (DESIGN-GAP);
  - the journal keeps `cause=` on all four doors.
- Follow-up 6 of `context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md` said „counted in `origin_mismatch=` only for `cause=mismatch`”. Narrowing reverses its counting part.
- H-339 names „OB-416/417/418/424” only as a range. The consent is an inference, kept `[human-review]` (change.md decision 6).

### 5. OB-416 — wrong `PORTAL_PUBLIC_URL`

- Facts:
  - `PORTAL_PUBLIC_URL` is only syntax-checked (`parsePublicUrl`/`readSessionConfig` in `src/core/portal/config.ts`; readiness `problems=PORTAL_PUBLIC_URL`).
  - Nothing compares it with the served domain: not `scripts/prod-verify.sh`, not `ad-ops-root`, not the wrapper.
  - Readiness cannot use `Host`: it is fetched at `127.0.0.1:3000` inside the container, and Caddy 404s `/api/health*`.
- Options:
  - **(a') recommended.** In `mode_check`, when `portal=enabled`:
    - `docker exec ai-digest-portal node -e` prints the host of `process.env.PORTAL_PUBLIC_URL` (fixed text, like `portal_landing`).
    - The wrapper reads the first token of `/etc/caddy/sites/ai-digest-portal.caddy`. If it is `{$AI_DIGEST_PORTAL_DOMAIN}` (Variant B), it reads `Environment=AI_DIGEST_PORTAL_DOMAIN=` from the drop-in `/etc/systemd/system/caddy.service.d/ai-digest-portal.conf`.
    - It prints `run: mode=check portal_url=<ok|mismatch|unknown>`. Only `mismatch` is the alarm reason `portal-url`; `unknown` (file missing, exec failure, unparsable) is a notice.
    - Deterministic, no network, no `portal.env` parsing, about 15 s of budget.
    - It also catches the dead `List-Unsubscribe` link, because `composeListMail` builds it from the same variable.
  - **(b) fallback.** A stamp `origin-mismatch-since` written by `portal_errors_line` on the first day with `origin_mismatch > 0`, removed on a zero day, and a check reason `origin-mismatch-repeat` at 72 h (the `settings-store-since` pattern: `write_stamp`, `stamp_line`).
    - It fires only after visitors were refused, so it never catches a list mail link nobody clicked.
    - If chosen, the `mv -fT` follow-up on `place_stamp` fires.
  - **(c) rejected.** An external fetch of `PORTAL_PUBLIC_URL` from the portal container: network-dependent false alarms, and egress through Caddy from the same host.
- Caveat: the site-file path is the runbook's convention. The server's actual Variant A state was not inspected; that is production-only. Any deviation reads `unknown`, never an alarm. Treat this as a `[human-review]` new check reason.

### 6. OB-392 / OB-403 — uncertain editions

- `src/core/run-send.ts`:
  - `runSend` accepts at most one argument: `--tuesday`, `WEEK` or `EDITION_LABEL`. `--confirm <label>` needs the argument guard widened.
  - The `refuse` closure in `sendOne` prints `… uncertain: a send started at <ts> was not confirmed; check the inbox, then run send <name>`, in auto mode only. An explicit label re-mails.
- `src/core/db/editions.ts`:
  - `beginSend` sets `send_started_at` and `markSent` sets `sent_at`.
  - `unsentBefore` is `label < ? AND sent_at IS NULL`, with no date bound.
- `src/core/db/digests.ts` `createWeekMirror(db).sent(week, at, ownPrevious)` writes the week's `sent_at` only when it is null or equals `ownPrevious`.
- `--confirm <YYYY-Www-d>`, in one `.immediate()` transaction:
  - refuse unless the row exists and `editionSendState(...) === "uncertain"`;
  - `editions.markSent(label, T)`;
  - `createWeekMirror(db).sent(week, T, null)`.
- Then the edition is sent everywhere that matters:
  - `unsentBefore`;
  - `editionSendState` (checks `sentAt` first), and with it `run-check-sent.ts`;
  - the previous image's week-row reading (`legacyState`).
- **T = the row's `send_started_at`**, recommended over `now`:
  - `deliverEdition` mails `latestSent()` within 36 h of `sentAt`. With `now`, a confirmation days later could put an old edition into the list on the next list start. With `send_started_at`, it does so only inside the real 36 h.
  - Subscribers never got an uncertain edition (`sent_at` was null), so within the window sending it is correct.
- Result line: `send: week=<w> edition=<l> confirmed sent_at=<ts> (no mail)`, exit 0. A non-uncertain edition is refused, exit 1, naming its state.
- Legacy `YYYY-Www`: confirmable through the week row's `markSent` when the week has no editions. This is cheap and avoids the same endless `olderUnsent` repeat. Recommended in, recorded as a decision.
- `share/operations.ts` `confirmUncertain` allows a resend, not a mail-less confirmation, so it is not a precedent.
- OB-403: `FRIDAY_SENTENCE["edition-uncertain"]` = „Wcześniejsze wydanie ma niepotwierdzoną wysyłkę (`uncertain:`); sprawdź skrzynkę, potem `send <wydanie>` ręcznie.”
  - It is pinned by prefix in `run-notify-failure.test.ts`.
  - `friday_alerts` greps `^send: week=… uncertain:` for the current edition too.
  - The new sentence names „wydanie (bieżące lub wcześniejsze)”, „jeśli mail doszedł: `send --confirm <wydanie>`, jeśli nie: `send <wydanie>`” (DESIGN-GAP).
- Runbook: § 7 has no uncertain-recovery text; the only hint, in § 15 (`edition-uncertain` …, `send <wydanie>`), leads to a duplicate. Add a § 7 paragraph after „Wydania (two-weekly-editions)” and fix the § 15 hint.

### 7. OB-417 — check sentence for `edition-orphaned`

- The check branch of `run-notify-failure.ts` appends `FRIDAY_SENTENCE["edition-orphaned"]`, which ends „…i wydanie piątkowe nie zostanie zbudowane — sprawdź skrzynkę i runbook § 7.”
- It is pinned exactly by `run-notify-failure.test.ts` („`${PLAIN} Powody: daily-stamp, edition-orphaned. ${FRIDAY_SENTENCE["edition-orphaned"]}`”). That test changes to the new `CHECK_SENTENCE["edition-orphaned"]`, for example „…sprawdź w skrzynce, czy wyszły oba wydania tego tygodnia (runbook § 7)” (DESIGN-GAP).

### 8. OB-431 and the fired runbook follow-up

- `deploy/README.md` § 15 says „ani kod wyjścia, ani linia alarmu, ani powody piątku się od tego nie zmieniają”. That is false today: `mode_friday` runs `check_fail newsletter-start` before the alert line, and the later § 15 text already describes `newsletter-start` correctly.
- `2026-11-27-digest-always-one-pick` #2: four spots still read as if `Deploy` were live:
  - the header line („wdrożenie przez workflow `Deploy`”, which also lacks a comma before „harmonogram”);
  - the file-table row `.github/workflows/deploy.yml`;
  - „Normalnie obraz wypycha i wdraża workflow `Deploy` (§ 13)…”;
  - the § 13 title.
- § 13's disabled-sentence says „powyżej”, but the local path is described below it.
- `2026-11-29-two-weekly-editions` #9 is met. `run-send.ts` filters `unsentBefore(...)` by `sentByTheWeekRow`, which is `editionSendState(ed, store.digest(week), weekEds) === "sent"`. Close it with this evidence.
- `2026-11-30-tester-request-form` #2 is already closed (change.md); no code.

## Code References

- `deploy/systemd/ai-digest-run.sh`:
  - `step`, `check_fail`, `check_alerts`, `mode_check` (budget comment), `check_previous`;
  - `mode_friday` (`send_ran`, newsletter start), `friday_alerts` (`uncertain:` grep), `mode_newsletter`;
  - `portal_errors_line` (`PORTAL_ORIGIN_MISMATCH_MAX`, `PORTAL_DOOR_FAILED_MAX`), `portal_ready`, `portal_landing`;
  - `settings_alerts`, `write_stamp`/`place_stamp`, `stamp_line`, `lock`.
- `deploy/systemd/ai-digest-check.service` `TimeoutStartSec=11min`; `deploy/systemd/units.test.ts` (pins it).
- `deploy/engine-line-fixtures.ts`: `NEWSLETTER_SEND_ERE`, `NEWSLETTER_OUTCOME_ERE`, `NEWSLETTER_USAGE_PREDATES`, `CHECK_ORPHANED_ERE`, `FRIDAY_OUTCOME_EREs`, `PORTAL_ERROR_EREs.{doorFailed,originMismatch}`.
- `deploy/systemd/ai-digest-run.test.ts`: the fixture `toContain` checks, the newsletter block, the FRIDAY_SENTENCE key-equality test, and the docker stub (`STUB_OUT_<step>`, `wrap`).
- `deploy/ops/ad-ops-root` `cmd_runs` (`newsletter:12`).
- `src/core/newsletter/deliver.ts`: `deliverEdition`, `summary`, `code`, `storeFault`, `LIST_STALE_MS`, `LIST_DEADLINE_MS`.
- `src/core/db/newsletter-sends.ts`: `openNewsletterSendsWriter`, `subscriberKey`, `createDeliveryStore` (`begin`/`forget`/`prune`), `RETAIN_MS`.
- `src/core/db/newsletter.ts`: `withNewsletterRead`, `counts`, `confirmedSubscribers`, the unsubscribe `DELETE`.
- `src/core/db/editions.ts`: `withEditionsRead` (drops the code), `latestSent`, `beginSend`, `markSent`, `unsentBefore`.
- `src/core/db/digests.ts` `createWeekMirror`, `markSent`, `olderUnsent`.
- `src/core/db/read-only.ts`: `readOnlyHandle`, `withReadPass`, `OpenFailure`.
- `src/core/run-newsletter.ts` `USAGE`/`runNewsletter`.
- `src/core/run-send.ts`: `runSend`, `USAGE`, `sendOne`/`refuse`, `sentByTheWeekRow`.
- `src/core/run-notify-failure.ts`: `FRIDAY_SENTENCE`, `CHECK_REASONS_LINE_RE` (check branch), `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`, `ORIGIN_MISMATCH_MAX`.
- `src/core/newsletter/door.ts`: `handleDoor`, `doorLog`, `oneClickField`, `unsubscribeGet`.
- `src/core/portal/public-form.ts`: `originCause`, `originAllowed`.
- `src/app/newsletter/newsletter-page.tsx` `NewsletterPage`.
- `src/core/mail/list-mail.ts`: `stripOwnerSections`, `composeListMail` (List-Unsubscribe).
- `src/core/digest/render.ts`: `renderDigest`, `NO_TRANSCRIPT_TITLE`, `SOURCES_FAILING_TITLE`.
- `src/core/portal/config.ts` `parsePublicUrl`.
- Tests:
  - `src/core/newsletter/deliver.test.ts`, `deliver-smtp.test.ts`, `src/core/db/newsletter-sends.test.ts`;
  - `src/core/newsletter/door.test.ts` („one-click answers and the via= word (OB-420)”), `src/app/api/newsletter/routes.test.ts`;
  - `src/core/portal/journal-seam.test.ts`, `journal-emitters-scan.test.ts`;
  - `src/core/run-notify-failure.test.ts`, `src/core/run-send.test.ts`;
  - `src/core/db/editions.test.ts`, `digests.test.ts`, `src/core/run-check-sent.test.ts`;
  - `src/core/mail/list-mail.test.ts`, `src/core/digest/render.test.ts`.
- `deploy/README.md` §§ 7, 13, 15, 16.

## Architecture Insights

- The wrapper never parses `*.env`. A value from `portal.env` reaches the host only through `docker exec` into the running portal (`portal_ready`, `portal_landing`). Any OB-416 design should keep that rule.
- New engine lines for an old wrapper: an anchored ERE (`NEWSLETTER_SEND_ERE … $`) must stay byte-equal. New facts go on new lines with their own fixture ERE and the `toContain` equality test.
- New wrapper subcommands handle an older image through a `*_USAGE_PREDATES` word, never an alarm.
- Read-only store questions follow `with<Store>Read`: absent → `none`, `readOnlyHandle` + `withReadPass`, never creating a file. `newsletter-sends.db` lacks one today.
- Check-mail copy is per reason, but the check branch has no map yet. A map plus a key-subset test against `mode_check`'s literal `check_fail` words keeps it honest, like the Friday map.

## Historical Context (from prior changes)

- `context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md`:
  - #6 set the origin-mismatch counting for confirm/unsubscribe (reversed in part by OB-418);
  - #8 put OB-414 in the runbook as a known risk (stays deferred);
  - #4 Tuesday-resend false negative (not fired).
- `context/archive/2026-12-03-newsletter-delivery-audit-fixes/`:
  - follow-up #1 (OB-424, owner question on removal: answered „signal only” here);
  - #2 door helpers already in `public-form.ts`.
- `context/archive/2026-11-29-two-weekly-editions/` #9: met by `sentByTheWeekRow`.
- `context/foundation/human-ledger.md`:
  - H-339 (batch these findings);
  - H-179 (Tuesday timer after this reinstall; first Tuesday 2026-12-08);
  - H-337/H-338 (2026-12-04 list runs `skipped reason=no_subscribers`, so production has no confirmed subscriber yet and OB-426's check would print `skipped` today).

## Related Research

- `context/archive/2026-12-03-newsletter-delivery-audit-fixes/research.md`, `context/archive/2026-12-02-newsletter-delivery/research.md` (the list run's design).

## Proposed phase grouping (for `/10x-plan`)

The whole slice ships in one deploy plus `prod-reinstall-local.sh` (Friday after 09:15 to Monday 2026-12-07). Phase order is therefore about the park risk: if the run must stop early, the earlier phases still ship together.

| # | Phase | Findings | Driver | Rendered UI / routes | Full e2e in gate |
|---|---|---|---|---|---|
| 1 | List after a manual send: `newsletter check` + `withNewsletterSendsRead`, the check step and reason `newsletter-missing`, `CHECK_SENTENCE` map (incl. the `edition-orphaned` sentence), `send-error`/`send-not-built` hints, check budget (`TimeoutStartSec`), runbook § 15 (OB-431) | OB-426, OB-417, OB-431 | tdd | no | no |
| 2 | Uncertain editions: `send --confirm <label|week>`, `edition-uncertain` sentence, runbook §§ 7/15 | OB-392, OB-403 | tdd | no | no |
| 3 | List-run words: held/dead/store copy line, `db=` on store faults, `withEditionsRead` code, `ad-ops-root` newsletter tail | OB-427, OB-428, OB-424 | tdd | no | no |
| 4 | Served-URL check: `portal_url=` in `mode_check` (a'), reason `portal-url` + sentence, runbook § 16 | OB-416 | tdd | no | no |
| 5 | Doors and counters: `via=` on every unsubscribe line + `no_one_click_field`, narrowed `originMismatch` ERE (fixture + wrapper + seam rows), `ORIGIN_MISMATCH_CLAUSE`, `DOOR_FAILED_CLAUSE` | OB-429, OB-418, OB-430 | tdd | routes: yes (the newsletter unsubscribe POST's journal lines; no rendered change) | yes |
| 6 | Mail composition test, runbook `Deploy` wording, follow-up closures, owner `[human]` rows for every DESIGN-GAP sentence | OB-432, follow-ups | impl | no | no |

Phases 1, 2 and 4 all edit `mode_check`, `run-notify-failure.ts` and `ai-digest-run.test.ts`. Run them in order, not in parallel. If the plan sizes the slice beyond one run, drop phase 3's OB-424 part, then phase 5's OB-418, then OB-417 (change.md decision 3), never phase 1.

## Open Questions

None that block the plan. The choices are recorded with reversal conditions in handoff §6. Two need the owner, as `[human-review]`:
- OB-416 (a'): a new check reason that reads the server's Caddy file (the path is unverified on the server).
- `send --confirm` writing `sent_at = send_started_at`, so a confirmed edition inside 36 h may still reach the list.
