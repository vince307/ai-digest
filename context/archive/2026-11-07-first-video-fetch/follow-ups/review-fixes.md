# Follow-ups — `first-video-fetch` (S-01)

Each entry carries a `Trigger:` line; later slices grep for them.

## Replace doc-shaped samples with recorded responses

`src/core/youtube/doc-shaped-samples.ts` is hand-written from Google's documentation, not recorded (test plan §2 Risk #4). Record real `channels.list`, `playlistItems.list` and `videos.list` responses (key removed) and rebuild the client and `collect` fixtures on them.

Trigger: first live run

## Check what the documentation leaves open

Not stated on the Google pages read at impl-review: API-key access for `playlistItems.list`, newest-first order of the first page (`truncated` in `src/core/collect.ts` assumes it), a limit of 50 ids for `videos.list` (`BATCH` in `src/core/youtube/client.ts`), and `duration` for `upcoming` and `live` videos. With recorded samples, also revisit `playlistSchema` (`publishedAt` accepts any string, `snippet.resourceId.videoId` is required but unused) and whether `redact` needs the `searchParams` encoding of the key.

Trigger: first live run

## `baseline.sh` resets the database on every measurement

`settle_db` in `.claude/skills/10x-autonomous-run/scripts/baseline.sh` runs at the end of every baseline, not only with a database or E2E gate, so any non-empty `DB_LOCAL_RESET` deletes `data/ai-digest.db`. The profile keeps `DB_LOCAL_RESET` empty for that reason (§ 4). Do not set it, and raise the script's behaviour with the skill's owner, since `CLAUDE.md` forbids editing it per project.

Trigger: adding a database or E2E gate, or setting `DB_LOCAL_RESET`

## Data retention against FR-014

YouTube Developer Policies III.E.4 (30 days, then delete or refresh) against PRD FR-014's lasting archive. `items.title` and `items.duration_sec` come from the API and S-01 stores them regardless.

Trigger: S-04

## Confirm the server's `better-sqlite3` prebuild

`better-sqlite3` ships a native binding; confirm a prebuild exists for the VPS's OS, architecture and Node version, or that a build toolchain is present, before the first deploy.

Trigger: F-02

## Digest membership and `pending` rows

Digest membership must not rely on `seen_at`: a `pending` row resolved later (premiere, live) keeps its first `seen_at`, `title` and `published_at` (`resolvePending` in `src/core/db/items.ts`), so a boundary on `seen_at` would skip a premiere accepted after the previous digest (test plan §2 Risk #2). S-05 may need an additive migration.

Trigger: S-05

## Test plan status

Update `context/foundation/test-plan.md` §3 Phase 1 status and §6 cookbook through the owning skill; they were left untouched by this slice.

Trigger: /10x-test-plan --refresh

## YouTube terms for `yt-dlp` and page access

Research could not read YouTube's Terms of Service. Assess them for `yt-dlp` and watch-page access before any transcript work.

Trigger: S-03

## Stale handle cache

`data/channels.json` never expires (`createChannelCache` in `src/core/youtube/channel-cache.ts`). A handle moved to another channel keeps following the old one, and a removed channel fails on every run with a named reason. Deleting the file is the remedy; S-02 owns any better answer, because it reuses this cache.

Trigger: S-02
