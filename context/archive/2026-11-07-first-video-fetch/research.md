---
date: 2026-11-07T01:55:00+01:00
researcher: Claude (10x-research step, autonomous run 2026-11-07-s01-dry-run)
git_commit: d1dd6fb6eef5a3cdce5195436717805dbf89e674
branch: feat/first-video-fetch
repository: ai-digest
topic: "S-01 first-video-fetch: duration source, channel listing, SQLite driver, config contract, phase shape"
tags: [research, youtube, sqlite, vitest, config, first-video-fetch]
status: partial
last_updated: 2026-11-07
last_updated_by: Claude (10x-research step)
---

# Research: S-01 `first-video-fetch`

**Date**: 2026-11-07T01:55:00+01:00
**Researcher**: Claude (10x-research step, autonomous run 2026-11-07-s01-dry-run)
**Git Commit**: d1dd6fb6eef5a3cdce5195436717805dbf89e674
**Branch**: feat/first-video-fetch
**Repository**: ai-digest

Status is `partial` for one reason: nothing was observed from a working YouTube feed or from the Data API. See "Evidence limits".

## Research Question

Derived from `change.md` and `handoff.md` § 5: where does video length come from (PRD Open Question 3); which SQLite driver works under pnpm 12 on Node 22; what config contract does S-02 inherit, including handle resolution; how should the slice prove test-plan Risk #2; and what phase shape should the plan use?

## Summary

| Unknown | Answer | Confidence |
|---|---|---|
| Duration source (PRD OQ3) | YouTube Data API `videos.list`, `contentDetails.duration`. It is free within a default 10,000 units per day and costs 1 unit per call. It needs a `YOUTUBE_API_KEY` the maintainer must create | Documented; not run live |
| Channel listing | **Recommend replacing the RSS feed with the uploads playlist (`playlistItems.list`).** All 7 configured channels' feeds failed when probed, and outages are widely reported | Failure observed once; cause not established |
| Handle resolution | **Plan § 3's regex is wrong.** It found the wrong channel on 2 of 7 pages and nothing on the other 5. Use `channels.list?forHandle=` | Observed |
| SQLite driver | `better-sqlite3` 13.0.3. It ships prebuilt binaries and has no install script, so `allowBuilds` needs no entry for it. The native-build concern in `change.md` does not apply to this version | Observed on darwin; Linux prebuild present, not run |
| pnpm trap | Adding `tsx` pulls `esbuild`, whose ignored build script makes `pnpm add` print `ERR_PNPM_IGNORED_BUILDS`. `allowBuilds: esbuild: false` clears it, and `tsx` still runs | Observed |
| Test runner | Vitest 5.1.0 is on the registry and ran a `node:sqlite` test. `better-sqlite3` under Vitest was not run | Observed for the part stated |
| Blocking human decision | None for writing the code. A live run needs the key, and the author owns OQ3 | See "Open Questions" |

## Detailed Findings

### Evidence limits

- **What was probed.** From this machine at about 00:50 UTC on 2026-11-07: 7 channel pages, then 15 requests to `feeds/videos.xml`. The 7 page requests and 7 of the feed requests sent a browser `User-Agent`; the other 8 feed requests sent curl's default.
- **What was stopped.** A follow-up command would have varied the request shape (User-Agent, host, HTTP version, playlist parameter) to explain the feed failures. The auto-mode classifier denied it as bot-check circumvention. It was not retried in another form, and no third-party fetcher was used to read YouTube.
- **Consequences.** Three things were not observed: a live feed entry, a watch-page duration, and any Data API response (no key exists; `.env` is absent from the repo root). The cause of the feed failures remains unestablished. Everything said below about those three comes from published sources.
- **For the product.** It must not spoof a browser or vary requests to get past YouTube's defences. The recommendation below does not need either.

### Duration source (PRD Open Question 3)

The PRD's premise holds on published evidence, not on observation. Sample entries published on Stack Overflow and by feed tools show `yt:videoId`, `published`, `updated` and `media:group` with no duration field. These samples are second-hand, so `shape-notes.md` `## Forward: tech-stack` "do potwierdzenia" is confirmed only to that level.

PRD FR-001's Socrates note already expects "an additional step for each video", so a lookup per video stays within the PRD.

| Option | Evidence | Assessment |
|---|---|---|
| **A. Data API `videos.list`, `part=contentDetails,snippet`** | Google docs: quota cost 1 unit per call; default 10,000 units per day for this bucket; `id` takes a comma-separated list; duration is ISO 8601 (`PT15M33S`, `PT#H#M#S`, `P#DT#H#M#S`) and may differ from playback by about 1 second; `snippet.liveBroadcastContent` is `live`, `none` or `upcoming` | **Recommended.** Documented contract and no recurring cost. Needs a Google Cloud project and API key |
| B. Scrape the watch page | Not probed; stopped as above | Rejected. Undocumented, and it would need the behaviour that was just denied. PRD FR-004 also warns about data-centre IP blocks |
| C. `yt-dlp` per video | Plan §2 already plans it for transcripts; not run here | Fallback only if the maintainer refuses a key. It depends on F-01's result on the server, and F-01 has no change folder yet |

Quota is not a constraint. Under the recommended design, 7 channels cost 7 `playlistItems.list` calls plus at least 1 `videos.list` call per fetch (more only if over 50 new ids), so about 8 units per daily fetch in the normal case. The handle lookup adds 1 unit per uncached channel.

Three behaviours the filter must handle:

- **Unknown length.** The docs read here do not state what `duration` returns for an `upcoming` or `live` video. Inference: treat `upcoming`, `live`, a zero duration, or a video missing from the response as unknown, keep it `pending`, and re-evaluate on the next fetch. A permanent "too short" verdict on a premiere would lose that video, which is test-plan Risk #2.
- **Shorts.** PRD FR-001 notes Shorts can last up to 3 minutes. `min_duration_sec: 180` with `duration >= min` keeps a Short of exactly 180 s, and the documented 1-second variance blurs that boundary. The resource documentation read here showed no Shorts field in the sections returned. Recommend accepting this and recording it in the plan.
- **Length source in the digest.** Plan §5's `24 min` line (S-05) reads the same column.

### Channel listing: RSS or uploads playlist

**Observed.** Of 14 requests to the 7 real channel ids, 13 returned 404 and 1 returned 500, while those channels' pages had returned 200 moments earlier from the same machine. One more request, to a channel id I had guessed before resolving handles, also returned 404 and proves nothing. Each channel's own page advertises the exact feed URL that failed, so the ids are right.

**Published.** Independent reports describe the same failure for existing channels:

- [jaminlabs, 2026-10-20](https://jaminlabs.com/notes/youtube-rss-feed-404/): about 8 hours on 2026-10-12, the same channel flipping between 404 and 500, and a collector that read 404 as "channel deleted" and quietly lost about half its videos.
- [Plainfeed, 2026-11-03](https://plainfeed.app/blog/en/youtube-rss-404): an outage on 2026-10-30, and a fallback to `playlistItems`.
- [Miniflux #4261](https://github.com/miniflux/v2/issues/4261): intermittent 404s, often 09:00–12:00 UTC, since December 2025. Today's probe was outside that window.

Plainfeed calls the feed "free, undocumented". Google has given no explanation in any report read here.

| | A. RSS + `videos.list` (closest to plan §2) | B. `playlistItems` + `videos.list` (**recommended**) |
|---|---|---|
| Needs the API key | Yes, for duration | Yes, for everything |
| Contract | Undocumented feed plus documented API | Documented API only |
| Depth | 15 newest per channel (published reports) | Up to 50 per page (from memory for `playlistItems`; the doc text read covered `videos.list` and `channels.list`, so verify at plan time) |
| Outage handling | Must retry, and must never read 404 as "channel gone" | Standard API errors; a missing key fails immediately |
| Dependencies | XML parser; `rss-parser` was last published 2023-04-11 | None beyond `fetch` |
| Keyless behaviour | Lists videos, but cannot apply the length filter | Does nothing |

Since the key is needed either way, RSS adds a second failure mode and no capability this slice needs. B departs from plan §2 and `shape-notes.md`, both of which name RSS. Neither the PRD nor the roadmap requires RSS: PRD FR-001 and FR-003 name only "new videos", and the 15-item limit appears only as a Socrates counter-argument. S-09 needs a feed parser for blogs regardless, and takes that dependency then.

**Under either option:** any non-success answer counts as a channel failure and is reported, a run where channels failed exits non-zero, and an empty result is never reported as "no news" when a channel failed. That is the S-01 share of test-plan Risk #4.

**Reverses the recommendation:** the maintainer refusing a Google project. Then use RSS, with `yt-dlp` for duration after F-01, or drop or weaken the filter, which is a change to FR-001 and a human decision.

### Handle resolution

Plan §3 says to fetch the channel page and regex `"channelId":"UC..."`. Tested against the saved pages of all 7 handles in plan §3:

| Handle | Own id (`externalId`, canonical link and RSS link agree) | Plan §3 regex, first match |
|---|---|---|
| `@IndyDevDan` | `UC_x36zCEGilGpB1m-V4gmjg` | no match |
| `@mattpocockuk` | `UCswG6FSbgZjbWtdf_hMLaow` | no match |
| `@anthropic-ai` | `UCrDwWp7EBBv4NwvScIpBDOA` | no match |
| `@ColeMedin` | `UCMwVTLZIRRUyyVrkjDpn4pA` | no match |
| `@daveebbelaar` | `UCn8ujwUInbJkBhffxqAPBVQ` | no match |
| `@t3dotgg` | `UCbRP3c757lWg9M-U7TyEkXA` | **wrong:** `UCtuO2h6OwDueF7h3p8DYYjQ` |
| `@Przeprogramowani` | `UCb2Y3vMeD6N4WDt5Acw7Arw` | **wrong:** `UCLlxU3mNEO91RHU6CtLrB3w` |

On the two wrong pages, none of the `"channelId"` values matched the channel's own id. Silently following another channel is the worst outcome for this product. These results reflect the pages as served to this request, which was redirected to a URL carrying `?cbrd=1&ucbcb=1`.

**Recommendation.** Use `channels.list?part=contentDetails&forHandle=<handle>`: documented, 1 unit, accepts the leading `@`. It also returns the channel's uploads playlist via `contentDetails`. An empty result means a bad handle and fails loudly naming that handle. Keep plan §3's `data/channels.json` cache, now holding channel id and uploads playlist id. S-02 reuses this resolver for PRD FR-002's "weryfikuje źródło".

### SQLite driver

Tested in scratch projects on Node v22.22.3 and pnpm 12.18.0; nothing was installed in the repo.

| | `better-sqlite3` 13.0.3 (**recommended**) | `node:sqlite` |
|---|---|---|
| Install | No install script. `prebuilds/` holds darwin, linux, linuxmusl and win32 binaries. `engines: node >=22` | Built in |
| Loads here | Yes, SQLite 3.53.4 on darwin. Linux binary present, not run | Yes, SQLite 3.51.3, no flag |
| Stability | Stable package, named in plan §2 | Prints `ExperimentalWarning` on Node 22. Node docs mark it release candidate from v24.15 and v25.7, which is still experimental. Newer docs rename `DatabaseSync` to `Database` |
| Next.js phase 2 | Listed in `node_modules/next/dist/lib/server-external-packages.jsonc` and the `serverExternalPackages` docs | Not checked |
| Tested | Load and one query | Upsert, `changes` count, `PRAGMA user_version`, WAL, rollback, and under `tsx` and Vitest |

**`change.md` correction.** The row "Research must check the native build under pnpm 12" assumed a compile step. At 13.0.3 there is none, because `scripts` contains only build-on-demand commands and no `install`. `allowBuilds` needs no entry for it. `node-gyp` is not needed unless the server's platform has no prebuild, so F-02 should confirm that platform.

**Not tested for `better-sqlite3`:** `ON CONFLICT`, WAL, rollback and running under Vitest. They are standard SQLite and API features, but Phase 1 proves them on a real file. Types: `@types/better-sqlite3` latest is 9.6.0, while the runtime is 13.0.3. Whether it matches, or the package bundles its own, was not established. The plan should install, run `pnpm exec tsc --noEmit`, and pin what works.

### Tooling traps

- **`allowBuilds`.** `pnpm add better-sqlite3 tsx vitest@5.1.0` with no workspace file printed `ERR_PNPM_IGNORED_BUILDS` naming `esbuild@0.28.2`. Its exit code was masked by a pipe in that run. With `allowBuilds: { esbuild: false }` the same command exited 0, and `tsx` and Vitest both ran. The repo's `pnpm-workspace.yaml` `allowBuilds` needs that line.
- **`tsx` placement.** Cron runs `pnpm run fetch` on the server, so `tsx` is a runtime dependency. Put it in `dependencies`, because a production install would skip dev dependencies.
- **`next build` scope.** `tsconfig.json` `include` covers `**/*.ts`, so the build type-checks `src/core/`, tests and `vitest.config.ts`. A type error in a test fails the build gate. Not run here.
- **`moduleResolution: bundler` and `@/*`.** `src/core/` should use relative imports, which keeps the engine runnable without Next.js (`AGENTS.md` Hard Rules). Vitest needs no alias config then.
- **`.env` loading.** Node 22 can load it without a dependency (`process.loadEnvFile`), not tested here. `.env.example` must list `YOUTUBE_API_KEY`, because `AGENTS.md` requires it to stay tracked and this slice now reads an env variable.
- **Key leakage, Risk #7.** The Data API takes the key as a `key=` query parameter in its usual form, so a logged URL or fetch error can contain it. Errors must be redacted, with a test asserting the value is absent from logs and the thrown message.

### Schema and migrations (profile § 4)

No migration exists to mirror, so this slice sets the pattern. Plan §2's `items` needs changes:

| Column | Source | S-01 decision |
|---|---|---|
| `id`, `source_id`, `title`, `url`, `published_at`, `kind`, `seen_at` | Plan §2 | Keep. `id` is the bare video id, matching plan §2's `data/transcripts/<videoId>.txt` |
| `duration_sec INTEGER NULL` | `change.md` correction 3 | **Add.** NULL means unknown |
| `filter_status` with CHECK (`pending`, `accepted`, `too_short`, `too_old`) | New, recommended | **Add.** Store rejected videos too, so they are not looked up again and the dedupe is visible |
| `transcript_status` | Plan §2 | Leave to S-03 with its own additive migration, as with `summaries` and `digests` (S-04, S-05) |

- **Dedupe:** `INSERT ... ON CONFLICT(id) DO NOTHING`, writing one channel's items in one transaction, so a failure in channel 5 keeps channels 1–4.
- **Age filter:** decide only on first sight, from `published_at`, with an injected clock. A `pending` item must not age into `too_old` while waiting for its length, or Risk #2 applies. A channel failing for longer than `max_age_days` loses videos by design (plan §3 "safety net"); recommend recording this in the plan.
- **Migrations:** forward-only numbered files in `src/core/db/migrations/` (`0001_items.sql`), tracked by `PRAGMA user_version`, applied in a transaction at CLI start. WAL and a busy timeout, because the daily fetch and Friday run can overlap (plan §6).
- **Proof tests:** real temporary-file database, not `:memory:` alone: migrating twice is a no-op; the CHECK rejects a bad value; a second fetch writes zero rows; a failed channel loses nothing.

### Config contract (S-02 inherits this)

`sources.yaml` at the repo root, tracked (`.gitignore` does not exclude it), parsed with `yaml`, validated with `zod`. Plan §3's start list stays valid as written:

- `youtube: [{ handle }]`, required, handles starting with `@`.
- `filters: { min_duration_sec, max_age_days }`, required positive integers.
- `blogs: [{ url }]`, recommended optional, validated and ignored until S-09. This honours FR-001's file format without fetching blogs.
- Unknown top-level keys rejected, and errors name the field.

Roadmap S-02's risk ("zmiana formatu konfiguracji") argues for fixing this now. Whether `add-source` can rewrite YAML while keeping comments (plan §3 has them) belongs to S-02; the `yaml` package's document API is the likely route, not checked.

### Test-plan Phase 1 (§3)

Risks #2 and #6 are assigned, starting here and extending at S-05. Only item capture exists in S-01, so this slice proves: no duplicate on re-fetch, no loss on channel failure or unknown length. "Exactly one digest" stays with S-05. Risk #6 has no surface yet. Update §3's status and §6 cookbook through the owning skill, not by hand.

Fixtures: test plan §2 lists "próbki pisane ręcznie zamiast nagranych" as an anti-pattern for Risk #4, and its contract gate starts at §3 Phase 3. With no key, responses cannot be recorded in this run. Use doc-shaped samples behind an injected `fetch`, label them as not recorded, and replace them after the maintainer's first live run.

### Design binding (profile § 6)

None. Profile § 6 lists no kit, views or shared components, phase 1 has no UI, and no `DESIGN-GAP` applies. CLI output language: `AGENTS.md` names digest, e-mail and prompts as Polish, and is silent on CLI logs. Recommend English logs.

### Proposed phases

Four coarse phases. **None touches rendered UI or routes**; `src/app/` is untouched, and every phase is `Full e2e in phase gate: no`.

| # | Phase | Driver | Testable result |
|---|---|---|---|
| 1 | Runner and item store: Vitest, `tsx`, `better-sqlite3`, `allowBuilds`, migration runner, `0001_items`, idempotent writes | `tdd` | Temp-file DB proofs from "Schema and migrations". Names the exact gate command `node_modules/.bin/vitest run --passWithNoTests`. Carries the `Profile change:` note |
| 2 | Config and filter decisions: `sources.yaml` loader, ISO duration parser, pure filter (`accepted`, `too_short`, `too_old`, `pending`) | `tdd` | Bad config names the field; boundaries at `min_duration_sec` and `max_age_days`; zero or unknown length stays `pending` |
| 3 | YouTube client: `forHandle` plus cache, `playlistItems`, `videos.list` batches of 50, behind injected `fetch` | `tdd` | Non-2xx becomes a channel failure; empty handle fails loudly; key never appears in errors or logs |
| 4 | `pnpm run fetch` end to end: composition, per-channel summary, exit codes, `.env.example`, `AGENTS.md` lines | `impl` | Integration test with fake transport and a real DB: second run adds zero rows; a failed channel exits non-zero and keeps the others. `[human]` row: create the key, run live, record a real sample |

**`Profile change:` content for the plan** (`context/foundation/autonomous-run.md` and its sibling `context/foundation/autonomous-run.env`, per the profile's header):

- § 4 and `DB_*`: provider `sqlite`; file under `data/`; reset deletes the db and its `-wal` and `-shm` files; `DB_MIGRATIONS_DIR=src/core/db/migrations`; no hosted instance.
- § 2: database tests stay inside Vitest, so `GATE_DB_TEST` stays empty. Set `POST_MIGRATION_CMD` only if a separate migrate command exists; none if migrations apply at CLI start.
- § 10: remove `src/core` from the allow-list and `RULE_PATH_ALLOW`.

## Code References

- `ai-digest-2-PLAN.md` § 2 `items`, modules table; § 3 handle regex and `filters`; § 5 `24 min`; § 6 daily fetch; § 7 dependency list
- `context/foundation/prd.md` FR-001, FR-002, FR-003, FR-014, Open Question 3
- `context/foundation/roadmap.md` `### S-01`, `### S-02`, `## Streams`
- `context/foundation/test-plan.md` § 2 Risks #2, #4, #7; § 3 Phase 1; § 4
- `context/foundation/autonomous-run.md` § 2, § 4, § 6, § 8, § 10
- `pnpm-workspace.yaml` `allowBuilds`; `tsconfig.json` `include`, `paths`; `package.json` `scripts`
- `node_modules/next/dist/lib/server-external-packages.jsonc` entry `better-sqlite3`
- `.claude/skills/10x-autonomous-run/references/gates.md` plan row (Driver, `Full e2e in phase gate`, new gate suite command)

External: [videos.list](https://developers.google.com/youtube/data/reference/rest/v3/videos/list), [videos resource](https://developers.google.com/youtube/data/reference/rest/v3/videos), [channels.list](https://developers.google.com/youtube/v3/docs/channels/list), [quota](https://developers.google.com/youtube/v3/determine_quota_cost), [Developer Policies](https://developers.google.com/youtube/terms/developer-policies), [node:sqlite](https://nodejs.org/api/sqlite.html).

## Architecture Insights

The engine lives in `src/core/` (`change.md` correction 4) with `cli.ts` as its only entry point, and network and clock are injected so tests stay deterministic. `items` is the single record of what has been seen, which later slices extend through additive migrations.

## Historical Context (from prior changes)

Not applicable: `context/archive/` holds no slice, and `context/foundation/lessons.md` does not exist. `context/changes/bootstrap-verification/verification.md` was not relevant to these questions and was not read.

## Related Research

None.

## Open Questions

1. **Author: accept a Google Cloud project and `YOUTUBE_API_KEY`?** This answers PRD OQ3 (owner: author; the roadmap says Block: no, the PRD row has no Block label). It does not stop implementation, but the first live run needs it.
2. **Author: API data retention against FR-014.** YouTube Developer Policies III.E.4 say non-authorized API data may be stored for at most 30 days, then deleted or refreshed. FR-014 wants a lasting archive, and `items.title` and `duration_sec` would come from the API. Option A has the same issue for duration. A refresh is cheap at 1 unit per 50 ids, but deleted videos would have to leave the archive. This is a policy reading, not legal advice, and how it applies to a personal single-user tool was not established. Recommend deciding before S-04 fills the archive. It does not change S-01's code.
3. **Feed status.** Whether today's failures were a YouTube-wide outage or specific to this network is unknown. It matters only if the author rejects the recommendation and keeps RSS.
4. **YouTube Terms of Service on automated access.** The search did not return that clause's wording, so plan §3's page scraping and `yt-dlp` were not assessed against it.
5. **Verify on first live run:** `duration` for `upcoming` and `live` videos; how uploads ordering behaves at the first page's end; the server's `better-sqlite3` prebuild.
