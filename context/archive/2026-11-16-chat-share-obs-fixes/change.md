---
change_id: chat-share-obs-fixes
title: Poprawki z audytu czatu, źródeł i podsumowania przed włączeniem tokenu czatu
status: archived
created: 2026-11-16
updated: 2026-11-16
archived_at: 2026-11-16T20:31:33Z
---

## Notes

**Non-roadmap fix slice** (no roadmap row, no roadmap status edit). Run `2026-11-16-chat-share-fixes`, its only slice
(`fix:chat-share-obs-fixes`), branch `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` (the S-05 merge).
Production runs `8603f6f` per the run memory (not re-read here: no server contact in this step); chat and share are
dark there (no `CLAUDE_CODE_OAUTH_TOKEN` in `portal.env`, so `chat.db`/`share.db` do not exist); `/sources` is live.

Source (verbatim): audit 2026-11-16_0609 (PR #81): CRITICAL OB-111, OB-135 and every HIGH finding in the three areas
chat (S-04), portal sources (S-06), team summary/share (S-05), plus cross-cutting HIGH findings that touch those flows
(e.g. readiness/journal visibility of chat/share). MEDIUM/LOW are out of scope (list them as deferred).

- Report: `context/audits/observability/2026-11-16_0609-item-chat-portal-sources-team-share.md` on branch
  `docs/observability-audit-2026-11-15-obsfix4-s04-s06-s05` (PR #81, not merged; read with `git show <branch>:<path>`,
  never checked out). Audited `8603f6f`, findings OB-111–OB-146.
- Owner decisions 2026-11-16 (PR #82, branch `docs/human-decisions-2026-11-16`, rows S-04 3.8 / 5.7, S-06 3.6 / 3.7 /
  4.7 / 4.8, S-05 4.5 / 5.7): the token goes into `portal.env` only **after** this slice; chat must **not** pause on a
  mere `allowed_warning`, only on a real limit; plain-text answers, no thread delete, budget 30/day, share caps 10
  recipients / 10 sends, EN default all stay; **no `YOUTUBE_API_KEY` in the portal** (channel adds stay CLI-only).

**Owner goal / outcome:** on the day the owner sets the token, (1) a usage warning never pauses chat, a real limit
pauses it with its type and end in the journal; (2) a share mail some recipients did not get never reads as fully sent;
(3) every chat, share and `/sources` failure leaves one `portal:` line with a fixed cause word or ` | Name CODE`
(never a value, address, question, answer or message — test-plan risk #7), and the UI names the state instead of
„Nie udało się…”; (4) readiness, `prod-verify` and the Friday check can tell „chat disabled because …” and a broken
`chat.db`/`share.db` from „fine”.

### Finding table (re-verified in the code on `feat/chat-share-obs-fixes` at `8603f6f`, 2026-11-16)

| Audit finding | Repo now (file + symbol, verified) | In scope? | Correction to the audit |
|---|---|---|---|
| **OB-111** CRITICAL `allowed_warning` pauses chat for days | `src/core/chat/agent.ts` `runChat…` loop: `m.type === "rate_limit_event"` → `if (m.rate_limit_info.status !== "allowed") return limit(…)`; `agent.test.ts` case `["allowed_warning", …]` pins the behaviour; `turn.ts` `logTurn` logs only `reason=limit` | **In** (owner decision: pause only on `rejected`) | none; the test that pins the wrong behaviour must be inverted, and the share path (`src/core/chat/share.ts`) uses the same adapter, so it is fixed by the same line |
| **OB-135** CRITICAL partial RCPT reject reads as sent | `src/core/share/operations.ts` `sendShare`: `info` typed `{ messageId?: string }`, only `info.messageId` read; `done("sent", …)` → `share_send=sent recipients=<n>` | **In** | nodemailer behaviour on partial RCPT (`info.rejected`) is the auditor's static reading; the plan proves it against the local `smtp-server` (dev dependency) |
| OB-112 SDK cause dropped (`reason=error`) | `src/core/chat/turn.ts` `logTurn(status, reason)` (detail only `reason=<word>`); `agent.ts` `ChatOutcome.reason` free text never logged; `src/core/chat/share.ts` `logShare` same | **In** | the cause word must be a fixed vocabulary (`deadline`, `no_result`, `query_failed`, `api_status=<n>`, …) derived from the outcome, never `ChatOutcome.reason` text itself (it carries API detail text) |
| OB-113 OOM / ENOSPC / pids of the `claude` child invisible | `agent.ts` passes no `stderr` option (SDK `Options.stderr?: (data: string) => void` exists in `sdk.d.ts`); `catch (err)` → `query failed: <message>`; `deploy/systemd/ai-digest-run.sh` `PORTAL_FLAGS` `--memory 1g`, tmpfs `/home/node` 64m | **In, adapter half** | in scope: a bounded stderr tail classified into a fixed word (`killed`, `enospc`, `spawn`, …), never the text; **deferred**: the Friday read of cgroup `memory.events` `oom_kill` (a `deploy/` probe of a live container, its own design) |
| OB-114 `chat=disabled` means three things | `src/core/chat/guards.ts` `chatAvailability` (`ANTHROPIC_API_KEY` set → `disabled`; no token or `binary === null` → `disabled`) and `chatMode`; `claude-bin.ts` `resolveClaudeExecutable` (every catch → null); `src/core/portal/readiness.ts` `chatLine` (catch → `chat=disabled`) | **In** | none; `no_binary` with a token is an image problem: research decides whether `prod-verify` classifies it (exit 1) or only the line distinguishes it |
| OB-115 store failures in a turn flatten to `refused reason=unavailable` | `turn.ts` `execute`: `catch {}` around `settleStale`, `chatAvailability`, `readThread`; `found.state !== "ok"` → `unavailable`; `share.ts` `execute` same four sites | **In** | none |
| OB-116 revoked token: no state, no alarm | `turn.ts` `execute` `case "auth"` → `emit({ type: "error", reason: "auth" })`; `src/app/items/[id]/chat/status-copy.ts` `statusLine("error")` generic | **In** | the escalation channel (readiness word vs Friday) is a research question; the UI half is a DESIGN-GAP (below) |
| OB-117 client ignores `reason` / HTTP status | `src/app/items/[id]/chat/use-chat-stream.ts` `start`: `!res.ok` → `end = "error"`; frames `paused`/`error` read without `data.reason`/`until`; routes `chat/route.ts`, `share/route.ts` `POST` answer 401/413/415/400 through `json(…)` without a log line | **In** | **corrected**: `src/app/items/[id]/share/use-share-stream.ts` already reads `data.reason` and `share-composer.tsx` `endText` maps it (`REFUSAL_TEXT`); the share half is only the HTTP status (401 → `/login`) |
| OB-125 `/sources` `failed` without cause | `src/app/sources/actions.ts` `addSourceAction`/`removeSourceAction` `catch {}` → `result=failed kind=unknown`; `src/core/sources/operations.ts` `fail` keeps `detail` (free text) only; `removeSource` `catch` same | **In** | the failed result must carry the error object (or a `Name CODE`), never `detail` text, into `portalLog({ error })` |
| OB-126 permanent transport cause shown as „chwilowo” | `operations.ts` `addSource` blog branch `catch (e)` → `{ status: "temporary", detail: clean(message(e)) }`; `transportTags` exists in `src/core/blogs/http.ts`/`feed-check.ts` but is not used here | **In, journal half** | UI copy stays (owner accepted the S-06 DESIGN-GAP copy, row 4.7); the line gains `cause=dns|timeout|tls|http-<n>` |
| OB-127 YouTube key/quota → `temporary` | `operations.ts` channel branch `YouTubeError` non-`channel_not_found` → `temporary`; `readiness.ts` `sourcesChannelsLine` presence only | **Dropped** | owner decision 2026-11-16 (S-06 row 3.6): no `YOUTUBE_API_KEY` in `portal.env`, so the portal always answers `unavailable`/`no_key` before any YouTube call; the CLI `src/core/run-add-source.ts` `case "temporary"` prints `Error: <detail>`, which already carries `HTTP <n> (<reason>)` from `youtube/client.ts`. Reopen when the key is allowed in the portal |
| OB-128 `/sources` read failures silent | `src/core/status/sources.ts` `readSourceStates`: `catch (e)` → `unavailable reason=sources_<word>` with no log; `withReadPass(handle, …)` without `log`; `src/app/sources/page.tsx` renders `EngineState kind="unavailable"` and drops `reason` | **In** | none; one shared „load sources or log `sources=<word>`” helper for `dashboard.ts`, `items.ts`, `sources.ts` (follow-up S-06 #11 names the same duplication) |
| OB-136 a throw after `beginSend` leaves the row `sending` | `operations.ts` `sendShare`: `createTransport(cfg.config)` and `finishSend(…draft…)` inside the outer `try` → outer `catch` logs `share_send=failed` (possibly with the SQLite error instead of the SMTP one), row stays `sending` until `settleStaleShares` makes it `uncertain` | **In** | none |
| OB-137 action failure after send reads „not sent” | `src/app/items/[id]/share/share-composer.tsx` `send` `catch` → „Nie udało się wysłać wiadomości. Szkic i adresy zachowano.”, no `router.refresh()` | **In** | reuse the existing uncertain block copy („Nie wiadomo, czy wiadomość wyszła”) after a refresh instead of new copy where it fits |
| OB-138 autosave failure invisible | `share-composer.tsx` autosave `void saveDraftAction(…).then(…)` with no `.catch`; `operations.ts` `saveShareDraft` `catch (e)` → `portalLog("share_db=error", { error: e })` then `{ status: "closed" }` | **In, UI + result half** | **corrected**: the journal half already exists (`share_db=error` with ` | Name CODE`); missing is a distinct `error` result and the visible „not saved” state |
| OB-143 (medium, „high po włączeniu”) no `chat.db`/`share.db` probe in readiness / Friday | `readiness.ts` `checkReadiness` lines: config, `portal.db`, SMTP, `engineLines`, `chatLine`, `sourcesChannelsLine`; no `chat_db=`/`share_db=`; `deploy/systemd/ai-digest-run.sh` `portal_ready` parses only `engine_db=`/`runs_db=` | **In** (cross-cutting, see decisions) | none; the audit's own § 6 puts it in the pre-token gate with OB-114 |

**Count in scope:** 15 findings — CRITICAL OB-111, OB-135; HIGH chat OB-112, OB-113 (adapter half), OB-114, OB-115,
OB-116, OB-117; sources OB-125, OB-126 (journal half), OB-128; share OB-136, OB-137, OB-138; cross-cutting OB-143.
**Dropped:** OB-127 (owner decision, reason above).

### Deferred (MEDIUM/LOW, out of scope by the step's rule)

| Finding | Severity | Ride-along condition |
|---|---|---|
| OB-118 run-active marker write/read fail-open | medium | none |
| OB-119 `run_active=stale` filtered out of `ad-ops runs` | medium | **conditional**: if a phase edits `deploy/ops/ad-ops-root` `cmd_runs` anyway, add `run_active=` (one word) |
| OB-120 deadline/orphan `claude` process | medium | the OB-112 cause vocabulary will include `deadline`; the orphan part stays deferred |
| OB-121 settle counts ignored, settle only on page entry | medium | none |
| OB-122 Stop vs disconnect indistinguishable | medium | none |
| OB-123 success events share the 20-line window, random `dedupKey` | medium | partly: the no-dedup option of follow-up S-06 #11 (below) |
| OB-124 `share.db` failure logged as `chat_db=error` in `chat-props.ts` | low | none (follow-up „store errors outside the typed results” bullet 3 stays) |
| OB-129, OB-130, OB-131, OB-132, OB-133 (sources cause mapping, lock, store switch, writable store) | medium | OB-126's cause word may cover part of OB-129/OB-130 journal side |
| OB-134 sources small inconsistencies | low | none |
| OB-139, OB-140, OB-141 (share store/finish/refusal causes, SMTP `responseCode`) | medium | OB-141's `smtp=<code>` may ride along if OB-135/136 rework `logSend` (research decides) |
| OB-142 preview `.catch`, copy vs clipboard | low | none |
| OB-144 backup: optional store failure blocks the main snapshot | medium | none (follow-up „runBackup fails the whole snapshot” keeps Trigger `chat/share-migrations/0002`) |
| OB-145 client render error „zapisany w dzienniku” | low | none |
| OB-146 thrown errors without `cause` | low | none |
| OB-113 rest: Friday cgroup `oom_kill` read | high (half) | its own `deploy/` design; reopen on the first `killed` cause word in `ssh ad-ops runs` |

### Migration

**None expected** (profile § 4). Engine track stays at `0008`; `chat-migrations/` and `share-migrations/` stay at `0001`.
`shares.reason` is `TEXT` with no `CHECK` (`src/core/db/share-migrations/0001_shares.sql`), so a partial send can be
`status='sent'` with a fixed `reason` word (and counts in the journal) without a schema change; rejected addresses are
returned to the UI in the action result, not stored. A migration appears only if research shows the auth state or the
rejected list must persist — then it fires the follow-up „runBackup fails the whole snapshot on a newer optional
database” (Trigger `share-migrations/0002`) and must take it along.

### `deploy/` change

**Yes, expected** — OB-143: the wrapper `deploy/systemd/ai-digest-run.sh` `portal_ready` (Friday) and possibly
`deploy/ops/ad-ops-root` `portal_ready`/`cmd_status` must read `chat_db=`/`share_db=` (and the OB-114 `chat=` reason),
with `deploy/readiness-fixtures.ts` feeding both parsers and `scripts/image-smoke.sh` / `scripts/prod-verify.sh` kept in
step (follow-up „Two readiness parsers kept in step by hand”). A `deploy/` change reaches the server only when the
**maintainer re-runs `install-ops.sh` after the verified deploy** (runbook `deploy/README.md` § 15) — a `[human]` row,
to be done **before** the owner sets the token (same order as S-04 row 1.8 / S-05 row 2.7). New wrapper/`ad-ops-root`
must tolerate the old image's readiness body and vice versa.

### UI copy this binds (DESIGN-GAP — the kit has no view for these states)

`designs/docs/SCREENS.md` and the 2026-11-14 board have no chat, share or `/sources` error/limit states; the existing
proposals (DESIGN-GAP 5, 8, 9, 10 of S-04; S-05 `REFUSAL_TEXT`/`sendProblem`; S-06 form states) were accepted by the
owner on 2026-11-16 (rows 5.7, 4.7). Reuse them; new sentences only where no state exists:

| Gap | Where | Reuse first |
|---|---|---|
| G1 chat live refusal per `reason` (`busy`, `invalid`, `unavailable`, `run_active`, `window`, `budget`, `paused` with `until`) | `src/app/items/[id]/chat/chat-pane.tsx` `END_ANNOUNCEMENT`/`LiveAnswer`, `use-chat-stream.ts` | `availability-copy.ts` `stateBlock` texts; share `REFUSAL_TEXT.busy` |
| G2 chat token rejected (`auth`, OB-116) | chat pane, `status-copy.ts` | none — new sentence (DESIGN-GAP) |
| G3 chat disabled with a reason (`no_token`/`api_key`/`no_binary`, OB-114) | `availability-copy.ts` `stateBlock` `disabled` | the existing „portal nie ma dostępu do subskrypcji” stays the default; any reason-specific sentence is new |
| G4 session expired on a chat/share request (401) | both stream hooks | none — redirect to `/login`, no new copy |
| G5 partial send (OB-135): „sent to n of m, rejected: …” | `share-composer.tsx` | none — new sentence |
| G6 send outcome unknown after the action failed (OB-137) | `share-composer.tsx` `send` | the uncertain block („Nie wiadomo, czy wiadomość wyszła”) |
| G7 draft not saved (OB-138) | `share-composer.tsx` autosave | none — new sentence |

`/sources` gains no new copy (OB-125/126/128 are journal fixes; the page already shows „niedostępny”).

### Open follow-ups whose `Trigger:` fires here (chat/share/sources fixes, `fix:`)

| Follow-up (file → heading) | Trigger | Take |
|---|---|---|
| `2026-11-15-item-chat` → F5 „chat failures leave no journal line” | before row 5.6 (first live turn), or the next ops slice | **In** — it is OB-112 (+ the `ad-ops-root` allowlist part is already done: `chat_turn=` passes `cmd_runs`) |
| `2026-11-15-item-chat` → F6 „a bad `chat.db` takes down the whole item page” | first `chat-migrations/0002`, or a `chat.db` error in production | **Closed already** — `src/app/items/[id]/chat-props.ts` `chatProps` wraps the reads in `try`/`catch (e)` and logs `chat_db=error`; not re-listed |
| `2026-11-15-item-chat` → F7 hardening | SDK upgrade, S-05 | **Out** — `TURN_MAX_MS` hard deadline exists (`deadline.ts` `withDeadline`); the rest is not in the in-scope files' fix path |
| `2026-11-15-item-chat` → F8 copy wrinkles | row 5.7 or S-05 | **Out** — `status-copy.ts` `statusLine(status, hasContent)` already drops the kept-text sentence; the rest is cosmetic |
| `2026-11-16-team-summary-share` → „store errors outside the typed results” | next slice touching `src/core/chat/share.ts` | **In, bullets 1–2**: `share/actions.ts` `context()` reads under a `try` with a `share_db=` line; limit case writes the pause before `generation_failed` (or both in one guarded step). **Bullet 3 deferred** (= OB-124, low, `share-props.ts` not otherwise touched) |
| `2026-11-16-team-summary-share` → „duplication and small bounds” | third adapter use, or a refused address report | **Out** (not fired) |
| `2026-11-16-portal-sources` → #11 (F9) small portal follow-ups | next edit of `src/app/sources/` | **In, two bullets**: a no-dedup option in `portalLog` replacing the unique `dedupKey` (also `turn.ts`/`share.ts`/`operations.ts` `logSend`), and one YAML-to-list mapping shared by `status/sources.ts` and `status/dashboard.ts` (with OB-128). **Rest deferred** (revalidate on `not_listed`, focus after delete, `source-row.tsx` icon import) |
| `2026-11-16-portal-sources` → #7 (F5 lock race) | third writer, or a busy/lost-edit report | **Out** (not fired; OB-131 deferred with it) |
| `2026-11-15-portal-audit-fixes` → F4 `docker:` head in `cmd_runs` | next edit of `cmd_runs` | **Conditional** — only if a phase edits `cmd_runs` (with OB-119) |
| `2026-11-15-portal-audit-fixes` → F3 record container name | next edit of `record_run` | **Out** (not planned) |

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. **Pre-token gate (CRITICAL):** pause only on `rejected` + `limit_status=`/`limit_type=`/`until=` in the line (OB-111);
   `sendShare` reads `accepted`/`rejected`, `partial` result and line, UI state (OB-135, G5).
2. **One „catch and log with a cause” helper** and its use in chat, share and sources: fixed cause words in
   `chat_turn=`/`share_generate=` (OB-112, F5), store errors in turns (OB-115), adapter stderr word (OB-113 half),
   `/sources` failed/temporary causes (OB-125, OB-126), shared sources loader with `sources=` line (OB-128, S-06 #11),
   no-dedup option (S-06 #11).
3. **Share state transitions:** every path after `beginSend` ends in an explicit state (OB-136); `context()` and the
   limit-case ordering (share follow-up bullets 1–2); autosave `error` result (OB-138 server half).
4. **Client:** reason/status mapping in both stream hooks, 401 → `/login` (OB-117, G1, G4); auth state (OB-116, G2);
   send failure → refresh + uncertain block (OB-137, G6); draft-not-saved (OB-138, G7).
5. **Readiness and the Friday check:** `chat=disabled reason=` (OB-114, G3), `chat_db=`/`share_db=` read-only probes,
   both parsers + fixtures + image smoke + `prod-verify` (OB-143), the auth escalation word (OB-116); `deploy/` →
   maintainer reinstall row.

### Hard constraints that bind the plan

- Fixed words, codes, counts and variable NAMES only in every log line, readiness body, `ad-ops` key and UI-facing word
  sent by the server; never an address, question, answer, API/SMTP message or `detail` text (test-plan risk #7).
- Owner decisions stand: plain text, no thread delete, 30/day budget (share generations count), caps 10/10, EN default,
  no `YOUTUBE_API_KEY` in the portal, readiness/portal SMTP weekly (rows 4.8, 4.12 of earlier changes): new readiness
  lines are informational for `ready=`, alarms live in the Friday check.
- SDK use only through `src/core/chat/agent.ts` with a fake `query` in tests; read `sdk.d.ts` of the pinned version for
  `stderr` and `rate_limit_info` fields — never guess.
- No `chat.db`/`share.db` migration unless justified (above). The previous image must still open both stores.
- Proof is static plus local: Vitest (fake `query`, local `smtp-server` with a partial RCPT reject), the installer
  container test and shellcheck for `deploy/`, Playwright for the client states; never the server, `data/` or `.env`.

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan` (skill default) or `/10x-frame`.** Why: the step prompt fixes it, and open
  questions need sources first — how nodemailer reports a partial RCPT reject (`info.accepted`/`rejected` vs a throw) on
  the local `smtp-server`; which `rate_limit_info` fields the pinned SDK carries (`rateLimitType`, `resetsAt`) for the
  line; what the SDK `stderr` callback yields on a killed child; whether `chat_db=`/`share_db=` probes can reuse the
  read-only opener pattern of `engine_db=`. Would change: an orchestrator prompt naming another step.
- **OB-143 taken although the report grades it medium.** Chosen: in scope. Rejected: deferring it as medium. Why: the
  report itself marks it „high po włączeniu” and lists it in its pre-token gate (§ 6 point 2) with OB-114; the owner goal
  is exactly that gate, and the step prompt names „readiness/journal visibility of chat/share” as cross-cutting scope.
  Would change: the owner keeping chat dark indefinitely, or an orchestrator correction to strict severity.
- **OB-127 dropped.** Why: owner decision S-06 row 3.6 keeps the key out of the portal, so the portal path never calls
  YouTube; the CLI already prints the YouTube reason. Would change: the owner allowing the key in `portal.env`.
- **OB-113 split: adapter stderr word in, Friday cgroup `oom_kill` read deferred.** Why: the adapter half is local code
  with a fake-`query` test; the cgroup read is a new live-container probe in `deploy/` with no way to prove it locally
  beyond a stub. Would change: the first `killed`/OOM cause word in production, or research showing the wrapper already
  sees the container's cgroup path cheaply.
- **OB-126 journal half only; `/sources` UI copy unchanged.** Why: the owner accepted the S-06 copy on 2026-11-16 (row
  4.7, „poprawki zgłoszę w użyciu”); the audit's blindness is in the journal. Would change: an owner request for
  cause-specific copy.
- **OB-117 and OB-138 narrowed** to what the code still lacks (share stream already maps `reason`; `saveShareDraft`
  already logs `share_db=error`). Would change: nothing short of a regression of those parts.
- **No migration expected** (partial send = `sent` + reason word; auth/limit details in the line and existing
  `chat_pause`). Would change: research showing an auth state must survive a restart and cannot ride on `chat_pause`.
- **`deploy/` change accepted with a maintainer reinstall row before the token.** Rejected: keeping OB-143 portal-only
  (readiness lines nobody parses would repeat the „informational, never read” gap the audit names). Would change: the
  maintainer declining a reinstall before enabling chat — then the Friday half moves to a later slice and the lines
  stay informational.
- **Follow-ups:** item-chat F5 and share „store errors” bullets 1–2 and S-06 #11 (two bullets) taken because their
  Triggers fire and they sit in files this slice edits; item-chat F6 recorded as already closed by the code; the rest
  stays with its Trigger. Would change: research finding them larger than a few lines each.


### Phase 5 — DESIGN-GAP wording used (owner to accept, rows `[human]`)

Wording is research's proposal verbatim; each has a `DESIGN-GAP` comment in code. G1, G4 and G6 reuse existing copy.

| Gap | Sentence | Where |
|---|---|---|
| G1 | the `stateBlock` sentences for `run_active`/`window`/`paused`/`budget` with `until` as „(do HH:MM)”; `busy` „Trwa inna odpowiedź modelu. Spróbuj za chwilę.”; `invalid` „Nie udało się dokończyć odpowiedzi.” | `chat/status-copy.ts` `pausedText`/`errorText`/`endAnnouncement` |
| G2 | „Rozmowa niedostępna: subskrypcja odrzuciła token portalu.” (the share page uses the same sentence for an `auth` ending) | `chat/status-copy.ts` `TOKEN_REJECTED`, `share/status-copy.ts` `REFUSAL_TEXT.auth` |
| G3 | `api_key` „Rozmowa niedostępna: portal ma ustawiony klucz API zamiast subskrypcji.”; `no_binary` „Rozmowa niedostępna: w obrazie portalu brakuje programu Claude.”; `no_token` unchanged | `chat/availability-copy.ts` `DISABLED_TEXT` (chat pane and share page) |
| G4 | none: redirect to `/login?next=<path>` | `src/lib/login-redirect.ts` |
| G5 | „Przekazano do wysyłki do {a} z {n} adresów. Serwer odrzucił: {lista}.”; after a refresh „Serwer odrzucił część adresów.” | `share/status-copy.ts` |
| G6 | the existing uncertain block when the refreshed row is `uncertain`, the existing failed sentence when it is still `draft`, „Wysyłka tej notatki już trwa.” when `sending` | `share/status-copy.ts` `lostSendText` |
| G7 | „Nie zapisano szkicu. Zmiany są tylko w tej karcie.” | `share/status-copy.ts` `DRAFT_NOT_SAVED` |

### Finding table closed by id (Phase 5 seam sweep)

Closed in code: OB-111, OB-135, OB-112, OB-113 (adapter half), OB-114, OB-115, OB-116 (journal and UI half; escalation in
follow-ups), OB-117, OB-125, OB-126 (journal), OB-128, OB-136, OB-137, OB-138, OB-143. OB-127 dropped by the owner decision.
The deferred table above and `follow-ups/review-fixes.md` carry the rest.

### Archive (ship step)

- `/10x-archive` warned: 10 Progress items pending (0 automated, 10 manual: 1.5, 2.5, 3.5, 4.6, 4.7 CI at ship; 1.6, 4.8, 4.9, 5.7, 5.8 human). Chosen: Continue archiving (Recommended). Why: the CI-at-ship rows are ticked from the PR head's `ci-local` logs in the ship step, and the `[human]` rows need the merge, the deploy and the owner — a post-run checklist, not a blocker. No SHA repoint: every Progress SHA is on the branch, merged with `--merge`. Would change: an orchestrator rule that open `[human]` rows block the archive.
