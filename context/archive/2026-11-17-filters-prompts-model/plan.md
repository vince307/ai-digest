# filters-prompts-model Implementation Plan

## Overview

Roadmap slice S-07 (FR-011 with FR-014, FR-015, FR-016): the owner changes the filters (`min_duration_sec`,
`max_age_days`), the two summarise prompts (`summarise.md` for videos, `summarise-post.md` for blog posts) and the
summarise model in a new portal page `/settings` „Ustawienia”; previews a candidate prompt (and model) on a chosen item
before saving; and restores an earlier prompt version or the image default. The engine reads the settings at the start
of every `summarise` process, without the portal (FR-014); every portal write calls the same `src/core/` operation as a
new `pnpm run settings …` command (FR-015).

Filters stay where they already live (`data/sources.yaml`, a new `setFilters` operation beside `addSource`/`removeSource`).
Prompt versions, the active pointer, the model and the preview budget rows live in a new portal-written, engine-read file
`<root>/data/settings.db` on its own forward-only track `src/core/db/settings-migrations/`, which the previous image never
opens. A preview is a sibling of S-05's `runShareGeneration`: same slot, guards, deadline, limit pause and daily budget
(`CHAT_DAILY_TURNS`), its own structured-output adapter, and it never writes a summary.

Production ships with chat `disabled` (no token in `portal.env` yet), so a preview is refused there before it writes
anything; a prompt or model save works at once and creates `settings.db` — the rollout window below is about that file.

## Current State Analysis

Grounded in `research.md` (a)–(h) and re-checked for this plan on `3ad9548` (code = `31add89`):

- **Prompts and model.** `src/core/summarise/input.ts` `PROMPT_PATH`/`POST_PROMPT_PATH` are module-level
  `new URL("../prompts/…", import.meta.url)` paths (the bundle trap: never importable from a page or Server Action
  graph); `loadPrompt` hashes the exact bytes. `src/core/summarise/agent.ts` `SUMMARY_MODEL = "claude-sonnet-5-5"` is
  hard-wired twice in `createAgentSummariser` (option and init fallback); the adapter retries (`MAX_ATTEMPTS` 2), has no
  abort, and detects limits only from `assistantError`/429, never from a `rate_limit_event`. `src/core/chat/agent.ts`
  `CHAT_MODEL = SUMMARY_MODEL`. `src/core/run-summarise.ts` `defaultRunSummariseDeps` loads both prompts and builds both
  summarisers once per process; per item it stores `model` and `prompt_sha256` (migration 0003) and prints
  `prompt=<sha8>`; the `summarise:` header carries no prompt or model word.
- **Filters.** `src/core/config/sources.ts` `parseSources` (`z.strictObject`, `filters` required, both values
  `positiveInt`, no upper bound); writer `src/core/config/write-sources.ts` (`addSourceEntry`, `removeSourceEntry`,
  `SourceEditError`); operation `src/core/sources/operations.ts` (`addSource`, `removeSource`, `readEffective`, seeding
  `data/sources.yaml` from the root file on the first write, `writeFileAtomic`); lock `src/core/sources/lock.ts`
  `withSourcesLock` → `T | "busy"`. Consumers `src/core/collect.ts` (both values) and `src/core/collect-blogs.ts`
  (`max_age_days`).
- **Optional store pattern.** `src/core/db/share.ts`: `shareMigrationsDir` (`join(dirname(fileURLToPath(import.meta.url)),
  "share-migrations")` — the bundle-safe path form, already in the item page graph through `share-props.ts`),
  `shareDbPath(env)` under `engineRoot(env)`, one cached handle per path, `readHandle` null for an absent file,
  `writeHandle` the only creator, `countGenerationsSince` for the budget.
- **Guards.** `src/core/chat/guards.ts` `chatAvailability(env, item, now, deps)` refuses in order `disabled`
  (`api_key|no_token|no_binary`) → `no_context` (needs a stored summary) → `run_active` (`runActiveMarker`) → `window`
  (`QUIET_WINDOWS`, skipped for the fake) → `paused` (`readPause`) → `budget` (`countTurnsSince + countGenerationsSince
  >= CHAT_DAILY_TURNS`, Warsaw day). `src/core/chat/share.ts` `runShareGeneration` is the sibling to copy (`beginTurn`,
  `chatQueryFor`, `childEnv`, `withDeadline`, `setPause` on a rejected limit, `refuse()` mapping to `paused|error`).
- **E2E fake.** `src/core/chat/e2e-query.ts` `createE2eQuery` keys on `params.prompt` only (share task line, then the
  `Pytanie:` markers); it never yields `structured_output`.
- **Backup chain.** `src/core/run-backup.ts` snapshots `chat.db`/`share.db` only when present (meta
  `share_user_version=`/`share_shares=` or `share_db=absent`); it clears `backup-staging/` at every run.
  `deploy/systemd/ai-digest-run.sh` `publish_backup` (`SNAP_FILE_RE`, `SUMS_LINE_RE`) and `deploy/home/ai-digest-pull.sh`
  (`SUMS_LINE_RE`) accept exactly `data/(ai-digest|chat|share)\.db`, `sources.yaml`, `meta`, `SHA256SUMS`,
  `digest/<week>.md`; an unknown staged file is `publish_fail "unexpected staged file"` → `die` (exit 3, no stamp, no
  prune, `OnFailure=ai-digest-alert@%n.service` mails the journal); the pull script rejects the snapshot (`SHA256SUMS line
  is not in the fixed shape`, exit 1, no ack).
- **Portal.** `/sources` is the form-page pattern (`page.tsx` with `connection()` → `requireSession()`, `actions.ts`
  `"use server"` with `requireSession` first, `portalLog`, `revalidatePath`); `src/components/reading-desk/nav.ts`
  `NavLink.href` literal union `"/" | "/items" | "/sources"`; `src/app/api/items/[id]/share/route.ts` is the SSE route
  pattern (401/415/413/400, fixed frames); `src/app/landing/landing-imports.test.ts` is the module-graph test pattern;
  `next.config.ts` `outputFileTracingIncludes` lacks `summarise.md`, `summarise-post.md` and any settings track.
- **Journal.** `deploy/ops/ad-ops-root` keeps only the listed `portal:` words (`…|share_generate=|share_send=|share_db=|…`).
- **CLI.** `src/core/cli.ts` command allow-list + usage string, lazy `await import("./run-remove-source")`; `package.json`
  scripts.
- **SDK.** `@anthropic-ai/claude-agent-sdk` 0.3.322, `Options.model?: string`; ids appear only in doc examples
  (`claude-opus-5-5` among them). No test calls Claude.

## Desired End State

- `/settings` „Ustawienia” (nav entry after „Źródła”) shows three sections: **Filtry** (two integer inputs, save),
  **Model** (a select over a closed list, save), **Prompty** (two tabs or blocks: wideo / wpisy; each a monospace editor
  with the active text, the source „domyślny z obrazu” or „wersja N”, the version list (newest 20) with „Przywróć” per
  row and „Przywróć domyślny”, „Zapisz” and „Podgląd”).
- „Podgląd” on a chosen item (picker: the 20 newest items of that kind with usable text) streams one preview through
  `POST /api/settings/preview`: the candidate summary (verdict badge, TL;DR, sections) beside the stored one; Stop works;
  refusals show the chat's copy (`disabled`, `run_active`, `window`, `paused`, `budget`). A preview writes one budget row
  in `settings.db` (after every refusal) and never a summary.
- `pnpm run settings show | set-filters <min_sec> <max_days> | set-model <id> | restore <summarise|summarise-post>
  <version> | default <summarise|summarise-post>` runs the same operations (exit 0 ok, 1 refused, 2 usage/busy/failed).
- The nightly `summarise` reads `settings.db` once per process: active versions and the model, else the image files and
  `SUMMARY_MODEL`; header line gains ` model=<id> prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8>
  settings=<ok|absent|too_new|unreadable>`; a broken or newer store never stops the batch (fallback, exit unchanged).
- With no `settings.db` (production today, and after a rollback): every engine output byte-identical to `31add89` except
  the header suffix (`settings=absent`, image hashes, `claude-sonnet-5-5`).
- Nightly backup snapshots `settings.db` only when it exists (meta `settings_user_version=`, `settings_versions=` or
  `settings_db=absent`); both installed-script regexes accept `data/settings.db`.
- Journal words (fixed words only): `portal: settings_save=<ok|refused|busy|failed> kind=<filters|model|prompt|restore|default>[ reason=<word>]`,
  `portal: settings_preview=<done|failed|refused|busy|stopped|paused> reason=<word>[ cause=<word>]`, `portal: settings_db=<word>`.
  No prompt text, item id or summary in any line.

Verify: the local gate per phase (contract § Verification); image build + `scripts/image-smoke.sh` in Phase 2; the
install-ops container test and shellcheck in Phases 2–3; `[visual]`, `[reviewer] (CI at ship)` and `[human]` rows.

### Key Discoveries:

- The summariser adapter is wrong for a preview (two attempts, no abort, no `rate_limit_event`); AGENTS.md § Claude Agent
  SDK asks for one adapter per use. A preview adapter beside it reuses its JSON schema export and `summarySchema` parse.
- `settings.db` is the first optional store the **engine** reads; a fault there must degrade to the image defaults
  (research R3) and be visible in the `summarise:` header and on `/settings`, never stop the nightly run.
- The previous image's `runBackup` lists files explicitly and its code names no `settings.db` (`git grep` on `main`:
  archived docs only), so a rollback leaves the file untouched and its snapshots lack it.
- Chat is `disabled` in production; the preview is refused at `disabled` before its first write, so in production only a
  prompt or model save (or the CLI) can create `settings.db` until the owner adds the token.

## What We're NOT Doing

- No `share.md`/`chat.md` editing; chat and share stay on `CHAT_MODEL` (now its own literal, same value).
- No version history for the model or the filters: they are current values (undo = set again); the journal records each
  save. Prompt history only, 20 per kind, restore copies forward (history never rewritten).
- No re-summarising on save; already-stored summaries stay (`summarise <id> --force` remains the CLI tool). No scheduled
  activation; a save applies from the next `summarise` process.
- No `settings_db=` readiness line, no Friday alarm word (R4); no new unit, container flag, `portal.env` name or secret.
- No schema change to `sources.yaml` (new keys would make the previous image refuse the file); bounds are operation rules.
- No free-text model id, no alias (`opus`), no `supportedModels()` call in product code.
- No `settings save <kind> <file>` CLI (the emergency path is restore/default); no persistent summary history (follow-up
  `video-verdict-summary` #3 stays open beyond the side-by-side preview).
- No engine-track migration (`ai-digest.db` stays at `user_version` 8).
- The run never reinstalls `deploy/`, copies the pull script, adds the chat token or calls Claude.

## Implementation Approach

Bottom-up, each phase green on its own: the store and operations with the CLI (1), the engine read path plus backup and
`deploy/` coverage before any portal can write the file (2), the preview operation and route (3), the page (4), the seam
sweep with docs (5), then browser proofs and the visual gate (6). The page imports only `import.meta.url`-free or
bundle-safe modules; the preview operation (which imports `summarise/input.ts`) is reachable only from the route.

## Critical Implementation Details

- **Creation order.** Only these create `settings.db`: `savePromptVersion`, `restorePromptVersion`,
  `resetPromptToDefault`, `setModel` (portal or CLI) and `runSettingsPreview` **after** `beginTurn`, the item check and the
  availability guard pass. Readers (`summarise`, the page, the budget count, backup) never create it. `setFilters` never
  touches it.
- **One snapshot per `summarise` process.** `effectiveSummariseConfig` is called once in `defaultRunSummariseDeps`; a save
  mid-batch applies from the next process. The engine opens the store only when the file exists, then through
  `openDatabase` (migrates an older track, throws `DB_TOO_NEW` on a newer one → fallback `settings=too_new`).
- **Hash rule.** A stored version's `sha256` is over its UTF-8 bytes; a version whose text equals the image file has the
  same hash as `loadPrompt`, so `prompt_sha256` in `summaries` traces any summary to its version.
- **Bundle trap.** `src/app/settings/**` (page, client files, `actions.ts`) must not reach `src/core/summarise/input.ts`
  or `src/core/settings/preview.ts`; the image default text is read by `src/core/settings/defaults.ts` with the
  `db/share.ts` path form (`join(dirname(fileURLToPath(import.meta.url)), "..", "prompts", <file>)`) and both prompt
  files are traced in `next.config.ts`. A module-graph test (pattern `landing-imports.test.ts`) and `pnpm build` + smoke
  + the E2E default-text assertion prove it.
- **Rollout window (deploy → owner reinstall).** The server wrapper and the home pull script come from the installed
  `deploy/`, not the image. Backup includes `settings.db` **only when it exists**, so nothing changes until the first
  save. Owner order (runbook § 15/§ 17, `[human]` row 2.7): reinstall `deploy/` from this merge (it also carries the
  reinstall already pending from PR #90) and copy the pull script **before the first save in `/settings`**. If the owner
  saves first: that night `ai-digest-run backup` refuses the snapshot (`publish refused: unexpected staged file`, exit 3),
  the alert unit mails the journal (subject `AI Digest — błąd: ai-digest-backup.service (exit 3)`), every later night
  repeats it (staging is rebuilt each run), and after 48 h the Friday check alarms `backup-stamp`. No data loss: the live
  files are untouched, the newest 7 published snapshots stay (prune is not reached), the Pi keeps its copies. Reinstall
  ends it the next night. If the server is reinstalled but the Pi script is old: each pull prints `pull: name=<n> rejected
  | SHA256SUMS line is not in the fixed shape` and exits 1, nothing is acked, and the server's Friday check alarms
  `pull-stamp` after 72 h; copying the script ends it at the next pull. A preview cannot open the window in production
  while chat is disabled.
- **Rollback (previous image `31add89`).** The owner sees: nightly summaries with the image `summarise.md`/
  `summarise-post.md` and `claude-sonnet-5-5` (per-item `prompt=<sha8>` equals the image hash; the header has no new
  words), no `/settings` page (404 behind the gate) and no nav entry, filters as last saved (they live in
  `data/sources.yaml`, which the old strict schema parses), no preview. `settings.db` stays on disk untouched (the old
  code never opens it; the installed wrapper still snapshots it when reinstalled, since the regex is in `deploy/`, not the
  image). Roll-forward finds every version, the active pointers and the model again.

## Phase 1: Settings store, operations, filters write and CLI

Driver: tdd (no `settings.db` track, store, operation, `setFilters` or `settings` command exists; each can fail first)
Full e2e in phase gate: no

### Overview

The `settings.db` track and store, the settings operations (save, restore, default, model) with the history cap, the
filters operation over the sources store, and the CLI entry. Nothing reads the store yet.

### Changes Required:

#### 1. Migration

**File**: `src/core/db/settings-migrations/0001_settings.sql`

**Intent**: one forward-only transaction creating the settings schema.

**Contract**: `prompt_versions(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('summarise','summarise-post')),
text TEXT NOT NULL, sha256 TEXT NOT NULL, origin TEXT NOT NULL CHECK (origin IN ('save','restore')), restored_from
INTEGER NULL, created_at TEXT NOT NULL)`; `settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT
NULL)` with keys `model`, `active_summarise`, `active_summarise_post` (value a version id or `default`); `previews(id
INTEGER PRIMARY KEY, kind TEXT NOT NULL, model TEXT NOT NULL, prompt_sha256 TEXT NOT NULL, status TEXT NOT NULL CHECK
(status IN ('running','done','failed','stopped','paused','interrupted')), started_at TEXT NOT NULL, ended_at TEXT NULL)`
— no prompt, item or output text in `previews`.

#### 2. Store

**File**: `src/core/db/settings.ts` (new)

**Intent**: the `db/share.ts` pattern for the new file, plus the queries the operations, the engine and the budget need.

**Contract**: `settingsMigrationsDir`, `settingsDbPath(env)`, cached `handle`, `readHandle(env)` (null when absent),
`writeHandle(env)`; `readSettingsState(env)` → `{ state: "absent" } | { state: "ok", model, active: Record<Kind,
number|"default">, versions: Record<Kind, Version[]> } | { state: "too_new" | "unreadable" }` (never throws; the code
word from `DB_TOO_NEW` vs anything else); `insertVersion`, `setActive`, `setModelRow`, `pruneVersions(kind, keep=20,
activeId)` (never deletes the active one); `beginPreview`, `finishPreview`, `settleStalePreviews` (`running` older than
`TURN_MAX_MS + DEADLINE_GRACE_MS` → `interrupted`, existence-gated), `countPreviewsSince(env, dayStart)` (absent file =
0). Writes are single short transactions.

#### 3. Defaults, kinds and models

**File**: `src/core/settings/defaults.ts`, `src/core/settings/models.ts` (new)

**Intent**: the image default text per kind without `summarise/input.ts`, and the closed model list.

**Contract**: `PromptKind = "summarise" | "summarise-post"`; `imagePrompt(kind)` → `{ text, sha256 }` (exact bytes, same
hash as `loadPrompt`) using the bundle-safe path form; `SUMMARY_MODELS = ["claude-sonnet-5-5", "claude-opus-5-5"] as
const`, `DEFAULT_MODEL = SUMMARY_MODEL`, `isSummaryModel(id)`. `src/core/summarise/input.ts` keeps its exports
(`PROMPT_PATH` users unchanged).

#### 4. Operations

**File**: `src/core/settings/operations.ts` (new)

**Intent**: the one set of write operations for both entries (FR-015).

**Contract**: `savePromptVersion(env, kind, text)` (refusals before any write: `empty`, `too_long` > 32 000 characters,
`nul`; a text equal to the active text → `unchanged`; ok → new version, active, prune), `restorePromptVersion(env, kind,
id)` (`not_found` → refused; copies the text forward as `origin='restore'`, `restored_from=id`), `resetPromptToDefault(env,
kind)` (active = `default`; versions kept), `setModel(env, id)` (`unknown_model` refused). Each returns `{ result: "ok" }
| { result: "refused"; reason } | { result: "failed"; cause }`; `failed` carries a `describeDbError`-shaped cause
(name + code), `too_new` store → `failed` with cause `DB_TOO_NEW` and no write.

**Root resolution (plan-review F2).** The store, the operations and `effectiveSummariseConfig` take the `share.ts`-style
`env` and resolve the file through `engineRoot(env)` (no repo-root fallback). The portal passes `process.env`. Every CLI
entry (`run-settings.ts`, `defaultRunSummariseDeps(root)`) passes a fresh `{ AI_DIGEST_ROOT: root }` built from the root it
already resolved (`resolveRoot`, same rules as `fetch`), never `process.env` (a stray `AI_DIGEST_ENGINE_ROOT` must not
redirect the engine). Case: with no `AI_DIGEST_ROOT`/`AI_DIGEST_ENGINE_ROOT` in the process env, the CLI on a temp root
writes and `summarise` reads `<root>/data/settings.db`.

#### 5. Filters write

**File**: `src/core/config/write-sources.ts`, `src/core/sources/operations.ts`

**Intent**: a third sources-store operation under the same lock and seeding.

**Contract**: `setFiltersEntry(text, { minDurationSec, maxAgeDays }, label)` with `doc.setIn(["filters", …], n)`,
re-validated by the unchanged `parseSources`; `setFilters(deps, { minDurationSec, maxAgeDays })` → `ok | refused{reason:
"out_of_range" | "invalid_input"} | busy | failed`; bounds integers `min_duration_sec` 1–3600, `max_age_days` 1–60
(refused before the lock, file unchanged); no key added, comments and order kept.

#### 6. CLI

**File**: `src/core/run-settings.ts` (new), `src/core/cli.ts`, `package.json`

**Intent**: the emergency entry, lazy-imported like `run-remove-source`.

**Contract**: `pnpm run settings show` (one line per field: `filters min_duration_sec=<n> max_age_days=<n>`, `model=<id>
source=<data|image>`, `prompt kind=<k> active=<default|v<id>> sha=<sha8> versions=<n>`, `settings=<ok|absent|too_new|unreadable>`),
`set-filters <min_sec> <max_days>`, `set-model <id>`, `restore <kind> <id>`, `default <kind>`; exit 0 ok, 1 refused
(`Refused: <reason>`), 2 usage, busy or failed (`Error: …`). Same root rules as `fetch` (`AI_DIGEST_ROOT`).

### Success Criteria:

#### Automated Verification:

- Store, operations, filters and CLI cases green: absent file → readers answer absent and create nothing; save → active;
  same text → `unchanged`; 21 saves keep 20 and the active one; restore copies forward; default keeps versions; unknown
  model refused; `too_new` file (user_version 2) → readers `too_new`, writes `failed` with no change; CLI with no root
  variable in the process env writes `<root>/data/settings.db` of the resolved root (F2); filters bounds and
  `invalid_input` refused with the file byte-identical; first `setFilters` seeds `data/sources.yaml` and leaves the root
  file unchanged; a written file parses with `parseSources`; CLI exit codes 0/1/2
- Deliberate breaks, each red then restored: `readHandle` without its existence check → the „absent creates nothing” case
  red (meta-check: the case asserts the file is absent after the read, not only an empty answer); drop the
  `out_of_range` bound → the bounds case red; let `pruneVersions` delete by age only → the „active kept” case red
- Gate counts baseline + delta; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `0001_settings.sql` is one transaction; `previews` holds no text; no write path creates the file before its
  refusals; `setFilters` adds no key to `sources.yaml`

---

## Phase 2: Engine read path, backup coverage, `deploy/` regexes and packaging

Driver: tdd (no engine read of the store, no model parameter, no header words and no settings backup case exist)
Full e2e in phase gate: no

### Overview

The nightly `summarise` uses the active prompts and model; backup carries `settings.db` when present; both installed
scripts accept it; the image and the standalone build carry the prompts and the track.

### Changes Required:

#### 1. Effective config

**File**: `src/core/settings/effective.ts` (new)

**Intent**: the one engine read of the settings.

**Contract**: `effectiveSummariseConfig(env)` → `{ prompt: { text, sha256, source: "data" | "image" }, postPrompt: {…},
model, modelSource: "data" | "image", store: "ok" | "absent" | "too_new" | "unreadable" }`; stored model off the list →
`SUMMARY_MODEL` with `modelSource: "image"`; any store fault → all image defaults; never throws.

#### 2. Adapter model parameter and chat decoupling

**File**: `src/core/summarise/agent.ts`, `src/core/chat/agent.ts`

**Intent**: the model becomes a parameter; chat keeps its own constant.

**Contract**: `createAgentSummariser({ query, prompt, model = SUMMARY_MODEL })` uses `model` for the option and the init
fallback; `cliJsonSchema` exported for the preview adapter; `CHAT_MODEL = "claude-sonnet-5-5"` own literal (not bound to
`SUMMARY_MODEL`). Options otherwise byte-identical.

**Follow-ups this edit fires (plan-review F3).** `Trigger: the next edit of src/core/summarise/agent.ts` names
observability-fixes #24 (reason scrub/quote), env-failures-and-unsent-week #1 and #2, failed-item-retries #1 and
audit-fixes-batch #6 (thrown 429 classified by text), source-health-and-blog-fixes #2 (rest of video-verdict-summary #8).
Deferred, not taken: this edit adds a parameter and an export and changes no error path, result parsing or
classification, which is what each of them is about; the preview adapter (Phase 3) emits fixed words only, so #24's quote
problem cannot reach a new line. Phase 5 carries them forward in `follow-ups/review-fixes.md` re-armed to `Trigger: the
next edit of the error classification or result parsing in src/core/summarise/agent.ts`.

#### 3. `summarise` wiring and header

**File**: `src/core/run-summarise.ts`

**Intent**: one snapshot per process; visible source.

**Contract**: `defaultRunSummariseDeps` calls `effectiveSummariseConfig` once and builds both summarisers with its prompts
and model; the `summarise:` header line ends ` model=<id> prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8>
settings=<word>`; per-item lines unchanged (`prompt=<sha8>` of the effective prompt); exit codes unchanged; the stored
`prompt_sha256` is the effective hash.

#### 4. Backup

**File**: `src/core/run-backup.ts`

**Intent**: the `share.db` rule for the new file.

**Contract**: when `data/settings.db` exists, snapshot it (`settingsMigrationsDir`, `countedTables: ["prompt_versions"]`)
as `data/settings.db`; meta `settings_user_version=<n>`, `settings_versions=<n>` or `settings_db=absent`.

#### 5. Installed scripts

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh`, their tests

**Intent**: accept the new file name.

**Contract**: `SNAP_FILE_RE` and both `SUMS_LINE_RE` use `data/(ai-digest|chat|share|settings)\.db`; harness cases
„publishes / pulls a snapshot that carries data/settings.db” and the unknown-name rejection still red for another name.

#### 6. Packaging and image smoke

**File**: `next.config.ts`, `scripts/image-smoke.sh`

**Intent**: the standalone build and the image carry what the portal and engine read.

**Contract**: `outputFileTracingIncludes` adds `src/core/db/settings-migrations/*.sql`, `src/core/prompts/summarise.md`,
`src/core/prompts/summarise-post.md`; image smoke adds „portal image carries the settings track” and „backup in the
image: settings.db snapshotted when present” (meta `settings_user_version=1`).

### Success Criteria:

#### Automated Verification:

- Effective config, adapter, run-summarise header, backup and both script-harness cases green: absent store → image
  hashes and `claude-sonnet-5-5`, header `settings=absent`, every other output line byte-identical to the current test
  expectations; stored version and `claude-opus-5-5` used and stored per summary; store at user_version 2 → fallback,
  `settings=too_new`, exit unchanged; backup with and without `settings.db` (file set and meta)
- Deliberate breaks, each red then restored: `effectiveSummariseConfig` ignoring the active pointer → the „data prompt
  used” case red; `runBackup` always writing `data/settings.db` → the „absent” file-set case red; `settings` removed from
  `SNAP_FILE_RE` → the wrapper „carries data/settings.db” case red (meta-check: the same snapshot without the file stays
  green, so the regex is what is proven); the fallback `try` removed → the `too_new` case throws
- Image build + `scripts/image-smoke.sh` with both new lines and `ALL PASSED`; install-ops container test `ALL PASSED`;
  shellcheck clean
- Gate counts baseline + delta; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] Options passed to the SDK identical except `model`; `CHAT_MODEL` no longer imports `SUMMARY_MODEL`; no
  engine path creates `settings.db`
- [reviewer] (CI at ship) `image` job log (`scripts/ci-local.sh --log <merge sha> image`) has `PASS: backup in the image:
  settings.db snapshotted when present` and `ALL PASSED`; `ops-check` log has `PASS: systemd units installed and
  verified` and `ALL PASSED`
- [human] Reinstall `deploy/` from this merge or later (also the pending PR #90 reinstall) and copy the pull script
  **before the first save in `/settings`**: Mac `git checkout main && git pull && rsync -rlpt --delete deploy/
  root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`, then `ssh root@<host>.<tailnet>.ts.net 'bash
  /root/ai-digest-deploy/ops/install-ops.sh'` (`changed:` `ai-digest-run`, `ad-ops-root`; `done`); home device (runbook
  § 17): `scp deploy/home/ai-digest-pull.sh <home-device>:/tmp/` then on it `install -m 755 /tmp/ai-digest-pull.sh
  ~/ai-digest-pull.sh`; next night `run: mode=backup published=…` and `pull: … acked=…`

---

## Phase 3: Preview operation, adapter, guard split, budget and route

Driver: tdd (no preview adapter, operation, guard variant, preview count or route exists; each can fail first with a fake `query`)
Full e2e in phase gate: yes (adds the route `POST /api/settings/preview`)

### Overview

One preview = one model call with the candidate prompt and model on a chosen item, behind the chat guards and budget,
streamed as SSE frames, Stop through `stopTurnAction`, nothing written but the budget row.

### Changes Required:

#### 1. Guard split and shared budget

**File**: `src/core/chat/guards.ts`

**Intent**: reuse every guard except the chat's context rule; one daily budget.

**Contract**: `runAvailability(env, now, deps)` = `disabled` → `run_active` → `window` → `paused` → `budget`;
`chatAvailability` = config part, then `no_context`, then the same rest (refusal order unchanged for chat); budget sum
`countTurnsSince + countGenerationsSince + countPreviewsSince >= CHAT_DAILY_TURNS`. A faulty `settings.db` (`too_new`,
corrupt, busy) makes `countPreviewsSince` throw like `countGenerationsSince` does on a faulty `share.db`: the guard does
not catch it, so chat, share and preview fail closed through their existing catch (unavailable, never an unbudgeted turn;
precedence rule). The preview route logs `settings_db=error` for it; chat/share keep their `chat_db=error` word (Known
risks).

#### 2. Preview adapter

**File**: `src/core/settings/preview-agent.ts` (new)

**Intent**: the chat adapter's shape (single attempt, abort, `childEnv`, executable path, `rate_limit_event` rejected →
limit, warning remembered, API-key source refused) with the summariser's output contract.

**Contract**: `createPreviewAgent({ query, claudeExecutable, env })(input: { systemPrompt, message, model, abortController })`
→ `{ kind: "complete", summary: Summary, model } | { kind: "stopped" | "limit" | "auth" | "error", reason, cause, limitType?, resetsAt? }`;
`outputFormat: json_schema` from `cliJsonSchema()`, `summarySchema.safeParse` of `structured_output` (invalid → `error`
`cause=invalid_output`); `tools: []`, `settingSources: []`, `persistSession: false`, `maxTurns: 5`; never retries.

#### 3. Operation

**File**: `src/core/settings/preview.ts` (new; route-only, imports `summarise/input.ts`)

**Intent**: the sibling of `runShareGeneration`.

**Contract**: `runSettingsPreview(env, { kind, itemId, text, model }, emit)`: validate (`text` rules of
`savePromptVersion`, `isSummaryModel`, kind/item match) → `beginTurn` (`busy`) → `settleStalePreviews` → read the item
input read-only (`findInput`; no usable text → refused `no_text`) → `runAvailability` → **first write** `beginPreview` →
`buildUserMessage`/`buildPostMessage` → adapter under `withDeadline(TURN_MAX_MS + DEADLINE_GRACE_MS)` with the 15 s
`runActiveMarker` poll → `finishPreview`; a rejected limit → `setPause` (chat.db, the existing pause) and `paused`; emits
`meta{previewId,turnId}`, `done{summary,model,stored}` (stored = the item's current summary or null), `stopped`,
`paused{reason,until?}`, `error{reason}`; journal one line `settings_preview=<…> reason=<word>[ cause=<word>][ limit_*]`.
Never calls a summaries writer.

#### 4. Route and journal allow-list

**File**: `src/app/api/settings/preview/route.ts` (new), `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`

**Intent**: the share route pattern with a larger body cap; the journal words reach `ssh ad-ops runs`.

**Contract**: `POST` JSON `{kind, itemId, text, model}`; session first (401), JSON content type (415), body cap 128 KiB
(413), parse (400 `bad_request` with `cause=`); SSE frames above, fixed words; `ad-ops-root` portal regex adds
`settings_save=|settings_preview=|settings_db=`.

#### 5. E2E fake branch

**File**: `src/core/chat/e2e-query.ts`

**Intent**: a structured-output reply for the preview without Claude.

**Contract**: when `options.outputFormat?.type === "json_schema"`: init, then markers read from `options.systemPrompt`
(`[e2e:limit]` rejected `rate_limit_event`, `[e2e:error]` error result, `[e2e:auth]` 401), else after `delayMs` a
success result with `structured_output` = a fixed `summarySchema`-valid Polish summary (verdict `watch`, TL;DR „Testowy
podgląd E2E …”); existing chat and share branches unchanged.

### Success Criteria:

#### Automated Verification:

- Guards, adapter, operation, route, fake and `ad-ops` cases green: refusal order for chat unchanged; preview refused
  `disabled`, `run_active`, `window`, `paused`, `budget`, `no_text`, `busy` with no `settings.db` created on a fresh root;
  29 chat turns + 1 preview → budget; a `too_new` `settings.db` makes `chatAvailability` throw (fail closed, F4) and the
  preview answer `error` with `settings_db=error`; one `query` call per preview; done frame carries the candidate and the stored
  summary; `[e2e:limit]` → pause written and `paused`; Stop → `stopped` row; route 401/415/413/400; journal lines carry
  no prompt text or item id
- Deliberate breaks, each red then restored: `beginPreview` before `runAvailability` → the „disabled creates no file”
  case red; `countPreviewsSince` dropped from the sum → the budget case red; a retry loop in the adapter → the „one query
  call” case red; `requireSession` removed from the route → the 401 case red
- install-ops container test `ALL PASSED`; shellcheck clean
- Gate counts baseline + delta; local gate green incl. full E2E (baseline 55, no new spec yet) and smoke 3100; ports free

#### Manual Verification:

- [reviewer] Preview never imports a summaries writer; no retry; API key only in the refusal check; `preview.ts` and
  `summarise/input.ts` reachable only from the route
- [human] Owner accepts: a preview counts as one turn of `CHAT_DAILY_TURNS` (30, shared with chat and share), is
  refused in quiet windows, during a run and after a limit, and the model list `claude-sonnet-5-5` (default) +
  `claude-opus-5-5` — after the token, confirm the subscription serves `claude-opus-5-5` with one live preview (the
  `done` frame's `model`), else a fix slice drops it

---

## Phase 4: `/settings` page — filters, model, prompts, versions, preview pane

Driver: impl (the page composes operations and the route built in Phases 1–3; its browser behaviour is proven in Phase 6)
Full e2e in phase gate: yes (new route `/settings` and a nav entry on every page)

### Overview

The page, its Server Actions and client leaves, on the shared components and tokens, with DESIGN-GAP comments.

### Changes Required:

#### 1. Page and props

**File**: `src/app/settings/page.tsx`, `src/app/settings/settings-props.ts` (new)

**Intent**: the `/sources` page shape; one server pass behind `requireSession`.

**Contract**: `AppShell active="/settings"`, `Suspense` + `LoadingState`, inner `connection()` → `requireSession()`;
props from `readEffective` (filters), `readSettingsState` + `imagePrompt` (prompts, versions, model) and a candidate list
`listPreviewCandidates(db, kind, 20)` (new read in `src/core/db/item-browse.ts`: accepted items of that kind with an `ok`
transcript or a stored post text, newest first) over `read-only.ts`; any store fault degrades its section to
„niedostępne” and logs one `portal: settings_db=<word>` line; the engine DB fault empties the picker only.

#### 2. Server Actions

**File**: `src/app/settings/actions.ts`

**Intent**: thin entries over Phase 1 operations.

**Contract**: `saveFiltersAction`, `setModelAction`, `savePromptAction`, `restorePromptAction`, `resetPromptAction`, each
`requireSession` first, then the operation, one `settings_save=… kind=…[ reason=]` line, `revalidatePath("/settings")`,
a result with fixed reason words for the client copy.

#### 3. Client leaves

**File**: `src/app/settings/filters-form.tsx`, `model-form.tsx`, `prompt-editor.tsx`, `version-list.tsx`,
`preview-pane.tsx`, `use-preview-stream.ts` (new)

**Intent**: `useActionState` forms on `Input`, `Button`, `Textarea` (monospace, full width, min height from a token),
`FilterSelect` for the model and the item picker, `ConfirmDelete`-style confirm for restore/default over unsaved edits;
the stream hook mirrors `use-share-stream.ts` (401 → `src/lib/login-redirect.ts`, `paused`/`error` reasons → the chat's
`availability-copy.ts`/`status-copy.ts`).

**Contract**: client files import no `src/core/**`; the preview result renders through a `SummaryView` extracted from
`src/app/items/[id]/item-detail.tsx` `Body` (stored vs candidate, `VerdictBadge`), stacked below 1024 px.

#### 4. Nav, tokens, module-graph guard, DESIGN-GAP record

**File**: `src/components/reading-desk/nav.ts`, `src/app/globals.css`, `src/app/settings/settings-imports.test.ts` (new),
`context/changes/filters-prompts-model/change.md`

**Intent**: nav entry „Ustawienia” (kit label) after „Źródła”; new tokens for the editor min height and the section index
width (no bracketed values); a test that the page, client and action module graph excludes `summarise/input.ts`,
`settings/preview.ts`, `chat/turn.ts`, `chat/share.ts`; every DESIGN-GAP (layout on the board, filters/model/preview/
version list/restore controls and copy, model labels) as a code comment and a row in `change.md`.

**Contract**: `NavLink.href` union gains `"/settings"`; `scripts/ui-literals.test.ts` stays green without new exceptions.

### Success Criteria:

#### Automated Verification:

- Settings-props degrade, actions (session first, journal line), `listPreviewCandidates`, `SummaryView`, nav and
  module-graph cases green; `ui-literals` green
- Deliberate breaks, each red then restored: import `src/core/settings/preview.ts` from `actions.ts` → the module-graph
  test red (meta-check: `pnpm build` alone stayed green with it, so the test is the guard); a literal hex colour in
  `prompt-editor.tsx` → `ui-literals` red; `requireSession` removed from `savePromptAction` → the action test red
- Gate counts baseline + delta; local gate green incl. full E2E (baseline 55) and smoke 3100; ports free

#### Manual Verification:

- [reviewer] DESIGN-GAP comments match `change.md`; `requireSession` first in page and every action; no `src/core`
  import in client files; copy only from FR-011 words, the kit and the reused chat copy

---

## Phase 5: Seam sweep and docs

Driver: impl (documentation and cross-file consistency; no behaviour to drive test-first)
Full e2e in phase gate: yes (changes the E2E seed `tests/e2e/support/engine-seed.ts` every spec runs on; plan-review F1)

### Overview

Every place that names commands, journal words, backup files or portal routes learns the new ones before the browser
phase.

### Changes Required:

#### 1. Repo guide

**File**: `AGENTS.md`

**Intent**: Project Structure gains `/settings` (page, actions, preview route, `src/core/settings/`, `db/settings.ts`,
`settings-migrations/`, the bundle rule); Commands gain `pnpm run settings …`, the `summarise:` header words and the
backup meta words; the portal journal word list gains `settings_save=|settings_preview=|settings_db=`.

**Contract**: the managed Next.js block untouched; `scripts/validate-rule-files.sh` PASS.

#### 2. Runbook

**File**: `deploy/README.md`

**Intent**: § 15 note: the reinstall order (before the first save) with what fails if skipped; § 16 the three journal
words; § 17 the backup file list, restore of `data/settings.db` (remove `-wal`/`-shm` first), `settings_db=absent`
meaning; § 13 rollback note (what the owner sees, `settings.db` untouched).

**Contract**: placeholders only (`<host>.<tailnet>.ts.net`), no host name or address.

#### 3. Seed and follow-ups

**File**: `tests/e2e/support/engine-seed.ts`, `context/changes/filters-prompts-model/follow-ups/review-fixes.md` (new)

**Intent**: the seed deletes `data/settings.db*` per run and seeds at least one video and one post with usable text and a
stored summary; follow-ups with `Trigger:` lines (e.g. `supportedModels()` check, model/filters history, persistent
summary history, the `runBackup` newer-optional-db follow-up re-armed for `settings-migrations/0002`, and the six
`agent.ts` follow-ups of Phase 2 § 2 re-armed).

**Contract**: the seed still refuses an empty, relative or repo `data/` root.

### Success Criteria:

#### Automated Verification:

- `scripts/validate-rule-files.sh` PASS; seed and existing E2E-support tests green
- Deliberate break, red then restored: a non-existent path (`src/core/settings/missing.ts`) named in `AGENTS.md` →
  `validate-rule-files.sh` FAIL
- Gate counts baseline + delta; local gate green incl. full E2E (the reseeded root keeps every existing spec green) and
  smoke 3100; ports free

#### Manual Verification:

- [reviewer] Seam sweep: `AGENTS.md`, runbook §§ 13, 15–17 and `ad-ops-root` words match the code; follow-ups carry
  `Trigger:` lines

---

## Phase 6: E2E and visual gate

Driver: e2e (browser-only risks on the page built in Phase 4: the action writes the data store, the preview writes no summary, restore picks the clicked version, the gate holds)
Full e2e in phase gate: yes

### Overview

One reviewed spec per risk, on the E2E fake and the sink, then the visual gate in both themes and widths.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/settings.spec.ts`, `tests/e2e/settings.anon.spec.ts` (new)

**Intent**: S07-E1 filters save writes `data/sources.yaml` only (values after reload, root file unchanged, out-of-range
refused with copy); S07-E2 prompt save → second save → restore the first → „Przywróć domyślny” (source label and editor
text after each); S07-E3 preview on a seeded item shows the candidate beside the stored summary and the item page summary
is unchanged afterwards (no `[e2e:limit]` case: it writes the chat-wide pause into the shared root while
`fullyParallel` runs the chat and share specs; the pause is proven by the Phase 3 operation/route cases, plan-review
F5); S07-E4 anonymous `/settings` redirects to
`/login?next=/settings` and `POST /api/settings/preview` answers 401.

**Contract**: serial where they share the root; assertions inside page regions; no Claude, no real SMTP, no network.

#### 2. Visual gate

**File**: `context/changes/filters-prompts-model/reviews/visual-review.md`, `…/screenshots/`

**Intent**: per `visual-gate.md`, Claude-in-Chrome first, Playwright fallback with the `setup` storage state.

**Contract**: states listed in the `[visual]` row, light + dark, 1280 + 400 px.

### Success Criteria:

#### Automated Verification:

- Deliberate breaks, each red then restored: `setFilters` writing `<root>/sources.yaml` → S07-E1 red; the preview
  operation calling the summaries writer with the candidate → S07-E3 red; `restorePromptVersion` taking the newest
  instead of the given id → S07-E2 red; `/settings` added to the proxy's open paths → S07-E4 red
- Full suite baseline 55 + new tests passed; local gate green; ports 3102, 3103 free

#### Manual Verification:

- [reviewer] Specs assert inside page regions; the seed leaves other specs intact; no Claude, real SMTP or network
- [visual] Default (no store), saved versions list, unsaved edit, preview running, preview done side by side, preview
  refused (budget, run active, disabled), filters out of range, model saved, store unavailable (`too_new`), no preview
  candidates — light and dark, 1280 and 400 px
- [human] Owner accepts the DESIGN-GAP layout and copy from the screenshots, the nav label „Ustawienia”, history depth
  20, filter bounds (`min_duration_sec` 1–3600, `max_age_days` 1–60) and the prompt cap 32 000 characters
- [human] After the reinstall: one prompt save in `/settings`, then `ssh ad-ops runs` shows `portal: settings_save=ok
  kind=prompt`, the next nightly `summarise:` header shows `prompt=data/<sha8>`, the next backup `meta` has
  `settings_versions=` and the pull is acked

---

## Testing Strategy

### Unit Tests:

- Store, operations, filters writer, CLI (Phase 1); effective config, adapter options, header, backup, script harnesses
  (Phase 2); guards, preview adapter and operation with a fake `query`, route, fake branch, journal filter (Phase 3);
  props degrade, actions, candidate query, module graph, ui-literals (Phase 4). Temporary roots only, never `data/`.

### Integration Tests:

- E2E specs S07-E1…E4 on the standalone build with the fake `query` and the sink (Phase 6); image smoke (Phase 2).

### Manual Testing Steps:

1. Visual gate states, both themes and widths.
2. Owner: reinstall, then one save, journal line, header word, backup meta, pull ack.
3. Owner (after the chat token): one live preview with `claude-opus-5-5`.

## Performance Considerations

- One extra SQLite open per `summarise` process; the page reads two small tables and one bounded candidate query (20).
- The preview body cap is 128 KiB (32 000 characters × up to 3 bytes + JSON margin).

## Migration Notes

- New track `settings-migrations/0001` only; `ai-digest.db` unchanged (user_version 8). The previous image never opens
  `settings.db`. A future `settings-migrations/0002` fires the open `runBackup` newer-optional-db follow-up.

## Known risks

- **Semantically bad prompt (F7).** Write guards stop empty, oversized (> 32 000) and NUL text and off-list models, not
  a valid text that summarises badly. The JSON schema still binds the output, three failures in a row stop a batch, the
  header shows `prompt=data/<sha8>`, and the emergency path is `pnpm run settings default <kind>` (or the portal). The
  preview is the intended check before a save.
- **Settings store fault blocks chat and share (F4).** Fail closed by design (precedence rule); their journal word stays
  `chat_db=error`, so the owner reads the cause from `/settings` („niedostępne”) and the `summarise:` header `settings=`.
- **Bundle trap (F9).** `chat/turn.ts` uses the same `join(dirname(fileURLToPath(import.meta.url)))` form as the planned
  `settings/defaults.ts` and is still kept out of page graphs (`chat/active-turn.ts` comment), while `db/share.ts` and
  `db/open.ts` with that form are bundled. The path form alone proves nothing: `defaults.ts` reads the file at call time
  (no module-level read) and imports only `node:` modules, and the build + smoke +
  S07-E2 default-text assertion decide; on failure decision 10's route-only fallback applies.
- **Phase size (F8).** Phases 3 and 4 are the largest; each mirrors one S-05 phase (share route; share page) and stays
  one session. If a fresh agent runs out, split Phase 4 at the preview pane (`preview-pane.tsx`, `use-preview-stream.ts`,
  `SummaryView`) into a Phase 4b with its own Progress rows.

## References

- Research: `context/changes/filters-prompts-model/research.md`
- Change identity: `context/changes/filters-prompts-model/change.md`
- Closest example: `context/archive/2026-11-16-team-summary-share/plan.md` (Phase 2 store/backup checklist, Phase 3 route)
- Patterns: `src/core/db/share.ts`, `src/core/chat/share.ts` `runShareGeneration`, `src/core/chat/guards.ts`,
  `src/core/sources/operations.ts`, `src/app/sources/`, `src/app/api/items/[id]/share/route.ts`,
  `src/app/landing/landing-imports.test.ts`
- Runbook: `deploy/README.md` §§ 13, 15–17

## Autonomous decisions

1. **Preview adapter is new (`settings/preview-agent.ts`), not `createAgentSummariser` with a `runtime` option**
   (research proposed the option). Rejected: the summariser retries twice, has no abort and ignores `rate_limit_event`,
   so a preview through it would retry and miss the limit pause the precedence rule needs. Why: AGENTS.md „one adapter
   per use”, same shape as `createChatAgent`. Would change: the summariser gaining abort, single-attempt and limit-event
   handling for its own reasons.
2. **Prompt history only; model and filters have no history** (change.md default had a one-step undo for them).
   Rejected: filters' previous value would have to live in `settings.db` while the value lives in `sources.yaml`, two
   stores for one field. Why: FR-011's „przywraca poprzednią wersję” is about the prompt; a select or two integers are
   undone by setting them again. Would change: the owner asking for undo of the model or filters.
3. **Rollout window: backup includes `settings.db` only when present + owner order „reinstall before the first save”**,
   with the failure mode stated (alert mail per night, `backup-stamp` Friday alarm after 48 h, no data loss). Rejected:
   a portal gate that refuses saves until the wrapper is reinstalled (the portal cannot see the installed scripts);
   rejected: delaying `settings.db` behind a flag (more surface for a one-time owner step). Would change: the owner
   unable to reinstall before using `/settings` — then a flag in `portal.env` gating saves.
4. **`settings=<word>` header only, no readiness line or Friday alarm (R4 kept)**. Why: the fallback keeps summaries
   flowing; `/settings` shows „niedostępne” on the same fault. Would change: the owner wanting a mail on a store fault.
5. **CLI scope `show|set-filters|set-model|restore|default`** (research listed an optional file save). Rejected: `save
   <kind> <file>` (the emergency is going back, not authoring on the server). Would change: the owner editing prompts on
   the server while the portal is down.
6. **Preview item picker per kind, 20 newest with usable text** (R8), stored summary shown beside the candidate. Would
   change: a design input placing the preview on the item page.
7. **`CHAT_MODEL` own literal** (R5) and model allow-list `claude-sonnet-5-5` + `claude-opus-5-5` (R6), owner `[human]`
   row confirms Opus access with a live preview. Would change: that preview's `model` not being `claude-opus-5-5`.
8. **Phase order puts the seam sweep (5) before the E2E phase (6)** (research had docs last). Why: the step prompt asks
   for `e2e` phases after the seam sweep, and the seed change belongs before the specs. Would change: nothing.
9. **Phase 3 runs the full E2E** although it adds no spec: it adds a route, and the rule is „touches routes”. Would
   change: nothing.
10. **Image default text read through `settings/defaults.ts` with the `db/share.ts` path form**, not a route-only read.
    Why: the page must show the default in the editor without a client fetch; proven by the module-graph test, build,
    smoke and S07-E2's default-text assertion. Would change: the build failing to resolve the path — then a route-only
    `GET /api/settings/default/<kind>`.
11. No lessons file exists (`context/foundation/lessons.md` absent), so none is applied.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Settings store, operations, filters write and CLI

#### Automated

- [x] 1.1 Store, operations, filters and CLI cases green (absent creates nothing, history cap keeps active, too_new refused, bounds, seeding, exit codes) — 51604b8
- [x] 1.2 Deliberate breaks: readHandle without existence check, out_of_range bound dropped, prune by age only — each red then restored — 51604b8
- [x] 1.3 Gate counts baseline + delta; local gate green (E2E skipped) — 51604b8

#### Manual

- [x] 1.4 [reviewer] 0001_settings.sql one transaction; previews holds no text; no write before refusals; setFilters adds no key — c59d6bb (impl-review)

### Phase 2: Engine read path, backup coverage, `deploy/` regexes and packaging

#### Automated

- [x] 2.1 Effective config, adapter, header, backup and both script-harness cases green (absent byte-identical, data prompt and model used, too_new fallback) — e134355
- [x] 2.2 Deliberate breaks: active pointer ignored, runBackup always writes settings.db, settings dropped from SNAP_FILE_RE, fallback try removed — each red then restored — e134355
- [x] 2.3 Image build + image-smoke with the settings-track and settings.db backup lines and ALL PASSED; install-ops ALL PASSED; shellcheck clean — e134355
- [x] 2.4 Gate counts baseline + delta; local gate green (E2E skipped) — e134355

#### Manual

- [x] 2.5 [reviewer] SDK options identical except model; CHAT_MODEL own literal; no engine path creates settings.db — c59d6bb (impl-review)
- [x ] 2.6 [reviewer] (CI at ship) image log has backup in the image settings.db snapshotted when present and ALL PASSED; ops-check log has systemd units installed and verified and ALL PASSED — CI ci-local@8249f2b
- [x] 2.7 [human] Reinstall deploy/ from this merge or later and copy the pull script before the first save in /settings; next backup published and pull acked — decyzja właściciela 2026-11-18: reinstalacja deploy/ i skrypt pull skopiowany

### Phase 3: Preview operation, adapter, guard split, budget and route

#### Automated

- [x] 3.1 Guards, adapter, operation, route, fake and ad-ops cases green (refusals create no file, shared budget, one query call, limit pause, Stop, 401/415/413/400) — 0dd2daa
- [x] 3.2 Deliberate breaks: beginPreview before runAvailability, countPreviewsSince dropped, adapter retry loop, route session check removed — each red then restored — 0dd2daa
- [x] 3.3 install-ops ALL PASSED; shellcheck clean — 0dd2daa
- [x] 3.4 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 0dd2daa

#### Manual

- [x] 3.5 [reviewer] Preview never reaches a summaries writer; no retry; API key only in the refusal check; preview.ts and input.ts route-only — c59d6bb (impl-review)
- [x] 3.6 [human] Owner accepts preview in CHAT_DAILY_TURNS and its refusals, and the model list; after the token one live preview confirms claude-opus-5-5 — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings

### Phase 4: `/settings` page — filters, model, prompts, versions, preview pane

#### Automated

- [x] 4.1 Settings-props degrade, actions, candidate query, SummaryView, nav, module-graph and ui-literals cases green — ba8e091
- [x] 4.2 Deliberate breaks: preview.ts imported from actions.ts, literal colour in prompt-editor, requireSession removed from savePromptAction — each red then restored — ba8e091
- [x] 4.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — ba8e091

#### Manual

- [x] 4.4 [reviewer] DESIGN-GAP comments match change.md; requireSession first; no src/core import in client files; copy sourced — c59d6bb (impl-review)

### Phase 5: Seam sweep and docs

#### Automated

- [x] 5.1 validate-rule-files.sh PASS; seed and E2E-support tests green — 89411f2
- [x] 5.2 Deliberate break: a missing path named in AGENTS.md makes validate-rule-files.sh FAIL, then restored — 89411f2
- [x] 5.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 89411f2

#### Manual

- [x] 5.4 [reviewer] Seam sweep: AGENTS.md, runbook §§ 13, 15–17 and ad-ops-root words match the code; follow-ups carry Trigger lines — c59d6bb (impl-review)

### Phase 6: E2E and visual gate

#### Automated

- [x] 6.1 Deliberate breaks: setFilters writes the root file, preview writes the summary, restore takes the newest, /settings opened in the proxy — each red then restored — 207c746
- [x] 6.2 Full suite baseline 55 + new tests passed; local gate green; ports 3102, 3103 free — 207c746

#### Manual

- [x] 6.3 [reviewer] Specs assert inside page regions; seed leaves other specs intact; no Claude, real SMTP or network — c59d6bb (impl-review)
- [x] 6.4 [visual] Default, versions list, unsaved edit, preview running, preview done, preview refused (budget, run active, disabled), filters out of range, model saved, store unavailable, no candidates — light and dark, 1280 and 400 px — 5d54c68 (visual gate, reviews/visual-review.md)
- [x] 6.5 [human] Owner accepts DESIGN-GAP layout and copy, nav label, history depth 20, filter bounds and prompt cap 32 000 — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 6.6 [human] After the reinstall: one save, journal settings_save=ok, next summarise header prompt=data, backup meta settings_versions, pull acked — zweryfikowane 2026-11-26: settings_save=ok kind=model (i kind=recipients); prompt celowo nie zapisany, żeby zapisana wersja nie przykryła promptów z obrazu, więc prompt=data nie jest sprawdzane; settings=ok w nagłówku summarise i settings_versions w kopii od nocy 27.11 (H-019)
