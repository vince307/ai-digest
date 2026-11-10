---
date: 2026-11-10T21:31:01+01:00
researcher: Claude (autonomous run 2026-11-10-s03-s04, research step)
git_commit: 6fd4d33daccdb53cc92b078ad7ef47d756d47b82
branch: feat/video-transcripts
repository: ai-digest
topic: "S-03 video-transcripts: how to turn the transcript probes into a production fetcher that stores transcripts and marks videos without one"
tags: [research, transcripts, youtube-transcript, yt-dlp, sqlite, migration, cli]
status: complete
last_updated: 2026-11-10
last_updated_by: Claude (autonomous run 2026-11-10-s03-s04)
---

# Research: S-03 video-transcripts

**Date**: 2026-11-10T21:31:01+01:00
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: 6fd4d33daccdb53cc92b078ad7ef47d756d47b82
**Branch**: feat/video-transcripts
**Repository**: ai-digest

## Research Question

From `change.md` (roadmap corrections 1–7, follow-ups, handoff § 5): for a **collected** video, how should S-03
(FR-004, FR-014) fetch a transcript with a fallback, keep it, and mark a video without one? Seven unknowns:

1. Caption-language choice for real items.
2. Storage under FR-014 (`data/transcripts/<id>.txt` per plan § 2 vs SQLite).
3. Status vocabulary (final vs retryable) leaving room for S-08's attempt limit.
4. VTT de-duplication in `vttText`.
5. Reuse of `probePrimary` / `probeFallback` internals without changing probe output.
6. Command shape (new CLI command vs a step in `runFetch`).
7. YouTube ToS note for `yt-dlp` (follow-up from `2026-11-07-first-video-fetch`).

Plus the in-scope follow-ups: age gate vs bot wall (`classify` / `BLOCK_REASON`), audit P6 (`signal` in
`defaultRunYtDlp`), `cli.ts` userinfo scrub.

No `lessons.md` in `context/foundation/` (checked: absent) — nothing to apply.

## Summary

- **Language (1)**: the Data API answer the engine already requests carries the language. `lookupLengths`
  (`src/core/youtube/client.ts`) calls `videos.list` with `part=contentDetails,snippet`, but `videosSchema` reads
  only `snippet.liveBroadcastContent`. The recorded answer `src/core/youtube/recordings/videos.json` has
  `defaultAudioLanguage` and `defaultLanguage` (`"pl"`, 3 items each). **Recommend**: read
  `snippet.defaultAudioLanguage` (zero extra quota), store it on `items.audio_language` (nullable). Track
  choice at transcript time: (a) base code of `audio_language` when set; (b) else the language of the
  auto-generated (`kind: "asr"`) track seen in the player answer (ASR runs in the spoken language);
  (c) else the first track. Manual beats ASR within the same language.
- **Storage (2)**: **recommend SQLite**, a new table `transcripts` keyed by `item_id`, not files. PRD FR-014
  only says "zachować … transkrypty jako archiwum; przeszukiwanie dochodzi w fazie 2" and does not name a
  medium. Plan § 2 (`transcript.ts` row) says `data/transcripts/<videoId>.txt`. Plan § 8 wants text search
  over transcripts. One upsert of status, attempts and text keeps them atomic, and the backup (`data/` volume)
  is the same either way. This deviates from plan § 2 and the plan must record that.
- **Text format**: store timestamped lines (`[mm:ss] text`, `[h:mm:ss]` past one hour). S-04's output schema
  (plan § 4) has `highlights: { t: "mm:ss" … }` "only if transcript has timestamps", so plain text would
  remove highlights. Trap: `youtube-transcript` 1.3.1 `parseTranscriptXml` returns `offset` in **ms** for srv3
  (`<p t=…>`) but in **seconds** for the classic format (`<text start=…>`), with no flag. The production
  fetcher must detect the format itself, e.g. `format="3"` in the timedtext body seen through `observingFetch`.
- **Status (3)**: `ok | no_captions | unavailable | age_restricted | blocked | error`, plus
  `attempts INTEGER NOT NULL DEFAULT 0` and `last_attempt_at`. Final: `ok`, `unavailable`, `age_restricted`.
  Retryable: `blocked`, `error`. `no_captions` is retryable while the video is young (recommend < 48 h after
  `published_at`, because YouTube's ASR captions appear some time after upload) and final after that. S-03
  defines no limit; S-08 adds it over `attempts` (PRD Open Question 4).
- **De-dup (4)**: the fixture `ytdlp-ok-pl.vtt` shows the rolling auto-caption shape: a cue carries
  `[previous line, new line with <c> tags]`, then a 10 ms cue repeats the line. `vttText` therefore emits each
  line about 3 times, which matches § 12's `chars=322464` (yt-dlp) vs `104668` (primary). Dropping a line equal
  to the previous emitted line, and stamping it with the start of the first cue where it appeared, gives 1×.
- **Reuse (5)**: extract the shared parts (observation, classification, yt-dlp runner, VTT parsing) and add
  production functions next to the probe functions. `probePrimary` / `probeFallback` keep the `ProbeResult`
  shape and their tests stay as regression. The probe's `result=` vocabulary is parsed by
  `deploy/ops/ad-ops-root` only through the `summary mechanism=` lines, so the probe needs no new class.
- **Command (6)**: **recommend a new CLI command `transcripts`** (`pnpm run transcripts [<videoId>]`). With no
  argument it works through the pending accepted videos; with an id it handles one collected item. It is not a
  step in `runFetch`: fetch's exit code means "channels ok" and runs daily (plan § 6). S-07 composes both.
  Plan § 7 step 3 names `pnpm run transcript <videoId>`; the plural batch form covers that.
- **ToS (7)**: read on 2026-11-10 (YouTube Terms dated 2023-12-15). They forbid downloading Content "except as
  expressly authorized" (restriction 1), circumventing features that limit use (2) and access by "automated
  means" (3). Both mechanisms are automated access, so the risk is real. PRD Open Question 2 records the
  maintainer's choice to route transcript fetching through a home proxy and accepts the **blocking** risk, but
  it does not name the ToS. **Recommend**: not blocking. Record it as an accepted personal, non-commercial
  risk and keep the volume minimal (accepted videos only, one subtitle track, `--skip-download`, sequential).
  The maintainer may want an explicit PRD note.
- **Migration**: `0002_transcripts.sql` adds `ALTER TABLE items ADD COLUMN audio_language TEXT` and
  `CREATE TABLE transcripts (…)` with an FK to `items(id) ON DELETE CASCADE`. The ALTER makes a
  populated-table proof test mandatory (profile § 4). On a temporary file, inside a rolled-back transaction,
  the ALTER kept the existing row, an orphan insert failed with `FOREIGN KEY constraint failed` (better-sqlite3
  build: `foreign_keys` = 1 by default, SQLite 3.53.4), and a `CHECK ((status='ok') = (text IS NOT NULL))`
  rejected `ok` without text.

## Detailed Findings

### 1. The probes today (what can be reused)

- `src/core/transcripts/types.ts` — `ProbeClass` (5 values), `ProbeResult` (no text field), `ProbeVideo { id;
  lang: "pl" | "en" }`, and `sanitizeDetail`, which scrubs `scheme://userinfo@` and caps at 200 chars.
- `src/core/transcripts/primary.ts`:
  - `observingFetch` wraps `fetch`: a per-request `AbortSignal.timeout`, HTTP statuses, playability from
    `/youtubei/v1/player` and the inline watch page, captcha, and `trackLanguages` (languageCode only, **no
    `kind`**).
  - `classify` maps to the 5 classes. `BLOCK_REASON = /confirm you|not a bot|sign in/i`, so "Sign in to confirm
    your age" lands in `blocked` (follow-up #4, confirmed by reading the regex).
  - `probePrimary` calls `YoutubeTranscript.fetchTranscript(id, { lang, fetch })`, sums `chars` and discards the
    segments.
- `src/core/transcripts/fallback.ts`:
  - `probeFallback` runs `yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs <lang>,<lang>-orig
    --sub-format vtt … -P <tmp>`. It keeps the longest `vttText` among the `.vtt` files and discards it.
  - The stderr regexes are `BLOCKED` (`Sign in to confirm|not a bot|HTTP Error 429|HTTP Error 403`, so it has
    the same age-gate problem), `UNAVAILABLE` and `NO_SUBS`.
  - `defaultRunYtDlp` resolves `{ code, stderr, timedOut }` from `close` without the `signal` (audit P6,
    `context/audits/observability/2026-11-09_0022-probe-transcripts-ci-local-recovery.md`). An OOM kill reads
    as `exit null`.
  - `FallbackDeps` is the injectable seam that the tests use.
- `src/core/run-probe-transcripts.ts` — `proxyReportFromEnv` (warns when a proxy is set but
  `NODE_USE_ENV_PROXY` ≠ 1, without the value) and a fixed line format. The production command should reuse
  `proxyReportFromEnv`, so proxy behaviour matches the probe (change.md correction 6).
- `youtube-transcript` 1.3.1 (`node_modules/.pnpm/youtube-transcript@1.3.1/…/dist/esm/index.js`):
  - `fetchTranscriptFromTracks`: with `lang`, it requires an exact `languageCode` match or throws
    `YoutubeTranscriptNotAvailableLanguageError` with the available list. Without `lang`, it takes
    `captionTracks[0]`.
  - The returned `TranscriptResponse { text, duration, offset, lang }` exposes no track `kind`.
  - `parseTranscriptXml` uses ms units in the srv3 branch and seconds in the classic branch (see Summary).
  - The InnerTube path (`fetchViaInnerTube`) swallows every error and falls back to the watch page. That is why
    `observingFetch` exists.

### 2. Language

- `src/core/youtube/client.ts` `lookupLengths` → `videos.list` `part: "contentDetails,snippet"`. `videosSchema`
  parses `snippet.liveBroadcastContent` only. `src/core/youtube/recordings/videos.json` contains
  `"defaultAudioLanguage": "pl"` (3 occurrences) and `"defaultLanguage": "pl"` (3), so the field arrives today
  at no extra quota.
- `src/core/collect.ts` calls `lookupLengths` for fresh and pending ids, then `store.insertItem` /
  `store.resolvePending` (`src/core/db/items.ts`). Language threads through the same path: the `Length` map
  value gains a language, and `NewItem` / `resolvePending` gain `audioLanguage`.
- Existing rows (local DB only; the engine does not yet run on the server, change.md correction 6) get
  `audio_language = NULL`, and steps (b)/(c) of the picker cover them.
- `defaultAudioLanguage` is optional in the API and may carry a region (`en-US`). Match on the base code before
  `-`. Inference: an uploader-set wrong value is possible; the ASR track is the stronger signal when both exist
  and disagree. Recommend: trust `audio_language` only when a track in that language exists, else go to (b).
- Primary path: the player answer is observed before the library picks a track (`observingFetch`, path
  `/youtubei/v1/player`). Extending `Observation` to record `{ languageCode, kind }` per track lets the fetcher
  pick a `lang`. Because the library makes its own requests, a wrong first pick costs a second
  `fetchTranscript` call with the chosen `lang` (only when no `lang` could be chosen up front). Recommend:
  pass `lang` when `audio_language` is known (one call); otherwise call once without `lang`, inspect the
  observed tracks, and re-call only if the picked track is not the preferred one.
- Fallback path: `--sub-langs <lang>,<lang>-orig` is proven for `pl`/`en` (archived
  `2026-11-08-server-transcript-probe/research.md`: auto subs written as `pl` + `pl-orig`, `en` + `en-orig`).
  When the language is unknown, recommend the language already seen by primary; failing that, `--sub-langs
  ".*-orig"` (yt-dlp `--sub-langs` accepts regexes). **Unverified**: that `-orig` exists for every ASR track. It
  belongs in the plan's manual row. Never `all`: it would request every auto-translation, more requests, more
  429 risk.

### 3. Storage and the migration

- `src/core/db/migrations/0001_items.sql` — `items` has no transcript column. `src/core/db/open.ts` `migrate`
  applies `NNNN_name.sql` in one transaction each, rejects gaps, and sets `user_version`.
- Proof-test pattern: `src/core/db/db.test.ts` `describe("migrations")` and `describe("item store")` (temporary
  files). The new test: build a DB at version 1 with rows (by running `migrate` against a directory holding only
  `0001`), then migrate to 2 and assert that rows and columns survive, `audio_language IS NULL`, the CHECKs hold
  and the FK cascades.
- Proposed shape (experimented on a temp file, rolled back):

  ```sql
  ALTER TABLE items ADD COLUMN audio_language TEXT;
  CREATE TABLE transcripts (
    item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('ok','no_captions','unavailable','age_restricted','blocked','error')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    last_attempt_at TEXT NOT NULL,
    mechanism TEXT CHECK (mechanism IN ('primary','fallback')),
    language TEXT,
    track_kind TEXT CHECK (track_kind IN ('manual','asr')),
    text TEXT,
    chars INTEGER,
    detail TEXT,
    CHECK ((status = 'ok') = (text IS NOT NULL))
  );
  CREATE INDEX transcripts_status ON transcripts (status);
  ```

- Why a table and not `items.transcript_status` (plan § 2): status, attempts and text change together in one
  upsert. `items` stays the collect-owned row. S-05's "Bez transkryptu" section is a `LEFT JOIN`. The cascade
  matches `ItemStore.deletePending`, which only deletes `pending` rows; transcripts exist only for `accepted`
  rows, so it never fires in S-03.
- Size: § 12 primary `chars=104668` for one video, ~20 videos a week → a few MB a week in SQLite. Not a concern
  (inference from the observed count).
- `data/` is gitignored and mounted on the server (`deploy/README.md` § 7), so file vs DB makes no difference to
  backups.

### 4. Status vocabulary and selection

- PRD FR-013 + Socrates note: a video that never gets a transcript must not loop forever; the limit is S-08
  (roadmap `### S-08`, PRD Open Question 4, owner: author). S-03 must keep `attempts` so S-08 can apply a limit
  without a new migration.
- Selection predicate for the batch command (recommendation): `items.kind = 'video' AND filter_status =
  'accepted'` and (no `transcripts` row, OR status IN ('blocked','error'), OR (status = 'no_captions' AND
  published_at > now − 48 h)). Sequential, one video at a time (proxy, 429 risk).
- Age gate: split before `blocked` in both mechanisms. Primary: playability `reason` matching
  `/confirm your age|age-restricted|inappropriate for some users/i` → `age_restricted`. Fallback stderr
  `Sign in to confirm your age` → `age_restricted`. The exact wording needs a doc-shaped sample in
  `src/core/transcripts/doc-shaped-samples.ts` (the samples cover the bot wall; no age-gate sample exists
  today). The probe may keep reporting it as `blocked` (out of scope), or the shared classifier can map
  `age_restricted` → `blocked` for `ProbeResult`.
- The `no_captions` "suspect" note in `classify` (wrong `lang`) stops being a risk once the fetcher picks the
  language from the observed tracks. Primary `no_captions` must still try the fallback (the chain), and the
  final status is the more informative of the two (ok > age_restricted/unavailable > blocked > no_captions > error
  — recommendation).

### 5. VTT de-dup and timestamps

- `vttText` (`fallback.ts`) drops header, `-->` lines and tags, and keeps every remaining line. The
  `ytdlp-ok-pl.vtt` fixture (auto, rolling) repeats each line in 3 consecutive cue positions; `ytdlp-ok-en.vtt`
  (manual, `Kind: captions`) does not roll.
- Recommended parser: walk cues with their start time, strip tags, trim, skip empty lines, and drop a line equal
  to the last emitted line. Emit `[mm:ss] line` with the start of the cue where the line first appeared.
  Collapsing a genuinely repeated phrase in consecutive cues is an accepted loss.
- Test: the pl fixture yields each scrubbed line once (fixture text is `[scrubbed]`, so the test needs a
  doc-shaped VTT with distinct words, built like the existing `doc-shaped-samples.ts`). Live check: the chars
  ratio fallback/primary falls from ~3× to ~1× on the same video (manual row).

### 6. Command shape

- `src/core/cli.ts` `main` accepts `fetch | add-source | probe-transcripts`. The probe runs before root/.env.
  The others call `resolveRoot` and `process.loadEnvFile`. The `main().then` rejection handler prints
  `err.message` without `sanitizeDetail`'s userinfo scrub (follow-up `transcript-home-proxy` #6). The fix is a
  scrub (no 200 cap) plus a test.
- `src/core/run-fetch.ts` `runFetch` — exit 0/1/2 by channel outcome, injectable `RunFetchDeps`. Mirror this as
  `runTranscripts(deps, args)`: `deps` = root, env, fetch, now, openDatabase, fallback deps, out/err. Exit 0
  all handled videos reached a status without a run-level failure, 1 at least one `blocked`/`error`, 2 usage or
  nothing ran (recommendation; the plan fixes it).
- It needs no `YOUTUBE_API_KEY` if the language comes from the DB, so the transcript step stays secret-free.
- Single-id mode: the id must exist as an accepted video in `items` (refuse otherwise, exit 2). Print a status
  line; printing the text (plan § 7 "prints text") goes to stdout only in that mode.
- `package.json` `scripts` gains `"transcripts": "tsx src/core/cli.ts transcripts"`. `AGENTS.md` Commands needs
  the new entry (the implement step edits it).

### 7. Local verification constraints

- `yt-dlp` is not on the Mac's PATH (handoff § 3); the image has it (`Dockerfile`, `YTDLP_VERSION`,
  `docker/yt-dlp.conf` `--js-runtimes node`). The manual row: either `brew install yt-dlp` plus
  `--js-runtimes node` (the conf is image-only), or run in `ai-digest:local` with `AI_DIGEST_ROOT` pointing at a
  temporary mounted root. Never `data/` of the repo for experiments (profile § 4) — the author's own run of
  `pnpm run transcripts` is the real use.
- Tests stay offline: `FallbackDeps` fakes, a fake `fetch` serving the recordings and doc-shaped samples
  (profile § 7).

## Code References

- `src/core/transcripts/primary.ts` — `observingFetch`, `classify`, `BLOCK_REASON`, `errorDetail`, `innertubeFailure`, `probePrimary`
- `src/core/transcripts/fallback.ts` — `vttText`, `probeFallback`, `defaultRunYtDlp`, `FallbackDeps`, `BLOCKED`/`UNAVAILABLE`/`NO_SUBS`
- `src/core/transcripts/types.ts` — `ProbeClass`, `ProbeResult`, `ProbeVideo`, `sanitizeDetail`
- `src/core/transcripts/doc-shaped-samples.ts` — player/watch-page builders (no age-gate sample yet)
- `src/core/transcripts/recordings/` — `player-*.json` (tracks `pl/asr`; `en`, `de` manual), `timedtext-*.xml` (srv3 `format="3"`), `ytdlp-ok-pl.vtt` (rolling), `ytdlp-ok-en.vtt` (manual)
- `src/core/run-probe-transcripts.ts` — `proxyReportFromEnv`, `runProbeTranscripts`
- `src/core/youtube/client.ts` — `videosSchema`, `lookupLengths`
- `src/core/collect.ts` — the `lookupLengths` → `insertItem` / `resolvePending` path
- `src/core/db/items.ts` — `NewItem`, `ItemStore`, `createItemStore`
- `src/core/db/open.ts` — `migrate`, `openDatabase`; `src/core/db/migrations/0001_items.sql`
- `src/core/db/db.test.ts` — migration and store test pattern
- `src/core/cli.ts` — `main`, top-level rejection handler
- `src/core/run-fetch.ts` — `RunFetchDeps`, `runFetch` (command pattern)
- `deploy/ops/ad-ops-root` — `cmd_probe_transcripts` parses `summary mechanism=` lines only

## Architecture Insights

- Commands follow `run-<name>.ts` + `default<Name>Deps` + `cli.ts` dispatch with exit codes 0/1/2.
- Network seams are injected (`fetch`, `runYtDlp`). Fixtures are scrubbed recordings plus doc-shaped builders
  checked against them.
- Migrations are forward-only, numbered without gaps and applied on open. Phase 1 has no UI: no route, view or
  DESIGN-GAP is involved (profile § 6).

## Historical Context (from prior changes)

- `context/archive/2026-11-08-server-transcript-probe/research.md` — supported: yt-dlp works subtitle-only
  without ffmpeg, exits 0 with "no subtitles", writes `<lang>` + `<lang>-orig` for auto subs.
- `context/archive/2026-11-08-server-transcript-probe/follow-ups/review-fixes.md` #2, #4 — supported by the
  code read above (de-dup missing, age gate in `BLOCK_REASON`).
- `context/archive/2026-11-09-transcript-home-proxy/` — proxy via env only; follow-up #6 (cli scrub) is
  confirmed by `cli.ts`; #3 (engine env-file) stays S-07.
- `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "YouTube terms" — that research
  could not read the ToS; this research read them (see Summary 7).
- `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` — the pending/premiere
  attempt limit is S-08's. S-03's `attempts` column is the first per-item counter.

## Related Research

- `context/archive/2026-11-08-server-transcript-probe/research.md`
- `context/archive/2026-11-09-transcript-home-proxy/research.md`

## Proposed phase grouping (for `/10x-plan`)

No phase touches rendered UI or routes (phase 1 CLI). `Full e2e in phase gate: no` in each phase.

| # | Phase | Driver | Content |
|---|---|---|---|
| 1 | Schema + transcript store | tdd | `0002_transcripts.sql`, populated-table proof test, `TranscriptStore` (upsert with attempts++, `pendingVideos(now)` selection, `get(id)`) |
| 2 | Language capture in collect | tdd | `videosSchema` reads `defaultAudioLanguage`; `lookupLengths` → length + language; `insertItem` / `resolvePending` write `audio_language`; recorded-test update |
| 3 | Production fetchers on shared probe internals | tdd | track pick by language/kind; primary returns timestamped text (srv3 vs classic units); VTT parser with de-dup + timestamps; `age_restricted` in both classifiers; `signal` in `YtDlpOutcome` (P6); probe tests unchanged and green |
| 4 | `transcripts` command | tdd | `runTranscripts` chain primary→fallback, status merge, persistence, batch + single-id, exit codes, proxy report reuse; `cli.ts` dispatch + userinfo scrub in the rejection handler; `package.json` script |
| 5 | Live check + docs | impl | real run on 2–3 collected videos (pl + en; fallback via image or local yt-dlp); de-dup ratio; `AGENTS.md` command entry; ToS note; follow-ups file |

## Open Questions

- Exact age-gate wording in the InnerTube `reason` and yt-dlp stderr: not observed live (no age-restricted
  video in the fixtures). The plan uses a doc-shaped sample and states it as unverified.
- `.*-orig` as the yt-dlp pattern for an unknown language: unverified. Manual row.
- 48 h young-video window for `no_captions`: a recommendation, not a sourced fact; would change if the author
  wants `no_captions` final at once (then S-08 handles it).
- ToS: PRD OQ2 covers the blocking risk only; whether the author wants an explicit ToS line in the PRD is the
  author's call (`/10x-prd` owns the file).
