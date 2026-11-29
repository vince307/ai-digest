---
date: 2026-11-29T19:41:04+01:00
researcher: Claude (autonomous run 2026-11-29-audit-fixes, /10x-research step)
git_commit: f2d40d6c1fdee83acb27176abf8954e63fcc25af
branch: feat/audit-m3-fixes
repository: ai-digest
topic: "audit-m3-fixes: fix directions, journal words, parsers and phase shape for OB-345…OB-383 (+OB-347)"
tags: [research, observability, newsletter, guests, readiness, plan-usage, chat, editions, wrapper, ad-ops]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude (autonomous run 2026-11-29-audit-fixes)
---

# Research: audit-m3-fixes

**Date**: 2026-11-29T19:41+01:00 · **Git Commit**: `f2d40d6` (= `a6743ad` + change identity) · **Branch**: `feat/audit-m3-fixes`

Anchors are file + symbol (contract: never line numbers). Four read-only workers covered the newsletter door, the
alarm parsers, readiness + guests, and chat/plan/editions; key claims were spot-checked by the parent
(`read-only.ts` `versionFailure`/`openReadOnly`, nodemailer `_actionMAIL`/`_envelopeError`, `run-send.ts`
`existsSync(editionsDbPath…)`, `run-build-digest.ts` `edPath`/`relPath`, `login.ts` `requestLinkForAddress`, wrapper
`portal_errors_line`). Lessons: `lessons.md` is not on `main` (PR #142); its one rule (retry-only pass only for a known
flaky with an open issue) binds implement/impl-review, not research.

## Research Question

From `change.md`: for each in-scope finding (OB-345 critical; OB-346, OB-353, OB-354, OB-359, OB-360, OB-369, OB-376,
OB-377, OB-382, OB-383 high; OB-347 medium kept) plus the same-line medium/low ones (OB-388, OB-387, OB-361/OB-290,
OB-355, OB-357, OB-375, OB-352), settle the fix direction with evidence, the open unknowns of handoff §5 (OB-383
relay-wide refusal `[human-review]`; `optionalStoreLines`/F7 and `withReadPass`/OB-352; SDK `stop_reason`; orphaned
edition detection; follow-up #9), every new journal word or alarm reason with every parser that must learn it and its
rollback/reinstall behaviour, and a 5–6 phase shape.

## Summary

- **No migration.** Every fix is a log word, an ERE, a readiness line, a wrapper reason, a check stamp or a branch in
  a pure function. The OB-376 signal is a file that the current image already writes (`digest/<YYYY-Www-d>.md`).
- **OB-383 is settled by nodemailer, not by a threshold.** nodemailer 10.5.0 `smtp-connection` sets `err.command`:
  a refused `MAIL FROM` is `EENVELOPE` + `command:'MAIL FROM'` (`_actionMAIL` → `envelope.mailError`), the refused
  only recipient is `EENVELOPE` + `command:'RCPT TO'` (`_envelopeError`, „all recipients were rejected”), DATA refusal
  is `command:'DATA'`, auth `EAUTH`, connection `ESOCKET|ETIMEDOUT|EDNS|ETLS`/`'CONN'`. So `rejected` can stay a
  state for a **recipient** refusal (S-07 F4 kept) while a sender/relay/DATA refusal becomes `failed` (counted).
  `login.ts` already reads `command` the same way (`login_link send failed … command=`).
- **A single failed unsubscribe stays under today's `faults` threshold 3**: one store fault emits
  `newsletter_db=error` (deduped 60 s) plus `newsletter_unsubscribe=failed` = 2 counted lines once the ERE learns the
  second word. PRD v4 `### Guardrails`: „wypis zawsze działa”. Recommend a separate field with threshold 1.
- **F7 (`optionalStoreLines` prints `ok` for a newer store) holds only on the injected-probe branch**: a real file
  goes through `openReadOnly` → `versionFailure` → `DB_TOO_NEW`. The four new readiness lines can reuse
  `optionalStoreLines` `line(...)`; F7 closes with a two-line probe-branch fix.
- **Readiness is read only in check mode** (wrapper `mode_check` → `portal_line` → `portal_ready`). The OB-359
  „lost after ok” alarm therefore belongs to the check, as a stamp written on `guests_db=ok`; check reasons need no
  Polish sentence (the check mail appends „Powody: <list>.” via `CHECK_REASONS_LINE_RE`), so **no DESIGN-GAP for
  OB-359**.
- **OB-369**: SDK 0.3.322 `SDKResultSuccess.stop_reason: string | null`, `SDKAssistantMessage.error` includes
  `max_output_tokens`, `BetaStopReason` includes `max_tokens`, `refusal`, `model_context_window_exceeded`.
  `chat/agent.ts` `run` never reads `m.stop_reason` and ignores `assistantError` on the success branch. One fix in
  `createChatAgent` covers chat and share; `settings/preview-agent.ts` has its own copy of the branch.
- **OB-377 DESIGN-GAPs**: new Friday reasons need `FRIDAY_SENTENCE` entries (Polish, alarm mail). No test ties the
  wrapper's Friday `check_fail` words to `FRIDAY_SENTENCE` today (the daily set has one); add it.

## Detailed Findings

### 1. Newsletter door (OB-345, OB-388, OB-382, OB-383)

Observed:
- `src/core/newsletter/operations.ts` `withWriter(env, deps, absent, run)`: `if (!fileExists(env) && deps.openWriter
  === undefined) return absent;` then `try … catch (e) { return isBusy(e) ? "busy" : "failed"; }` — the error is
  dropped. `fileExists` is `path !== null && existsSync(path)`, so a null `newsletterDbPath` (no root) and an absent
  file take the same `absent` branch. Callers: `confirmSubscription`, `unsubscribeSubscription` (absent = `"unknown"`;
  a malformed token answers `"unknown"` before the store through `tokenOk`), `removeSubscriber` (absent =
  `"not_found"`).
- `NewsletterDeps.onFault?: (error) => void` is used only by `signup` (`recordSignup` catch). `pruneNewsletter`
  already returns `fault: describeDbError(e)` — the pattern.
- `src/core/newsletter/door.ts` `handleDoor`: `operation(env, token, { now })` (no `onFault`), then
  `doorLog(kind, result === "busy" ? "failed" : result)`; `doorLog` writes `newsletter_<kind>=<word>[ reason=…]`
  with `dedup:false` and no tail. `handleSubscribe` passes `onFault: (e) => portalLog("newsletter_db=error", {error})`
  — busy counts as `error` (OB-388).
- `door.ts` `STATE`: confirm `{ok:"ok", expired:"invalid", unknown:"invalid", full:"full", busy:"error",
  failed:"error"}`; unsubscribe `{ok, expired, unknown, full → "done", busy/failed → "error"}`. Page copy
  `src/app/newsletter/newsletter-page.tsx` `COPY`: `done` „Adres usunięty. Nie dostaniesz więcej maili.”, `ERROR`
  „Nie udało się. Spróbuj ponownie za chwilę.”
- `operations.ts` `signup` → `send` catch keeps only `smtpCode(e)` and sets `rejected` for 550–554 whatever the stage;
  `handleSubscribe` logs `signupLog(result.rejected ? "rejected" : "failed", smtp)` with no tail.
- Helpers: `src/core/mail/smtp.ts` `smtpCode`, `smtpWord`, `isCertainlyUndelivered`; `src/core/portal/log.ts`
  `portalLog` `{error}` → ` | describeDbError(e)` (`describeOne` = `Name CODE`, walks `cause`). Precedent with tail:
  `src/core/share/operations.ts` `logSend` (`share_send=failed recipients=n smtp=550 | Name CODE`).
- Archive `context/archive/2026-11-29-newsletter-signup/reviews/plan-review.md` F4: „recipient refusal logs
  `newsletter_signup=rejected` (not in the fault ERE); `failed` stays for transport/auth/connection”. No document
  there mentions a MAIL FROM or relay-wide refusal: labelling those `rejected` is an unintended gap, not a decision.
- PRD `context/foundation/prd-v4.md` `### Guardrails`: „…wypis zawsze działa.”; FR-025 „…wypisać się jednym
  linkiem…”; `## Business Logic Changes`: „wypisany adres jest usuwany od razu”. `prd.md` is silent.

Fix direction (recommended):
- **OB-345/OB-388**: `withWriter` calls `deps.onFault?.(e)` before mapping; the door passes one `onFault` that logs
  `newsletter_db=busy` for `isBusy(e)` and `newsletter_db=error | Name CODE` otherwise (both doors and sign-up).
  `doorLog` keeps `busy` as its own word (`newsletter_<kind>=busy`, a state) instead of folding into `failed`;
  `failed` gets no tail of its own (the tail is on the `newsletter_db=error` line). Page states unchanged (`error`).
- **OB-382**: null path (`newsletterDbPath` null) → `failed` with ` reason=no_root` (counted); absent file →
  `newsletter_<kind>=unknown reason=no_store` (state). Visitor page for an absent store **stays `done`** (unsubscribe)
  / `invalid` (confirm): with no store at the root no subscriber exists there to mail, and
  `tests/e2e/newsletter-door.anon.spec.ts` runs with the seed's deleted store and asserts `?state=done` /
  `?state=invalid`. A store lost or at a wrong root is caught by the check's `newsletter_db=` word and the lost stamp
  (§3). `removeSubscriber` absent stays `not_found` (owner surface shows the counts' `store=absent`).
- **OB-383**: `send` classifies by `err.command`/`err.code`: `RCPT TO` with 550–554 → `rejected` (state, F4);
  everything else (`MAIL FROM`, `DATA`, `EAUTH`, `ESOCKET`/`ETIMEDOUT`/`ETLS`/`EDNS`, a 4xx) → `failed` with
  ` smtp=<n>` when known, ` stage=<mail|rcpt|data|auth|conn|other>` (fixed words, like `run-send.ts` `failureLine`
  `stage=`) and ` | Name CODE`. Privacy: an SMTP reply text is never logged (the `login.ts` comment „No tail: an SMTP
  reply can echo the recipient” applies to `response`, not to `Name CODE`; `describeOne` prints only name + code).
  Tests: `src/core/guests/test-support.ts` `startSink` gains an `onMailFrom` refusal option for the unit proof; the
  E2E sink `tests/e2e/support/smtp-sink.ts` needs no change.
- Tests that assert today's exact words and must change in the same phase: `src/core/newsletter/door.test.ts`
  (`newsletter_signup=failed smtp=535`, bare `newsletter_signup=failed`, `newsletter_confirm=failed` and
  `newsletter_unsubscribe=failed` for the busy case), `operations.test.ts` (absent store → `"unknown"`),
  `src/core/portal/journal-seam.test.ts` (the live `…failed smtp=535` row; `newsletter_confirm=failed` under STATE).

### 2. Fault list and the seam (OB-346, OB-387, OB-361/OB-290)

Observed:
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` and the wrapper copy in
  `deploy/systemd/ai-digest-run.sh` `portal_errors_line` (`faults="$(portal_count '…')"`) are the same string;
  `deploy/systemd/ai-digest-run.test.ts` „the script spells the EREs of the fixtures verbatim” is a substring check
  (fails when the script lacks a fixture ERE, not on a script-only extra).
- Emitters not matched by `fault` today (worker grep, judged from code where the word is built in a template):
  `plan_db=error` (`src/core/usage/record.ts` `bindPlan`), `guest_admin=<op> result=failed`
  (`src/app/guests/actions.ts` `logEvent`), `source_add|source_remove result=failed` (`src/app/sources/actions.ts`
  `logEvent`), `newsletter_confirm|unsubscribe=failed` (`door.ts` `handleDoor`), `newsletter_admin=remove
  result=failed` (`src/app/settings/actions.ts`), `newsletter_db=unavailable` (`src/app/settings/settings-props.ts`,
  `handleSubscribe`), `login_link send failed …` (`src/core/portal/login.ts` owner path and `requestLinkForAddress`),
  `test_mail=uncertain` (`sendTestMailAction`).
- `login.ts` `requestLinkForAddress`: a store fault logs `login_link db error` (counted) **and**
  `login_link result=failed role=…`; a send fault logs `login_link send failed code= response= command=` **and**
  `login_link result=failed role=guest`. Counting `result=failed` would double-count every failure.
- No test scans `src/` for emitters. Walk-test patterns: `src/app/role-guard-scan.test.ts` `walk`,
  `scripts/ui-literals.test.ts` (exception list with a reason per entry).
- Daily line (`portal_errors_line` `echo "run: mode=daily portal_errors=… dropped=$dropped"`) has twelve fields; the
  threshold block adds `portal-errors`. `PORTAL_FAULTS_MAX` is 3.

Fix direction:
- `fault` gains, in both copies and as seam `FAULTS` rows (moved out of `STATE`): `(chat|share|settings|usage|engine|
  plan|guests)_db=error`, `newsletter_db=(error|unavailable)`, `newsletter_(confirm|unsubscribe)=failed`,
  `newsletter_admin=remove result=failed`, `guest_admin=[a-z]+ result=failed`, `source_(add|remove) result=failed`,
  `login_link send failed`. Stays a state (seam `STATE`, reason in the scan list): `newsletter_signup=rejected`
  (F4), `test_mail=uncertain` and `share_send=uncertain` (lost reply, the user is told to check the inbox),
  `login_link result=failed` (always follows a counted line), every `=busy`.
- **Unsubscribe threshold 1**: append one field at the end of the daily line, `door_failed=<n>`
  (`^portal: newsletter_unsubscribe=failed( |$)`), constant `PORTAL_DOOR_FAILED_MAX=1`, same advisory reason
  `portal-errors` (no new sentence). Appending keeps every prefix parser intact; `ad-ops-root` `cmd_runs` prints
  `run:` lines whole. `[human-review]` (a threshold proposal, like the five of `portal-error-counting`).
- New seam test `journal-emitters-scan` (name for the plan): walk `src/`, collect literal heads of `portalLog(`/
  `logEvent(`/`doorLog(`/`line(` calls matching `=failed|result=failed|_db=error|_db=unavailable|send failed|
  =uncertain`, plus an explicit table for template-built words (`newsletter_${kind}`, `guest_admin=${op}`); each must
  match `PORTAL_ERROR_EREs.fault` or sit in a reasoned state list.

### 3. Readiness and the guest store (OB-347, F7, OB-352, OB-359, OB-360)

Observed:
- `src/core/portal/readiness.ts` `optionalStoreLines(env, deps)` with inner `line(name, path(env), dir, probe?,
  writeFault)`: `write_fault`, `not_configured`, injected probe → `ok version=<v>/<t>` (no comparison), absent file →
  `absent`, else `openReadOnly(file, dir)` → `dbWord({code})` or `ok version=<v>/<migrationCount(dir)>`. It does
  **not** use `withReadPass`. `src/core/db/read-only.ts` `openReadOnly` runs `versionFailure` → `DB_TOO_NEW|DB_TOO_OLD`;
  `readiness.test.ts` „a newer or older user_version is DB_TOO_NEW / DB_TOO_OLD” pins it. F7 is therefore limited to the
  probe branch.
- Path functions: `planDbPath(env)`, `guestsDbPath(env)`, `newsletterDbPath(env)` take an env; `editionsDbPath(root)`
  takes a root (needs an adapter through `engineRoot(env)`). Dirs: `planMigrationsDir`, `guestsMigrationsDir`,
  `newsletterMigrationsDir`, `editionsMigrationsDir`.
- `withPlanRead`, `withGuestsRead`, `withNewsletterRead`, `withEditionsRead` return `{ok:false, state:none|busy|
  unavailable}` with no `code`, via `readOnlyHandle` + `withReadPass`. `withReadPass` logs a non-classifiable error as
  `portalLog("engine_db=error", …)` whatever the store (OB-352 confirmed).
- Parsers: `deploy/ops/ad-ops-root` `portal_ready` arm `chat_db=* | share_db=* | settings_db=* | usage_db=*`, first
  word, `^[A-Za-z_]{1,32}$` else `other`; `portal_state` echoes `portal_<x>_db=` (all `unknown` when readiness is
  unknown). Wrapper `portal_ready` has the same arm into `PORTAL_*_DB`; `mode_check` alarms `case … ok|absent|unknown|
  DB_TOO_OLD) ;; *) check_fail <x>-db`. Unknown readiness lines are ignored by both; `ready=` is independent.
  `deploy/readiness-fixtures.ts` (`READINESS_FIXTURES`, `StoreWords`, `NO_STORES`) is the shared data.
  `scripts/prod-verify.sh` `skeys=(portal_settings_db portal_usage_db)` → `chat_class`; a missing key is one notice.
- Settings-lost pattern (model for a lost store): wrapper `settings_alerts` (daily, reads the `summarise:` header
  `settings=`) writes `settings-configured` on `ok`, adds `settings-lost` on `absent` after the stamp; advisory in
  `only_advisory_reasons`, `ADVISORY_REASONS`, `ADVISORY_SENTENCE`. Tests in `deploy/systemd/ai-digest-run.test.ts`
  and `src/core/run-notify-failure.test.ts`.
- `src/core/portal/login.ts`: `openGuests` → `null` for a null path or a missing file (no line); writer handle cached
  in `db/guests.ts` `handles`, released only by `closeGuestsDbs()`. `failed(e)` closes the **portal** handle
  (`closePortalHandle`) unless busy. `confirmLoginLink` catch logs `login_confirm db error` + `failed(e)` even for a
  guests fault; `sessionRole` guest branch logs `session_check db error`; `endGuestSession` `logout db error`;
  `requestLinkForAddress` `login_link db error`. All carry ` | Name CODE` (via `portalLog` `{error}`).
  `ad-ops-root` `cmd_runs` keeps `plan_db=`, `newsletter_db=`, `session_check`, `login_*`, `logout`; it does **not**
  keep `guests_db=` or `editions_db=`.

Fix direction:
- **OB-347**: four `line(...)` calls in `optionalStoreLines` — `plan_db=`, `guests_db=`, `newsletter_db=`,
  `editions_db=` (`absent | ok version=<v>/<t> | <word>`), informational, never in `ready=`. **F7**: probe branch
  compares `version` with the track length (`DB_TOO_NEW`/`DB_TOO_OLD`). Parsers in the same phase: `ad-ops-root`
  `portal_ready` arm + `portal_state` keys `portal_plan_db=`, `portal_guests_db=`, `portal_newsletter_db=`,
  `portal_editions_db=`; wrapper `portal_ready` arm + `mode_check` cases `plan-db`, `guests-db`, `newsletter-db`,
  `editions-db` (same `ok|absent|unknown|DB_TOO_OLD` quiet rule); `deploy/readiness-fixtures.ts` `StoreWords`;
  `prod-verify.sh` a second key group with its own missing notice (so an older `ad-ops-root` that prints only the
  two current keys keeps them checked). OB-74 adjacency: no new status word beyond `*_db=`, so no `unknown`-cause
  rework.
- **OB-352 (narrow)**: `withReadPass` takes the store's word (default `engine_db`) and the four `with*Read` helpers
  pass `plan_db`/`guests_db`/`newsletter_db`/`editions_db`. In scope because OB-355/OB-360 need the store identity
  on those lines; otherwise unchanged.
- **OB-359**: check-mode stamps `guests-configured` / `newsletter-configured` written on `PORTAL_GUESTS_DB=ok` /
  `PORTAL_NEWSLETTER_DB=ok`; reasons `guests-lost` / `newsletter-lost` when the word is `absent` and the stamp is a
  regular file (the `stamp_line`/`write_stamp` helpers, `stamp-failed` rules). Check mode only (the daily run reads no
  readiness). Login replies unchanged (H-090).
- **OB-360**: guest-store faults log `guests_db=error | Name CODE` with ` op=<session|link|confirm|logout>` (fixed
  words) instead of the owner words; a `guestsFailed(e)` drops the guests handle (non-busy) and never the portal one;
  owner words unchanged. `cmd_runs` regex gains `guests_db=` and `editions_db=` (reinstall). Tests to change:
  `login.test.ts` „a guest store fault logs the existing db error word and answers failed”, „a store fault is null
  with the existing session_check db error word”.

### 4. Plan readings (OB-353, OB-355, OB-354, OB-357)

Observed:
- `src/core/status/plan.ts` `readPlanStatus` → `{state: ok|none|busy|unavailable, windows}` (never throws);
  `src/core/db/plan.ts` `PlanRead` has no `code`.
- `src/app/dashboard/usage-card.tsx` `PlanTiles` reads `plan.windows` only; `planDetail` → „brak odczytu” for an
  unknown window; wrapper `data-plan-window` + `data-plan-freshness`. `PLACEHOLDER = {none: "Brak pomiarów", busy:
  "Silnik pracuje", unavailable: "Niedostępne"}` (usage tile only). `tests/e2e/plan-reading.spec.ts` first case: no
  store → `unknown` + „brak odczytu” (stays: state `none`).
- `src/core/usage/plan.ts` `planReadingsOf` returns `[]` silently for: non-object, unknown top-level
  `rateLimitType`, non-finite/negative top-level values, or every `unifiedWindows` entry failing (no fallback then).
  Callers (`chat/agent.ts`, `settings/preview-agent.ts`, `summarise/agent.ts` `attempt`) call `onPlan` only when
  `readings.length > 0`.
- Closing `summarise:` line ends `… tokens=<n|-> cost_usd=<x|-> usage=<ok|record_failed> plan=<n|record_failed>`;
  `SUMMARISE_VERDICT_WINDOW_ERE` ends `recent_skip=([0-9]+)( |$)`, `SUMMARISE_EXHAUSTED_ERE` reads the head; no ERE
  reads after `plan=` (fixture comment). Fields appended after `plan=` are safe; `run-summarise.test.ts`
  `NOTHING_LINE` etc. assert whole lines and change with it.

Fix direction:
- **OB-353/OB-355**: tiles show `PLACEHOLDER[plan.state]` detail for `busy|unavailable` (shipped copy, H-065 kept) and a
  wrapper attribute `data-plan-store=<ok|none|busy|unavailable>`; `readPlanStatus` keeps the store's code and logs one
  deduped `plan_db=<busy|unavailable> | CODE` (head `plan_db=` already in `cmd_runs`). UI change: dashboard
  „Zużycie” card only.
- **OB-354/OB-357**: `planReadingsOf` returns readings plus an `unparsed` count (or a sibling `planEventShape`);
  invalid dates (`Number.isFinite(new Date(x).getTime())`) and `utilization > 1.5` count as unparsed (no `RangeError`
  reaches `recordPlanReadings`). Nightly line appends ` plan_events=<n> plan_unparsed=<n>` after `plan=`; portal:
  one deduped `plan_db=unparsed source=<chat|share|preview>` per binding when an event yields nothing. Informational
  (no alarm reason): a recommendation, see Open Questions.

### 5. Chat end of turn (OB-369, OB-375)

Observed: SDK `@anthropic-ai/claude-agent-sdk` 0.3.322 `sdk.d.ts`: `SDKResultSuccess {subtype:'success', is_error,
stop_reason: string | null, terminal_reason?, result}`; `SDKAssistantMessage.error?: SDKAssistantMessageError`
(includes `max_output_tokens`, `rate_limit`, `overloaded`, …); doc comment: streamed assistant blocks carry
`message.stop_reason` null, the turn's stop reason arrives on the result. `BetaStopReason` (`@anthropic-ai/sdk` 1.7.0):
`end_turn | max_tokens | stop_sequence | tool_use | pause_turn | compaction | refusal | model_context_window_exceeded`.
`src/core/chat/agent.ts` `createChatAgent` `run`: assistant `if (m.error) assistantError = m.error`; result branch
classifies only `m.is_error || m.subtype !== "success"`; success → `record(usage,"ok")`, `text ||= m.result`,
`{kind:"complete", cause:"none"}`. `turn.ts` `execute`: complete → `finish("complete")` + `done` frame; default →
`finish("error","error")` + `error` frame. `share.ts` `runShareGeneration` uses the same adapter (empty markdown
already fails in `parseShareReply`). `settings/preview-agent.ts` has its own loop copy (imports `assistantCause`,
`statusCause`, `AUTH_ERRORS`). `chat/status-copy.ts` `errorText(reason)` has no cause-specific copy.

Fix direction: on the success branch, `assistantError` set → `error` with `assistantCause(assistantError)`
(`max_output_tokens` already a word); `stop_reason` in `{max_tokens, model_context_window_exceeded, refusal}` →
`error` cause `stop_<reason>`; empty text → `error` cause `empty` (OB-375). `record(usage, "error_result")`, stored
`error`/`error`, frame `error`, shipped generic copy — no new copy (a distinct „Odpowiedź ucięta” would be a
DESIGN-GAP; not proposed). Same rule in `preview-agent.ts`. Parsers: `chat_turn=error` already in `fault`;
`cause=` is free of parsers (`cmd_runs` keeps the head). The CLI may end a `max_output_tokens` turn as `is_error:true`
instead (types allow both): the fix covers both branches; unproven at runtime (audit § 8).

### 6. Editions (OB-376, OB-377, follow-up #9)

Observed:
- `src/core/run-build-digest.ts` `runBuildDigest`: state = `own ? editionSendState : weekEds.length > 0 ?
  missingEditionState : legacyState(weekRow)`; it opens `openEditionsWriter`, so the next build recreates an empty
  `editions.db` (detection must key on „no rows for the week”, not on the file). Every build writes both
  `digest/${ed.label}.md` (`edPath`) and `digest/${week.label}.md` (`relPath`). The previous image
  (`git show 3d0a8d8:src/core/run-build-digest.ts`) writes only `relPath`.
- `src/core/db/digests.ts` `createWeekMirror` writes the same `send_started_at`/`sent_at` columns as a legacy send —
  indistinguishable. `runs.db` is not backed up and weaker.
- `run-send.ts`: `editions` undefined when `editionsDbPath` is absent; `refuse` prints `already sent …; nothing sent`
  (exit 0). `run-check-sent.ts`: no rows → legacy `check: week=<w> sent at <ts>` (exit 0).
- Wrapper `friday_alerts` (called by `step` in `friday|tuesday`) knows `digest-skipped`, `recipients-store`,
  `recipients-rejected`, `recipients-ignored`; `mode_friday` (also `tuesday`, with `--tuesday`) prints `step=send
  skipped (build-digest exit N)` for a build exit ≥ 2 with no reason. Unnamed exits: `send: <tag> not built; run
  build-digest first` (1), `has no edition row; run build-digest first` (2), `cannot start the send: …` (2),
  `uncertain: a send started at …` (1), `send: <tag> error: …` (2, also an `editions.db` open failure), build exit 2
  (`describeError` only). `editions store <state>` is only in `check-sent` (check mode, already
  `check-sent[-tuesday]-exit<rc>`).
- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE` (four keys); notify keeps tokens `in FRIDAY_SENTENCE` and drops
  unknown ones silently (test „a Friday journal from the previous wrapper … or with only unknown tokens keeps today's
  intro”). No equality test between wrapper Friday words and `FRIDAY_SENTENCE`.
- Follow-up #9 (`EditionStore.unsentBefore` selects `sent_at IS NULL`, ignores the by-the-week state) is the same
  `runSend` `older` loop as the uncertain-repeat case; one filter at the call site (drop labels whose
  `editionSendState` is `sent`) fixes #9; an uncertain older edition keeps exiting 1 each run by design (owner must
  `send <label>`), now with a name.

Fix direction:
- **OB-376 (current image only, H-145 kept)**: shared pure check (e.g. `edition.ts` `orphanedEditions(week, rows,
  files)`): the week has no edition rows and `digest/<week>-2.md` exists → `orphaned=<n>`. Only `-2.md` counts (a
  `-5.md` alone is equivalent to the legacy reading). Lines: `build-digest: <tag> already sent; nothing added
  by=week orphaned=<n>` (exit 1), `check: week=<w> sent at <ts> by=week orphaned=<n>` (exit 1 → existing
  `check-sent[-previous]-exit1` reason), `send: … already sent … by=week orphaned=<n>` (exit 1). Roll-forward after a
  rollback: weeks the previous image built have no `-d.md` files and weeks the current image built keep their rows
  (the previous image never opens `editions.db`), so nothing new prints. A backup restore drops both the edition
  files and `editions.db` (`run-backup.ts` `WEEK_FILE`), so it stays silent — accepted (runbook § 17).
- **OB-377**: new `friday_alerts`/`mode_friday` reasons: `build-failed` (build exit ≥ 2), `send-not-built`
  (`not built` / `has no edition row`), `send-error` (`cannot start the send` / `error:`), `edition-uncertain`
  (`uncertain:`), `edition-orphaned` (`orphaned=[1-9]`). (The change.md proposal `editions-store` is folded into
  `send-error`: send has no `editions store` line.) Each needs a `FRIDAY_SENTENCE` entry with `// DESIGN-GAP` and a
  `[human]` row; a new test parses the wrapper's Friday `check_fail` words and compares them with `FRIDAY_SENTENCE`
  keys. Greps must accept the tag with and without ` edition=<label>`.

### 7. Rollback and reinstall behaviour (all new words)

| Word / reason | Emitted by | Parsers to change (same phase) | Previous image | Deploy before reinstall |
|---|---|---|---|---|
| `newsletter_db=busy`, `newsletter_<kind>=busy`, `… reason=no_store|no_root` | portal | seam STATE/FAULTS; `cmd_runs` (heads already kept) | not emitted | old wrapper: `newsletter_db=busy` not counted (correct); `failed reason=no_root` not counted until reinstall |
| `newsletter_signup=failed stage=… | Name CODE` | portal | seam FAULTS; `fault` already matches `newsletter_signup=failed( |$)` | old words (`rejected` for MAIL FROM) | counted already by the old wrapper |
| fault ERE additions + `door_failed=` field | wrapper | `engine-line-fixtures.ts` `PORTAL_ERROR_EREs`, `ai-digest-run.sh` `portal_errors_line`, `ai-digest-run.test.ts`, seam, `journal-seam` scan | its words (`plan_db=error`, `guest_admin…`) are counted too after reinstall | old wrapper keeps today's count; new field appears only after reinstall |
| `plan_db=|guests_db=|newsletter_db=|editions_db=` readiness lines | portal | `readiness.ts`, `ad-ops-root` `portal_ready`/`portal_state`, wrapper `portal_ready`/`mode_check`, `readiness-fixtures.ts`, `prod-verify.sh` | lines absent → keys `unknown` → quiet; `prod-verify` missing-key notice | old parsers ignore unknown lines |
| check reasons `plan-db`, `guests-db`, `newsletter-db`, `editions-db`, `guests-lost`, `newsletter-lost` | wrapper check | wrapper `mode_check`; `CHECK_REASONS_LINE_RE` takes any list (no sentence) | absent lines = `unknown` → no alarm; a stamp never alarms on `unknown` | none until reinstall |
| `guests_db=error op=… | Name CODE` | portal | `fault` (`…|guests)_db=error`), seam, `cmd_runs` regex | old image keeps `… db error` (counted today) | uncounted until reinstall (a short window); `cmd_runs` drops it until reinstall |
| `plan_db=<busy|unavailable|unparsed> …` | portal | seam STATE | not emitted | head kept by `cmd_runs` already |
| ` plan_events= plan_unparsed=` | engine | `run-summarise.test.ts`; no ERE | not emitted | wrapper EREs tolerant |
| `chat_turn=error cause=max_output_tokens|stop_*|empty` | portal | none (`chat_turn=error` counted) | — | — |
| `by=week orphaned=<n>` (exit 1) | engine | wrapper `friday_alerts` (`edition-orphaned`), fixtures, seam | never printed | old wrapper: Friday exit 1 alarms without a name (as today for any exit 1) |
| Friday reasons `build-failed`, `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned` | wrapper | `friday_alerts`/`mode_friday`, `FRIDAY_SENTENCE` (+DESIGN-GAP), fixtures, new equality test | the matched lines exist on the old image too (`not built`, `uncertain:`, `error:`) → named on both images | old notify drops unknown tokens → generic intro (safe) |

`deploy/README.md` §§ 15–17 need the new words; `prod-reinstall-local.sh <sha>` after the deploy (authorised
2026-11-25). Timers untouched; no Tuesday-window change (H-177).

## Architecture Insights

- The project's journal contract is „fixed words + parser + seam test in one phase”; the missing piece is a test that
  forces a new failure word into either `fault` or a reasoned state list — the scan test closes the root cause § 4.1.
- „Absent vs empty” is resolved per surface: readiness words + a check stamp (operator), page copy unchanged
  (visitor), a CLI word for the engine (`orphaned=`).
- Store identity belongs to the line head (`<store>_db=`), not to the operation's word — `withReadPass`, `login.ts`
  and `door.ts` all converge on that.

## Historical Context

- `context/archive/2026-11-29-newsletter-signup/reviews/plan-review.md` F4 (`rejected` not a fault, RCPT scope) —
  supported, kept; relay-wide refusal never considered there.
- `context/archive/2026-11-25-portal-error-counting/follow-ups/review-fixes.md` F7 — partial: true for the probe branch
  only.
- `context/archive/2026-11-29-two-weekly-editions/follow-ups/review-fixes.md` #9 — same lines as OB-377 older-edition
  loop, in scope; #10 (`previousBuiltAt`) trigger „next edit of `run-build-digest.ts`” fires if OB-376 edits it —
  plan decides (small, same function).
- Owner decisions 2026-11-29 (PR #142, branch `docs/human-decisions-2026-11-29`): H-145 (no rollback alarm), H-177
  (Tuesday windows), H-090 (neutral login reply), H-208/H-209 (newsletter copy), H-065 (plan tile copy) — every
  direction above respects them.

## Related Research

Not applicable beyond the archive notes above.

## Open Questions

- `[human-review]` Threshold 1 for a failed unsubscribe via a new `door_failed=` field (PRD guardrail „wypis zawsze
  działa”); alternative: count it under `faults` 3 only (a single failure stays silent).
- Should `plan_unparsed` above 0 for every event raise an advisory reason (needs an `ADVISORY_SENTENCE`,
  DESIGN-GAP)? Recommended: informational only in this change.
- Runtime shape of a `max_output_tokens` chat end (success+stop_reason vs `is_error`) is unproven; the fix covers both.
- Polish `FRIDAY_SENTENCE` texts for the five new Friday reasons: DESIGN-GAP, `[human]` row in the plan.

## Proposed phases (for `/10x-plan`)

1. **Newsletter door** (OB-345, OB-388, OB-382, OB-383) — Driver `tdd`; touches routes `/api/newsletter/*` →
   `Full e2e in phase gate: yes` (newsletter specs keep `done`/`invalid`).
2. **Fault list, scan test and the unsubscribe field** (OB-346, OB-387, OB-361/OB-290 words; `door_failed=`) —
   Driver `tdd`; `deploy/` + seam; no UI → e2e `no`.
3. **Store words: readiness, guest identity, lost stamps** (OB-347 + F7, OB-352 narrow, OB-359, OB-360; `ad-ops-root`,
   wrapper check, `prod-verify.sh`, fixtures) — Driver `tdd`; touches `/api/health/ready` and the login flow →
   e2e `yes`.
4. **Plan tiles and parse counters** (OB-353, OB-355, OB-354, OB-357) — Driver `tdd`; **rendered UI** (dashboard
   usage card) → e2e `yes` + visual gate on the dashboard.
5. **Chat end of turn** (OB-369, OB-375; chat, share, preview) — Driver `tdd`; chat/share/preview SSE routes →
   e2e `yes`.
6. **Editions: orphaned week and Friday reasons** (OB-376, OB-377, follow-up #9, maybe #10; `FRIDAY_SENTENCE`
   DESIGN-GAPs, runbook §§ 15–17) — Driver `tdd`; CLI + wrapper only → e2e `no`.
