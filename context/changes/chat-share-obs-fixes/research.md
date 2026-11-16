---
date: 2026-11-16T19:35:36+0100
researcher: Claude (autonomous run 2026-11-16-chat-share-fixes, research step)
git_commit: 5cf9467210083f8a3fe8ffe2ea10507629a3d7fd
branch: feat/chat-share-obs-fixes
repository: ai-digest
topic: "chat-share-obs-fixes: how to close the 15 in-scope audit findings (OB-111, OB-135 and the HIGH chat/share/sources findings, OB-143) before the chat token goes into portal.env"
tags: [research, observability, chat, share, sources, readiness, deploy, friday-check, agent-sdk, nodemailer]
status: complete
last_updated: 2026-11-16
last_updated_by: Claude (autonomous run, research step)
---

# Research: chat-share-obs-fixes

**Date**: 2026-11-16T19:35:36+0100
**Researcher**: Claude (autonomous run 2026-11-16-chat-share-fixes, research step)
**Git Commit**: `5cf9467` (code identical to `main` `8603f6f`; the one commit after it is docs)
**Branch**: `feat/chat-share-obs-fixes`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (no interview): for each in-scope finding of audit 2026-11-16_0609 (OB-111, OB-135, OB-112,
OB-113 adapter half, OB-114, OB-115, OB-116, OB-117, OB-125, OB-126 journal half, OB-128, OB-136, OB-137, OB-138,
OB-143) and the follow-ups `change.md` takes, establish the exact code seams, the facts the fixes depend on (SDK
`rate_limit_info`, SDK child-exit errors, nodemailer partial RCPT), whether a migration is needed, the `deploy/` touch
points with a rollback story, nearest copy for DESIGN-GAPs G1–G7, and a 5–6 phase shape for `/10x-plan`.

Method: the parent read `change.md`, the audit (via `git show`), PRD v2, `src/app/sources/actions.ts`,
`src/core/sources/operations.ts`, `src/core/status/{sources,dashboard,items}.ts`, `src/core/db/read-only.ts`
`withReadPass`, `src/core/portal/log.ts`, both share/chat migrations; three read-only workers covered (A) SDK + chat
core + readiness, (B) share core + nodemailer + client + tests, (C) deploy parsers + fixtures + runbook. Worker B ran
one throwaway nodemailer/`smtp-server` probe under `$TMPDIR` (nothing in the repo, nothing in `data/`). The parent
re-checked the SDK child-exit code in `sdk.mjs` `getProcessExitError`. No lessons file exists in `context/foundation/`.

## Summary

- **OB-111 rule.** Pinned SDK `@anthropic-ai/claude-agent-sdk` 0.3.322, `sdk.d.ts` `SDKRateLimitInfo.status:
  'allowed' | 'allowed_warning' | 'rejected'` plus optional `rateLimitType` (6-value enum: `five_hour`, `seven_day`,
  `seven_day_opus`, `seven_day_sonnet`, `seven_day_overage_included`, `overage`), `resetsAt`, `utilization`, overage
  fields. `agent.ts` run loop returns `limit(…)` for every status `!== "allowed"`. Rule: **pause only on
  `status === "rejected"`**; `allowed_warning` continues the turn and is recorded as a fixed word on the turn line
  (`limit_status=allowed_warning limit_type=<enum>`), a `rejected` pause line gains `limit_type=` and `until=` (ISO).
  PRD v2 § Business Logic Changes says chat is paused „gdy limit modelu jest bliski wyczerpania” — that reads like a
  warning-level pause and **contradicts the owner decision of 2026-11-16** (S-04 row 5.7: „pauza na `allowed_warning`
  odwrócona”). The owner decision is newer and specific; the nightly-summarise guard stays covered by the 30/day budget,
  the quiet windows and the run-active marker. Recommend the plan cite both and a PRD note at the next `/10x-prd` touch.
- **OB-135 partial send.** nodemailer 10.5.0 `smtp-connection` `_actionRCPT`/`_envelopeError`: with ≥1 accepted RCPT
  `sendMail` **resolves** with `accepted`, `rejected`, `rejectedErrors` (each `EENVELOPE`, `responseCode`); with all
  rejected it **throws** `EENVELOPE` (already in `CERTAIN_CODES` → draft + `send_failed`). Proven by worker B's probe
  against the repo's `smtp-server`. Model: `status='sent'`, `reason='partial'`, `recipients` rewritten to the
  **accepted** addresses only, the rejected list returned in the action result only (never stored, never logged); the
  journal line `share_send=partial recipients=<n> accepted=<a> rejected=<r>`.
- **Migration: none.** `shares.status` has a `CHECK` without `partial` but `reason` is free `TEXT`
  (`share-migrations/0001_shares.sql`); `chat_pause.reason` is `TEXT` too. No auth state needs to persist (below).
  The follow-up „runBackup fails the whole snapshot on a newer optional database” therefore does **not** fire.
- **OB-143 / OB-114 deploy touch points.** New readiness facts stay **informational** (never in `ready=`, never a
  `problems=` token): `chat=<mode> reason=<no_token|api_key|no_binary> bin=<found|missing>` and new lines
  `chat_db=absent|ok version=v/t|<word>`, `share_db=…`. Touch points: `src/core/portal/readiness.ts`
  (`checkReadiness`, `chatLine`, a probe like `runs_db`), `src/core/chat/guards.ts` `chatMode` (reason),
  `deploy/systemd/ai-digest-run.sh` (`portal_ready` case arms, `portal_line` second check line, `mode_check`
  `check_fail chat-db|share-db|chat-config`), `deploy/readiness-fixtures.ts` (new fixtures, both parser tests),
  `scripts/image-smoke.sh` (anchored readiness regex; assert `bin=found`), tests pinning the body
  (`readiness.test.ts`, `tests/e2e/portal-readiness.anon.spec.ts`). `deploy/ops/ad-ops-root` needs **no** change
  (ignores unknown lines; `cmd_runs` already passes all `chat_*`/`share_*`/`source_*` words). `scripts/prod-verify.sh`
  needs **no** change and must not see the new facts: it treats any non-allowlisted problem token as an image fault
  (exit 1, rollback). Rollback: old parsers drop unknown lines; new parsers read a missing line as `unknown` (no alarm).
- **Phase shape:** 6 coarse phases (§ Proposed phase shape); UI/route-touching phases are 4, 5 and 6.

## Detailed Findings

### A. Chat core: limit, causes, store errors, child exit (OB-111, OB-112, OB-113 half, OB-115, OB-116; F5)

- **Limit branch.** `src/core/chat/agent.ts` run loop: `m.type === "rate_limit_event"` → `if
  (m.rate_limit_info.status !== "allowed") return limit("rate limit ${status}", resetsAt)`. `parseResetsAt` reads
  seconds below 1e12, else ms, and falls back to now+5 h when missing, past, or more than 8 days ahead
  (`MAX_RESET_MS`); `turn.ts`/`share.ts` add a second `?? now+5h`. Types do not state `resetsAt`'s unit (worker A).
- **Pinning test.** `src/core/chat/agent.test.ts`: `it.each([["allowed_warning", …], ["rejected", …]])` „ends on a %s
  rate_limit_event as limit with the parsed resetsAt” must lose its `allowed_warning` row; the „ignores an allowed
  rate_limit_event” case gains `allowed_warning` (the deliberate break: re-add `!== "allowed"`, watch red).
- **Share uses the same adapter** (`src/core/chat/share.ts` `runShareGeneration` → `agent.ts`), so one rule fixes both.
- **`ChatOutcome`** (`agent.ts`): `{ kind: complete|stopped|limit|auth|error; text; resetsAt?; reason: string }`;
  `reason` is free text (`oneLine` of result text, `query failed: <message>`). It is never logged today: `turn.ts`
  `logTurn` prints `chat_turn=<status> reason=<ChatReason|refusal|none>`, `share.ts` `logShare` prints
  `share_generate=<draft|failed|refused|busy> reason=…`, both with `dedupKey: randomUUID()`.
- **Fixed cause per adapter path** (worker A table; recommend a `cause` field on `ChatOutcome`, vocabulary closed in
  code, regex-guarded before logging):

  | `agent.ts` path | kind | cause word |
  |---|---|---|
  | `apiKeySource` in `API_KEY_SOURCES` | auth | `api_key_source` |
  | result error with assistant error in `AUTH_ERRORS` or 401/403 | auth | the `SDKAssistantMessageError` enum word or `status_401`/`status_403` |
  | assistant `rate_limit` / 429 / `rejected` event | limit | `rate_limit` / `status_429` / `rejected` |
  | other result error | error | `api_status_<n>` (+ enum word when present) |
  | no result message | error | `no_result` |
  | `catch` | error | `exited_<code>` / `signal_<SIG>` / `query_failed` (below) |
  | `withDeadline` (`deadline.ts`) in turn/share | error | `deadline` (already `reason: "deadline"`) |

- **Child exit (OB-113 adapter half).** `sdk.mjs` `getProcessExitError(e,t)` builds `Error("Claude Code process exited
  with code <n>. stderr: <tail ≤2048>")` with attached fields `errorClass: "process_exited_nonzero"`, `exitCode`, or
  `errorClass: "process_killed_by_signal"`, `signal` (validated `/^SIG[A-Z0-9]{1,8}$/`, else `"unknown"`), plus
  `telemetryMessage`. The message carries stderr text → **never log it**; derive the word from
  `errorClass`/`exitCode`/`signal` (e.g. `exited_137`, `signal_SIGKILL`). That attachment is a minified-code reading
  (helper `hn`), so the plan must assert it in a test with a fake error shaped the same way and fall back to
  `query_failed`. `Options.stderr?: (data: string) => void` exists (`sdk.d.ts`) but is undocumented beyond „debugging”;
  the exit-error fields already cover `killed`/`enospc`-like cases only by exit code, so recommend `errorClass` first and
  a bounded stderr classifier (`ENOSPC`, `ENOMEM`, `EACCES` fixed tokens only) as optional.
- **Store errors in a turn (OB-115).** `turn.ts` `execute` and `share.ts` `execute`: `catch {}` around `settleStale`
  (share also `settleStaleShares`), `chatAvailability`, `readThread` → refusal `unavailable`, logged only as
  `refused reason=unavailable`. Fix: the catch keeps the error and logs it once with ` | Name CODE`
  (`describeDbError`). Uncaught writes (`createThread`, `appendUserMessage`, `startAssistantMessage`,
  `finishAssistantMessage`, `setPause`; share `createShare`, `finishGeneration`, `setPause`) propagate to the routes'
  `.catch` (`chat/route.ts`, `share/route.ts`) and are already logged with ` | Name CODE`.
- **Share limit ordering (share follow-up bullet 2).** `share.ts` limit path calls `fail("limit")`
  (`finishGeneration` → `generation_failed`) **before** `setPause`; a throw in the first leaves no pause. `turn.ts`
  does `finish` then `setPause` too. Recommend `setPause` first in both (`db/chat.ts` `setPause` upserts `chat_pause`
  id=1, creating `chat.db` if absent).
- **Auth (OB-116).** `turn.ts` `case "auth"` → `finish("error","auth")`, emit `error auth`; share `fail("auth")`. No
  pause, no persisted state. Readiness cannot know a token was revoked without spending a model call, so a readiness
  word is not available cheaply. Recommendation: (1) the turn line carries `reason=auth cause=<word>`; (2) a distinct UI
  state (G2); (3) **no** auto-pause and no readiness word; the Friday escalation of `chat_turn=error reason=auth` is
  left as an open question (it needs the wrapper to read the portal journal, a new mechanism). This keeps the migration
  verdict: no auth state persists.
- **`portalLog` (S-06 #11 no-dedup bullet).** `src/core/portal/log.ts` `portalLog(event, {detail, tail, error,
  dedupKey}, deps)`; dedup key `dedupKey ?? line`, 60 s window, 256 keys. Unique-key callers: `turn.ts` `logTurn`,
  `share.ts` `logShare`, both routes' catch, `src/app/sources/actions.ts` `logEvent` (`${event}#${++events}`), share
  `logSend`. A `{ dedup: false }` option replaces these and stops event lines from filling the 256-key map.

### B. Readiness: chat reason, binary, `chat.db`/`share.db` probes (OB-114, OB-143)

- `src/core/portal/readiness.ts` `checkReadiness` line order: `ready=`, `config=`, `db=`, `smtp=`, `engineLines`
  (`engine_db=`, `runs_db=`), `chatLine` (`chat=<enabled|disabled|fake>`, throw → `chat=disabled`),
  `sourcesChannelsLine`. `ready = configOk && db.ok && smtp.ok`; the portal itself names only config problems; the
  shell parsers build `problems=` from `config=`, `db=`, `smtp=` only.
- `src/core/chat/guards.ts` `chatMode` returns `disabled` for three causes in this order: `ANTHROPIC_API_KEY` set →
  `api_key`; token empty → `no_token`; `resolveClaudeExecutable` (`claude-bin.ts`) null → `no_binary`. Because the
  token check comes first, an image without the binary shows `no_token` while dark — so the binary must be reported
  independently (`bin=found|missing`) for `image-smoke.sh` to catch a broken image **before** deploy (CI job `image`),
  which is cheaper and rollback-safe compared with a `prod-verify` exit 1. `chatAvailability` returns the same reason in
  its `disabled` refusal (G3).
- **Probes.** No read-only opener exists for `chat.db`/`share.db`: `db/chat.ts` `readHandle` and `db/share.ts`
  `readHandle` return null when absent, else open read-write through `openDatabase` (migrating). Reuse
  `readiness.ts` `probeReadOnly(path, migrationsDir)` (as `runs_db`) with `existsSync` first → `absent`; open and close
  per call rather than `readOnlyHandle` (avoids a second cached handle beside the writer's). Caveat: `openReadOnly`
  requires an exact `user_version`, so after a future `chat-migrations/0002` deploy the probe says `DB_TOO_OLD` until the
  first write migrates — the Friday rule must treat `DB_TOO_OLD` as no alarm (same reasoning as
  `2026-11-15-portal-audit-fixes/plan.md` for `engine_db`).
- **Tests pinning the body:** `src/core/portal/readiness.test.ts` (exact arrays and `.at(-2)` positions),
  `scripts/image-smoke.sh` (anchored regex ending `chat=disabled sources_channels=disabled$`),
  `tests/e2e/portal-readiness.anon.spec.ts` (exact array incl. `chat=fake`), `tests/e2e/portal-sources.spec.ts`
  (tolerant). Appending lines after `sources_channels=` breaks the `.at(-2)` assertions; placing `chat_db=`/`share_db=`
  right after `runs_db=` keeps `chat=`/`sources_channels=` last two (recommendation).

### C. `deploy/` (OB-143) and the rollback story

- **Wrapper** `deploy/systemd/ai-digest-run.sh` `portal_ready`: `case` on each body line; `engine_db=*`/`runs_db=*`
  set `PORTAL_ENGINE_DB`/`PORTAL_RUNS_DB` (first word, non-word → `other`); unknown lines are dropped. `portal_line`
  prints `run: mode=check engine_db=<w> runs_db=<w>` when `ready != unknown`; `mode_check` does `check_fail engine-db`
  unless `ok|unknown`. Add `chat_db=*|share_db=*` arms (globals init `unknown` in `mode_check` and `portal_line`), a
  `chat=*` arm capturing `reason=`/`bin=`, extend the check line, and `check_fail chat-db|share-db` unless
  `ok|absent|unknown|DB_TOO_OLD`, `check_fail chat-config` when `reason=api_key` or `bin=missing` (recommendation, Open
  Question 2; `reason=no_binary` implies `bin=missing`, `reason=no_token` alone never alarms). Reason tokens fit `record-run`'s `^(?!sk-)[a-z0-9-]{1,40}$`. `notify-failure` needs no
  change (fixed intro + journal).
- **`deploy/ops/ad-ops-root`**: `portal_ready` reads only `ready=`, `config=invalid problems=`, `db=*` (`db=*` is
  anchored at line start, so `chat_db=` does not match); `cmd_runs` sed already passes `chat_turn=`, `chat_db=`,
  `share_generate=`, `share_send=`, `share_db=`, `source_add`, `source_remove`, `sources=`. **No change needed**; the
  stale comment above `cmd_runs` may be corrected only if a phase edits it (then the conditional OB-119 `run_active=` and
  portal-audit-fixes F4 ride along per `change.md`).
- **Fixtures**: `deploy/readiness-fixtures.ts` `READINESS_FIXTURES` (`{name, lines, ready, problems}`), consumed by
  `deploy/systemd/ai-digest-run.test.ts` („shared fixture: %s”, with an `engineAlarm` regex
  `/^(engine_db|runs_db)=(?!ok\b)\S/` that must learn the new alarm rule) and `deploy/ops/ad-ops.test.ts`. Add: old body
  (no new lines), `chat=disabled reason=no_token bin=found`, `chat_db=SQLITE_CORRUPT`, `share_db=absent`, each with
  `ready=yes problems=none`. Friday reason tests sit beside the `engine_db` cases in `ai-digest-run.test.ts`.
- **`scripts/prod-verify.sh`**: reads `portal_problems` only when `portal_ready` is not `yes|unknown|unsupported`;
  every token off its external list is `image_fault` (exit 1 → rollback). Keeping the new facts out of `problems=` means
  no change and no risk of rolling back the deploy that introduces them (precedent: `2026-11-15-portal-audit-fixes`
  plan, „Rejected: flipping `ready=`”).
- **Rollback story.** New image + old parsers (before reinstall): unknown lines dropped, no alarm, nothing breaks.
  Old image (rollback) + new parsers: no `chat_db=`/`share_db=` lines → `unknown`, no alarm; old `chat=disabled` with no
  `reason=` → treat as `unknown` reason, no alarm. New parsers reach the server only by the maintainer's reinstall
  (`deploy/README.md` § 15: after `prod-verify <merge sha>` exits 0, never right after a rollback, Saturday–Wednesday
  after 09:00); README § 15 already says reinstall before adding `CLAUDE_CODE_OAUTH_TOKEN` (S-05 note) → **[human] row**:
  reinstall after the verified deploy, then the token. README §§ 15/16 document the new check words and readiness lines.

### D. Share core (OB-135, OB-136, OB-138 server half; share follow-up bullet 1)

- **nodemailer 10.5.0** (ESM `dist`; types ship in the package): `smtp-connection/index.js` `_actionRCPT` pushes a
  non-2xx address to `envelope.rejected` and an `EENVELOPE` error (`command: 'RCPT TO'`, `recipient`, `responseCode`) to
  `rejectedErrors`; `_envelopeError` returns null when `accepted.length > 0`, so DATA proceeds; `send` resolves
  `{accepted, rejected, rejectedErrors?, response, messageId, envelope}`. All rejected → throws `"Can't send mail - all
  recipients were rejected"` `EENVELOPE` with `rejected`, `rejectedErrors`, `responseCode`, `permanent`. `pending` is
  LMTP only. Types: `smtp-transport/index.d.ts` `SMTPSentMessageInfo` (`accepted`, `rejected`). Probe output (worker B):
  `accepted:["ok@x.io"], rejected:["bad@x.io"], rejectedErrors[0].responseCode: 550`. `err.message`/`response` quote
  the address → only `Name CODE` and counts may be logged (OB-141's `smtp=<code>` can ride on `responseCode`, a number).
- **`src/core/share/operations.ts` `sendShare`**: settle, read, field checks, transport config, compose — all before
  `beginSend`; then `createTransport`, `sendMail`; `info` cast to `{ messageId?: string } | null`. Certain failure
  (`isCertainlyUndelivered`, `CERTAIN_CODES` in `src/core/mail/smtp.ts` incl. `EENVELOPE`) → `finishSend(draft,
  send_failed)`; other throw → `finishSend(uncertain)`; success → `finishSend(sent)` (store error → `uncertain`).
  `MailTransport.sendMail` (`smtp.ts`) returns `Promise<unknown>`.
- **OB-136 paths that leave `sending` and answer `failed`:** (a) `createTransport` throws → outer catch; (b)
  `finishSend(draft)` throws in the certain branch → outer catch logs `failed` instead of the SMTP outcome; (c)
  `transport.close()` throwing in `finally` after a successful send → `failed` although delivered (only when the
  transport was created here). `settleStaleShares` (`db/share.ts`, `SENDING_STALE_MS` 10 min) later makes the row
  `uncertain`. Fix: create the transport before `beginSend` (no row change on failure), guard each `finishSend` so the
  result reflects the SMTP outcome, and make `close` best-effort.
- **Partial send without migration** (above). `db/share.ts` `finishSend` widens to accept `reason` and the accepted
  list on `sent`. Side effects of rewriting `recipients`: `recentRecipients` (reads `status='sent'` rows) stops
  suggesting rejected addresses — desired; the previous image reads `reason` only for `generation_failed`, so it shows a
  partial row as plain sent (acceptable rollback degradation). `SendResult` gains `{ status: "partial"; messageId;
  accepted: n; rejected: string[] }` (addresses go to the owner's own UI only, never to a log).
- **`saveShareDraft`** catch logs `share_db=error | Name CODE` and returns `{status:"closed"}` → add `{status:"error"}`.
- **`src/app/items/[id]/share/actions.ts` `context()`** calls `readShare`/`readItem` without a try; `previewAction`'s
  caller `.then` has no catch → unhandled rejection. Fix: try + `share_db=error` line + a typed `unavailable` result.

### E. Client and routes (OB-117, OB-116 UI, OB-137, OB-138 UI; G1–G7)

- `src/app/items/[id]/chat/use-chat-stream.ts` `start`: `!res.ok` → `end = "error"`; `paused`/`error` frames read
  neither `reason` nor `until`. `src/app/items/[id]/share/use-share-stream.ts`: same `!res.ok` handling (401 not told
  apart); its frames already map `reason` (`share-composer.tsx` `REFUSAL_TEXT`). Routes `chat/route.ts`,
  `share/route.ts` `POST` answer 401/404/413/415/400 as JSON and log none; recommend a `chat_request=<status_word>` /
  `share_request=` line only for 413/415/400 (401 is normal session expiry; log nothing) — optional, low cost.
- `share-composer.tsx` `send` catch → „Nie udało się wysłać wiadomości. Szkic i adresy zachowano.” with no refresh
  (OB-137); autosave `void saveDraftAction(…).then(…)` with no `.catch`; any status other than `saved` blanks the status
  line (OB-138).
- `src/core/chat/e2e-query.ts`: markers `[e2e:limit]` (rejected event) and `[e2e:error]` (500) for chat only; the share
  branch returns first, so share cannot script limit/auth. Add `[e2e:warning]` (an `allowed_warning` event then an
  answer: the browser-level proof of OB-111) and `[e2e:auth]`. `tests/e2e/support/smtp-sink.ts` has no `onRcptTo`;
  add a reject rule for one marker address for an E2E partial-send spec. Unit-level: `src/core/share/operations.test.ts`
  `fakeServer()` already has `mode.rcptReject` (all); a per-address reject is a one-line `onRcptTo` change.

**DESIGN-GAPs (nearest copy, proposed Polish wording, each marked `DESIGN-GAP` in code):**

| Gap | Nearest existing copy | Proposed wording |
|---|---|---|
| G1 chat live refusal per reason | `availability-copy.ts` `stateBlock` (run_active, window „(do X)”, paused „(do X)”, budget, unavailable); share `REFUSAL_TEXT.busy` | reuse those sentences verbatim with `until` formatted as in `stateBlock`; `busy`: „Trwa inna odpowiedź modelu. Spróbuj za chwilę.”; `invalid`: reuse „Nie udało się dokończyć odpowiedzi.” |
| G2 token rejected | none | DESIGN-GAP: „Rozmowa niedostępna: subskrypcja odrzuciła token portalu.” |
| G3 disabled with reason | `stateBlock` disabled „Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.” (default, `no_token`) | DESIGN-GAP: `api_key` „Rozmowa niedostępna: portal ma ustawiony klucz API zamiast subskrypcji.”; `no_binary` „Rozmowa niedostępna: w obrazie portalu brakuje programu Claude.” |
| G4 session expired (401) | none needed | redirect to `/login?next=<current path>` (the proxy's pattern) |
| G5 partial send | sent block „Przekazano do wysyłki” + „Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie dostarczenia.” | DESIGN-GAP: „Przekazano do wysyłki do {a} z {n} adresów. Serwer odrzucił: {lista}.” (after refresh, without the list: „Serwer odrzucił część adresów.”) |
| G6 action failed after send | uncertain block „Nie wiadomo, czy wiadomość wyszła” + „Sprawdź skrzynkę, zanim wyślesz ponownie.” | reuse after `router.refresh()`; if the refreshed row is still `draft`, keep the existing `failed` sentence |
| G7 draft not saved | none | DESIGN-GAP: „Nie zapisano szkicu. Zmiany są tylko w tej karcie.” |

### F. Sources journal (OB-125, OB-126 journal half, OB-128; S-06 #11 mapping bullet)

- `src/app/sources/actions.ts` `addSourceAction`/`removeSourceAction`: bare `catch {}` → `result=failed kind=unknown`;
  `logEvent` builds `portalLog(event, { detail, dedupKey })` with no `error`. `src/core/sources/operations.ts` `fail`
  and `removeSource` catches return `{ status: "failed", detail: clean(message(e)) }` (free text). Fix: `failed`
  results carry the error (or a precomputed `Name CODE` via `describeDbError`) and the action logs it as the ` | ` tail;
  `detail` stays for the CLI only.
- **OB-126**: `addSource` blog branch `catch (e)` (non-`BlockedAddressError`) → `temporary` with `detail`; the channel
  branch likewise. `src/core/blogs/http.ts` `transportTags(err)` gives `<Name> <code> <syscall>` tags of the cause chain;
  map to a fixed `cause=dns|timeout|tls|refused|reset|other` (or `http_<n>` for the retryable statuses `feed-check.ts`
  reports) on the `source_add result=temporary` line. UI copy unchanged (owner row 4.7).
- **OB-128**: `src/core/status/sources.ts` `readSourceStates`: YAML failure → `unavailable reason=sources_<word>` with
  **no log**; `readOnlyHandle` failure → `statesKnown: false` with no log; `withReadPass` without `log` logs only
  unclassifiable errors — **and rethrows them** (`read-only.ts` `withReadPass`), so `readSourceStates`' „Never throws”
  doc is false on that path (new observation). `dashboard.ts` logs `engine_db=<state> code=` via `report` and its own
  `sourcesReason`; `items.ts` `yamlSources` logs `sources=<word>`. Recommend one shared helper (e.g. in
  `src/core/status/`) „load the effective sources list, or log `sources=<word>` and answer the word”, used by the three
  readers, plus an `engine_db=` line for the handle failure and a try around the pass. `src/app/sources/page.tsx`
  renders `EngineState kind="unavailable"` and drops `reason` (no new copy; journal fix only).

## Code References (file + symbol)

- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` — `SDKRateLimitEvent`, `SDKRateLimitInfo`, `Options.stderr`, `SDKAssistantMessageError`
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs` — `getProcessExitError` (`errorClass`, `exitCode`, `signal`)
- `src/core/chat/agent.ts` — run loop `rate_limit_event` branch, `limit`, `parseResetsAt`, `ChatOutcome`, `API_KEY_SOURCES`, `AUTH_ERRORS`
- `src/core/chat/agent.test.ts` — `it.each` „ends on a %s rate_limit_event as limit…”, „ignores an allowed rate_limit_event”
- `src/core/chat/turn.ts` — `execute`, `logTurn`, `case "auth"`, limit path (`finish` + `setPause`)
- `src/core/chat/share.ts` — `runShareGeneration`, `execute`, `logShare`, limit path (`fail("limit")` before `setPause`)
- `src/core/chat/guards.ts` — `chatAvailability`, `chatMode`; `src/core/chat/claude-bin.ts` — `resolveClaudeExecutable`
- `src/core/chat/e2e-query.ts` — `[e2e:limit]`, `[e2e:error]`, share branch
- `src/core/db/chat.ts` — `ChatReason`, `readHandle`, `readPause`, `setPause`; `src/core/db/chat-migrations/0001*.sql` `chat_pause`
- `src/core/db/share.ts` — `readHandle`, `beginSend`, `finishSend`, `recentRecipients`, `settleStaleShares`; `src/core/db/share-migrations/0001_shares.sql`
- `src/core/share/operations.ts` — `sendShare`, `logSend`, `saveShareDraft`, `SendResult`; `src/core/mail/smtp.ts` — `MailTransport`, `CERTAIN_CODES`
- `src/core/share/operations.test.ts` — `fakeServer()` `mode.rcptReject`
- `src/core/portal/log.ts` — `portalLog`, `describeDbError`
- `src/core/portal/readiness.ts` — `checkReadiness`, `chatLine`, `engineLines`, `probeReadOnly`, `dbWord`, `sourcesChannelsLine`; `readiness.test.ts`
- `src/core/db/read-only.ts` — `readOnlyHandle`, `withReadPass` (logs and rethrows unclassifiable errors)
- `src/core/status/sources.ts` — `readSourceStates`; `dashboard.ts` — `report`, `sourcesReason`; `items.ts` — `yamlSources`
- `src/core/sources/operations.ts` — `addSource` (`fail`, blog/channel `temporary`), `removeSource`; `src/core/blogs/http.ts` — `transportTags`
- `src/app/sources/actions.ts` — `addSourceAction`, `removeSourceAction`, `logEvent`; `src/app/sources/page.tsx`
- `src/app/items/[id]/chat/` — `use-chat-stream.ts` `start`, `chat-pane.tsx` `END_ANNOUNCEMENT`, `status-copy.ts` `statusLine`, `availability-copy.ts` `stateBlock`
- `src/app/items/[id]/share/` — `share-composer.tsx` (`send`, autosave, `REFUSAL_TEXT`, `sendProblem`, sent/uncertain blocks), `actions.ts` `context`, `use-share-stream.ts`
- `src/app/api/items/[id]/chat/route.ts`, `src/app/api/items/[id]/share/route.ts` — `POST`, `.catch` log
- `deploy/systemd/ai-digest-run.sh` — `portal_ready`, `portal_line`, `mode_check`, `check_fail`; `ai-digest-run.test.ts`
- `deploy/ops/ad-ops-root` — `portal_ready`, `cmd_status`, `cmd_runs`; `deploy/ops/ad-ops.test.ts`
- `deploy/readiness-fixtures.ts` — `READINESS_FIXTURES`; `scripts/image-smoke.sh` readiness regex; `scripts/prod-verify.sh` problem classification
- `tests/e2e/portal-readiness.anon.spec.ts`, `tests/e2e/item-chat.spec.ts`, `tests/e2e/team-summary-share.spec.ts`, `tests/e2e/support/smtp-sink.ts`

## Architecture Insights

- Readiness lines are a two-tier contract: `ready=`/`problems=` drive `prod-verify` (rollback) and must only change with
  a matching allowlist; everything else is informational and alarmed only by the Friday check. New facts belong in the
  second tier, with `unknown` (absent line) never alarming — the pattern of `engine_db=`/`runs_db=`.
- Fixed-vocabulary logging: errors are rendered by `describeDbError` (name + code). Any new cause word must be a closed
  set in code (enum or regex-validated SDK enum), never derived from message text — `ChatOutcome.reason`, nodemailer
  `message`/`response`, SDK exit `message` (stderr tail) and `operations.ts` `detail` all carry free text.
- One adapter, two callers: `agent.ts` serves chat and share, so OB-111/OB-112 fixes land once; `turn.ts`/`share.ts`
  duplicate the execute/log shape and should get the same change in the same phase.

## Historical Context (from prior changes)

- `context/archive/2026-11-15-portal-audit-fixes/plan.md` — `engine_db=`/`runs_db=` informational, Friday alarms on
  them; „Rejected: flipping `ready=`” (old parsers → `problems=unknown` → rollback); a missing fact is `unknown`, never
  an alarm. Supported and reused here.
- `context/archive/2026-11-15-item-chat/plan.md` — `chat=` never changes `ready` or HTTP status. Supported.
- `context/archive/2026-11-16-portal-sources/plan.md` — `sources_channels=` informational. Supported.
- `context/archive/2026-11-13-portal-login-readiness/follow-ups/review-fixes.md` „Two readiness parsers kept in step by
  hand” (Trigger: any readiness body change) — fires; both parsers are covered by the shared fixtures
  (`2026-11-13-portal-readiness-classify`). This slice adds fixtures; `ad-ops-root` itself needs no code change.
- `deploy/README.md` § 15 S-05 note — reinstall before the token; supported, becomes this slice's [human] row.
- `change.md` claim „item-chat F6 closed” — not re-checked here (outside the workers' questions); left as recorded.

## Related Research

- `context/archive/2026-11-15-portal-audit-fixes/research.md` (worked example, readiness classification)
- `context/archive/2026-11-15-item-chat/research.md`, `context/archive/2026-11-16-team-summary-share/research.md`

## Proposed phase shape for `/10x-plan` (6 coarse phases)

| # | Phase | Findings | Driver | Touches UI / routes |
|---|---|---|---|---|
| 1 | Pre-token gate core: pause only on `rejected` with `limit_status/limit_type/until` words; `sendShare` reads `accepted`/`rejected`, `partial` result, `finishSend` widened, `share_send=partial` line | OB-111, OB-135 (core) | tdd (fake `query`, per-address `onRcptTo` reject) | no |
| 2 | Chat/share cause words and store errors: `ChatOutcome.cause`, child-exit word, `logTurn`/`logShare` with cause and `| Name CODE`, store-error catches, `setPause` first, `portalLog` no-dedup option | OB-112/F5, OB-113 half, OB-115, OB-116 (line), S-06 #11 bullet 1 | tdd | no |
| 3 | Share state transitions and actions: transport before `beginSend`, guarded `finishSend`, best-effort close, `saveShareDraft` `error`, `context()` try | OB-136, OB-138 (server), share follow-up bullet 1 | tdd | Server Actions only (`share/actions.ts`) |
| 4 | Sources journal: failed results carry the error, `temporary cause=`, shared sources loader with `sources=` line, `readSourceStates` never throws | OB-125, OB-126, OB-128, S-06 #11 bullet 2 | tdd | Server Actions (`sources/actions.ts`); no rendered change |
| 5 | Client states: both stream hooks read `reason`/`until`, 401 → `/login`, auth state, disabled reason, partial-send block, refresh after a failed send, draft-not-saved; e2e fake markers `[e2e:warning]`/`[e2e:auth]`, sink per-address reject; E2E specs for warning-continues, partial send, 401 | OB-117, OB-116 UI, OB-114 UI, OB-135 UI, OB-137, OB-138 UI; G1–G7 | impl (UI) then e2e (browser risks) | **yes** — chat pane, share composer; `Full e2e in phase gate: yes`; visual gate |
| 6 | Readiness and Friday check: `chat=… reason= bin=`, `chat_db=`/`share_db=` probes, wrapper arms + alarms, fixtures, image-smoke regex, body-pinning tests, README §§ 15/16; [human] reinstall after the verified deploy and before the token | OB-114, OB-143 | impl | **yes** — route `/api/health/ready` body; `Full e2e in phase gate: yes` (`portal-readiness.anon.spec.ts`) |

Phase 5 may be split by the plan into an impl phase and an e2e phase (one-risk-at-a-time), giving 7; keep it at 6 if
the e2e specs ride in phase 5's gate.

## Open Questions (for `/10x-plan`; recommendations given, none blocking)

1. **Auth escalation channel (OB-116).** Recommend journal cause + UI state only in this slice; the Friday reading of
   `chat_turn=error reason=auth` needs a journal read in the wrapper (new mechanism) — defer with a Trigger „first
   `reason=auth` in `ssh ad-ops runs`”. Would change: the owner wanting an alarm mail on token revocation.
2. **`chat-config` alarm scope.** Recommend alarm on `reason=api_key` or `bin=missing` only when a token is set; the
   readiness line would need `token=set|unset` (presence only) for the wrapper to know — or alarm on `bin=missing`
   unconditionally (image fault regardless of token). Recommend the latter: simpler and also caught by `image-smoke.sh`.
3. **Partial-send persistence.** Recommend `recipients` = accepted addresses + `reason='partial'`; rejected list only in
   the action result. Would change: the owner wanting the rejected list visible after a refresh (then a migration
   `share-migrations/0002` and the backup follow-up ride along).
4. **PRD wording.** PRD v2 § Business Logic Changes („bliski wyczerpania”) contradicts the owner decision; record it in
   the plan and leave the PRD to its skill.
5. **SDK exit-error fields** are read from minified code; the plan's test must pin the shape and fall back to
   `query_failed` when absent.
