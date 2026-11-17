---
date: 2026-11-17T02:18:19Z
researcher: Claude (autonomous run 2026-11-17-landing-obs-s07-s08, /10x-research step)
git_commit: 063aa32055e6c1016452fddbe881b4c452a602ce
branch: feat/filters-prompts-model
repository: ai-digest
topic: "S-07 filters-prompts-model: settings store, engine seam, filters write path, models, preview, portal, deploy, phasing"
tags: [research, settings, summarise, agent-sdk, sources-store, portal, backup, deploy]
status: complete
last_updated: 2026-11-17
last_updated_by: Claude (autonomous run)
---

# Research: S-07 `filters-prompts-model`

**Date**: 2026-11-17T02:18:19Z · **Git Commit**: `063aa32` · **Branch**: `feat/filters-prompts-model` · **Repository**: ai-digest

## Research Question

How to let the owner change the filters (length, age), the summarise prompts and the model in the portal, preview a
candidate prompt on a chosen item before saving, and restore a previous version (FR-011, with FR-014/015/016) —
answered as (a) settings store, (b) engine read path, (c) filters, (d) models, (e) preview, (f) portal, (g) `deploy/`,
(h) phasing. Inputs: `change.md` (claims, decisions 1–9), `handoff.md` § 5. No `lessons.md` exists in
`context/foundation/` (checked: directory listing), so none is applied.

## Summary

- **Store**: a new `data/settings.db` with its own forward-only track `src/core/db/settings-migrations/` copies the
  `share.db` pattern exactly (`src/core/db/share.ts` `shareMigrationsDir`, `handle`, `readHandle` returns null when the
  file is absent, `writeHandle` is the only creator). Both containers run as uid 1000 against the same host
  `root/data` (engine `-v $APP_DIR/root:/srv/ai-digest`, portal `-v $APP_DIR/root/data:/srv/engine/data`;
  `deploy/systemd/ai-digest-run.sh` `PORTAL_FLAGS`, `Dockerfile` `USER node`), so a portal-created file is readable by
  the engine — no contradiction found. Files under `data/prompts/` were not chosen (decision R1).
- **Rollback**: `git grep 'settings\.db'` on `main` hits only archived docs, so the previous image's code never opens
  the file. After a rollback the nightly `summarise` runs the image's `summarise.md`/`summarise-post.md` and
  `SUMMARY_MODEL` (`claude-sonnet-5-5`); the owner sees summaries whose `model`/`prompt_sha256` are the defaults, no
  `/settings` page (the old portal has no such route), filters as last saved (they live in `data/sources.yaml`), and
  snapshots without `settings.db`. Roll-forward finds the versions again.
- **Engine seam**: `src/core/run-summarise.ts` `defaultRunSummariseDeps` loads both prompts once per process
  (`loadPrompt(PROMPT_PATH)`) and builds both summarisers once; `createAgentSummariser` hard-wires `SUMMARY_MODEL`
  twice (option and init fallback). Smallest seam: `createAgentSummariser({ query, prompt, model? })` plus one
  `effectiveSummariseConfig(root)` in a new `src/core/settings/` module called by `defaultRunSummariseDeps`; the same
  adapter and the same message builders serve the preview. `prompt_sha256` and `model` are already stored per summary.
- **Chat**: `src/core/chat/agent.ts` `CHAT_MODEL = SUMMARY_MODEL` is bound to the constant, so a settings-driven model
  never reaches chat/share; the plan makes `CHAT_MODEL` its own literal so the decoupling is explicit (decision R5).
- **Filters**: a `setFilters` operation beside `addSource`/`removeSource` in `src/core/sources/operations.ts`, under
  `withSourcesLock`, edited by a new `setFiltersEntry` in `src/core/config/write-sources.ts` (`doc.setIn`), validated by
  the unchanged `parseSources`. The previous image parses the file as long as no key is added and both values stay
  positive integers; tighter bounds are an operation rule only.
- **Models**: the SDK (`@anthropic-ai/claude-agent-sdk` 0.3.322) takes `model?: string`; the repo names one id
  (`claude-sonnet-5-5`); the SDK types name `claude-opus-5-5` (and others) only in doc examples. Allow-list default
  `claude-sonnet-5-5` + `claude-opus-5-5`, an owner `[human]` row; `Query.supportedModels()` exists for a later check.
- **Preview**: a fourth sibling of `runShareGeneration` (`src/core/chat/share.ts`): same slot, guards, limit pause and
  fake query, but the **summariser** adapter (structured `json_schema` output) and a guard variant without the chat's
  `no_context` rule; it never calls `store.save`; it is counted against `CHAT_DAILY_TURNS` through a `previews` row in
  `settings.db`; served by `POST /api/settings/preview` (SSE) with Stop through `stopTurnAction`.
- **Portal**: `/settings` „Ustawienia” (kit nav label) with sections Filtry, Model, Prompty (two kinds); Server Actions
  call `requireSession` first then `src/core/settings/` operations; CLI `pnpm run settings …` for FR-015.
- **deploy/**: backup allow-lists (`SNAP_FILE_RE`, both `SUMS_LINE_RE`) and the `ad-ops-root` journal allow-list for
  the new `portal: settings_*` words; no readiness or Friday alarm (decision R4). Installer re-run and home pull script
  update stay `[human]`.
- **Phases**: six — store+ops+CLI (tdd), engine read+backup+deploy regexes (tdd), preview op+route (tdd), portal page
  (impl), E2E + visual (e2e, full E2E), docs (impl).

## Detailed Findings

### (a) Settings store — `data/settings.db`

Pattern to copy (`share.db`, S-05):

- Migrations dir: `src/core/db/share.ts:11` `shareMigrationsDir` = `join(dirname(fileURLToPath(import.meta.url)),
  "share-migrations")`; `src/core/db/chat.ts:10` likewise. Track file `share-migrations/0001_shares.sql`.
- Path: `shareDbPath(env)` (`share.ts:46`) = `join(engineRoot(env), "data", "share.db")` or null without a root
  (`src/core/status/engine-root.ts:5`, `AI_DIGEST_ENGINE_ROOT` → `AI_DIGEST_ROOT`).
- One read-write handle per path per process: module `Map` + `handle(path)` → `openDatabase(path, shareMigrationsDir)`
  (`share.ts:52-61`); `openDatabase` (`src/core/db/open.ts:86`) sets WAL, `busy_timeout = 5000`, `foreign_keys`, and
  migrates; `migrate` throws coded `DB_TOO_NEW` when `user_version` exceeds the track (`open.ts:74`).
- Lazy creation: `readHandle(env)` (`share.ts:70`) returns null when the file is absent, so readers answer empty;
  `writeHandle(env)` (`share.ts:76`) creates. On this path the only creator of `share.db` is `createShare`
  (`share.ts:135`), reached after every refusal (`src/core/chat/share.ts:149`).
- Store readers use the read-write handle (not `src/core/db/read-only.ts`); `read-only.ts` serves `ai-digest.db` and
  `runs.db` and, for chat/share, only the readiness probe (`src/core/portal/readiness.ts` `optionalStoreLines`).

Proposed `settings-migrations/0001_settings.sql` (one transaction): `prompt_versions(id INTEGER PK, kind TEXT CHECK
(kind IN ('summarise','summarise-post')), text TEXT, sha256 TEXT, created_at TEXT, origin TEXT CHECK (origin IN
('save','restore','default')))`, `settings(key TEXT PK, value TEXT, updated_at TEXT)` for `model` and the active
version per kind (`active_summarise`, `active_summarise_post`; absent/`default` = image file), `model_history` (or the
same `settings` rows with a previous value) for one-step undo, `previews(id, kind, item_id, model, prompt_sha256,
started_at, status)` for the budget count. No prompt or output text is stored by a preview.

Engine access: `summarise` reads through the store's `readHandle` (exists-check, then `openDatabase`), so it never
creates the file and migrates an older one. Decision R3 covers an unreadable or newer file.

Backup today: `src/core/run-backup.ts` imports `chatMigrationsDir`/`shareMigrationsDir` and snapshots each optional
database only when it exists (`run-backup.ts:55-69`); `meta` gets `share_user_version=`/`share_shares=` or
`share_db=absent` and `sources_store=` (`run-backup.ts:80-90`); `snapshotDatabase`/`verifyCopy`
(`src/core/db/backup.ts:39`, `:67`) fail the whole snapshot when a copy's `user_version` exceeds the track
(`backup.ts:88-90`) — open follow-up `context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md`
„`runBackup` fails the whole snapshot on a newer optional database” (trigger: a first `0002`). `settings.db` joins with
`settings_user_version=`, `settings_versions=` or `settings_db=absent`; at `0001` the follow-up does not fire.

Rollback safety:
- The previous image's `runBackup` lists files explicitly (S-05 plan `context/archive/2026-11-16-team-summary-share/
  plan.md` rollback note), so a rollback leaves `settings.db` on disk untouched and its snapshots lack it.
- What the owner sees during a rollback: nightly summaries with the image prompt and `claude-sonnet-5-5` (the per-item
  `prompt=<sha8>` and stored `prompt_sha256` equal the image file's hash); no settings page; filters unchanged (file).
  The plan states this as the carried risk; no mechanism can make an image that predates the store read it.
- `[human]` note: the server wrapper's regexes come from the installed `deploy/`, not the image, so they are unaffected
  by a rollback.

Concurrency with the nightly `summarise`:
- `defaultRunSummariseDeps` is called once from `src/core/cli.ts` (summarise branch) and loads both prompts there
  (`run-summarise.ts:28-40`); every item of the batch uses the same summariser. Reading `settings.db` at the same point
  keeps one snapshot per process: a save mid-run applies from the next `summarise` process.
- Writers (portal Server Actions, CLI `settings`) and the reader share WAL + `busy_timeout` 5000 (`open.ts:86`); writes
  are single short transactions (AGENTS.md § Database access).

### (b) Engine read path and the seam

- `src/core/summarise/input.ts:10,12` `PROMPT_PATH`/`POST_PROMPT_PATH` =
  `fileURLToPath(new URL("../prompts/…", import.meta.url))` at module level; `loadPrompt(path)` (`input.ts:22`) returns
  `{text, sha256}` over the exact bytes.
- Builders: `buildUserMessage` (`input.ts:45`), `buildPostMessage` (`input.ts:74`), input `SummaryInputRow`
  (`src/core/db/summaries.ts:24-35`) from `findInput(id)` (`summaries.ts:181-224`), which already runs on a read-only
  handle in the portal (`src/core/status/items.ts:242` `createSummaryStore(db)`).
- Per item: `run-summarise.ts` saves `model: outcome.model, promptSha256: (isPost ? deps.postPrompt :
  deps.prompt).sha256` and prints `… model=<m> prompt=<sha8> …` (`prompt8`); header `summarise: <n> videos waiting
  no_transcript= exhausted= posts_waiting= posts_exhausted=` carries no prompt/model.
- Adapter `createAgentSummariser(deps: { query; prompt: { text; sha256 } })` (`src/core/summarise/agent.ts:51`):
  `systemPrompt: prompt.text`, `tools: []`, `settingSources: []`, `persistSession: false`, `model: SUMMARY_MODEL`
  (`agent.ts:60`), `maxTurns: 5`, `outputFormat: json_schema`; the stored model is the init message's `m.model`
  (`agent.ts:85`) with `SUMMARY_MODEL` as fallback (`agent.ts:73`). Storage: `summaries.model`, `prompt_sha256`
  (`src/core/db/migrations/0003_summaries.sql`).

Seam (smallest, both entries — FR-015):
1. `createAgentSummariser({ query, prompt, model = SUMMARY_MODEL, runtime? })` replacing both literals; `runtime`
   (`abortController`, `env`, `pathToClaudeCodeExecutable`) only for the preview, so CLI options stay identical when
   absent.
2. `src/core/settings/effective.ts` `effectiveSummariseConfig(root)` → `{ prompt: {text, sha256, source}, postPrompt,
   model, store: <word> }`: active version text from `settings.db` (sha over its UTF-8 bytes), else `loadPrompt` of the
   image file; model from the store if it is on the allow-list, else `SUMMARY_MODEL`.
3. `defaultRunSummariseDeps` calls it; the `summarise:` header (first line, not the byte-identical last line of any
   command) gains ` model=<id> prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8> settings=<ok|absent|word>`.
4. The preview calls the same builders and adapter with a candidate `{text, sha256}` and model.

### (c) Filters

- Schema `src/core/config/sources.ts` (`parseSources`): `filters: z.strictObject({ min_duration_sec: positiveInt,
  max_age_days: positiveInt })`, `positiveInt = z.number().int().positive()` (`sources.ts:5`); `filters` required, no
  upper bound, root and `filters` both strict.
- Writer `src/core/config/write-sources.ts`: `parseDocument` + `addIn/setIn/deleteIn` + `toString()` (keeps comments,
  order); `addSourceEntry`/`removeSourceEntry` re-validate with `parseSources`; errors `SourceEditError`
  (`not_listed|last_channel|invalid|invalid_entry`). New `setFiltersEntry(text, {minDurationSec, maxAgeDays}, label)`
  with `doc.setIn(["filters", …], n)` (plain integers, like the seed).
- Operation `src/core/sources/operations.ts`: `addSource(deps, input)`/`removeSource(deps, input)` with result unions;
  `readEffective(root)` reads `resolveSources(root).path` (`src/core/paths.ts` `resolveSources`, data file unless
  ENOENT/ENOTDIR); first write seeds `data/sources.yaml` from the root file by editing the effective text and
  `writeFileAtomic` (`src/core/fs-atomic.ts`) onto `sourcesStorePath(root)`; refusals before the lock.
- Lock `src/core/sources/lock.ts` `withSourcesLock(root, fn, {staleMs=30_000, waitMs=2_000})` → `T | "busy"`.
- Consumers: `src/core/collect.ts` `collectChannel` (both filters), `src/core/collect-blogs.ts` `collectFeed`
  (`max_age_days` only, cutoff `max(previous digest or 7 days, now - maxAge)`).
- Rollback bound: the previous image runs the same strict schema, so any file `setFilters` writes (positive integers, no
  new key) parses there. Bounds (default `min_duration_sec` 0–3600 → must stay ≥ 1 because of `positive()`;
  `max_age_days` 1–60) are an operation-level refusal (`refused{reason:"out_of_range"}`), never a schema change.
  Correction to `change.md` § Owner decisions: the lower bound of `min_duration_sec` is 1, not 0.

### (d) Models

- Installed SDK `node_modules/@anthropic-ai/claude-agent-sdk/package.json` version 0.3.322; `sdk.d.ts` Options
  `model?: string` (≈ line 2045) documented „Claude model to use … Examples: 'claude-sonnet-5', 'claude-opus-4-8',
  'claude-fable-5'”; agent definitions accept aliases `'fable' | 'opus' | 'sonnet' | 'haiku'` (≈ line 56);
  `availableModels` doc names `claude-opus-5` / `claude-opus-5-5` (≈ line 7354); pricing docs name `claude-opus-4-6`,
  `claude-opus-4-7`, `claude-sonnet-4-6`; `Query.supportedModels(): Promise<ModelInfo[]>` (≈ line 3133) lists the
  models the logged-in account may use, with `value`, `resolvedModel`, `displayName`.
- Repo: only `claude-sonnet-5-5` (`agent.ts` `SUMMARY_MODEL`) and the dated init id `claude-sonnet-5-5-20261001` in
  `agent.test.ts`. Profile/env (`context/foundation/autonomous-run.md`, `.env.example`) name no model.
- Chosen default allow-list: `claude-sonnet-5-5` (default) and `claude-opus-5-5` (the one Opus id the SDK names in the
  5.5 line). Subscription access to `claude-opus-5-5` is **not verified** here (no network call in research); the
  `[human]` row confirms, and the plan may add a `settings models` CLI that prints `supportedModels()` for the owner.

### (e) Preview

- Pattern `runShareGeneration` (`src/core/chat/share.ts:50`): `beginTurn()`/`clearTurn()` slot
  (`src/core/chat/active-turn.ts`, `globalThis` symbol), `settleStale*`, `readItem`, `chatQueryFor`
  (`src/core/chat/query-source.ts:50`; fake when `fakeAccepted`, `query-source.ts:27`), `resolveClaudeExecutable`,
  `chatAvailability`, prompt read, adapter, first write after every refusal, abort/`TURN_MAX_MS`/15 s `runActiveMarker`
  poll, limit → `setPause(env, until, "limit")` (chat.db `chat_pause`, `FALLBACK_PAUSE_MS` 5 h), `refuse()` maps
  `run_active|window|paused|budget` to `paused`, else `error`; journal `share_generate=<draft|failed|refused|busy>
  reason= cause=`.
- Guards `src/core/chat/guards.ts`: `Refusal = disabled|no_context|run_active|window|paused|budget` (`guards.ts:40`);
  `chatAvailability` requires `item.state === "ready" && item.summary && item.text` (`guards.ts:139`) — a preview on an
  item without a summary would be refused `no_context`. Budget sum `countTurnsSince + countGenerationsSince >=
  CHAT_DAILY_TURNS` (30) since Warsaw midnight (`guards.ts:148`).
- Consequences: (1) split the gate into the run/window/pause/budget part reusable by the preview and the chat-only
  context check, the preview checking „usable text” (an `ok` transcript or a stored post text via `findInput`); (2) add
  `countPreviewsSince` (settings.db, absent = 0) to the budget sum so chat, share and preview share one budget
  (change.md decision 7); (3) the chat adapter `createChatAgent` has no `outputFormat`, so the preview uses the
  summariser adapter with `runtime` (env whitelist `childEnv`, executable, abort); (4) the E2E fake
  `src/core/chat/e2e-query.ts` emits no `structured_output` — add a summary-shaped branch (and keep `[e2e:limit]`,
  `[e2e:error]`).
- Transport: `POST /api/settings/preview` SSE like `src/app/api/items/[id]/share/route.ts` (session first → 401,
  JSON content type → 415, body cap → 413, `parseBody` → 400; frames `meta|done|stopped|paused|error`, fixed words).
  The body carries the candidate prompt, so the cap is 128 KiB (32 000 characters × up to 3 UTF-8 bytes + margin) not
  4 KiB. No `delta` frames: structured output arrives whole. Stop: `stopTurnAction` + fetch abort (as chat/share).
- Journal: `portal: settings_preview=<done|failed|refused|busy|stopped> reason=<word> [cause=<word>]` plus
  `settings_save=<ok|refused|busy|failed> kind=<filters|model|prompt|restore>` — fixed words, counts, no text.
- Bundle trap: modules with `import.meta.url` must not enter the page bundle — documented at
  `src/core/summarise/channel-label.ts:1-2` and `src/core/chat/active-turn.ts` header. S-05 kept `share.ts`,
  `share-input.ts`, `context.ts` reachable only from the route; pages import `status/items`, `chat/guards`,
  `chat/query-source`, `db/chat`, `db/share` (`src/app/items/[id]/share-props.ts`). So: the preview operation (imports
  `summarise/input`) is reached only from the route; the settings page and its Server Actions import an
  `import.meta`-free `src/core/settings/` store/operations module plus `db/settings.ts` (whose `join(dirname(…
  import.meta.url))` migrations-dir form is the same as `db/share.ts`, already bundled by `share-props.ts`). The page
  shows the default prompt text through a server-side read that does not import `input.ts` (plan decides: a
  `defaultPromptText(kind)` in a route-only module, or a sibling with the `db/share.ts` path form; verified by
  `pnpm build` + smoke).

### (f) Portal

- Pattern `/sources`: `src/app/sources/page.tsx` (`AppShell active="/sources"`, `Suspense` + `LoadingState`, inner
  component `connection()` → `requireSession()`), `actions.ts` (`"use server"`, `requireSession` first, `portalLog`
  via `logEvent`, `revalidatePath`), client forms with `useActionState`, `Input`/`Button`, `role="status"` message.
- Nav: `src/components/reading-desk/nav.ts` `NavLink.href` is a literal union `"/" | "/items" | "/sources"` → add
  `"/settings"`, label „Ustawienia” (`designs/DESIGN.md` nav, `designs/docs/SCREENS.md`).
- Components: `src/components/ui/` `button`, `input`, `textarea`, `verdict-badge`; `reading-desk/primitives.tsx`
  `Card`, `EmptyState`, `LoadingState`, `FilterSelect`; `confirm-delete.tsx` `ConfirmDelete`. No `SettingSwitch`
  needed. Preview result: extract a `SummaryView` from `src/app/items/[id]/item-detail.tsx` `Body` to render stored
  vs candidate side by side with `VerdictBadge`.
- Proxy: no change — `/settings` is gated by default (`src/proxy.ts` `OPEN_PATHS`), `/api/settings/*` gets 401.
- Kit: `designs/DESIGN.md` § Settings (sticky 176 px index, `minmax(0,720px)` column, labels above, prompt editor full
  width min-height 240 px, monospace). These values need tokens (`scripts/ui-literals.test.ts` refuses bracketed
  values). DESIGN-GAPs: filters, model, preview, version list/restore, all copy beyond FR-011's words.
- Packaging: `next.config.ts` `outputFileTracingIncludes` lacks `src/core/prompts/summarise.md`,
  `summarise-post.md` and `src/core/db/settings-migrations/*.sql` → add all three.
- CLI: `src/core/cli.ts` allow-list + usage; lazy `await import("./run-remove-source")` pattern; `package.json`
  `"remove-source": "tsx src/core/cli.ts remove-source"`. New `settings` command: `show`, `set-filters <min> <max>`,
  `set-model <id>`, `restore <summarise|summarise-post> <version|default>` (save of a new prompt from a file
  optional); exit 0 ok, 1 refused, 2 usage/busy/failed (`run-remove-source.ts` convention).
- E2E: seed `tests/e2e/support/engine-seed.ts` `seedEngineRoot` deletes `data/sources.yaml`, `.lock`, `share.db` per
  run → also delete `settings.db`; spec pattern `tests/e2e/portal-sources.spec.ts` (serial, `readFileSync` of the data
  file) and the `.anon` redirect spec.

### (g) deploy/

- `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE` / `SUMS_LINE_RE` and `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`
  allow `data/(ai-digest|chat|share)\.db` → `data/(ai-digest|chat|share|settings)\.db`; tests
  `deploy/systemd/ai-digest-run.test.ts`, `deploy/home/ai-digest-pull.test.ts`; image smoke `scripts/image-smoke.sh`
  „backup in the image: share.db snapshotted when present” → same for settings.db. An old home script rejects a
  snapshot carrying an unknown file (runbook `deploy/README.md` § 17) — order: update the home script before the first
  `settings.db` exists on the server.
- Journal allow-list `deploy/ops/ad-ops-root` (`portal: (…|share_db=|…)` regex) → add `settings_save=|settings_preview=`
  with `deploy/ops/ad-ops.test.ts`.
- Readiness/Friday: `chat_db=`/`share_db=` lines (`src/core/portal/readiness.ts` `optionalStoreLines`) feed the
  Friday alarms `chat-db`/`share-db` (`ai-digest-run.sh` `check_fail share-db`) and also `ad-ops-root` `portal_state`,
  `scripts/prod-verify.sh`, `deploy/readiness-fixtures.ts`, the exact smoke line in `scripts/image-smoke.sh`. Not
  extended (decision R4): the engine never fails on the store; the `summarise:` header word `settings=` is the signal.
- Runbook: § 16 portal journal words, § 17 backup file list; the `[human]` row: re-run the installer and copy the home
  pull script.

### (h) Phasing

| # | Phase | Driver | Full E2E in gate | Deliberate break it protects |
|---|---|---|---|---|
| 1 | `settings.db` track + `src/core/db/settings.ts` + `src/core/settings/` operations (save/restore/default/model, history cap 20) + `setFilters` in the sources store + CLI `settings` | tdd | no | a `setFilters` writing an extra key or 0 → refused, file unchanged; a reader with no file creates none |
| 2 | Engine read: `effectiveSummariseConfig`, `createAgentSummariser({model})`, header words, `CHAT_MODEL` literal; backup snapshot + `meta`; `deploy/` regexes; `next.config.ts` traces | tdd | no | absent store → image prompt sha and `claude-sonnet-5-5` byte-identical; newer store → fallback + `settings=DB_TOO_NEW`; regex without `settings` rejects the snapshot |
| 3 | Preview operation (guard split, budget count, slot, limit pause, fake structured output) + route `/api/settings/preview` + journal words + `ad-ops-root` allow-list | tdd | no | run-active marker / budget → refused with no `previews` row and no `summaries` write |
| 4 | Portal `/settings`: nav, Filtry, Model, Prompty editor + version list/restore + preview pane; Server Actions with `requireSession`; tokens; DESIGN-GAP comments | impl | yes | — (verified by phase 5) |
| 5 | E2E specs (filters save writes only `data/sources.yaml`; prompt save → restore → default; preview with the fake incl. `[e2e:limit]`; anon redirect) + visual gate both themes | e2e | yes | removing `requireSession` from an action, or a preview writing a summary, turns a spec red |
| 6 | Docs: `AGENTS.md`, runbook §§ 16–17, `[human]` rows | impl | no | — |

## Code References

- `src/core/db/share.ts` `shareMigrationsDir`, `shareDbPath`, `handle`, `readHandle`, `writeHandle`, `createShare`,
  `countGenerationsSince` — store pattern and budget count.
- `src/core/db/open.ts` `openDatabase`, `migrate` (`DB_TOO_NEW`), `migrationCount`.
- `src/core/run-backup.ts` `runBackup` (optional DBs, `meta`); `src/core/db/backup.ts` `snapshotDatabase`, `verifyCopy`.
- `src/core/summarise/input.ts` `PROMPT_PATH`, `POST_PROMPT_PATH`, `loadPrompt`, `buildUserMessage`, `buildPostMessage`.
- `src/core/summarise/agent.ts` `SUMMARY_MODEL`, `createAgentSummariser`.
- `src/core/run-summarise.ts` `defaultRunSummariseDeps`, `runSummarise`, `prompt8`.
- `src/core/chat/agent.ts` `CHAT_MODEL`, `createChatAgent`, `childEnv`.
- `src/core/chat/share.ts` `runShareGeneration`, `refuse`, `PROMPT_PATH`; `src/core/chat/guards.ts` `chatAvailability`,
  `CHAT_DAILY_TURNS`, `runActiveMarker`, `QUIET_WINDOWS`; `src/core/chat/active-turn.ts`; `src/core/chat/query-source.ts`
  `fakeAccepted`, `chatQueryFor`; `src/core/chat/e2e-query.ts`.
- `src/core/config/sources.ts` `parseSources`; `src/core/config/write-sources.ts` `addSourceEntry`, `SourceEditError`;
  `src/core/sources/operations.ts` `addSource`, `removeSource`, `readEffective`; `src/core/sources/lock.ts`
  `withSourcesLock`; `src/core/paths.ts` `resolveSources`.
- `src/app/sources/{page.tsx,actions.ts}`; `src/components/reading-desk/nav.ts` `NAV_LINKS`; `src/proxy.ts`
  `OPEN_PATHS`; `src/app/api/items/[id]/share/route.ts`; `src/app/items/[id]/item-detail.tsx` `Body`.
- `next.config.ts` `outputFileTracingIncludes`; `Dockerfile` `USER node`, `COPY src/core`.
- `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`, `SUMS_LINE_RE`, `PORTAL_FLAGS`, `check_fail share-db`;
  `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`; `deploy/ops/ad-ops-root` journal regex.
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` `Options.model`, `ModelInfo`, `Query.supportedModels`.

## Architecture Insights

- „One operation, two entries” (FR-015) is already the S-06 shape: `src/core/sources/operations.ts` + Server Actions +
  `run-*-source.ts`. Settings follow it; the preview follows S-05's „core operation reached only from an API route”.
- Optional SQLite tracks under `root/data` are created by their first writer and are invisible to older images; that is
  the rollback tool for a portal-written file (chat.db, share.db, now settings.db). Unlike those two, settings.db is
  read by the engine, so its failure mode (fallback to the image default) is a product decision (R3).
- A single daily budget across chat, share and preview protects the nightly summarise (PRD § Business Logic Changes).

## Historical Context (from prior changes)

- `context/archive/2026-11-16-portal-sources/change.md` named a `settings.db` track as an option (B) and left it out of
  scope (`plan-brief.md` „Out of scope: … filters editing, `settings.db`”) — supported: nothing was built.
- `context/archive/2026-11-16-team-summary-share/plan.md` Phase 2 is the exact checklist for a new optional track
  (migration, store, guards budget, `run-backup`, both regexes, pull script, `next.config.ts`, image smoke) and its
  rollback note (old `runBackup` lists files explicitly) — supported for settings.db.
- `ai-digest-2-PLAN.md` § 8.5 `settings(key,value)` in the engine DB — contradicted by AGENTS.md (portal never writes
  `ai-digest.db`); superseded by the separate track. § 4 `--model opus` per run — never built (`src/core/cli.ts` usage).
- `change.md` claim table — supported as checked; one correction: `min_duration_sec` lower bound 1 (schema `positive`).

## Related Research

- `context/archive/2026-11-16-team-summary-share/research.md`, `context/archive/2026-11-16-portal-sources/research.md`,
  `context/archive/2026-11-15-item-chat/research.md` — patterns reused, not re-researched.

## Autonomous decisions

- **R1 Store = `data/settings.db`**, not files under `data/prompts/`. Rejected files: history, active pointer, atomic
  restore and the budget row would be hand-built; SQLite gives one transaction per save. Why: same uid/mount as
  share.db, proven lazy pattern. Would change: a need to edit prompts with a shell editor on the server (then a file
  export command, not a file store).
- **R2 Engine reads through the store's `readHandle` (exists-check + `openDatabase`)**, not `read-only.ts`. Rejected
  read-only opener: its exact-version policy would drop the owner's prompt between a deploy with a new migration and
  the first portal write (`DB_TOO_OLD`). Would change: a rule that the engine must never migrate a portal file.
- **R3 Unreadable or newer `settings.db` → `summarise` falls back to the image prompt and `SUMMARY_MODEL`, prints
  `settings=<word>` on its header, exit code unchanged.** Rejected: fail the batch (nightly summaries stop for a
  settings fault; FR-014). Would change: the owner preferring a hard stop over a silent prompt change.
- **R4 No `settings_db=` readiness line and no Friday alarm.** Rejected: six-file `deploy/`/scripts surface for an
  optional file whose failure is not fatal (R3). Would change: R3 flipped to a hard failure.
- **R5 `CHAT_MODEL` becomes its own literal `claude-sonnet-5-5`; the model setting is summarise-only** (change.md
  decision 5). Would change: the owner wanting chat/share on the selector.
- **R6 Allow-list `claude-sonnet-5-5` (default) + `claude-opus-5-5`**, a closed list in code; unknown stored id →
  default. Rejected: free text; aliases (`opus`) whose target moves with the CLI. Would change: the `[human]` row, or
  `supportedModels()` on the subscription not listing `claude-opus-5-5`.
- **R7 Preview = SSE route + one `previews` row in settings.db for the budget**, no summary write, no output stored.
  Rejected: Server Action (no Stop, no streamed state over a minutes-long call); counting in chat.db (mixes tracks).
  Would change: owner wanting previews free of the budget.
- **R8 Preview item picker = recent items with usable text (ok transcript or stored post text)**, stored summary shown
  beside the candidate. Would change: a design input placing the preview on the item page instead.
- **R9 Filter bounds as operation refusals** (`min_duration_sec` 1–3600, `max_age_days` 1–60); schema unchanged.

## Open Questions

- `[human]` rows (change.md § Owner decisions): model list (R6, Opus access unverified), history depth 20, preview
  budget, filter bounds (lower bound now 1), prompt cap 32 000, DESIGN-GAP acceptance, installer re-run + home pull
  script before the first `settings.db` exists.
- Plan must verify by `pnpm build` + smoke that the settings page bundle does not pull `summarise/input.ts`
  (bundle-trap check), and decide where the default prompt text for the editor is read.
