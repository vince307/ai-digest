---
date: 2026-11-15T23:38:17+01:00
researcher: Claude (autonomous run 2026-11-15-obsfix4-s04-s06-s05, step /10x-research)
git_commit: 3605d8487aa12518977331381c46d6a9aa93914c
branch: feat/item-chat
repository: ai-digest
topic: "S-04 item-chat: thread store, run-active signal, subscription-limit guard, SDK CLI in the portal container, streaming, item context, production gate"
tags: [research, item-chat, agent-sdk, portal, backup, deploy, sqlite]
status: complete
last_updated: 2026-11-15
last_updated_by: Claude (autonomous run, /10x-research)
---

# Research: S-04 `item-chat` — the seven unknowns before the plan

**Date**: 2026-11-15T23:38:17+01:00 · **Git Commit**: `3605d84` · **Branch**: `feat/item-chat` · **Repository**: ai-digest

Method: three read-only workers (SDK types; portal runtime + run lock + backup; Next 16 docs + item page + design),
key claims spot-checked by the main agent (`PORTAL_FLAGS`/`HARDEN` in `deploy/systemd/ai-digest-run.sh`,
`SDKRateLimitInfo` in `sdk.d.ts`, `cacheComponents` in `next.config.ts`, `DEFAULT_LIMITS` in
`src/core/summarise/input.ts`). No product code written, no Claude call made, no build run (standalone tracing and
CLI memory remain unproven — named below as gaps the plan must prove). `context/foundation/lessons.md` is absent.

## Research Question

From `change.md` (§ Roadmap claims, § Production risks, § Migration): (a) where threads live and how they are backed
up and restored without breaking read-only/rollback rules; (b) how the portal learns a scheduled engine run is active,
with the least server change; (c) what the pinned SDK exposes about the subscription limit and a concrete stop rule;
(d) how the SDK's CLI runs inside the portal's standalone, `--read-only`, 512m, pids-256 container; (e) streaming vs
request/response for a turn in Next 16 with Cache Components; (f) what item context the model gets; (g) the production
gate — chat „niedostępna” until the owner adds the token — and what a local test proves.

## Summary

| | Answer (recommendation for `/10x-plan`) |
|---|---|
| a | A **separate `chat.db`** with its own forward-only track (`src/core/db/chat-migrations/`), at `<engine root>/data/chat.db` (portal: `/srv/engine/data/chat.db`, read-write mount; backup container: `/srv/ai-digest/data/chat.db`). `portal.db` stays disposable and in `portal-state`, which the backup cannot see. Backup gains a second `VACUUM INTO` snapshot; seven touch points listed below. |
| b | **A marker file written by the wrapper under the lock** (`root/data/run-active`, mode + start epoch, removed in `cleanup`), read by the portal at `/srv/engine/data/run-active`, plus a **schedule-window guard** from timer times that works before the maintainer reinstalls. No live signal exists today. |
| c | The SDK gives `rate_limit_event` (`status: allowed | allowed_warning | rejected`, `utilization?`, `resetsAt?`, `rateLimitType?`) and `SDKAssistantMessageError` `rate_limit`; the usage call is explicitly unstable. Stop rule: any `status !== 'allowed'` or a `rate_limit`/429 ends the turn and writes a pause until `resetsAt` (else +5 h) into `chat.db`; a local daily turn budget and a pre-run quiet window guard before every turn; never retried. |
| d | Today the SDK is **not** in the standalone output and the portal has **no writable HOME / config dir**. Needs: SDK JS reachable from `/app/portal` (trace/external), the native binary via `pathToClaudeCodeExecutable` pointing at the engine's copy already in `/app/node_modules`, `--tmpfs /home/node` + `CLAUDE_CONFIG_DIR` in `PORTAL_FLAGS` (and `image-smoke.sh` `portal_flags`), and a memory decision (512m likely too tight). Wrapper change → reinstall (§ 15). |
| e | **POST route handler** returning a `ReadableStream` (`text/event-stream`), not a Server Action. `request.signal` + stream `cancel()` → `abortController`. Under Cache Components POST is never cached; call `connection()` first like `api/health/ready`. |
| f | Reuse `readItem` (`ItemDetail.summary` + full `text`) and `trimTranscript` (60 000 chars head/tail) to build a context block; post text goes through the same trim. Prior turns rebuilt from `chat.db` each request (`persistSession: false`). |
| g | Chat available only when `CLAUDE_CODE_OAUTH_TOKEN` is set and `ANTHROPIC_API_KEY` is not; otherwise „niedostępna”. Readiness gets an **informational** `chat=` line, never a `problems` name (that would make every deploy exit 3). Locally: unit tests with a fake `query`, route-handler tests with a fake adapter, E2E of the disabled state + seeded saved threads with the token unset and an empty `CLAUDE_CONFIG_DIR`. |

## Detailed Findings

### (a) Thread store, backup, restore, rollback

Observed:
- `portal.db` lives at `portalDbPath(env)` = `<AI_DIGEST_ROOT>/data/portal/portal.db` (`src/core/db/portal-auth.ts`
  `portalDbPath`, `openPortalDb` → `openDatabase(path, portalMigrationsDir)`), on the host `/opt/ai-digest/portal-state`
  (`ai-digest-run.sh` `mode_portal`: `-v $APP_DIR/portal-state:/srv/ai-digest/data/portal`). One migration:
  `portal-migrations/0001_portal_auth.sql` (`login_tokens`, `sessions`, `login_requests`).
- `src/core/db/open.ts` `openDatabase`: `mkdirSync`, WAL, `busy_timeout=5000`, `foreign_keys=ON`, `migrate` (throws
  `DB_TOO_NEW`); `validatedTrack` enforces `MIGRATION_NAME`/`MIGRATION_GAP`.
- `src/core/db/read-only.ts` `openReadOnly` requires `user_version === migrationCount(dir)` exactly; its header says
  `portal.db` and `runs.db` carry no previous-image constraint.
- Backup: `src/core/run-backup.ts` `runBackup` snapshots only `engineDbPath(root)` via `src/core/db/backup.ts`
  `snapshotDatabase` (read-only `VACUUM INTO`) + `verifyCopy` (`integrity_check`, `user_version` equal to source and
  `≤ migrationCount()` of the **engine** track — hard-coded; `COUNTED_TABLES` engine-specific). Neither `portal.db`
  nor `runs.db` is backed up (runbook `deploy/README.md` § 16, § 17).
- The backup container mounts `root` as `/srv/ai-digest` (`mode_backup`), so it cannot see `portal-state`.
- § 17 restore moves the whole `root/data` aside (`mv /opt/ai-digest/root/data …broken-…`) and restores only
  `data/ai-digest.db`, `sources.yaml`, `digest/`.
- The portal can write `root/data` (runbook § 16: rw mount `…/root/data:/srv/engine/data`, „tylko dlatego, że SQLite
  musi móc założyć -shm/-wal”). Runbook § 16 contradicts itself: the paragraph on `portal.env` still says the portal
  „nie widzi … `/opt/ai-digest/root`”, the mount paragraph documents `/srv/engine` — the first sentence is stale.

Options:
1. `portal.db` 0002 — rejected: backup cannot see `portal-state` without a new mount; the snapshot would carry live
   session/login-token hashes off the server; restore would also revive sessions.
2. Engine track 0009 in `ai-digest.db` — rejected (`change.md` decision): portal must not write the engine DB, and the
   read-only tolerance policy would show the portal „unavailable” until the next CLI run.
3. **`chat.db` in `root/data`, own track** — recommended. Rollback safety: the previous image never opens it (new
   file, new track; same argument as `runs.db`). It is the first portal-owned file in `root/data`; the runbook
   sentence about the rw mount and `AGENTS.md` (§ Project Structure „never a write” is about `ai-digest.db`/`runs.db`)
   must be updated to name `chat.db` as the one portal-written file there. The engine never opens it.

Backup touch points for `chat.db` (from the worker, names verified by reading the symbols' files list):
1. `run-backup.ts` `runBackup`: second snapshot, `files` list, `meta` keys (`chat_user_version`, thread/message counts);
   tolerate an absent `chat.db` (chat never used): write nothing for it and `meta` `chat_db=absent`, or create it — plan
   decides.
2. `backup.ts` `snapshotDatabase`/`verifyCopy`: take `migrationsDir` (and counted tables) as parameters.
3. `ai-digest-run.sh` `SNAP_FILE_RE`, `SUMS_LINE_RE`, required-file check in `publish_backup` (directory allowlist
   `data|digest` already fits).
4. `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`.
5. Tests: `run-backup.test.ts`, `deploy/systemd` wrapper tests, `ai-digest-pull` tests, `install-ops.test.sh`.
6. Runbook § 17 restore: put `chat.db` back too (and stop the portal first — step 1 already stops it).
7. Server: reinstall (§ 15) + update the home device's pull script — [human].
`deploy/ops/ad-backup` filters on the snapshot name only; no change.

Unverified: owner/permissions of `root/data` on the server for a file created by uid 1000 from the portal (the engine
also runs as uid 1000 `node`, so likely fine).

### (b) Run-active signal

Observed:
- `ai-digest-run.sh` `lock`: `exec 9>"$APP_DIR/.run.lock"`; `flock -w <wait> 9`; waits — daily 1800 s, friday 4800 s,
  backup 600 s, check 300 s; `mode_portal` and `alert` take no lock. `/opt/ai-digest/.run.lock` is outside `root/`, not
  mounted in the portal.
- `record_run` runs only at the end (`finish`, `die`, `cleanup`); `runs-migrations/0001_runs.sql` has
  `ended_at TEXT NOT NULL` — no started-but-not-ended row is possible.
- `src/core/status/schedule.ts` `SCHEDULE = {dailyAt "05:00", fridayAt "06:00"}`; `runs.ts`/`dashboard.ts` have no
  „running” state; `busy` comes only from `SQLITE_BUSY` (`read-only.ts` `isBusyCode`), a momentary signal.
- Timers (Europe/Warsaw, `Persistent=true`): backup 03:30 (`TimeoutStartSec` 20 min), daily 05:00 (3 h), friday Fri
  06:00 and 07:30 (2 h), check Fri 09:15 (10 min). Typical durations are not recorded in the repo.

Recommendation (least server change that is reliable):
- Wrapper: after `lock` succeeds, write `$APP_DIR/root/data/run-active` (`mode=<m> started=<epoch>`, atomic rename);
  remove it in `cleanup` (which every exit path reaches). Manual `ai-digest-run daily` takes the same lock, so it is
  covered too.
- Portal: `src/core/status/run-active.ts` reads `/srv/engine/data/run-active`; present and younger than the mode's
  `TimeoutStartSec` (+ lock wait) → engine running; older → stale, ignored (crash/SIGKILL left it) and reported.
- Schedule window (works before the reinstall and closes the gap between a timer firing and the marker appearing): no
  new turn within `TURN_MAX` + margin before a timer start (03:30, 05:00, Fri 06:00/07:30/09:15).
- A turn is bounded (`TURN_MAX`, e.g. 5 min, enforced with the `abortController`); a running turn re-checks the marker
  and aborts with the „wstrzymana” reason if it appears (PRD: chat yields, Business Logic Changes).
- Rejected: mounting `.run.lock` into the portal (flock from Node is not native; more mounts); a start row in
  `runs.db` (needs `runs-migrations/0002` + a second `record-run` container at start, heavier, and `ended_at NOT NULL`
  would need a table change).
- The wrapper change reaches the server only after the maintainer reinstalls `deploy/` (runbook § 15) — [human].

### (c) Subscription-limit guard

Observed in `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` (package 0.3.322, `claudeCodeVersion` 2.1.322):
- `SDKRateLimitEvent` `{ type: 'rate_limit_event'; rate_limit_info: SDKRateLimitInfo }`, „emitted when rate limit info
  changes”. `SDKRateLimitInfo`: `status: 'allowed' | 'allowed_warning' | 'rejected'`, `resetsAt?`, `rateLimitType?`
  (`five_hour | seven_day | seven_day_opus | seven_day_sonnet | seven_day_overage_included | overage`),
  `utilization?`, `surpassedThreshold?`, overage fields. Scale of `utilization` and unit of `resetsAt` undocumented.
- `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()` → `SDKControlGetUsageResponse` with
  `rate_limits_available` and per-window `utilization` 0–100; unavailable for API key or a token „missing profile
  scope”; a control request (streaming-input only). Whether a `setup-token` token has that scope cannot be checked
  offline.
- `SDKAssistantMessageError` includes `rate_limit`; result messages carry `api_error_status`, `total_cost_usd`,
  `usage`, `modelUsage`.
- `src/core/summarise/agent.ts` `createAgentSummariser` classifies `limit` on `assistantError === "rate_limit"` or
  status 429 and returns at once (no retry for limit/auth; `MAX_ATTEMPTS = 2` only for environment failures). Nothing
  in `src/core` reads `rate_limit_event` or utilization.

Recommendation — a concrete stop rule, checked in this order before every turn:
1. A pause row in `chat.db` (`chat_pause`: `until`, `reason`) still in the future → refuse („wstrzymana: limit
   subskrypcji”).
2. Local budget: turns started since local midnight (Warsaw) ≥ `CHAT_DAILY_TURNS` (constant, e.g. 30) → refuse.
3. Quiet window before the nightly summarise (b) → refuse („wstrzymana: biegnie przebieg z harmonogramu” / window copy).
During a turn: a `rate_limit_event` with `status !== 'allowed'`, or `assistant.error === 'rate_limit'`, or 429 → end the
turn (keep partial text, status `stopped`, reason limit), write the pause until `resetsAt` (if parseable, else
now + 5 h). Never retried, no `MAX_ATTEMPTS` loop. The experimental usage call is **not** used (name forbids relying
on it); revisit when stable. Rationale: `allowed_warning` is the SDK's own „near the limit” signal, and stopping at it
leaves headroom for the 05:00 summarise (PRD Guardrails, Business Logic Changes).

### (d) The SDK CLI inside the portal container

Observed:
- `next.config.ts`: `output: "standalone"`, `cacheComponents: true`; `outputFileTracingIncludes` names only the three
  migration SQL tracks; no `serverExternalPackages` (Next's built-in list has `better-sqlite3`, no `@anthropic-ai`).
- Nothing under `src/app` imports the SDK; the local `.next/standalone/node_modules` has no `@anthropic-ai` (built
  2026-11-15).
- The SDK finds its CLI in `sdk.mjs` by `createRequire(import.meta.url).resolve` of a platform package built at run
  time (`@anthropic-ai/claude-agent-sdk-<platform>-<arch>[-musl]/claude`, 8 `optionalDependencies`); otherwise it
  throws „Native CLI binary … not found … set options.pathToClaudeCodeExecutable”. darwin-arm64 binary: 309 MB on
  disk. File tracing will very likely not follow that dynamic resolve (inference).
- `Dockerfile` `runtime` stage copies the engine's `/app/node_modules` (with the SDK and its Linux binary) and the
  standalone build to `/app/portal`; `USER node`.
- `PORTAL_FLAGS`: `--read-only`, `/tmp` tmpfs 64m (no `exec`), `.next/cache` tmpfs, `--memory 512m --cpus 1
  --pids-limit 256`; **no** `/home/node` tmpfs and **no** `CLAUDE_CONFIG_DIR`. Engine `HARDEN` has `/tmp` 256m with
  `exec`, `/home/node` tmpfs 64m, `CLAUDE_CONFIG_DIR=/home/node/.claude`,
  `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `--memory 2g --pids-limit 512`. `scripts/image-smoke.sh`
  `portal_flags` must equal `PORTAL_FLAGS` (a test enforces it).

Recommendation:
- Add `@anthropic-ai/claude-agent-sdk` to `serverExternalPackages` and make its JS reach the standalone output
  (trace include if needed); pass `pathToClaudeCodeExecutable` explicitly (resolved from `/app/node_modules` in the
  image, from `node_modules` locally) so the 300 MB binary is not copied a second time.
- `PORTAL_FLAGS` (+ `image-smoke.sh`): `--tmpfs /home/node:…uid=1000`, `-e CLAUDE_CONFIG_DIR=/home/node/.claude`,
  `-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`; likely `/tmp` with `exec` (engine has it; unverified whether the
  CLI needs it); memory: measure the CLI's RSS in the image smoke, expect to raise 512m (PRD: shared server, so the
  smallest value that passes, recorded).
- Proof the plan must include: an image-smoke step that, from `/app/portal`, imports the SDK and runs the resolved
  binary `--version` under the portal flags (no token, no network call).
- Options for every chat call: `tools: []`, `settingSources: []`, `strictMcpConfig: true`,
  `settings: { disableClaudeAiConnectors: true }`, `persistSession: false`, `maxTurns: 1`, `includePartialMessages:
  true`, `abortController`, model `SUMMARY_MODEL` or its own pinned constant, and the `API_KEY_SOURCES` check on
  `system/init` (copied pattern from `agent.ts`). `env` replaces `process.env` entirely if set — pass a minimal env
  explicitly (token, `HOME`, `CLAUDE_CONFIG_DIR`, `PATH`) so the portal's SMTP secrets never reach the CLI child.

### (e) Streaming a turn

- Docs: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` § Streaming (a
  `ReadableStream` from an async iterator, „commonly used with LLMs”); `01-getting-started/15-route-handlers.md`:
  only GET is cached/prerendered; `02-route-segment-config` v16: `dynamic`/`revalidate` removed under Cache
  Components; `maxDuration` is advisory when self-hosted.
- `02-guides/server-actions.md` § Sequential dispatch: actions run one at a time per client, one round trip, 1 MB body
  — unfit for streaming and would block Stop.
- Recommendation: `src/app/api/items/[id]/chat/route.ts` `POST` (`connection()` first, `cache-control: no-store`),
  SSE frames `delta` / `done` / `stopped` / `error` / `paused`; client reads with `fetch` + `getReader()`. Thread
  create/rename/pin can be Server Actions (mutations, each calling `requireSession`).
- Auth: `src/proxy.ts` `proxy` returns 401 for any `/api/*` not in `OPEN_PATHS`, every method, so the route is gated;
  inside the handler use `readSessionCookie()` + `hasSession(...)` and return 401 (`requireSession` would redirect).
- Stop: wire `request.signal` and the stream's `cancel()` to the `abortController` (SDK `close()` → SIGTERM, SIGKILL
  after 5 s). No doc page states that the standalone server aborts `request.signal` on disconnect — **the plan must
  prove it with a test** (risk 6 in `change.md`). Persist the partial text on abort.
- One generation at a time: a server-side in-process guard (one active turn per process) besides the disabled UI.

### (f) Item context

- `src/core/status/items.ts` `readItem` → `ItemDetail`: `state` (`ready | no_transcript | summary_failed | waiting |
  invalid`), `summary` (`tldr`, `whats_new`, `for_whom`, `verdict`, `verdict_reason`, `highlights`, `tags`), `text`
  (`{kind: transcript | post, text, complete}`, full, untrimmed; transcript only when status `ok`).
- `src/core/summarise/input.ts` `trimTranscript(text, limits)` with `DEFAULT_LIMITS {max 60000, head 45000, tail
  15000}` (characters; not exported — export it or pass limits), marker „[… pominięto N znaków transkryptu …]”;
  `buildUserMessage`/`buildPostMessage` neutralise their fence tags.
- Recommendation: `src/core/chat/context.ts` builds a system prompt (Polish, file `src/core/prompts/chat.md`) +
  context block: title/channel meta, summary JSON fields, trimmed text in a fenced, neutralised `<transcript>`/`<post>`
  tag, „tylko fragment” when `complete` is false. Prior turns from `chat.db`, last N messages, each turn one `query`.
- New thread allowed only for `state === 'ready'` (SCREENS.md Chat column: no transcript / summary failed → saved
  threads readable, new chat blocked). Follow-up 6 of `2026-11-10-video-transcripts`: do not branch on
  `transcripts.language`.

### (g) Production gate and local proof

- `deploy/README.md` § 16 step 5: `portal.env` has seven names and no `CLAUDE_CODE_OAUTH_TOKEN`.
- `src/core/portal/readiness.ts` `checkReadiness`: any config name in `problems` makes `ready=no` and
  `scripts/prod-verify.sh` exits 3 (`EXTERNAL`) — so a missing token must **not** be a problem name; add an
  informational line like `engine_db=` (`chat=enabled|disabled`).
- Availability rule (`src/core/chat/availability.ts`): `disabled` when the token is absent or `ANTHROPIC_API_KEY` is
  set (never printed), else run-active / paused / budget / ok.
- `scripts/portal-local.sh` does not unset `CLAUDE_CODE_OAUTH_TOKEN`, and the SDK can fall back to the local `claude`
  login — an E2E could spend the real subscription. Plan: `portal-local.sh` unsets the token and points
  `CLAUDE_CONFIG_DIR` (and `HOME` for the CLI child) at an empty temp dir; the availability check refuses without the
  token, so no child starts.
- Local proof: unit tests with a fake `query` (adapter: deltas, abort, limit → pause, API-key refusal, no retry);
  route-handler tests calling `POST` with a fake adapter; E2E: disabled state copy, saved threads (seeded into
  `chat.db` by `engine-seed.ts` through the store) readable, anon 401 on the chat route. A fake adapter selected by env
  in the built portal is a new pattern — avoid unless the visual gate needs a streaming screenshot; then guard it so it
  is refused unless the engine root is the E2E root.

### Design

- Copy and behaviour from `designs/docs/SCREENS.md` § Chat threads and generation (thread disclosure „Wątki tego
  materiału (n)”, „Nowy wątek”, „Zmień nazwę”, „Przypnij”/„Odepnij”; „Ty”/„Claude”; starter prompts verbatim;
  „Generowanie odpowiedzi…”, „Zatrzymaj”, „Zatrzymano. Zachowano częściową odpowiedź.”, „Połączenie przerwane.
  Zachowano otrzymany tekst.”, „Odpowiedź gotowa.”, „Wybierz pytanie lub wpisz własne.”, „Wygeneruj ponownie”,
  „Twoje pytanie”; no-context EmptyState „Brak gotowego kontekstu” / „Zapisane rozmowy pozostają dostępne. …”).
  Demo copy in `screen-gallery.tsx` `ChatSketch` („przykład”, „Demonstracja…”) is not production copy.
- Reuse: `ui/button.tsx` `Button`, `ui/input.tsx` `Input`, `reading-desk/primitives.tsx` `Card`, `EmptyState`,
  `LoadingState`. No `Textarea` in `src/components/ui/` — port `designs/src/components/ui/textarea.tsx` onto tokens.
- Layout: item page `Detail` wraps `ItemDetailView` + an `<aside>` client `ChatPane` (serialisable props only); two
  columns at `xl`, stacked below (sketch). A fixed pane width needs a token in `globals.css` `@theme` (no bracketed
  values; `scripts/ui-literals.test.ts`).
- DESIGN-GAPs: pane visuals in the board theme; „wstrzymana” copies (run active, limit, budget), „niedostępna” copy;
  regenerate version switcher.

## Code References

- `deploy/systemd/ai-digest-run.sh` — `PORTAL_FLAGS`, `HARDEN`, `lock`, `record_run`, `cleanup`, `mode_portal`, `mode_backup`, `publish_backup`, `SNAP_FILE_RE`, `SUMS_LINE_RE`
- `scripts/image-smoke.sh` — `portal_flags`
- `next.config.ts` — `output`, `cacheComponents`, `outputFileTracingIncludes`
- `Dockerfile` — `runtime` stage
- `src/core/summarise/agent.ts` — `createAgentSummariser`, `API_KEY_SOURCES`, `AUTH_ERRORS`, `MAX_ATTEMPTS`, `SUMMARY_MODEL`
- `src/core/summarise/input.ts` — `trimTranscript`, `DEFAULT_LIMITS`, `buildUserMessage`, `buildPostMessage`
- `src/core/status/items.ts` — `readItem`, `ItemDetail`; `src/core/status/schedule.ts` `SCHEDULE`
- `src/core/db/open.ts` `openDatabase`; `read-only.ts` `openReadOnly`; `portal-auth.ts` `portalDbPath`, `openPortalDb`; `backup.ts` `snapshotDatabase`, `verifyCopy`, `COUNTED_TABLES`; `run-backup.ts` `runBackup`
- `src/core/portal/readiness.ts` `checkReadiness`; `src/proxy.ts` `proxy`, `OPEN_PATHS`; `src/app/session.ts` `requireSession`, `readSessionCookie`
- `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`; `deploy/README.md` § 15, § 16, § 17
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` — `SDKRateLimitEvent`, `SDKRateLimitInfo`, `SDKAssistantMessageError`, `SDKPartialAssistantMessage`, `Options.abortController`, `Options.pathToClaudeCodeExecutable`, `Options.env`, `Query.close`, `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`

## Architecture Insights

- Every engine-facing guard already follows „signal by file the wrapper owns” (stamps `last-daily-ok`,
  `last-backup-ok`); the run-active marker extends that pattern into `root/data`, the only directory both sides see.
- New SDK use = a new adapter beside `summarise/agent.ts` with an injected `query` (`AGENTS.md` § Claude Agent SDK).
- Each SQLite file has its own forward-only track and opener; `chat.db` mirrors `runs.db` (separate track, previous
  image never opens it), but with the portal as the writer.

## Historical Context (from prior changes)

- `context/archive/2026-11-12-db-offsite-backup/` — backup design (single DB, § 17 restore drill row 5.14) — supported:
  covers only `ai-digest.db`.
- S-01 decision 5.12 (`portal.db` disposable) — still holds; this research keeps it.
- `2026-11-08-vps-agent-ops` follow-up 1 (one Claude binary) — supported: the image has only the SDK's bundled binary;
  pointing the portal at the same file keeps it one.

## Related Research

- `context/archive/2026-11-12-db-offsite-backup/research.md`, `context/archive/2026-11-13-item-browse-and-page/research.md` — not re-read; facts above come from code.

## Proposed phase shape for `/10x-plan` (6 coarse phases)

| # | Phase | Driver | Rendered UI / route |
|---|---|---|---|
| 1 | `chat.db` track 0001 (threads, messages with status/version, pause, turn log) + store + backup/restore coverage (`backup.ts`, `run-backup.ts`, wrapper regexes, pull script, runbook § 17) | tdd | no |
| 2 | Chat adapter `src/core/chat/agent.ts` (fake `query`: deltas, abort, limit → pause, API-key refusal, no retry) + context builder + prompt `prompts/chat.md` | tdd | no |
| 3 | Guards: availability (token), run-active marker (wrapper writes/removes, portal reads, stale rule), schedule window, daily budget; readiness info line `chat=` | tdd | no (wrapper + core) |
| 4 | Route `POST /api/items/[id]/chat` (SSE, abort on disconnect proved, one turn at a time, persistence of partial) + thread Server Actions + packaging (`serverExternalPackages`, `pathToClaudeCodeExecutable`, `PORTAL_FLAGS`/`portal_flags` HOME tmpfs, memory) + image-smoke proof | impl | yes (route) |
| 5 | Chat pane on the item page: thread disclosure, composer + Textarea, starter prompts, states, Stop, Regenerate, disabled/paused/no-context states, DESIGN-GAP rows | impl | yes (UI) |
| 6 | E2E: disabled state, seeded saved threads readable, anon 401 on the route; `portal-local.sh` unsets the token | e2e | yes |

## Open Questions

- [human/owner] Allow `CLAUDE_CODE_OAUTH_TOKEN` in `portal.env` (reverses runbook § 16 least privilege); until then
  chat ships „niedostępna”.
- [human] Reinstall `deploy/` after the deploy (marker, `PORTAL_FLAGS`, backup regexes) and update the home pull script.
- Unproven until the plan's phases run: standalone tracing of the SDK; CLI RSS vs 512m; whether the CLI needs an
  `exec` `/tmp`; `request.signal` abort on disconnect in the standalone server; `utilization` scale / `resetsAt` unit
  (the stop rule uses `status`, so it does not depend on them).
- Whether `CHAT_DAILY_TURNS` = 30 is right — owner may tune; recorded as a constant.
