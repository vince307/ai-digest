---
date: 2026-12-02T23:25:41+01:00
researcher: Claude (autonomous run 2026-12-02-s08-newsletter-delivery, research step)
git_commit: 3e45609dbd2c1eb3f736f4fa04b89a197bbc0880
branch: feat/newsletter-delivery
repository: ai-digest
topic: "S-08 newsletter-delivery: how to mail each edition to confirmed subscribers on a separate track after the owner's mail"
tags: [research, newsletter, mail, editions, wrapper, systemd, sqlite, unsubscribe]
status: complete
last_updated: 2026-12-02
last_updated_by: Claude (autonomous run, research step)
---

# Research: S-08 `newsletter-delivery`

**Date**: 2026-12-02T23:25:41+01:00 · **Git Commit**: `3e45609` · **Branch**: `feat/newsletter-delivery` · **Repository**: ai-digest

Anchors are file + symbol (no line numbers, per the run contract). Three read-only workers covered (1) the wrapper,
units and ops scripts, (2) the send/mail code and nodemailer, (3) the newsletter store, the door and the backup; the
load-bearing claims below were re-read in the main context (`mode_friday`, `handleDoor` token read,
`isCertainlyUndelivered`, `0001_subscribers.sql`, `EditionStore`, `runs-migrations` mode CHECK).

## Research Question

From `change.md` (decisions 2, 5, 7, § Migration expected) and handoff §5: (Q1) where the per-edition × subscriber
delivery record lives without making the previous image refuse a store; (Q2) how the list send learns
`PORTAL_PUBLIC_URL`; (Q3) `List-Unsubscribe` + RFC 8058 one-click vs the door's `Origin` rule and token source;
(Q4) where the list step runs so it never blocks or delays the owner's mail and alarms, and its timeout; (Q5) SMTP 4xx
throttle mid-list; plus the code the send reuses (edition pick, compose, transport, pause) and the phase shape.

## Summary

- **No delivery code exists.** No subscriber send, no `List-Unsubscribe`, no confirmed-list reader
  (`src/core/db/newsletter.ts` exports `recordSignup`, `confirm`, `unsubscribe`, `removeByAddress`, `counts`, `prune`,
  `withNewsletterRead`, `openNewsletterWriter` — none lists confirmed rows with their tokens).
- **Q1 — a new file, not `newsletter-migrations/0002`.** `openDatabase` (`src/core/db/open.ts` `migrate`) throws
  `DB_TOO_NEW` when the file's `user_version` exceeds the track and `openReadOnly` (`src/core/db/read-only.ts`
  `versionFailure`) needs an exact match; a `0002` on the newsletter track would make the previous image answer the
  sign-up with 503, the confirm/unsubscribe door with `state=error`, the owner's counts with „niedostępne”, and its
  backup with `newsletter_db=too_new` (skipped + alarm). The same trap applies to `editions.db` (`openEditionsWriter`).
  Recommend `data/newsletter-sends.db` with its own track `src/core/db/newsletter-sends-migrations/`, the
  `editions.ts`/`plan.ts` pattern, not backed up (a file not in `run-backup.ts` `optional` is ignored by both images).
- **Q1 key — not the subscriber id.** `subscribers.id INTEGER PRIMARY KEY` has no `AUTOINCREMENT`
  (`0001_subscribers.sql`), so SQLite can reuse the id of a deleted max row (an unsubscribe deletes at once, PRD v4
  „wypisany adres jest usuwany od razu”). Key deliveries by `sha256(unsubscribe_token)` (unique, random, dies with the
  row; the raw token never enters the second file).
- **Q2 — the list unit reads `portal.env`.** `secrets.env` has no `PORTAL_PUBLIC_URL` (runbook § 7 list); `portal.env`
  has exactly the five transport names plus `PORTAL_PUBLIC_URL` (runbook § 16), and `pnpm run guests` is already run
  with `--env-file portal.env` by hand (precedent). Using it needs no owner step and builds the link from the very value
  that built the confirmation link (`operations.ts` `signup`, `readSessionConfig`). `[human-review]`.
- **Q3 — today a one-click POST unsubscribes nobody.** `handleDoor` (`src/core/newsletter/door.ts`) reads the token
  only from the form body (`new URLSearchParams(text).get("token")`); a provider's POST to `…/unsubscribe?token=…` with
  body `List-Unsubscribe=One-Click` passes type, size and Origin (`originAllowed(..., { required: false })` accepts an
  absent or `null` Origin) and then answers 303 `done` with an empty token. Minimal change: for `kind === "unsubscribe"`
  and a body exactly `List-Unsubscribe=One-Click`, take the token from the request URL's query. The header URI must also
  survive a GET (clients without one-click open it): add `GET /api/newsletter/unsubscribe` → 303 to
  `/newsletter/unsubscribe?token=…` (GET still never mutates). That is one new `newsletterOpen` pair.
- **Q4 — the Friday/Tuesday mode has no advisory path.** `mode_friday` (`deploy/systemd/ai-digest-run.sh`) folds every
  `step` exit into `WORST`, any `RUN_REASONS` raises the exit to 1, the units have no `SuccessExitStatus` and
  `OnFailure=ai-digest-alert@%n.service`; an in-unit list step of ~6 min also delays that alert mail by its runtime,
  against PRD v4 „Dostarczanie: … alarmy nigdy nie są opóźnione”. Recommend a **separate static unit**
  `ai-digest-newsletter.service` (`ai-digest-run newsletter`), started with `systemctl start --no-block` as the last act
  of `mode_friday` (both modes), own `OnFailure` alert, own timeout, same flock.
- **Q5 — stop at the first 4xx, resume on the next trigger.** `isCertainlyUndelivered` (`src/core/mail/smtp.ts`) treats
  400–599 alike; the list needs its own rule: 4xx or a connection fault stops the run (rest left undelivered), a
  `RCPT TO` 550–554 marks that one subscriber `rejected` and continues (`smtpStage`/`stageOf` precedent). The 07:30
  timer run re-triggers the unit and resumes (idempotent by the delivery record).
- **Pause:** copy `src/core/run-transcripts.ts` (`deps.sleep`, `PAUSE_MS`, `if (i > 0) await deps.sleep(…)`), 5000 ms.

## Detailed Findings

### Owner send and edition state (what the list reuses)

- `src/core/run-send.ts` `runSend`: deps `RunSendDeps` (`root`, `env`, `openDatabase`, `now`, `readFile`, `transport`,
  `out`, `err`, optional `openEditions`, `recipients`); no sleep dep. One mail to the whole owner list
  (`transport.sendMail({ from: config.from, to: list, ...begun.mail })`), `verify()` once per run (`ensureVerified`).
  Markers: `editions.beginSend` / `markSent` / `restoreSendStarted` plus `createWeekMirror`.
- „Edition X went to the owner”: `createEditionStore(db).edition(label)?.sentAt` (`src/core/db/editions.ts`
  `EditionStore`), read-only through `withEditionsRead`; `editionSendState` (`src/core/digest/edition.ts`) also covers
  the legacy week row. `EditionRow` carries `path` and `slot`, so the list command can compose without the week file.
- An owner's explicit resend (`send <label>`) calls `markSent` again; the list's per-edition record keeps the list
  idempotent regardless (change.md decision 7 holds by construction).
- `src/core/mail/compose.ts` `composeDigestMail({ week, slot, markdown })` → `{ subject, text, html }` with
  `htmlShell`; subject `AI Digest W49 · piątek — <n> warto obejrzeć` once the week has a Tuesday edition. No footer hook
  and no header anywhere: the list adds a footer variant before `htmlShell` (DESIGN-GAP 1).
- `src/core/mail/smtp.ts`: `readTransportConfig` (five names, no `MAIL_TO`) is what non-owner sends use
  (`sendShare` in `src/core/share/operations.ts`, `signup` in `src/core/newsletter/operations.ts`); `createTransport`
  is not pooled (connection 30 s, greeting 30 s, socket 60 s). `MailTransport.sendMail`'s type allows only
  `from, to, replyTo, subject, text, html` — it must widen to `headers`.
- nodemailer `10.5.0`: `list: { unsubscribe: … }` and raw `headers` both supported (`dist/esm/mailer/mail-message.js`
  `_getListHeaders`); `List-Unsubscribe-Post: List-Unsubscribe=One-Click` must go through `headers` (worker inference
  from `_formatListUrl`, not run). Recommend setting both headers through `headers` for one explicit test.
- Privacy guardrail (PRD v4 „Adres … nigdy nie trafia do dziennika ani do maila innej osoby”): one mail per subscriber
  (`to` = one address), never a shared `to`/`bcc`; lines carry counts, edition label and fixed words only.

### Newsletter store

- `0001_subscribers.sql`: `state IN ('pending','confirmed')`, `unsubscribe_token TEXT NOT NULL UNIQUE` stored raw „the
  digest mail of a later slice rebuilds its link”, `confirmed_at`. `SUBSCRIBER_CAP` 50 enforced in `confirm`.
- New reader needed in `src/core/db/newsletter.ts`: confirmed rows (`id`, `address`, `unsubscribe_token`) ordered by
  `confirmed_at`, `LIMIT SUBSCRIBER_CAP`, through `withNewsletterRead` (absent file → `none` → nothing to send, exit 0).
- Unsubscribe = `DELETE` by token (`unsubscribe`), so a subscriber who leaves mid-list simply drops out of the next read.

### Delivery record (recommended schema, plan to finalise)

`newsletter-sends-migrations/0001_deliveries.sql` (`IF NOT EXISTS`, like editions): `deliveries(edition TEXT,
subscriber_key TEXT, state TEXT CHECK (state IN ('started','sent','rejected')), started_at, ended_at, smtp INTEGER,
PRIMARY KEY (edition, subscriber_key))`. `started` is written before the mail leaves: a row left `started` after a crash
or a lost reply is **uncertain** and never re-sent (prefer a missed mail to a duplicate; counted `uncertain=`); a
certain failure (`isCertainlyUndelivered`) deletes the `started` row so the next trigger retries it. Prune rows older
than 35 days on write (plan.db precedent). Registration: `next.config.ts` `outputFileTracingIncludes`,
`scripts/image-smoke.sh` `PASS: newsletter-sends track in the image`; the Dockerfile copies `src/core` whole (no change).
Not in `run-backup.ts` `optional` (adding it would need `SNAP_FILE_RE`/`SUMS_LINE_RE` in the wrapper and
`deploy/home/ai-digest-pull.sh` first; losing it only risks one duplicate edition).

### Which edition the list sends

The unit has no slot flag of its own: the command picks the newest edition whose owner `sentAt` is set and is at most
36 h old (covers the 07:30 retry and a same-day manual start; a stale edition is skipped with `reason=stale`, never
mailed late). No edition rows (legacy week) → `reason=no_edition`, exit 0. Subscribers confirmed after the owner send
still get that edition on a later trigger within the window — consistent with US-03 „najbliższe wydanie”.

### Wrapper, units, timing

- `step <name> <secrets yes|no> <proxy yes|no> <timeout s> <engine args>` always folds into `WORST`; only
  `--env-file secrets.env` exists for engine steps; `portal.env` is used by `mode_portal` only.
- Friday/Tuesday units: `Type=oneshot`, `TimeoutStartSec=2h`, `OnFailure=ai-digest-alert@%n.service`, timers 06:00 and
  07:30 Warsaw; `lock 4800`. Check timer 09:15 waits `lock 300`.
- In-unit option budget (worker estimate): 4800 + 2×(300+30) + 20 ≈ 5480 s of 7200 s; a list step fits, but delays the
  OnFailure mail and holds the lock longer toward the 09:15 check.
- Separate unit: `ai-digest-newsletter.service` (no timer, never enabled, installed by `install-ops.sh` like
  `ai-digest-manual.service`), `ExecStart=/usr/local/sbin/ai-digest-run newsletter`, `TimeoutStartSec=20min`, container
  `timeout` ~900 s (50 × 5 s pause + 50 × ≤ 90 s worst SMTP is bounded by stopping at the first fault), `lock 600`.
  `mode_friday` starts it with `systemctl start --no-block` after its alert line and before `finish`, only when the
  `send` step ran (a skipped send means no owner mail, so nothing to forward; the command re-checks `sentAt` anyway).
  `systemctl` is already called by the wrapper (readers only today) — starting a unit from the wrapper is new; the
  autonomous-run rule „the run never starts units” concerns the run, not the wrapper. The unit name matches
  `notify-failure`'s `^ai-digest-[a-z]+\.service$`.
- Must also learn the new unit: `scripts/prod-reinstall-local.sh` `SERVICES`, the `systemctl is-active` list in
  `scripts/prod-deploy-local.sh`, the wrapper's manual refusal loop (`manual_refuse schedule-unknown` loop over
  `ai-digest-$u.service`), `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.test.sh` (verify), and
  `deploy/ops/ad-ops-root` `cmd_runs` (keeps only `run: mode=<m>` lines per known mode; a `mode=newsletter` tail is new).
- **runs.db:** `runs-migrations` `mode CHECK (mode IN ('daily','friday','check','backup'))` — recording the new unit
  would need a runs-track migration, and the previous image's `record-run` would then hit `DB_TOO_NEW` (→
  `record-failed` alarm for 7 days). Recommend: the newsletter unit is journal-only (`run: mode=newsletter …`), no
  `record-run`.
- Alerts: `FRIDAY_SENTENCE`/`ADVISORY_REASONS` sync tests (`deploy/systemd/ai-digest-run.test.ts`,
  `src/core/run-notify-failure.test.ts`) are untouched if the list never adds a Friday reason. The new unit's failure
  mail goes through `notify-failure` with a unit-specific intro (DESIGN-GAP 3, a sentence proposal `[human-review]`).

### Unsubscribe door

- `src/app/api/newsletter/unsubscribe/route.ts` (POST → `handleDoor("unsubscribe", request)`); checks in order: form
  content type (`FORM_TYPE`), `readBoundedBody` 1 KiB, `readSessionConfig`, Origin (absent/`null` ok, foreign 403),
  token from body, operation, `newsletter_door` window for unknown tokens, relative 303.
- `src/core/portal/gate.ts` `newsletterOpen` / `NEWSLETTER_ROUTES` (exact five pairs), `src/proxy.ts` (pathname only —
  the query passes), `src/app/role-guard-scan.test.ts` `OPEN_ROUTES` (a GET export on the existing route file must be
  listed), E2E `tests/e2e/newsletter-door.anon.spec.ts` (asserts „other methods … answer 401” — the GET row changes).
- Status for one-click: RFC 8058 names none; keep the 303 for the form and answer `200` with an empty body for the
  exact one-click body (no-store) so a provider sees success without following a redirect (unverified provider
  behaviour; documented as a risk).

## Code References

- `src/core/db/newsletter.ts` — `openNewsletterWriter`, `withNewsletterRead`, `SUBSCRIBER_CAP`, `unsubscribe`, `confirm`
- `src/core/db/newsletter-migrations/0001_subscribers.sql` — schema, raw token rationale
- `src/core/db/open.ts` `migrate` — `DB_TOO_NEW`; `src/core/db/read-only.ts` `versionFailure`
- `src/core/db/editions.ts` — `EditionStore`, `withEditionsRead`, `openEditionsWriter` (pattern + edition state)
- `src/core/db/plan.ts` — separate-file pattern with pruning
- `src/core/run-send.ts` `runSend`, `ensureVerified`; `src/core/digest/edition.ts` `editionSendState`, `SLOT_WORD`
- `src/core/mail/compose.ts` `composeDigestMail`, `htmlShell`; `src/core/mail/smtp.ts` `readTransportConfig`,
  `createTransport`, `MailTransport`, `isCertainlyUndelivered`, `smtpStage`, `redactor`
- `src/core/newsletter/operations.ts` `signup` (link building), `unsubscribeSubscription`, `stageOf`
- `src/core/newsletter/door.ts` `handleDoor`; `src/core/portal/public-form.ts` `originAllowed`, `originCause`
- `src/core/portal/gate.ts` `newsletterOpen`; `src/app/role-guard-scan.test.ts` `OPEN_ROUTES`
- `src/core/run-transcripts.ts` `PAUSE_MS`, `deps.sleep` (pause pattern); `src/core/run-newsletter.ts` (CLI home)
- `src/core/run-backup.ts` `optional`; `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`
- `deploy/systemd/ai-digest-run.sh` `mode_friday`, `step`, `lock`, `check_fail`, `friday_alerts`, `mode_portal`
- `deploy/systemd/ai-digest-friday.service`, `ai-digest-tuesday.service`, `ai-digest-manual.service`, `units.test.ts`
- `deploy/ops/ad-ops-root` `cmd_runs`; `scripts/prod-reinstall-local.sh` `SERVICES`; `scripts/prod-deploy-local.sh`
- `src/core/db/runs-migrations/0001_runs.sql` — mode CHECK

## Architecture Insights

- Every new optional store since M-2 is a separate file with its own forward-only track that the previous image never
  opens; a `with…Read` answers `none` for an absent file. The list follows it; the newsletter and editions tracks stay
  at length 1.
- Engine lines that must never carry an address: the existing newsletter CLI prints counts and fixed words only
  (`run-newsletter.ts`); the list command keeps that (`newsletter: send edition=<label> sent=<n> rejected=<n>
  uncertain=<n> left=<n>[ stopped=<throttle|conn|auth|faults> smtp=<code>]`, wording for the plan).
- The owner's send stays byte-identical: no change in `runSend`, so every Friday line, ERE and sentence stays as is.

## Historical Context (from prior changes)

- `context/archive/2026-11-29-newsletter-signup/research.md` / `change.md` decision 7 / plan row 6.6 (H-201): raw
  unsubscribe token stored so S-08 can rebuild the link — **supported**, owner-accepted.
- Same research: confirm/unsubscribe accept a missing Origin „because S-08's RFC 8058 one-click POST comes from mail
  providers without one” — **supported** (`originAllowed` with `required: false`); its plan's „a query-token one-click
  branch is S-08's” — **still to do** (token read from body only).
- Same change: route handlers, not Server Actions, so one-click can target the form POST — **supported**.
- `context/archive/2026-11-29-two-weekly-editions/plan.md`: the label `YYYY-Www-d` is what S-08 keys on — **supported**
  (`editions.label` CHECK).
- Follow-ups (`2026-11-29-newsletter-signup/follow-ups/review-fixes.md`): #1 `readBoundedBody` copies — this slice edits
  only the public door, not the four owner routes: stays out (change.md decision 3); #4 quiet window — out, needs no
  newsletter-track migration here.

## Related Research

- `context/archive/2026-11-29-newsletter-signup/research.md`
- `context/archive/2026-11-29-two-weekly-editions/research.md`

## Open Questions (decisions recommended; owner confirmation where tagged)

1. Separate unit vs in-unit step: recommended separate static unit (PRD v4 „alarmy nigdy nie są opóźnione”);
   fallback in-unit step after the alert line if `systemctl start` from the wrapper is rejected. `[human-review]`
2. `portal.env` for the list unit vs a new `PORTAL_PUBLIC_URL` line in `secrets.env`: recommended `portal.env` (no owner
   step, one source of the URL); absent `portal.env` → `skipped reason=no_config`, exit 0 (no portal = no
   subscribers). `[human-review]`
3. A list failure mails the owner through the unit's `OnFailure` (exit ≥ 1) — the owner may prefer journal-only
   (`SuccessExitStatus=1`). Recommended: mail on any non-zero exit, sentence proposal DESIGN-GAP 3. `[human-review]`
4. Owner view line under `/settings` „Subskrybenci”: not required by FR-025/FR-028; recommended out of scope (no UI).
5. Provider behaviour on a 200 vs 303 for one-click and on Origin: unverified; covered by `[human]` row after the first
   real list send (Gmail „Anuluj subskrypcję” works).
