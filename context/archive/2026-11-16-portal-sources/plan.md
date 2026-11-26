# portal-sources Implementation Plan

## Overview

Roadmap slice S-06 (FR-010, FR-014, FR-015, FR-016, PRD Constraints „jednorazowe przejście źródeł”): the owner adds
and removes a source (YouTube channel or blog feed) on a new portal page `/sources` „Źródła”, with a check on add; the
next engine run uses the change; the portal and the server command (`add-source`, new `remove-source`) are the two
writers of one store; a deploy never touches it.

The store moves to `<root>/data/sources.yaml` (same schema, created on the first add or remove, seeded from the
current effective file) and every reader goes through one resolver that falls back to `<root>/sources.yaml`. The
nightly backup keeps the snapshot file name `sources.yaml` (content = the effective store), so the **installed**
server publisher and the home pull script keep working with no reinstall and no hand copy.

The code ships **safe without `YOUTUBE_API_KEY` in the portal** (production today, runbook § 7 and § 16): the form
adds blogs, refuses channels before any network call with a visible reason, and readiness reports it on an
informational line only. Enabling channel adds from the portal is an owner decision (`[human]` rows).

## Current State Analysis

Grounded in `research.md` (a)–(g), re-checked for this plan on `366a50d`:

- **Readers.** `<root>/sources.yaml` is joined by hand in `src/core/run-fetch.ts` `runFetch` (`loadSources` once at
  start), `src/core/run-add-source.ts` `runAddSource` (raw text + `parseSources`, then `writeFileAtomic` on the same
  path), `src/core/status/dashboard.ts` `readEngineStatus` (`code=sources_ENOENT|sources_invalid` when unreadable),
  `src/core/status/items.ts` `yamlSources`, and `src/core/run-backup.ts` `runBackup` (required; `InputError` when
  absent). `src/core/paths.ts` has `resolveRoot` and `engineDbPath` only. Fixtures (`tests/e2e/support/engine-seed.ts`
  `seedEngineRoot`, `src/core/status/items.fixture.ts`) and `scripts/image-smoke.sh` write or mount
  `<root>/sources.yaml`.
- **Writer.** `src/core/config/write-sources.ts` `addSourceEntry` (comment-keeping `yaml` Document edit + re-validate);
  no remove. Schema `src/core/config/sources.ts` `schema`: `youtube` `.min(1)`, duplicate handles (case-insensitive)
  and blogs (`normalizeBlogUrl`) refused.
- **Add command.** `runAddSource` prints and returns 0/1/2; AS-4 (`findAlias` skips an unresolvable handle, still
  `Added`), AS-5 (text read before the network checks and written back without a freshness check) and AS-10 (`save`
  reports an `addSourceEntry` throw as `Refused:`, exit 1) hold. `src/core/cli.ts` has no `remove-source`.
- **Network.** `src/core/blogs/feed-check.ts` `checkFeed(fetchImpl, url)` uses `redirect: "follow"`, 15 s, 64 KiB
  head; `src/core/source-url.ts` `classifySource` turns any non-YouTube http(s) URL (also `127.0.0.1`,
  `169.254.169.254`) into a blog. No SSRF guard anywhere in `src/`. The portal container sits on the default Docker
  bridge (host gateway and metadata address reachable).
- **Portal.** The portal mounts the engine root read-only with `root/data` read-write (`deploy/systemd/ai-digest-run.sh`
  `mode_portal`; image smoke line `PASS: portal engine root read-only, data writable`). Patterns: `src/app/session.ts`
  `requireSession`, typed Server Action results (`src/app/items/[id]/chat/actions.ts` + `actions.test.ts`, collected
  by `vitest.config.ts` `include` `src/app/**/*.test.ts` — the item-chat CRITICAL is already fixed),
  `src/core/portal/log.ts` `portalLog`, `src/components/reading-desk/nav.ts` `NAV_LINKS` (`NavLink.href` literal union
  `"/" | "/items"`), dashboard row `src/app/dashboard/source-list.tsx` `SourceList`. `src/proxy.ts` gates every
  non-`OPEN_PATHS` path.
- **Readiness.** `src/core/portal/readiness.ts` `checkReadiness`: informational lines (`engine_db=`, `runs_db=`,
  `chat=`) never enter `ready`/`problems`; `deploy/readiness-fixtures.ts` is the cross-parser seam (the `chat=` rows
  prove `ad-ops-root`, the wrapper parser and `prod-verify.sh` ignore an unknown line).
- **Backup chain.** `publish_backup` (`SNAP_FILE_RE`, `SUMS_LINE_RE`) and `deploy/home/ai-digest-pull.sh`
  (`SUMS_LINE_RE`, `verify_snapshot`) accept exactly `data/(ai-digest|chat).db`, `sources.yaml`, `meta`,
  `SHA256SUMS`, `digest/<week>.md`; `meta` is checked by name only.
- **Local servers.** `scripts/portal-local.sh` `serve` removes `.next/standalone/.env` and unsets the Claude names but
  not `YOUTUBE_API_KEY`: a shell that exports it would let an E2E or visual portal call YouTube.

## Desired End State

- `/sources` („Źródła” in the sidebar after „Materiały”) lists every source of the store (avatar, name, „Kanał”/„Blog”,
  the state word from `source_health` when the engine database answers) with „Usuń” per row, and an add form with one
  field. Adding checks first (blog: guarded feed check; channel: YouTube lookup + duplicate and alias check) and
  shows one fixed message per outcome; removing asks through a confirm dialog (kit `ConfirmDelete` copy) and refuses
  the last channel.
- Without `YOUTUBE_API_KEY` in the portal environment the form says channels are unavailable and refuses a channel
  URL before any network call; blogs work. `/api/health/ready` carries `sources_channels=enabled|disabled`, never in
  `ready` or `problems`.
- The portal action and the CLI call the same operations `addSource` / `removeSource` (FR-015); `pnpm run
  remove-source <handle|url>` exists. Both write `<root>/data/sources.yaml` under a short `O_EXCL` lock after a re-read
  (no lost update), never `<root>/sources.yaml`.
- `fetch`, the dashboard, the items page and `backup` read the store through one resolver: `data/sources.yaml` when it
  exists (even when invalid: its error is named, no silent fallback), else `<root>/sources.yaml`. A cron run without
  the portal works with either file (FR-014).
- The snapshot still carries `sources.yaml` (effective content) plus a `meta` line `sources_store=data|root`; the
  installed publisher and pull script accept it unchanged.
- Feed checks of an add (CLI and portal) refuse loopback, private, link-local, CGNAT, ULA, unspecified and multicast
  addresses at connect time on every redirect hop.
- Every add and remove from the portal logs one fixed line `portal: source_add result=<word> kind=<channel|blog|unknown>`
  or `portal: source_remove result=<word>` (no URL, no handle); `ssh ad-ops runs` keeps them after a reinstall.

Verify: the local gate per phase (contract § Verification), the `[visual]` rows, the `[reviewer] (CI at ship)` rows,
and the `[human]` rows after the merge.

### Key Discoveries:

- Keeping the snapshot name `sources.yaml` makes the backup chain need **no** script change: the installed
  `publish_backup` and home `ai-digest-pull.sh` reject any new file name (`chat.db` needed a reinstall + hand copy).
  Compatibility tests in Phase 1 feed a `runBackup` snapshot of a data-store root to both scripts' existing harnesses.
- A single-file read-write bind mount would break `src/core/fs-atomic.ts` `writeFileAtomic` (rename onto a mount
  point); `root/data` is already writable for the portal, so no mount change and no wrapper reinstall.
- `items.source_id` has no FK (`src/core/db/migrations/0001_items.sql`): removing a source deletes nothing; the next
  `fetch` prunes its `source_health` row (`src/core/db/source-health.ts` `record`); its accepted items keep flowing to
  the next digest (`src/core/db/digests.ts` selects by `filter_status`).
- `http.request`'s `lookup` option runs at connect time, so a guard there sees the address actually dialled on every
  hop (no DNS-rebinding window); a literal-IP host skips `lookup`, so it is checked before the request.
- Item-chat impl-review F1 (a disabled feature must never create the new store file): here a refused or unavailable add
  and any read never create `data/sources.yaml`, the lock or a temp file; only a successful add/remove writes.

## What We're NOT Doing

- No enable/disable toggle („Uwzględniaj to źródło”, kit `SettingCheckbox`): not in FR-010.
- No filters editing (`filters` block stays in the same file; S-07 owns settings), no `/settings` page.
- No `settings.db` or engine migration: `src/core/db/migrations` stays at 0008; `portal.db`, `runs.db`, `chat.db`
  tracks untouched.
- No change to `SNAP_FILE_RE`/`SUMS_LINE_RE`, `publish_backup`, `deploy/home/ai-digest-pull.sh` or `mode_portal`
  (the only `deploy/` change is the `ad-ops-root` `runs` filter). Follow-up `2026-11-12-db-offsite-backup` #1
  (`backup=not-enabled` alarm) stays out: the backup set does not change.
- No pruning of `data/channels.json` on remove (follow-up `2026-11-07-add-source-command` „Handle cache expiry,
  refresh and removal”, trigger „a remove request” met): the items page needs the cached handle to label a removed
  channel's kept items (`src/core/status/items.ts` `videoLabel`). Recorded in `follow-ups/review-fixes.md`.
- No feed autodiscovery from a home page (follow-up `2026-11-12-blog-post-summaries` #2, trigger „next edit of
  `run-add-source.ts`” met): it would add an HTML fetch+parse behind the new guard; re-deferred with a `Trigger:` line.
- No SSRF guard on the collector's later fetches (`collect-blogs.ts`, `page.ts`): the list is owner-curated and every
  new entry passed the guard; a follow-up records it.
- No holding back of a removed source's already-accepted items (owner `[human]` row; FR-016 „materiały przetrwają”).
- No refusing edits during a scheduled run: `fetch` reads once at start; the next run picks the change up.
- Follow-up `2026-11-11-failed-item-retries` #7 (trigger „S-06 (touches `render.ts`)”) is a name collision with
  phase-1 S-06 and stays open; this slice does not touch `render.ts`.
- The run never adds the key to `portal.env`, reinstalls `deploy/` or edits server files.

## Implementation Approach

Bottom-up, each phase green on its own: the store and every reader first (Phase 1: the engine works with either file
before anything writes the new one), then the shared operations with the lock and the follow-up fixes behind the CLI
(Phase 2), then the server surface — the connect-time guard, Server Actions, readiness line, log events, local-server
hygiene (Phase 3) — then the page, nav, confirm dialog and the seam sweep (Phase 4), and finally browser-level proofs
(Phase 5).

## Critical Implementation Details

- **Lock sequencing.** Network checks (feed, YouTube) run **outside** the lock. Then: acquire
  `data/sources.yaml.lock` (`openSync(…, "wx")`; an existing lock older than 30 s by mtime is removed once and retried;
  otherwise retry for ≤ 2 s, then `busy`), re-read the effective file, re-run the local duplicate/alias checks on the
  fresh text (alias check uses only ids already resolved before the lock or in `channels.json`: no network inside),
  apply the edit, `writeFileAtomic` to `data/sources.yaml`, release in `finally`. `mkdir data/` happens only on this
  path.
- **No silent fallback.** The resolver picks `data/sources.yaml` whenever it exists; a broken data file is an error
  that names it. Falling back would resurrect removed sources from the pre-switch file.
- **Guarded fetch on Node's http(s).** The guard returns a `fetch`-compatible function (status, headers, web-stream
  body) built on `node:http`/`node:https` with `lookup` hooked to refuse blocked addresses (all answers, IPv4-mapped
  IPv6 included), manual redirects ≤ 5 hops each re-validated (http(s) only), `AbortSignal` honoured. `checkFeed`
  keeps its signature; `addSource`'s default deps pass the guard. Proxy env is ignored by this fetch (the add check is
  direct; transcripts' proxy rules are unrelated).

## Phase 1: Sources store resolver, seed-on-write and backup compatibility

Driver: tdd
Driver why: no resolver exists and every reader hard-codes `<root>/sources.yaml`; `paths.test.ts`, `run-fetch.test.ts`, `run-backup.test.ts` and the two script harnesses can fail first.
Full e2e in phase gate: no

Lessons: none (`context/foundation/lessons.md` absent). Applies item-chat impl-review F1 (reads never create the store).

### Overview

One resolver decides which file is the store; every engine and portal reader uses it; `add-source` writes
`data/sources.yaml` (seeded from the effective file) and never the root file; the backup copies the effective file
under the old name, proven against the unchanged deploy scripts.

### Changes Required:

#### 1. Resolver

**File**: `src/core/paths.ts`, `src/core/paths.test.ts`

**Intent**: The one place that names both files and picks the effective one, so no reader joins `sources.yaml` by
hand again.

**Contract**: `sourcesStorePath(root) → <root>/data/sources.yaml`, `sourcesSeedPath(root) → <root>/sources.yaml`,
`resolveSources(root) → { path: string; store: "data" | "root" }` (`existsSync` on the data path only; never creates
anything).

#### 2. Readers switched

**File**: `src/core/run-fetch.ts`, `src/core/status/dashboard.ts`, `src/core/status/items.ts`, their tests;
`src/core/run-add-source.ts` (read side)

**Intent**: `runFetch` (cron, no portal), `readEngineStatus`, `yamlSources` and `runAddSource` read
`resolveSources(root).path`. Error words stay (`sources_ENOENT` when neither file exists, `sources_invalid` for a
broken effective file).

**Contract**: unchanged signatures and output lines; `fetch` with only the root file behaves byte-identically to today.

#### 3. Seed-on-write in `add-source`

**File**: `src/core/run-add-source.ts`, `src/core/run-add-source.test.ts`

**Intent**: The write goes to `sourcesStorePath(root)` (creating `data/` if needed) with the edit applied to the
effective text, so the first add seeds the store; `<root>/sources.yaml` is never written. Phase 2 replaces the body;
this keeps the CLI correct in between.

**Contract**: a refused add creates no file under `data/` (no store, no temp).

#### 4. Backup copies the effective file

**File**: `src/core/run-backup.ts`, `src/core/run-backup.test.ts`, `deploy/home/ai-digest-pull.test.ts`,
`deploy/systemd/ai-digest-run.test.ts`

**Intent**: `runBackup` copies `resolveSources(root).path` to `<snapshot>/sources.yaml` (same name) and adds
`sources_store=data|root` to `meta`; missing both files is the existing `InputError`. Compatibility cases prove the
unchanged scripts accept the new snapshot.

**Contract**: snapshot file names and `SHA256SUMS` names identical for a data-store and a root-store root; `backup:`
line unchanged. New cases (named): `run-backup.test.ts` „data store: snapshot sources.yaml carries the data file under
the same name”; `ai-digest-pull.test.ts` „pulls a snapshot whose sources.yaml came from the data store (no new file
name)”; `ai-digest-run.test.ts` „publishes a snapshot made from a data-store root”. Each builds its snapshot from a
`runBackup` run over a temporary root with both files (or from that staging dir's file list, if the harness builds
tars from a list).

#### 5. Repo file marked dev/test

**File**: `sources.yaml` (header comment only)

**Intent**: say it is the development/test list and the seed of a fresh root; production's store is
`<root>/data/sources.yaml` on the server.

**Contract**: YAML content unchanged (the image smoke and `fetch` tests mount it).

### Success Criteria:

#### Automated Verification:

- New and changed Vitest cases green: resolver (data wins; root fallback; nothing created), `runFetch` reads data when
  present, root when absent, and fails naming the data file when it is invalid (no fallback); dashboard and items read
  data; `add-source` writes data, root file byte-identical after, refused add leaves `data/` without `sources.yaml`;
  backup and both script compatibility cases
- `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh` (installed scripts
  unchanged by this slice)
- Deliberate breaks, each red then restored: make `runBackup` copy `<root>/sources.yaml` always → the data-store
  content case red (meta-check: proves the effective copy, not only that a file named `sources.yaml` exists); make the
  resolver fall back to the root file when the data file fails to parse → the „invalid data, no fallback” case red;
  make `add-source` write `<root>/sources.yaml` → the root-byte-identical case red
- Gate counts: Vitest = baseline + delta files/tests (numbers in handoff §3); local gate green (E2E skipped:
  `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] No `join(…, "sources.yaml")` left outside `src/core/paths.ts`, fixtures and tests
  (`rg -n '"sources.yaml"' src` lists only those); no reader creates `data/` or the store
- [reviewer] (CI at ship) `image` log of `scripts/ci-local.sh --log <ship sha> image` has `PASS: fetch exits 2 with the
  YOUTUBE_API_KEY message` (engine in the image reads the root fallback) and `ALL PASSED` (both seen in `--log
  8b4679d1690aa1fdb2cb8f34a8f92f418b09d522 image`, the run reused for `c538ca8`)

**Implementation Note**: phase commit only on the full local gate (contract § Verification).

---

## Phase 2: Shared `addSource` / `removeSource` operations, lock and the CLI

Driver: tdd
Driver why: no remove operation, no structured result and no lock exist; `operations.test.ts`, `lock.test.ts`, `write-sources.test.ts` and `run-remove-source.test.ts` cases can fail first.
Full e2e in phase gate: no

### Overview

The engine operations both entries call (FR-015), with typed results that separate a user refusal, a temporary
failure, an unavailable channel check, a busy store and an internal error, plus the lost-update guard. The CLI
becomes a printer over them and gains `remove-source`.

### Changes Required:

#### 1. Remove edit

**File**: `src/core/config/write-sources.ts`, `src/core/config/write-sources.test.ts`

**Intent**: Remove one entry keeping comments and order; refuse when absent or when it is the last channel.

**Contract**: `removeSourceEntry(text, match: { kind: "youtube"; handle } | { kind: "blog"; url }, label) → string`;
handle match case-insensitive, blog match by `normalizeBlogUrl`; throws `SourceEditError` with `code: "not_listed" |
"last_channel" | "invalid"`; result re-validated by `parseSources`.

#### 2. Lock

**File**: `src/core/sources/lock.ts` (new), `src/core/sources/lock.test.ts` (new)

**Intent**: The short critical section of § Critical Implementation Details.

**Contract**: `withSourcesLock(root, fn, { now?, staleMs = 30_000, waitMs = 2_000 }) → Promise<T | "busy">`; lock file
`data/sources.yaml.lock`, removed in `finally`; a stale lock is removed once.

#### 3. Operations

**File**: `src/core/sources/operations.ts` (new), `src/core/sources/operations.test.ts` (new)

**Intent**: `addSource` = classify → local duplicate check → (channel) key gate → network check outside the lock →
lock + re-read + re-check + write; `removeSource` = lock + re-read + `removeSourceEntry` + write. No network in
`removeSource`. Fixes AS-4 (unresolvable handle → success with warning `duplicate_check_incomplete`), AS-5 (re-read
under the lock), AS-10 (an edit/serialisation throw is `failed`, never `refused`).

**Contract**:
```ts
type AddResult =
  | { status: "added"; kind: "channel" | "blog"; key: string; warnings: ("duplicate_check_incomplete" | "no_videos" | "cache_not_updated")[] }
  | { status: "refused"; kind: "channel" | "blog" | "unknown"; reason: "invalid_input" | "not_channel" | "duplicate" | "alias" | "not_feed" | "http_status" | "channel_not_found" | "no_handle" | "blocked_address"; detail: string }
  | { status: "unavailable"; kind: "channel"; reason: "no_key" }
  | { status: "temporary"; kind: "channel" | "blog"; detail: string }
  | { status: "busy" }
  | { status: "failed"; detail: string };
type RemoveResult =
  | { status: "removed"; kind: "channel" | "blog"; key: string }
  | { status: "refused"; reason: "not_listed" | "last_channel" | "invalid_input" }
  | { status: "busy" }
  | { status: "failed"; detail: string };
addSource(deps: SourceOpsDeps, input: string): Promise<AddResult>
removeSource(deps: SourceOpsDeps, input: string): Promise<RemoveResult>
// SourceOpsDeps: { root, env, fetch (YouTube), feedFetch (guarded by default from Phase 3; plain fetch until then), now? }
```
`detail` never carries a key, a token or a URL with userinfo. Only `added`/`removed` write the store; every other result
creates no store, lock or temp file under `data/` (the existing `data/channels.json` handle cache may still be updated
by a YouTube lookup made before a refusal, as `runAddSource` does today — it is the engine's cache, not the store).

#### 4. CLI

**File**: `src/core/run-add-source.ts`, `src/core/run-remove-source.ts` (new), `src/core/run-remove-source.test.ts`
(new), `src/core/cli.ts`, `package.json` (`remove-source` script)

**Intent**: Both commands print one line per result and map exit codes; `remove-source` is a lazy branch in `cli.ts`
(pattern `backup`) and in the usage string.

**Contract**: `add-source`: exit 0 added (warning lines on stderr for each warning), 1 refused, 2 usage / unavailable
(`YOUTUBE_API_KEY is missing or empty…`, text as today) / temporary / busy / failed (`Error: …`, never `Refused:`).
Existing `Added …`/`Refused …` line shapes kept. `remove-source <@handle|feed url>`: `Removed <key>` exit 0;
`Refused <input>: <reason>` exit 1; 2 usage, busy, failed. No network, no key.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: remove edit (comments kept, last channel, not listed, case-insensitive handle, normalised
  blog URL); lock (exclusive, stale removed once, busy after the wait, released on throw); operations (duplicate before
  network, key gate before network with a fetch that throws if called, AS-4 warning, AS-10 `failed`, concurrent edit
  between check and write is kept — both entries present, refused/unavailable/busy create no file under `data/`);
  CLI exit codes and lines for both commands
- Deliberate breaks, each red then restored: write without the re-read under the lock → the concurrent-edit case red
  (meta-check: the test performs the second write between the network check and the lock, so it proves AS-5, not the
  lock alone); map an edit throw to `refused` → the AS-10 case red; drop the incomplete flag → the AS-4 case red
- Gate counts: Vitest = baseline + delta; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `src/core/sources/operations.ts` is the only writer of the store (`rg -n "writeFileAtomic" src/core`
  shows no other caller on a sources path); no network call inside `withSourcesLock`; observability-fixes follow-ups
  7 (AS-4, AS-10) and 8 (AS-5) marked closed in `change.md` with the test names

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 3: Server surface — guarded feed check, Server Actions, readiness line and log events

Driver: tdd
Driver why: the guard, the two Server Actions, the `sources_channels=` line, the new `ad-ops-root` filter words and the `portal-local.sh` unset are absent; `guarded-fetch.test.ts`, `src/app/sources/actions.test.ts`, `readiness.test.ts`, `ad-ops.test.ts` and `portal-local.test.ts` cases can fail first.
Full e2e in phase gate: yes

### Overview

Everything the page needs on the server, plus the SSRF guard both entries use.

### Changes Required:

#### 1. Address policy and guarded fetch

**File**: `src/core/net/address.ts` (new), `src/core/net/address.test.ts` (new), `src/core/blogs/guarded-fetch.ts`
(new), `src/core/blogs/guarded-fetch.test.ts` (new), `src/core/blogs/feed-check.ts` + `feed-check.test.ts`
(pass `BlockedAddressError` through), `src/core/sources/operations.ts` (default `feedFetch`)

**Intent**: Refuse non-public destinations for the add check in the CLI and the portal (one operation).

**Contract**: `isBlockedAddress(ip: string): boolean` — true for 0.0.0.0/8, 10/8, 100.64/10, 127/8, 169.254/16,
172.16/12, 192.0.0/24, 192.168/16, 198.18/15, 224/4, 240/4, `::`, `::1`, fc00::/7, fe80::/10, ff00::/8 and the
IPv4-mapped/compatible forms of blocked IPv4 **in both spellings** (`::ffff:127.0.0.1` and the hex form
`::ffff:7f00:1`, which is what WHATWG `URL` turns `http://[::ffff:127.0.0.1]/` into), plus a blocked IPv4 embedded in
NAT64 `64:ff9b::/96` or 6to4 `2002::/16`; an unparsable address counts as blocked. `createGuardedFetch({ isBlocked =
isBlockedAddress, lookup = dns.lookup, maxRedirects = 5 }) → typeof fetch` (GET only; per hop: http(s) only, literal IP
checked — `URL.hostname` brackets stripped first, `[::1]` → `::1` — `lookup` hook refuses if any answer is blocked,
3xx followed manually). The hook honours `options.all` (Node 22 dials with `autoSelectFamily`, which asks for an
array; answering a single address there fails the connection) and filters nothing silently: one blocked answer refuses
the hop. Each request uses its own `http.Agent`/`https.Agent` (never the global agent), so `NODE_USE_ENV_PROXY` or a
proxy env can never route the check through a proxy that would dial the target instead of the guard. A refusal throws
`BlockedAddressError`; `checkFeed` (`src/core/blogs/feed-check.ts`) **rethrows it unchanged** (today its `catch` wraps
every fetch error into a plain `Error("feed request failed …")`, which would turn a refusal into `temporary`), and
`addSource` maps it to `refused/blocked_address`. Tests use a local `http.createServer` on 127.0.0.1 and inject
`isBlocked`/`lookup` for the allowed path and for a redirect to a blocked host (no real network, no DNS outside the
injected lookup); address cases include `[::1]`, `[::ffff:7f00:1]`, `[::ffff:a9fe:a9fe]` (metadata) and `0.0.0.0`
as URLs, not only as bare strings.

#### 2. Server Actions

**File**: `src/app/sources/actions.ts` (new), `src/app/sources/actions.test.ts` (new), `src/app/sources/types.ts`
(new)

**Intent**: `addSourceAction(prev, formData)` and `removeSourceAction(prev, formData)` call `requireSession()` first,
then `addSource`/`removeSource` with `engineRoot(process.env)` and `process.env`, log one `portalLog` line, revalidate
`/sources` and `/` (per `node_modules/next/dist/docs/01-app/` for the Cache Components setup), and return a
`SourceFormState` (`{ tone: "ok" | "warning" | "error"; code: <result word> }`, never `detail` text from the network).
An unconfigured engine root returns `error/unavailable` and writes nothing.

**Contract**: log lines `portal: source_add result=<added|refused|unavailable|temporary|busy|failed|blocked>
kind=<channel|blog|unknown>` and `portal: source_remove result=<removed|refused|busy|failed>` — fixed words only.

#### 3. Readiness line

**File**: `src/core/portal/readiness.ts`, `src/core/portal/readiness.test.ts`, `deploy/readiness-fixtures.ts`,
`tests/e2e/portal-readiness.anon.spec.ts` (expected lines)

**Intent**: `sources_channels=enabled|disabled` (key present and non-empty) after `chat=`; never in `ready`/`problems`,
never throws. One fixture row per value proves both shell parsers and `prod-verify.sh` ignore it (compatibility test
for the installed `ad-ops-root` and wrapper).

**Contract**: line order `ready, config, db, smtp, engine_db, runs_db, chat, sources_channels`.

#### 4. Ops filter and local server

**File**: `deploy/ops/ad-ops-root` (`runs` awk filter), `deploy/ops/ad-ops.test.ts`, `scripts/portal-local.sh`
(`serve`: `-u YOUTUBE_API_KEY`), `scripts/portal-local.test.ts`

**Intent**: `ssh ad-ops runs` keeps `portal: source_add|source_remove` lines (after a reinstall; the installed copy
drops them, invisible, not breaking); a local, E2E or visual portal never reaches YouTube.

**Contract**: filter alternation gains `source_add|source_remove`; the `serve` env drops `YOUTUBE_API_KEY`.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: address table (every range above incl. hex-form IPv4-mapped, NAT64/6to4 embedding, public
  v4/v6 allowed); guarded fetch (literal 127.0.0.1 and `[::ffff:7f00:1]` refused with no request reaching the local
  server; a host whose injected lookup answers public+private refused, also when called with `{ all: true }`; a
  redirect from an allowed host to a blocked one refused on the second hop; > 5 redirects refused; allowed path
  returns status and body); `checkFeed` passes `BlockedAddressError` through and `addSource` returns
  `refused/blocked_address` for it (not `temporary`); actions (no session → no operation call and no write; each result → state + one log line;
  no key → `unavailable` without fetch); readiness (`sources_channels=` both values, `ready` unchanged); ad-ops filter
  keeps the two events; `portal-local.sh` drops the key
- Deliberate breaks, each red then restored: delete `requireSession()` from `removeSourceAction` → its no-session case
  red (meta-check: proves `src/app` tests run under the widened `include`); skip the lookup hook on redirect hops → the
  second-hop case red (meta-check: proves the per-hop check, not only the first URL); put `sources_channels=disabled`
  into `problems` → the readiness „ready unchanged” case red
- Gate counts: Vitest = baseline + delta; local gate green including `pnpm exec playwright test` (baseline 33 passed,
  readiness spec now expects the new line) and `scripts/portal-local.sh smoke 3100`; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] No log line, action state or CLI line carries a URL, handle, key or network body; `YOUTUBE_API_KEY` is
  read only as presence in readiness and passed only into `addSource`
- [reviewer] (CI at ship) `ops-check` log of `scripts/ci-local.sh --log <ship sha> ops-check` has `PASS: ad-ops runs
  through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED` (both seen in
  `--log 8b4679d1690aa1fdb2cb8f34a8f92f418b09d522 ops-check`)
- [human] Owner decision: allow `YOUTUBE_API_KEY` in `/opt/ai-digest/portal.env` (reverses runbook § 7/§ 16 „the
  portal never sees it”: a portal compromise could spend the Data API quota). Until then FR-010's „kanał” is CLI-only
- [human] If allowed: add the key to `portal.env`, restart the portal unit; `ssh ad-ops status` shows
  `portal_ready=yes` and `/api/health/ready` (through the status line set) `sources_channels=enabled`
- [human] Reinstall `deploy/` (runbook § 15) so `ssh ad-ops runs` keeps the `portal: source_*` lines

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 4: `/sources` page — list, add form, remove dialog, nav; seam sweep

Driver: impl
Driver why: rendered UI over the Phase 3 actions; its states are proved by the visual gate and Phase 5, not by a unit test leading the markup.
Full e2e in phase gate: yes

### Overview

The page, its two client leaves and the nav entry, then the seam sweep across docs and follow-ups.

### Changes Required:

#### 1. Page and list

**File**: `src/app/sources/page.tsx` (new), `src/core/status/sources.ts` (new; or a `readSourceStates` export beside
`readEngineStatus` in `src/core/status/dashboard.ts`), `src/components/reading-desk/source-row.tsx` (new, extracted
from `src/app/dashboard/source-list.tsx`)

**Intent**: Server page behind `requireSession` listing the store's sources with the dashboard's row (shared
component, dashboard unchanged visually) plus „Usuń” per row; the list comes from the store even when the engine
database is unavailable (state words then omitted); a channels-unavailable note when the key is absent.

**Contract**: `readSourceStates(env) → { sources: SourceState[]; channelsEnabled: boolean } | { state: "unavailable";
reason }`; route `/sources`; `<Card title="Źródła">` heading; DESIGN-GAP comments.

#### 2. Add form and remove dialog

**File**: `src/app/sources/add-source-form.tsx` (new, client, `useActionState`), `src/app/sources/remove-source.tsx`
(new, client), `src/components/reading-desk/confirm-delete.tsx` (new, client; Radix `AlertDialog` from `radix-ui`)

**Intent**: One URL/handle field with a label, submit and pending label, and one `role="status"` message region; the
remove dialog follows the kit `ConfirmDelete` (focus on „Anuluj”, errors stay in the dialog). Messages map
`SourceFormState.code` to Polish copy.

**Contract**: kit copy verbatim: „Usuń”, „Usunąć „{name}”?”, „Tej operacji nie można cofnąć. Usuń tylko wskazany
element.”, „Anuluj”, „Usuń bezpowrotnie”, „Usuwanie…”, „Nie udało się usunąć. Spróbuj ponownie.” Everything else is a
DESIGN-GAP (route, nav label, field label/placeholder „Adres kanału (@nazwa) lub kanału RSS/Atom”, submit „Dodaj”,
pending „Sprawdzanie…”, one message per add/remove code, the channels-unavailable note, the „removed source's items
still reach the next digest” note in the dialog) with a comment and a `change.md` row.

#### 3. Nav

**File**: `src/components/reading-desk/nav.ts`

**Intent**: „Źródła” `/sources` after „Materiały”; „Wyloguj” stays visible at 400 px (follow-up item-browse #9).

**Contract**: `NavLink.href` union gains `"/sources"`.

#### 4. Seam sweep

**File**: `AGENTS.md`, `deploy/README.md` (§ 7, § 13 rollback note, § 16, § 17 restore), `.env.example` comment if any,
`context/changes/portal-sources/change.md`, `context/changes/portal-sources/follow-ups/review-fixes.md` (new)

**Intent**: Docs describe the store and resolver, `remove-source`, the AS-4/AS-10 output changes, `/sources`, the
`portal: source_*` events, `sources_channels=`, the key as an owner option in `portal.env`; § 17 restore puts the
snapshot `sources.yaml` at `root/data/sources.yaml` (or deletes a stale one) so it is not shadowed; § 13: during a
rollback add or remove sources only after roll-forward (the previous image writes `<root>/sources.yaml`, later
shadowed), and the previous image's nightly snapshots carry the pre-switch list (Migration Notes (2)), so a § 17
restore picks a snapshot from outside the rollback window; § 7: after the switch a hand edit of `root/sources.yaml`
is ignored (the store wins). Follow-ups with `Trigger:` lines: channels.json pruning, feed autodiscovery (re-deferred), collector-side
SSRF, enable toggle.

**Contract**: section headings unchanged; `rg -n "sources.yaml" deploy/README.md AGENTS.md` shows only intended text.

### Success Criteria:

#### Automated Verification:

- `scripts/ui-literals.test.ts` green over the new files; seam-sweep greps clean (`rg -n "TODO" src/app/sources
  src/core/sources src/core/net` empty; the `rg` above)
- Deliberate break: a literal colour class in `add-source-form.tsx` → `ui-literals.test.ts` red, restored (meta-check:
  the guard covers the new directory)
- Gate counts: Vitest = baseline + delta; local gate green including `pnpm exec playwright test` (33 + Phase 3 count,
  unchanged by this phase) and smoke 3100; ports free after

#### Manual Verification:

- [reviewer] DESIGN-GAP comment in each file with invented copy and a matching `change.md` row; no `src/core/**`
  import in a `"use client"` file; the page and both actions call `requireSession` first
- [reviewer] Seam sweep: `AGENTS.md` and runbook §§ 7, 13, 16, 17 match the code; `follow-ups/review-fixes.md` rows
  carry `Trigger:` lines
- [visual] Screenshots on the visual port 3101 against the E2E-seeded root, light and dark, 1280 and 400 px, states:
  list with all four state words, channels-unavailable note, add pending „Sprawdzanie…”, refused (invalid input),
  refused (blocked address), duplicate, channel unavailable, confirm dialog open, dialog error, list after a removal,
  engine database unavailable (list without state words), sidebar with „Źródła” active and „Wyloguj” visible at 400 px
- [human] Owner accepts the DESIGN-GAP copy, route `/sources` and nav label „Źródła” (none is in the kit or the board)
- [human] Owner accepts that a removed source's already-accepted items still go through summarise and the next digest
  (PRD silent; the dialog says so)
- [human] Owner accepts the PRD reading (decided against its literal text): „Źródła przechodzą z pliku w repo do
  portalu jednorazowo” is met by the first add/remove seeding `data/sources.yaml` from the server's own
  `root/sources.yaml`; the repo file stays as the dev/test list, the root file stays as the rollback fallback
- [human] After the deploy: one add and one remove of a blog in production; the next daily run's `fetch` uses them
  (`ssh ad-ops runs`), the next backup and pull stay `ok`, `ssh ad-ops runs` shows no `portal: request_error`

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 5: E2E — sources page, refusals, removal and the boundary

Driver: e2e
Driver why: the session gate on `/sources` and its actions, the confirm-then-remove flow writing the store, and the dashboard following it cross auth, routing and the engine root and exist only in the running portal built by Phases 3–4; no source risk id in `test-plan.md`, so specs use the slug `portal-sources`; contract E2E=on.
Full e2e in phase gate: yes

### Overview

Browser proofs of the network-free paths; the successful add stays in Vitest (the guard refuses any loopback
fixture, and E2E must never reach a real feed or YouTube).

### Changes Required:

#### 1. Seed

**File**: `tests/e2e/support/seed-constants.ts`, `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/items-expected.ts`

**Intent**: A fifth source `SEED_SOURCES.removable` (blog `https://gone-soon.e2e.invalid/feed`) seeded in
`<root>/sources.yaml` only for the removal spec; no other spec's expectation depends on its presence (named-row
assertions; `items-expected.ts` excludes it from any full-list comparison).

**Contract**: seed still writes only `<root>/sources.yaml` (the fallback path), and first removes any
`<root>/data/sources.yaml` and `<root>/data/sources.yaml.lock` left by an earlier run in a reused `AI_DIGEST_E2E_DIR`
(item-chat impl-review F9 class: state left in the E2E root), so every run starts on the root fallback.
`portal-sources.spec.ts` `test.beforeAll` reads `/api/health/ready` and requires `sources_channels=disabled` before any
add test (item-chat impl-review F3 pattern: a reused local server on 3102 may carry `YOUTUBE_API_KEY`; the guard lives
in the spec because `reuseExistingServer` belongs to `/10x-e2e-setup`).

#### 2. Specs

**File**: `tests/e2e/portal-sources.spec.ts` (new), `tests/e2e/portal-sources.anon.spec.ts` (new)

**Intent**: Signed in: nav „Źródła” reaches `/sources` and lists the seeded sources with kinds; refusals without
network — invalid text, `http://127.0.0.1:<sink port>/feed` (blocked address), a channel `@e2e-new` (unavailable, no
key), the seeded blog again (duplicate) — each shows its message and leaves the list unchanged; remove: dialog
„Anuluj” keeps the row, „Usuń bezpowrotnie” removes it from `/sources` and from the dashboard card, `data/sources.yaml`
exists in the E2E root and `root/sources.yaml` is byte-identical to the seed. Anonymous: `/sources` redirects to
`/login?next=%2Fsources`.

**Contract**: serial `describe` for the removal; assertions inside the page regions; titles carry `portal-sources`.

### Success Criteria:

#### Automated Verification:

- Deliberate breaks, each red then restored (quoted in handoff §3): skip the dialog (remove on the first click) → the
  „Anuluj keeps the row” test red; make `removeSource` write `<root>/sources.yaml` → the file assertion red
  (meta-check: proves the store location through the product, not only the list); drop the key gate → the channel test
  red (it then reaches the network guard path or YouTube, not the unavailable message)
- Full suite: `pnpm exec playwright test` = baseline 33 + the new tests passed; local gate green; ports 3102, 3103
  free after

#### Manual Verification:

- [reviewer] Specs assert inside the page regions; the seed change leaves other specs' expectations intact; no spec
  depends on a real network, YouTube or the key

---

## Testing Strategy

### Unit Tests:

- Resolver, readers, seed-on-write, backup (Phase 1); remove edit, lock, operations, CLI (Phase 2); address policy,
  guarded fetch, actions, readiness, ops filter, local server (Phase 3).
- Edge cases: invalid data store (no fallback), last channel, case-insensitive handle, normalised blog URL, stale lock,
  concurrent edit, IPv4-mapped IPv6, redirect to blocked host, no key.

### Integration Tests:

- `runBackup` snapshot of a data-store root fed to the unchanged pull script and publisher harnesses.
- `addSource` → `runFetch` on the same temporary root picks the new source (fake YouTube/feed fetches).

### Manual Testing Steps:

1. Visual gate (Phase 4 `[visual]`).
2. After the merge: owner decisions, optional key, reinstall, first production add/remove, next fetch/backup/pull.

## Performance Considerations

An add waits up to the feed check's 15 s (or the YouTube lookups) inside one Server Action; the lock is held only
for a re-read and a write (milliseconds). The page reads one small YAML file and, when available, `source_health`.

## Migration Notes

No database migration. The switch is the first successful add/remove: it writes `data/sources.yaml` from the
effective file; `<root>/sources.yaml` is never written again by new code. Rollback: the previous image reads only
`<root>/sources.yaml` (the pre-switch list); edits made since reappear on roll-forward. Exact consequences while the
previous image runs: (1) `fetch` collects the pre-switch list and prunes `source_health` rows of portal-added sources
(they read „Jeszcze nie sprawdzono” again after roll-forward until the next fetch); (2) its nightly `backup` snapshots
`<root>/sources.yaml`, so snapshots taken during a rollback carry the **pre-switch** list, not the store —
`data/sources.yaml` stays on disk untouched, but restoring such a snapshot per § 17 would write the stale list into
`root/data/sources.yaml`; (3) its portal shows the pre-switch list; (4) a previous-image `add-source` writes the root
file, shadowed after roll-forward. Runbook § 13 (Phase 4 seam sweep) says: no source edits during a rollback, and
prefer a snapshot older than the rollback or newer than the roll-forward for a § 17 restore. No data is lost by the
rollback itself. Restore: runbook § 17 puts the snapshot `sources.yaml` at `root/data/sources.yaml`.

## References

- Research: `context/changes/portal-sources/research.md`
- Change identity: `context/changes/portal-sources/change.md`
- Pattern plan: `context/archive/2026-11-15-item-chat/plan.md` (+ `reviews/plan-review.md`, `reviews/impl-review.md` F1)
- `src/core/run-add-source.ts` `runAddSource`, `findAlias`; `src/core/config/write-sources.ts` `addSourceEntry`;
  `src/core/run-backup.ts` `runBackup`; `src/core/blogs/feed-check.ts` `checkFeed`; `src/core/portal/readiness.ts`
  `checkReadiness`; `deploy/readiness-fixtures.ts`; `src/app/items/[id]/chat/actions.ts`

## Open Risks & Assumptions

- Portal uid write access to `/opt/ai-digest/root/data` on the server is inferred (image smoke proves it under the
  server flags; the server directory is `install -o 1000`); the first production add (`[human]`) confirms it.
- A previous-image `add-source` during a rollback writes the root file, shadowed after roll-forward (runbook note).
- The guard's address list is static; a new reserved range needs a code change.
- Phase 3 is the largest `tdd` phase (guard + actions + readiness + ops filter + `portal-local.sh`). Its natural split
  point is § 1 (address policy + guarded fetch, pure `src/core`, no UI): if the phase agent nears its context limit
  after § 1 is green, it writes the handoff and returns `NEEDS_CONTINUATION` without committing a partial phase; the next
  agent continues with §§ 2–4 and commits the phase once (plan-review F6).
- Snapshots taken while the previous image runs after a rollback carry the pre-switch list (Migration Notes (2));
  runbook § 13/§ 17 say which snapshot to restore (plan-review F3).

## Autonomous decisions

- **Store = `<root>/data/sources.yaml`, seed-on-write, resolver with root fallback** (chosen; from research).
  Rejected: `settings.db` track, engine migration 0009, `portal.db`, rw mount of `root`, seeding in `fetch`. Would
  change: S-07 needing versioned history in this slice, or the owner wanting sources out of files.
- **Invalid data store is an error, no fallback** (chosen) over falling back to the root file (would resurrect removed
  sources). Would change: an owner request for a „last good” fallback (then keep a `.bak`, not the root file).
- **Snapshot name stays `sources.yaml` + `meta` `sources_store=`** (chosen) over a new snapshot name (needs reinstall +
  home copy first). Would change: a need to back up both files.
- **SSRF guard at connect time on `node:http(s)` with a `lookup` hook** (chosen; plan decision left open by research)
  over a DNS pre-check (rebinding window) and an `undici` dependency (new dependency for one call). Would change: the
  guarded fetch needing proxies or HTTP/2, or Node exposing a supported `fetch` dispatcher hook.
- **Guard applies to the CLI too** (FR-015 one operation). Would change: the owner needing an intranet feed (none in
  `sources.yaml`).
- **E2E success add stays in Vitest** (research recommendation) over a test-only guard allowance (a production-path
  bypass to guard). Would change: a bug seen only in the browser success path.
- **Channel adds gated on the key; readiness informational line `sources_channels=`** (chosen). Decided against the
  PRD's literal FR-010 („kanał lub blog” from the form) until the owner adds the key: `[human]` row 3.6.
- **First add/remove is the one-time switch; repo file stays dev/test** — decided against the literal Constraints
  text: `[human]` row 4.9.
- **AS-4: add with a visible warning** (chosen) over refusing (an unreachable old handle would block every new
  channel). Would change: a duplicate channel seen in production.
- **Lock: `O_EXCL` file, 30 s stale, 2 s wait** (chosen) over content-hash CAS alone. Would change: moving the store to
  SQLite.
- **5 coarse phases** (research proposed 6): add and remove UI share one page and one actions file, so research
  phases 4–5 are one `impl` phase; actions move to the `tdd` server-surface phase like item-chat.
- **Edits allowed during a scheduled run**, **no `channels.json` pruning**, **feed autodiscovery re-deferred**, **no
  enable toggle** — see What We're NOT Doing.
- Skill's interactive steps (complexity confirmation, questions, phase approval) skipped: unattended run; answers taken
  from research recommendations and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Sources store resolver, seed-on-write and backup compatibility

#### Automated

- [x] 1.1 Resolver, readers, seed-on-write, backup and script compatibility cases green — 5bd3414
- [x] 1.2 Installed scripts unchanged: git diff --exit-code c538ca8 on pull script and wrapper — 5bd3414
- [x] 1.3 Deliberate breaks: backup copies root file, resolver falls back on invalid data, add-source writes root — each red then restored — 5bd3414
- [x] 1.4 Gate counts baseline + delta; local gate green (E2E skipped) — 5bd3414

#### Manual

- [x] 1.5 [reviewer] No hand-joined sources.yaml outside paths.ts, fixtures and tests; no reader creates data/ or the store — 1c175cc
- [x] 1.6 [reviewer] (CI at ship) image log has fetch exits 2 with the YOUTUBE_API_KEY message and ALL PASSED — CI ci-local@d5c0260

### Phase 2: Shared `addSource` / `removeSource` operations, lock and the CLI

#### Automated

- [x] 2.1 Remove edit, lock, operations and CLI cases green (incl. concurrent edit kept, no file on refusal) — f2abd2a
- [x] 2.2 Deliberate breaks: no re-read under lock, edit throw as refused, incomplete flag dropped — each red then restored — f2abd2a
- [x] 2.3 Gate counts baseline + delta; local gate green (E2E skipped) — f2abd2a

#### Manual

- [x] 2.4 [reviewer] Operations are the only store writer; no network inside the lock; observability follow-ups 7 and 8 closed in change.md — 1c175cc

### Phase 3: Server surface — guarded feed check, Server Actions, readiness line and log events

#### Automated

- [x] 3.1 Address policy, guarded fetch, actions, readiness, ops filter and portal-local cases green — 107ad55
- [x] 3.2 Deliberate breaks: requireSession dropped, lookup hook skipped on redirects, sources_channels in problems — each red then restored — 107ad55
- [x] 3.3 Gate counts baseline + delta; local gate green incl. full E2E (33 baseline) and smoke 3100; ports free — 107ad55

#### Manual

- [x] 3.4 [reviewer] No URL, handle, key or body in logs, states or CLI lines; key read only as presence and passed to addSource — 1c175cc
- [x] 3.5 [reviewer] (CI at ship) ops-check log has ad-ops runs through the forced command line and ALL PASSED — CI ci-local@d5c0260
- [x] 3.6 [human] Owner decision: allow YOUTUBE_API_KEY in portal.env (FR-010 channel adds CLI-only until then) — decyzja właściciela 2026-11-18: tak, klucz w portal.env (właściciel doda; 3.7 zostaje zadaniem właściciela)
- [x] 3.7 [human] If allowed: add the key, restart the portal; portal_ready=yes and sources_channels=enabled — zweryfikowane 2026-11-26: source_add result=added kind=channel z portalu (dodanie kanału wymaga klucza w portal.env), portal_ready=yes (H-017)
- [x] 3.8 [human] Reinstall deploy/ so ad-ops runs keeps portal source_* lines — decyzja właściciela 2026-11-18: reinstalacja deploy/ zrobiona

### Phase 4: `/sources` page — list, add form, remove dialog, nav; seam sweep

#### Automated

- [x] 4.1 ui-literals green over new files; seam-sweep greps clean — 9d6ba7b
- [x] 4.2 Deliberate break: literal colour in add-source-form → ui-literals red, restored — 9d6ba7b
- [x] 4.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 9d6ba7b

#### Manual

- [x] 4.4 [reviewer] DESIGN-GAP comments with change.md rows; no src/core import in client files; requireSession first in page and actions — 1c175cc
- [x] 4.5 [reviewer] Seam sweep: AGENTS.md and runbook §§ 7, 13, 16, 17 match the code; follow-ups carry Trigger lines — 1c175cc
- [x] 4.6 [visual] Sources list, unavailable note, pending, refusals, duplicate, dialog, dialog error, after removal, engine unavailable, nav at 400 px — light and dark, 1280 and 400 px — 562292a
- [x] 4.7 [human] Owner accepts DESIGN-GAP copy, route /sources and nav label Źródła — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 4.8 [human] Owner accepts a removed source's accepted items still reach the next digest — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 4.9 [human] Owner accepts the PRD reading: first add/remove is the one-time switch; repo file dev/test, root file rollback fallback — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 4.10 [human] After deploy: one blog add and remove in production; next fetch uses them; next backup and pull ok; no request_error — zweryfikowane 2026-11-26 na kanale zamiast bloga (decyzja właściciela: kanał zostaje): source_add result=added kind=channel, source_remove result=removed, bez request_error; następny fetch i kopia jutro (H-018)

### Phase 5: E2E — sources page, refusals, removal and the boundary

#### Automated

- [x] 5.1 Deliberate breaks: dialog skipped, store written to root file, key gate dropped — each red then restored — f99355b
- [x] 5.2 Full suite baseline 33 + new tests passed; local gate green; ports 3102, 3103 free — f99355b

#### Manual

- [x] 5.3 [reviewer] Specs assert inside page regions; seed leaves other specs intact; no real network, YouTube or key — 1c175cc
