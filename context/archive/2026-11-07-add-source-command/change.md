---
change_id: add-source-command
title: Add source command
status: archived
created: 2026-11-07
updated: 2026-11-07
archived_at: 2026-11-07T21:46:40Z
---

## Notes

<!-- Free-form notes for this change: links, ad-hoc context, decisions that don't belong in research/frame/plan. -->

Roadmap S-02, `add-source-command`, PRD FR-002 ("Operator can dodać źródło jedną komendą, podając jego URL"; Socrates resolution: the command verifies the source and resolves the handle when adding, so an error shows at once). Checked against `main` at `8f88e7f` (branch `feat/add-source-command`).

### Roadmap claims against the repo

| Roadmap claim (`### S-02`, `## At a glance`, `## Backlog Handoff`) | Repo now | Correction |
|---|---|---|
| Outcome: add a source by giving its URL | No such command. `main` in `src/core/cli.ts` accepts only `fetch` and exits 2 on anything else; `package.json` scripts have only `fetch` (`tsx src/core/cli.ts fetch`). Plan §2 names the command `add-source <url>` | None; still to build. Invoke it as `pnpm run add-source <url>` (AGENTS.md: `pnpm fetch` collides with pnpm's own command, so scripts are always called with `run`) |
| Outcome: the command verifies the source, so an error shows at once | `createYouTubeClient(...).resolveHandle` in `src/core/youtube/client.ts` already resolves a handle through the Data API (`channels.list forHandle`) and throws `YouTubeError` with reason `handle_not_found`; `createChannelCache` in `src/core/youtube/channel-cache.ts` persists `data/channels.json`. Plan §3 still says "fetch the channel page and regex `channelId`" | **1.** Verification reuses the Data API resolver and the cache; never a youtube.com page (run-specific note in the agent contract). Plan §3's page-regex method is superseded |
| "Source" means any source (FR-002) | `sources.yaml` holds `youtube: [{handle}]` and `blogs: [{url}]`; `loadSources` in `src/core/config/sources.ts` validates blogs (`z.url()`) but nothing collects them (S-09). The YouTube entry schema is `strictObject({ handle })` with regex `^@[A-Za-z0-9._-]+$`: there is no way to store a `/channel/UC…` id | **2.** A URL can name a YouTube channel in several forms (`youtube.com/@handle`, `/channel/UC…`, `/c/…`, `/user/…`) or a blog feed. Which forms the command accepts, and whether a `/channel/UC…` URL is mapped back to a handle or the schema widens, is a research/plan question (see `## Autonomous decisions`) |
| Prerequisites: S-01 | S-01 is `done` and merged (PR #4 `e73e5a8`, review fixes PR #5 `8f88e7f`) | None |
| Backlog Handoff: plan "after S-01 merges and the key decision (row 4.10)" | Both hold: row 4.10 is `[x]` in the archived S-01 plan (key supplied 2026-11-07); `.env.example` tracks `YOUTUBE_API_KEY` | None; the gate is open |
| Parallel with F-01, F-02, S-03…S-09; Blockers: none | True: the only other folder in `context/changes/` is `bootstrap-verification`, unrelated | None |
| Unknowns: none | Three surfaced: (a) writing `sources.yaml` must keep its comments and order (the file carries comments; `yaml` 2.9 is installed and has a `Document` API); (b) duplicate check in `loadSources` compares handles case-sensitively, while YouTube handles are case-insensitive; (c) the handle cache never expires (follow-up below) | **3.** These are research questions; none blocks the start |
| Risk: a config-format change in S-01 would affect the command | The format is now fixed by `loadSources` (strict objects, `filters` required, `youtube` min 1). The command must write what the loader accepts | **4.** The command re-validates its output with `loadSources` before replacing the file, and writes atomically (mirror `createChannelCache.set`: temp file + `renameSync`) |
| Status: proposed | Being started now | `/10x-roadmap` owns the status; not edited here |

### Design binding (profile § 6)

No design-kit views, spec sections or copy keys bind this slice: profile § 6 lists none, because phase 1 has no UI. No `DESIGN-GAP` applies. The command's console output follows the engine's existing pattern (English operator messages in `cli.ts` and `run-fetch.ts`), since copy rules in `AGENTS.md` name the digest, e-mail and prompts as Polish.

### Migration (profile § 4)

**Expected: no.** Sources live in `sources.yaml` and the handle cache in `data/channels.json`; the `items` table (`0001_items.sql`) is untouched. A migration would appear only if the plan moved sources into SQLite, which plan §8.5 places in phase 2.

### Follow-ups triggered by this slice

| Follow-up (file → heading) | Trigger | Scope take |
|---|---|---|
| `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` → "Check what the first live run did not show" | first `upcoming` or `live` video in a run, **or S-02** | **Partly in.** S-02 calls `channels.list` live, so its live check should add or confirm a recording in `src/core/youtube/recordings/` for any field it newly reads, and settle the `redact` question (does `searchParams` encode the key differently from `encodeURIComponent`) with a unit test. Out: `upcoming`/`live` durations, the 50-id `videos.list` batch and `playlistSchema` tightening; those belong to the collector and keep their condition trigger |
| same file → "Stale handle cache" | **S-02** | **In, minimally.** `add-source` always resolves live and overwrites the cache entry for the handle it adds, which also refreshes a moved handle when re-added. Expiry, a `--refresh` flag, or removing a source are out unless research shows they are near-free; the remainder is re-filed as a follow-up of this slice |
| `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` → "1. Channel with no uploads answering 404" | first channel with no uploads in `sources.yaml` | **Not triggered, noted.** `add-source` is the natural place to warn about a zero-upload channel (`channels.list` `statistics.videoCount`); the plan may take it if it costs one field |

No other `Trigger:` in `context/archive/*/follow-ups/review-fixes.md` names S-02.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research add-source-command`. Rejected: `/10x-plan`, the skill default and the roadmap backlog note. Why: the step prompt fixes it, and URL forms, comment-preserving YAML writes and the blog check need evidence first. Would change the answer: nothing within this run.
- **Which sources the command adds.** Chosen: YouTube channel URLs fully (resolved and cached through the Data API), and blog feed URLs with a verification whose depth research decides (at least URL validity and duplicate check; a live feed fetch only if it needs no new dependency or one the plan justifies). Rejected: YouTube-only (FR-002 says "źródło" and `sources.yaml` already holds blogs); full feed parsing now (S-09 owns blog collection, `rss-parser` is not installed). Why: FR-002's outcome is "error shows at once" for any source the config holds. Would change the answer: research finding that a meaningful blog check needs a feed parser, in which case blogs get syntax-only validation and a follow-up to S-09.
- **`/channel/UC…` URLs.** Chosen: leave to research whether to map the id back to a handle (`channels.list id=… part=snippet` gives `customUrl`) or widen the schema. Rejected: deciding now. Why: widening the schema touches `loadSources` and `collect`, a contract S-01 fixed. Would change the answer: research showing `customUrl` is missing for some channels, which forces the schema widening.
- **Output language.** Chosen: English console messages, as `cli.ts` and `run-fetch.ts` do. Rejected: Polish. Why: `AGENTS.md` lists digest, e-mail and prompts as Polish user content; operator CLI lines are already English. Would change the answer: the maintainer classing CLI output as user-facing content.
- **Roadmap edits.** Chosen: record corrections here; `roadmap.md` unchanged. Rejected: editing it. Why: `AGENTS.md` forbids hand-writing `context/foundation/`. Would change the answer: `/10x-roadmap` being run.
- **Clipboard.** Chosen: skip the skill's `pbcopy`. Why: unattended run; it would overwrite the maintainer's clipboard. Would change the answer: an attended run.
- **Language of this file.** English, matching the archived S-01 change and the English handoff schema.
