---
date: 2026-11-16T01:54:29+0100
researcher: Claude (autonomous run 2026-11-15-obsfix4-s04-s06-s05, step /10x-research)
git_commit: 0a0cd21d3e88bb9ada58b54f6463d4049239f1f8
branch: feat/portal-sources
repository: ai-digest
topic: "S-06 portal-sources: writable sources store, backup chain, remove-source, concurrency, YouTube key, SSRF, UI"
tags: [research, sources, portal, backup, deploy, ssrf, add-source, remove-source]
status: complete
last_updated: 2026-11-16
last_updated_by: Claude (autonomous run)
---

# Research: S-06 `portal-sources`

**Date**: 2026-11-16T01:54:29+0100 · **Git Commit**: `0a0cd21` · **Branch**: `feat/portal-sources` · **Repository**: ai-digest

Anchors are `path` + symbol (the run contract forbids line numbers). Everything below was read on `0a0cd21`; nothing
was run against the server, no network call was made, no file under `data/` was touched. The lessons file is absent
in the foundation folder (nothing to apply).

## Research Question

From `change.md` (unknowns a–g): (a) the writable sources store, how every engine reader resolves it, the one-time
seed from `root/sources.yaml`, rollback; (b) the backup/pull chain and compatibility with the **installed old** server
scripts; (c) a `remove-source` operation + CLI and what happens to stored data; (d) concurrency portal vs CLI vs a
scheduled run (follow-ups observability-fixes 7/8); (e) the YouTube key in the portal; (f) an SSRF guard for the add
check; (g) the UI and its design sources. Plus a coarse phase shape for `/10x-plan`.

## Summary

1. **Store: `<root>/data/sources.yaml`, same schema, created on the first write (seed-on-write), read through one
   resolver** that prefers `data/sources.yaml` and falls back to `<root>/sources.yaml`. The portal can already write
   under `root/data` (`deploy/systemd/ai-digest-run.sh` `mode_portal`: `root` mounted `:ro`, `root/data` rw on top);
   no mount change, no new DB track, no migration. A `settings.db` track buys nothing for S-06 (single-owner lists,
   comments in the live file, the existing YAML writer) and costs a fourth track, `outputFileTracingIncludes`, and
   the backup regex change; S-07 can still move settings to a DB later through the same resolver seam.
2. **Backup chain needs no script change** if `src/core/run-backup.ts` `runBackup` keeps the snapshot name
   `sources.yaml` and copies the **effective** file (the resolver's choice). Both the repo and the installed wrapper
   (`SNAP_FILE_RE`, `SUMS_LINE_RE`) and the home `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` accept exactly
   `sources.yaml` at the top level and reject any new name; keeping the name means no reinstall and no hand copy
   before the first snapshot (stronger than the `chat.db` precedent, which needed both). Restore (runbook § 17) must
   then remove a stale `data/sources.yaml` (or write the snapshot copy there) — a runbook edit, not a script change.
3. **Rollback:** the previous image reads `<root>/sources.yaml` only. The new code never writes that file, so a
   rollback returns exactly the pre-switch list and portal edits are invisible to the engine until roll-forward (they
   reappear then, intact in `data/sources.yaml`). A previous-image `add-source` CLI during rollback writes
   `<root>/sources.yaml`, which the new image ignores once `data/sources.yaml` exists — runbook warning.
4. **`remove-source`** is new (no remove exists in `src/core/config/` or `src/core/cli.ts`). Removing a source deletes
   nothing stored: `items.source_id` has no FK (`src/core/db/migrations/0001_items.sql`), cascades run only from
   `items`; `source_health` is pruned by the next `fetch` (`src/core/db/source-health.ts` `record`); already-collected
   accepted items of the removed source keep flowing through transcripts → summarise → the next digest.
5. **Concurrency:** no lock is visible to the portal (`ai-digest-run.sh` `lock` uses `$APP_DIR/.run.lock`, outside
   `root/`); `fetch` reads sources once at start (`src/core/run-fetch.ts` `runFetch`). Follow-ups AS-4, AS-5, AS-10 are
   confirmed in `src/core/run-add-source.ts`. Recommend: network checks outside any lock, then a short critical
   section under an `O_EXCL` lock file in `data/` that re-reads the file, re-applies the edit to the fresh text and
   renames atomically (`src/core/fs-atomic.ts` `writeFileAtomic`). Edits during a scheduled run are allowed (picked up
   next run).
6. **YouTube key:** the portal process can read `YOUTUBE_API_KEY` from `portal.env` (`process.env`), but runbook § 7 and
   § 16 say the portal never sees it — adding it is an owner decision + [human] step. Without it channel adds are
   refused before any network call with a visible reason; blogs work. A readiness line must stay informational.
7. **SSRF:** there is no guard anywhere (`src/core/blogs/http.ts` `getBounded` and `src/core/blogs/feed-check.ts`
   `checkFeed` use `redirect: "follow"`, no host/IP check; `src/core/source-url.ts` `classifySource` turns any
   non-YouTube http(s) URL into a blog). The portal container is on the default Docker bridge (no `--network` in
   `PORTAL_FLAGS`), so it can reach the host through the bridge gateway and the cloud metadata address. A guarded
   fetch (manual redirects, per-hop DNS check against private/loopback/link-local/CGNAT/ULA ranges) injected through
   the existing `fetchImpl` parameters is needed.
8. **UI:** the board has no sources screen; the kit names „Ustawienia” `/settings` but holds only shared components
   there. Recommend a new `/sources` page „Źródła” (matches the dashboard card `SourceList` „Źródła” `id="sources"`),
   add form via `useActionState`, delete via a new `ConfirmDelete` modelled on the kit (copy verbatim). Route/nav
   label, form copy and all message copy are DESIGN-GAPs.

## Detailed Findings

### (a) Store, readers, seed, rollback

**Schema and writer.** `src/core/config/sources.ts` `schema` is a zod `strictObject`: `youtube` (`{handle}` matching
`^@[A-Za-z0-9._-]+$`, `.min(1)` — the last channel cannot be removed), `blogs` (`{url}`, default `[]`), `filters`
(`min_duration_sec`, `max_age_days`), with a `superRefine` refusing duplicate handles (case-insensitive) and duplicate
blogs by `normalizeBlogUrl`. `loadSources` = read + `parseSources`. `src/core/config/write-sources.ts` `addSourceEntry`
edits a `yaml` Document (keeps comments) and re-validates; there is no remove counterpart. The file also carries the
`filters` block, so the store holds filters too (S-07 edits them in the same place).

**Every reader of `<root>/sources.yaml`** (each builds its own `join(root, "sources.yaml")`; `src/core/paths.ts` has no
helper — only `resolveRoot`, `engineDbPath`):

| Reader | Symbol | Note |
|---|---|---|
| `src/core/run-fetch.ts` | `runFetch` | `loadSources` once at start |
| `src/core/run-add-source.ts` | `runAddSource` | raw text + `parseSources`, then write |
| `src/core/status/dashboard.ts` | dashboard read (`SourceState` list) | portal, read-only |
| `src/core/status/items.ts` | `yamlSources` | portal: filter options + handle set for removed-source labels |
| `src/core/run-backup.ts` | `runBackup` | **required** (`InputError`, exit 2 when absent) |
| fixtures | `src/core/status/items.fixture.ts`, `tests/e2e/support/engine-seed.ts` `seedEngineRoot` | write `<root>/sources.yaml` |
| `scripts/image-smoke.sh` | engine smoke | mounts the repo file `:ro` at `/srv/ai-digest/sources.yaml` |

The portal's root is `src/core/status/engine-root.ts` `engineRoot` (`AI_DIGEST_ENGINE_ROOT`, else `AI_DIGEST_ROOT`).
`src/core/chat/**` never reads sources (inspected by grep).

**Recommendation (a):** add `sourcesPath(root)` (or `resolveSources(root) → {path, store: "data"|"root"}`) in
`src/core/paths.ts`; every reader above uses it. Seed-on-write: the first add/remove (portal or CLI) reads the
effective file, applies the edit and writes `data/sources.yaml`; `<root>/sources.yaml` is never written by new code.
Rejected: seeding in `fetch` (adds a write to every timer run for no reader benefit; the resolver already gives the
timer the right list with the portal down — FR-014); rw mount of `root` or the single file (wrapper reinstall; a
rename onto a bind-mounted file fails, so `writeFileAtomic` breaks); `ai-digest.db` 0009 (portal must never write the
engine DB, `AGENTS.md` § Database access; tolerance policy in `src/core/db/read-only.ts`); `portal.db` (disposable,
outside `root/`, not backed up); `settings.db` (see Architecture Insights).

**PRD fit.** FR-010 „wdrożenie nigdy nie nadpisuje źródeł”: holds — deploys never touch `root/` (`ad-deploy-root`, per
`change.md` corrections) and `data/` is runtime state. FR-014: holds through the resolver. „Źródła przechodzą z pliku w
repo do portalu jednorazowo” (Constraints → Kompatybilność danych): the repo file is already not production config
(production reads `/opt/ai-digest/root/sources.yaml`, runbook § 7); the one-time switch is the first write. The repo
`sources.yaml` becomes dev/test only (comment + docs).

**Rollback consequence (explicit).** Previous image: reads `<root>/sources.yaml` (pre-switch list, untouched), ignores
`data/sources.yaml` (unknown file in `data/`, nothing enumerates it — `run-backup.ts` copies named files only). Portal
edits made since the switch are not fetched until roll-forward; they are not lost. The previous image's own
`add-source` would write `<root>/sources.yaml`; after roll-forward that edit is shadowed by `data/sources.yaml` — the
runbook must say „during a rollback, add sources only after roll-forward” (or merge by hand).

### (b) Backup / pull chain and installed old scripts

- `src/core/run-backup.ts` `runBackup` requires `<root>/sources.yaml` and copies it to the snapshot as `sources.yaml`;
  `chat.db` is optional (`existsSync`, `meta` gets `chat_db=absent`).
- `deploy/systemd/ai-digest-run.sh` `publish_backup`: `SNAP_FILE_RE` / `SUMS_LINE_RE` accept
  `data/(ai-digest|chat).db`, `sources.yaml`, `meta`, `SHA256SUMS`, `digest/<week>.md`; required files are
  `SHA256SUMS`, `data/ai-digest.db`, `sources.yaml`, `meta`; any other staged file is „unexpected” → exit 3, no stamp.
  Installed as `/usr/local/sbin/ai-digest-run` by `deploy/ops/install-ops.sh`; the server runs the old copy until the
  maintainer reinstalls (runbook § 15).
- `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` is the same set; `verify_snapshot` rejects an unknown line or a sums
  list that does not match the received files. Copied by hand to the home device (runbook § 17 step 4).
- `chat.db` precedent (`context/archive/2026-11-15-item-chat/plan.md`, Key Discoveries / Autonomous decisions):
  snapshot only when the file exists; the file is created only on the first chat turn, which needs the owner's token,
  added only after the reinstall and the pull-script copy. Open question carried from that archive: whether its
  [human] row (reinstall + pull-script copy) was done is not recorded in the repo.

**Recommendation (b):** keep the snapshot file name `sources.yaml`, content = the effective file (resolver). Then the
installed wrapper, the repo wrapper and the home pull script all accept the snapshot unchanged; **no [human] step and
no ordering constraint**. Optionally add a `meta` line `sources_store=data|root` (meta content is not parsed by either
script — inferred from `publish_backup` / `verify_snapshot` checking names and sums only; confirm in the plan).
Restore (runbook § 17 „Odtworzenie na serwerze” step 3) changes: put the snapshot's `sources.yaml` at
`root/data/sources.yaml` (or at `root/sources.yaml` and delete `root/data/sources.yaml`), else a stale data copy
shadows the restored list. Follow-up db-offsite-backup #1 (plain `backup=not-enabled` silent): its trigger is
conditional on changing the backup set; under this recommendation the set does **not** change, so it stays out.

### (c) `remove-source` and stored data

- No remove exists (`src/core/config/write-sources.ts`, `src/core/cli.ts` allowlist and usage string inspected).
- `items.source_id` is TEXT with no FK (`0001_items.sql`); videos store the channel id (`src/core/collect.ts`), posts
  the feed URL as written in the YAML (`src/core/collect-blogs.ts`). `transcripts`, `summaries`, `digest_items`,
  `summary_failures`, `post_texts` cascade only from `items` (migrations 0002–0007, `foreign_keys=ON` in
  `src/core/db/open.ts` `openDatabase`). Removing a source therefore deletes nothing stored (FR-016 holds).
- `source_health`: `createSourceHealthStore` `record` deletes rows of sources missing from the checks, called by
  `runFetch` after both collectors — the next fetch prunes the removed source, and its „⚠️ Źródła z błędami” line leaves
  the digest. The portal cannot prune it (no engine-DB writes); the dashboard lists sources from the file, so the row
  disappears from „Źródła” immediately.
- Already-collected accepted items of a removed source keep going through transcripts/summarise/build-digest
  (`src/core/db/digests.ts` selects by `filter_status`, not by source) and can appear in the next digest. PRD is
  silent; recommend accepting it (FR-016 „materiały przetrwają”) and saying so in the removal copy or the runbook.
- Items page: `src/core/status/items.ts` `videoLabel` shows `REMOVED_SOURCE_LABEL` „Usunięte źródło” only for a channel
  id missing from `data/channels.json`, which is never pruned — a removed channel keeps its handle label; the source
  filter options come from the file, so a removed source leaves the filter while its items stay listed.
- Re-adding a blog with a differently written URL gets a new `source_id`; `hasSource` (`collect-blogs.ts`) treats it as
  a first, bounded fetch.

**Recommendation (c):** `removeSource(root, input) → {ok, removed} | {ok:false, reason}` in `src/core/` matching a handle
(case-insensitive) or a blog by `normalizeBlogUrl`; refusals: not listed, last channel (schema `.min(1)`), invalid
file. CLI `remove-source <handle|url>` as a lazy branch in `src/core/cli.ts` (pattern: `backup`, `record-run`); exit 0
removed, 1 refused, 2 usage/IO. No network.

### (d) Concurrency

- Wrapper `lock` (`ai-digest-run.sh`): `flock` on `$APP_DIR/.run.lock`, invisible to the portal; under it
  `write_marker` writes `root/data/run-active`, read by the portal through `src/core/chat/guards.ts` `runActiveMarker`
  (stale after `STALE_AGE_MS`).
- `runFetch` reads sources once; an edit mid-run takes effect next run. A removal mid-run: that fetch records health
  for the old list; the next one prunes — acceptable.
- Follow-ups confirmed in `src/core/run-add-source.ts`: **AS-4** `findAlias` warns and `continue`s on an unresolvable
  handle, then `Added`, exit 0; **AS-10** `save` reports an `addSourceEntry` throw (serialisation/validation) as
  `Refused:`, exit 1; **AS-5** the text is read once before the network checks and written back without a freshness
  check. Open in `context/archive/2026-11-11-observability-fixes/change.md` (trigger: phase 2 web UI runs add-source).
- No file-level CAS or `wx` lock in `src/`; DB CAS pattern: `src/core/db/digests.ts` `beginSend`
  (`transaction(...).immediate()`). `src/core/youtube/channel-cache.ts` `set` has the same snapshot-overwrite risk
  (cache only, benign).

**Recommendation (d):** checks (feed, YouTube) outside the critical section; then acquire `data/sources.yaml.lock`
(`openSync(…, "wx")`, stale after e.g. 30 s, removed in `finally`), re-read the effective file, re-apply the edit
(re-run the duplicate check on fresh text), `writeFileAtomic` to `data/sources.yaml`. Result types distinguish
`refused` (user), `duplicate_check_incomplete` (AS-4: success with a visible warning), `internal` (AS-10: never shown
as a refusal), `busy` (lock held). Do not refuse edits during a scheduled run (PRD does not require it). A fixed log
line `portal: source_add result=<word> kind=<channel|blog>` / `portal: source_remove result=<word>` (no URL — names and
fixed words only, like `portal: login_link result=`); the `ssh ad-ops runs` portal filter list in
`deploy/ops/ad-ops-root` (the `runs` awk filter, which already knows `sources=`) and `AGENTS.md` must name the new
events; the installed `ad-ops-root` drops them until the maintainer reinstalls (invisible, not breaking).

### (e) YouTube key in the portal

- `runAddSource` reads `deps.env.YOUTUBE_API_KEY` after `classifySource`, so a channel target can be refused before any
  network call. `src/core/youtube/client.ts` `createYouTubeClient({apiKey, fetch})` puts the key in the URL and
  redacts errors.
- The portal reads `process.env` (`src/core/portal/readiness.ts` `checkReadiness`, `src/core/chat/guards.ts`
  `chatMode`), so a key in `portal.env` would be visible. Runbook § 7 and § 16 step 5 say the portal sees neither
  `secrets.env` nor `YOUTUBE_API_KEY`; the Claude token is the one documented owner-approved exception.
- Readiness pattern for an optional key: an informational line like `chat=` (`chatLine`), never in `problems=`; the
  shell parsers (`ai-digest-run.sh` `portal_ready`, `deploy/ops/ad-ops-root`, fixtures `deploy/readiness-fixtures.ts`)
  keep only `config=… problems=`, `db=`, `smtp=`, `engine_db=`, `runs_db=` and ignore other lines, so
  `sources_channels=enabled|disabled` cannot break `prod-verify.sh`.
- PRD is silent on the key. **Owner decision** (carried): key in `portal.env` (channel adds from the portal) or not
  (channels CLI-only, outcome narrowed). Default without it: blogs only, visible „kanały niedostępne” state.

### (f) SSRF guard

- `src/core/blogs/http.ts` `getBounded`: `redirect: "follow"`, timeout, body cap, no scheme/host/IP check.
  `src/core/blogs/feed-check.ts` `checkFeed`: own fetch, `redirect: "follow"`, 15 s, 64 KiB head, root element check;
  throws on 403/408/429/5xx („try again later”). `src/core/source-url.ts` `classifySource` accepts any http(s) host as
  a blog (`http://127.0.0.1`, `169.254.169.254`, `localhost` pass). A grep for `127.`, `169.254`, `isPrivate`,
  `lookup(`, `dns`, `dispatcher`, `undici` in `src/` finds no guard (only a loopback check on `PORTAL_PUBLIC_URL` in
  `src/core/portal/config.ts`).
- Runtime: Node 22 (image `node:22.22.3-bookworm-slim`), global fetch = bundled undici; `undici` is not a dependency.
  `PORTAL_FLAGS` has no `--network` → default bridge: the container's own loopback is not the host's, but the bridge
  gateway (private 172.x) and the metadata address are reachable (inferred from Docker defaults, not tested).
- Both `checkFeed` and `getBounded` take `fetchImpl`, so a guarded fetch can be injected for the add check without
  touching the collector.

**Recommendation (f):** a guarded fetch in `src/core/blogs/` used by the add operation (CLI and portal alike, FR-015):
`redirect: "manual"`, ≤5 hops, per hop http(s) only, `dns.promises.lookup(host, {all: true})` and refuse if any address
is loopback, private (10/8, 172.16/12, 192.168/16), link-local (169.254/16, fe80::/10), CGNAT (100.64/10), ULA
(fc00::/7), unspecified, multicast, or IPv4-mapped forms of those; literal IPs checked directly. Residual: a DNS
rebinding TOCTOU between lookup and connect (closing it needs `undici` as a dependency with a `connect.lookup` hook —
plan decision), and the collector's later fetches are unguarded (owner-curated list). Refusal copy is a DESIGN-GAP.

### (g) UI and design sources

- Board (profile § 6) covers Przegląd and Materiały only. Kit: `designs/docs/SCREENS.md` nav „Przegląd Materiały
  Digesty Udostępnione Ustawienia”, no sources screen, delete guidance „name the exact object… errors remain in the
  dialog”; `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` „Komponenty uzupełniające” `/settings ·
  wzorce wspólne` (FilterSelect „Źródło”, `SettingSwitch`, `SettingCheckbox` „Uwzględniaj to źródło”, `ConfirmDelete
  name="Przykładowe źródło"`, status „Usunięto przykładowy element z widoku.”); `designs/src/components/reading-desk/
  primitives.tsx` `ConfirmDelete`: „Usuń”, „Usunąć „{name}”?”, „Tej operacji nie można cofnąć. Usuń tylko wskazany
  element.”, „Anuluj”, „Usuń bezpowrotnie”, „Usuwanie…”, „Nie udało się usunąć. Spróbuj ponownie.”, focus on Cancel,
  Radix AlertDialog. No add-source copy anywhere in `designs/` (grep Dodaj/RSS/feed). `theme-values.md` has nothing on
  sources.
- Portal patterns: `src/app/session.ts` `requireSession`; Server Actions with a typed result
  (`src/app/items/[id]/chat/actions.ts` `createThreadAction`); `useActionState` forms with pending label
  (`src/app/login/login-form.tsx`); `src/proxy.ts` gates any new path; `src/components/reading-desk/nav.ts` `NAV_LINKS`
  has `/` and `/items` and `NavLink.href` is a literal union to extend; `src/app/dashboard/source-list.tsx` `SourceList`
  („Źródła”, `id="sources"`, `SourceAvatar`, „Kanał”/„Blog”, state words) is the row to reuse; logger
  `src/core/portal/log.ts` `portalLog`.
- **Recommendation (g):** `/sources` page „Źródła” (list reusing the `SourceList` row + „Usuń” per row; add form one URL
  field). „Ustawienia” `/settings` is left for S-07. DESIGN-GAPs: route + nav label, form label/placeholder/submit/
  pending, refusal / temporary / duplicate / duplicate-check-incomplete / channels-without-key / SSRF-refused / busy /
  success copy, last-channel refusal, both themes and 400 px. `ConfirmDelete` copy verbatim from the kit.
- E2E: `tests/e2e/support/engine-seed.ts` writes `<root>/sources.yaml` (`SEED_SOURCES` in `seed-constants.ts`);
  `tests/e2e/run-and-source-status.spec.ts` asserts the dashboard rows. A successful add needs a feed: the SSRF guard
  will refuse a loopback fixture, so either the success path stays in Vitest (fake `fetchImpl`) and E2E covers remove,
  refusals and the no-key state, or a test-only allowance is added (plan decision; recommend the former).

## Code References

- `src/core/config/sources.ts` — `schema`, `loadSources`, `parseSources`, `normalizeBlogUrl`
- `src/core/config/write-sources.ts` — `addSourceEntry` (no remove)
- `src/core/fs-atomic.ts` — `writeFileAtomic` (tmp + rename)
- `src/core/run-add-source.ts` — `runAddSource`, `save`, `findAlias` (AS-4/5/10)
- `src/core/source-url.ts` — `classifySource`
- `src/core/run-fetch.ts` — `runFetch`; `src/core/db/source-health.ts` — `createSourceHealthStore`.`record`
- `src/core/run-backup.ts` — `runBackup`
- `src/core/status/dashboard.ts`, `src/core/status/items.ts` `yamlSources`, `videoLabel`
- `src/core/blogs/http.ts` `getBounded`, `src/core/blogs/feed-check.ts` `checkFeed`
- `src/core/youtube/client.ts` `createYouTubeClient`; `src/core/youtube/channel-cache.ts` `createChannelCache`
- `src/core/cli.ts` — command allowlist, lazy branches
- `src/core/chat/guards.ts` — `runActiveMarker`, `chatMode`; `src/core/portal/readiness.ts` `checkReadiness`
- `deploy/systemd/ai-digest-run.sh` — `mode_portal`, `PORTAL_FLAGS`, `lock`, `write_marker`, `publish_backup`
  (`SNAP_FILE_RE`, `SUMS_LINE_RE`), `portal_ready`, `mode_check`
- `deploy/home/ai-digest-pull.sh` — `SUMS_LINE_RE`, `verify_snapshot`
- `src/components/reading-desk/nav.ts` `NAV_LINKS`; `src/app/dashboard/source-list.tsx` `SourceList`
- `tests/e2e/support/engine-seed.ts` `seedEngineRoot`; `tests/e2e/support/seed-constants.ts` `SEED_SOURCES`

## Architecture Insights

- **YAML vs `settings.db`.** YAML under `data/`: no migration, no tolerance-policy case, keeps comments and the
  `addSourceEntry` writer, stays hand-editable as the emergency path, and keeps the backup file name. `settings.db`:
  a fourth track (`openDatabase` + migrations dir + `next.config.ts` `outputFileTracingIncludes`), a new snapshot
  name (wrapper + pull script + [human] ordering), and the engine reading a track the previous image ignores — the
  same rollback divergence as YAML, at a higher cost. Lost-update is solved in both by a short critical section. The
  roadmap's S-07 phrase „przejście ustawień do bazy” is a hint, not a requirement of FR-010; the resolver is the seam
  if S-07 moves settings into a DB.
- Ownership: the engine and the portal both write `data/` (portal uid 1000, as for `chat.db`; inferred from runbook
  § 16 step 5 and the chat precedent, not verified on the server).
- FR-015: the add/remove core returns structured results; the CLI prints them, the Server Action maps them to copy.

## Historical Context (from prior changes)

- `context/archive/2026-11-15-item-chat/plan.md` — `chat.db` under `root/data`, optional in the snapshot, created only
  after the [human] steps; supported, and the reason the recommendation here keeps the snapshot name instead.
- `context/archive/2026-11-11-observability-fixes/change.md` — follow-ups 7 (AS-4, AS-10) and 8 (AS-5, AS-9): all three
  code claims confirmed in the current `run-add-source.ts`.
- `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` #1 — still open; conditional on the backup
  set changing, which the recommendation avoids.
- `change.md` correction „repo file already not production config” — supported by runbook § 7 (hand-copied server
  file) and the wrapper mounts.

## Related Research

- `context/archive/2026-11-15-item-chat/research.md` (portal-owned store under `root/data`, backup chain).

## Proposed phases for `/10x-plan` (coarse)

| # | Phase | Driver | UI / route |
|---|---|---|---|
| 1 | Sources store resolver + seed-on-write; all readers (fetch, dashboard, items, add-source, backup effective copy) switched; rollback/restore notes | tdd | no |
| 2 | Engine operations `addSource` / `removeSource` with structured results, lock + re-read, AS-4/5/10 fixes; CLI `add-source` as a thin printer, new `remove-source` | tdd | no |
| 3 | Guarded fetch (SSRF) for the add check, key gating for channels, readiness info line, `portal: source_*` log events + `ad-ops` filter | tdd | route: `/api/health/ready` output gains a line |
| 4 | `/sources` page: list + add form (Server Action → `addSource`), nav entry, dashboard card link, DESIGN-GAP rows | impl | yes |
| 5 | Remove: `ConfirmDelete` (Radix AlertDialog, kit copy) + Server Action → `removeSource` | impl | yes |
| 6 | E2E specs (remove, refusals, no-key state, nav) + runbook §§ 7, 16, 17 + `AGENTS.md` | e2e | yes |

## Open Questions

- **Owner:** `YOUTUBE_API_KEY` in `portal.env` (enables channel adds from the portal) — [human] server step; until then
  channels are refused in the portal with a visible reason.
- **Owner/PRD silent:** a removed source's already-accepted items still reach the next digest — accept (recommended) or
  hold them.
- **Plan:** SSRF guard depth — DNS pre-check (no new dependency, TOCTOU residual) vs `undici` dependency with a
  connect-time hook.
- **Plan:** E2E success path for a blog add (Vitest-only vs a test-only allowance).
- **Unverified:** whether item-chat's [human] reinstall + pull-script copy was done (irrelevant under the
  keep-the-name recommendation); portal uid write access on the server (chat precedent says yes).
