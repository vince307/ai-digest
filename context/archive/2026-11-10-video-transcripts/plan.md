# Video transcripts (S-03) Implementation Plan

## Overview

Roadmap slice S-03 (PRD FR-004, FR-014): the author can fetch the transcript of a **collected** video, with
`yt-dlp` as the fallback when `youtube-transcript` fails; the transcript is kept in the database as an archive; a
video without a transcript carries a status that says whether a later run retries it. Built on the F-01 probe code,
proven offline in Vitest and live on the Mac against a copy of the database. S-04 (`video-verdict-summary`) reads
what this slice stores.

## Current State Analysis

- Both mechanisms exist only as probes that discard the text: `src/core/transcripts/primary.ts` `probePrimary`
  (`observingFetch`, `classify`, `BLOCK_REASON`) and `src/core/transcripts/fallback.ts` `probeFallback`
  (`vttText`, `defaultRunYtDlp`, `FallbackDeps`). Both take a fixed `ProbeVideo { id; lang: "pl" | "en" }`
  (`types.ts`). The probe is the server's health check (`deploy/README.md` § 12) and `deploy/ops/ad-ops-root`
  parses its `summary mechanism=` lines.
- `youtube-transcript` 1.3.1: with `lang` it needs an exact `languageCode` match, without it takes
  `captionTracks[0]`; the response has no track `kind`; `parseTranscriptXml` returns `offset` in **ms** for srv3
  (`<timedtext format="3">`, `<p t=…>`) and in **seconds** for the classic `<text start=…>` (research § 1).
- `vttText` keeps every line of a rolling auto-caption VTT, so each line appears ~3× (`ytdlp-ok-pl.vtt`;
  § 12 `chars=322464` yt-dlp vs `104668` primary).
- Age gate reads as `blocked` in both mechanisms (`BLOCK_REASON` matches `sign in`; fallback `BLOCKED` matches
  `Sign in to confirm`). `defaultRunYtDlp` drops the exit `signal` (audit P6).
- `src/core/youtube/client.ts` `lookupLengths` asks `videos.list` for `contentDetails,snippet`, but `videosSchema`
  reads only `snippet.liveBroadcastContent`; `recordings/videos.json` carries `defaultAudioLanguage: "pl"`.
  `src/core/collect.ts` threads lengths into `ItemStore.insertItem` / `resolvePending` (`src/core/db/items.ts`).
- `src/core/db/migrations/0001_items.sql` only; `open.ts` `migrate` applies `NNNN_name.sql` one transaction each.
  No transcript column or table.
- `src/core/cli.ts` knows `fetch | add-source | probe-transcripts`; its rejection handler prints `err.message`
  without the userinfo scrub of `sanitizeDetail` (follow-up `transcript-home-proxy` #6).
- Command pattern: `run-<name>.ts` + `default<Name>Deps` + exit 0/1/2 (`run-fetch.ts`, `run-probe-transcripts.ts`
  with `proxyReportFromEnv` and an injectable `sleep`).
- No `context/foundation/lessons.md` (checked: absent, nothing to apply). E2E off (contract). No UI.

## Desired End State

- `pnpm run transcripts` works through every accepted video that is waiting (no row, `blocked`, `error`, or
  `no_captions` younger than 48 h), one at a time: primary, then the fallback when primary is not `ok`; one row per
  video in table `transcripts` with status, attempts, mechanism, language, timestamped text. Exit 0 / 1 / 2.
- `pnpm run transcripts <videoId>` handles one accepted video and prints its text to stdout (status lines on
  stderr); a video already `ok` prints the stored text without network.
- New collected items keep `items.audio_language` from the Data API at no extra quota.
- The probe's output and tests are unchanged.
- Verify: `node_modules/.bin/vitest run` green (baseline + 4 files); a live run on a temporary root shows `ok` rows
  with `[mm:ss]` lines and a fallback text no longer ~3× the primary.

### Key Discoveries:

- Language arrives already in the `videos.list` answer (`snippet.defaultAudioLanguage`), research § 2.
- The library's own requests pass through `observingFetch`, so tracks (`languageCode`, `kind`) and the timedtext
  format can be observed without forking the library (research § 1, § 2).
- better-sqlite3 here has `foreign_keys` = 1 by default (research experiment, SQLite 3.53.4); this plan sets it
  explicitly anyway.

## What We're NOT Doing

- No server run, no `ad-ops` command, no engine env-file (S-07, follow-up `transcript-home-proxy` #3); P5, P7, P9.
- No attempt limit (S-08, PRD Open Question 4); only the `attempts` counter it needs.
- No `transcripts` step inside `runFetch`; no backfill of `audio_language` for rows collected before this slice.
- No change to the probe's output, `ProbeClass`, `vttText` or `ad-ops-root` parsing.
- No `youtube-transcript-plus` (only if 1.3.1 breaks), no files under `data/transcripts/`.
- No summary, digest section or e-mail (S-04, S-05). No PRD edit (`/10x-prd` owns it; `[human]` row).

## Implementation Approach

Schema and store first (with the populated-table proof), then the language column's writer, then the two
production mechanisms on the probe internals (pure logic, recorded fixtures), then the command that chains and
persists them, then docs, follow-ups, live check and seam sweep. Phases 1–4 are test-first; Phase 5 is glue.

## Critical Implementation Details

- **Statuses.** `ok | no_captions | unavailable | age_restricted | blocked | error`. Final: `ok`, `unavailable`,
  `age_restricted`, and `no_captions` once the video is 48 h old. Retryable: `blocked`, `error`, young
  `no_captions`. Young = `julianday(published_at) > julianday(<now − 48 h ISO>)`; exactly 48 h is final.
- **Chain merge.** Fallback runs whenever primary is not `ok`. Stored status = the higher of the two in
  `ok > unavailable = age_restricted > blocked > no_captions > error` (tie: primary's). `detail` =
  `primary: <status>[ <detail>]; fallback: <status>[ <detail>]`, through `sanitizeDetail`. `mechanism` = the one
  that gave `ok`, else NULL.
- **`ok` is never overwritten** by the store (upsert guarded by `transcripts.status <> 'ok'`).
- **Track choice (primary).** Preferred language = base of `items.audio_language` (`en-US` → `en`) if a track with
  that base exists, else the language of the `kind: "asr"` track, else the first track. The exact track codes are
  unknown before the first request (`en-US` vs a track `en`; a `lang` miss makes 1.3.1 swallow the InnerTube
  answer and refetch the watch page), so **every** video: first call without `lang` (the library takes
  `captionTracks[0]`), observe the tracks, `pickTrack`, and a second call with the picked track's exact code only
  if it differs from `captionTracks[0].languageCode` (plan review F1). Manual vs ASR within one language is the
  library's pick (first match); the stored `track_kind` is the kind of the observed track with that exact code.
- **Tracks on both library paths.** 1.3.1 falls back from InnerTube to the watch page (`innertubeFailure`,
  `path=watch`); `observingFetch` reads `{ languageCode, kind }` from the player answer **and** from the
  `captionTracks` of the inline `ytInitialPlayerResponse` in the watch body. Tracks still unobserved → no second
  call, `language` = the segments' `lang`, `track_kind` NULL (plan review F2).
- **Fallback language.** `<lang>,<lang>-orig` with the base of `audio_language`, else the language primary
  picked, else `.*-orig` (regex; unverified live — `[reviewer]` row). Never `all`.
- **Text.** One line per caption: `[mm:ss] text`, `[h:mm:ss] text` from one hour. Primary: srv3 offsets are ms,
  classic offsets are seconds — decided by the **last** timedtext body `observingFetch` saw, with the library's own
  branch test (srv3 iff the body matches `/<p\s+t="\d+"\s+d="\d+"/`, the regex `parseTranscriptXml` tries first),
  never guessed from magnitudes and not from the `format="3"` header alone (plan review F3). `chars` = length of
  the stored `text` (timestamps included). Fallback: cues walked with their start time, tags stripped, a line equal to the previous
  emitted line dropped, stamped with the first cue where it appeared.
- **Age gate before the bot wall** in both mechanisms: primary playability reason
  `/confirm your age|age-restricted|inappropriate for some users/i`; fallback stderr
  `/Sign in to confirm your age|age-restricted|inappropriate for some users/i`. The probe maps
  `age_restricted` → `blocked`, so its output is unchanged.
- **Batch politeness.** Sequential, `sleep(2000)` between videos (as the probe's `PAUSE_MS`), and the batch stops
  after 3 consecutive videos ending `blocked` (line `stopped: 3 videos blocked in a row`, exit 1) — test-plan
  risk #4 (a mass failure gives a clear signal, not a quiet run).
- **Proxy** only from the real process environment, exactly as the probe (`proxyReportFromEnv`, yt-dlp inherits
  the env). `.env` loading (as `fetch`) cannot enable `NODE_USE_ENV_PROXY`.
- **Live checks never write `data/ai-digest.db`**: they copy it read-only into a temporary `AI_DIGEST_ROOT`.

## Phase 1: Transcript schema and store, test-first

Driver: tdd
Driver why: no `transcripts` table or store exists, and migration, constraint and selection tests can fail first.
Full e2e in phase gate: no

### Overview

Migration `0002`, the populated-table proof (profile § 4), and the store the command will use. Test-plan risk #3
(an item without a transcript must not loop forever: `attempts` is the counter S-08 limits).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/db.test.ts` (`describe("migrations")`), `src/core/db/transcripts.test.ts` (new)

**Intent**: Pin the schema on a populated database and every store rule before writing them.

**Contract**: cases —
- populated-table proof: a temporary DB migrated with a directory holding only a copy of `0001_items.sql`, rows
  inserted (one `accepted` video, one `pending`, one `post`), then `migrate` with the real directory → applies 1,
  `user_version` 2, all rows and values intact, `audio_language` NULL on each, `foreign_keys` = 1;
- fresh open reaches `user_version` 2 (replaces the "reaches 1" case);
- `transcripts` CHECKs: bad status rejected; `ok` without text rejected; text with a non-`ok` status rejected;
  negative attempts rejected; orphan `item_id` → `FOREIGN KEY constraint failed`; deleting the item cascades;
- store: `recordAttempt` inserts with `attempts` 1, a second attempt makes 2 and replaces status/detail/text;
  `recordAttempt` on an `ok` row returns false and changes nothing; `get` returns the row or undefined;
- `waitingVideos(now)`: returns accepted videos with no row, `blocked`, `error`, and `no_captions` with
  `published_at` 47 h before `now`; excludes `no_captions` at exactly 48 h and older, `ok`, `unavailable`,
  `age_restricted`, `pending`/`too_short`/`too_old` items and posts; ordered by `published_at`, then `id`;
  carries `audioLanguage`;
- `findVideo(id)`: the item when it is an accepted video, else undefined.

#### 2. Migration and store

**Files**: `src/core/db/migrations/0002_transcripts.sql` (new), `src/core/db/open.ts`,
`src/core/db/transcripts.ts` (new)

**Intent**: `ALTER TABLE items ADD COLUMN audio_language TEXT` and `CREATE TABLE transcripts` as in research § 3
(PK/FK `item_id` → `items(id) ON DELETE CASCADE`, status CHECK with six values, `attempts INTEGER NOT NULL DEFAULT 0
CHECK (attempts >= 0)`, `last_attempt_at TEXT NOT NULL`, `mechanism` CHECK `primary|fallback`, `language`,
`track_kind` CHECK `manual|asr`, `text`, `chars`, `detail`, `CHECK ((status = 'ok') = (text IS NOT NULL))`, index on
status). `openDatabase` sets `foreign_keys = ON` explicitly. The store mirrors `createItemStore` (prepared
statements, plain objects).

**Contract**: `TranscriptStatus` (six values) and `TranscriptAttempt { status; mechanism?; language?; trackKind?;
text?; chars?; detail? }` exported from `src/core/transcripts/types.ts`;
`createTranscriptStore(db): TranscriptStore` with `recordAttempt(itemId, attempt, at: string): boolean`,
`get(itemId): TranscriptRow | undefined`, `waitingVideos(now: Date): WaitingVideo[]` (`{ id, title, publishedAt,
audioLanguage: string | null }`), `findVideo(id): WaitingVideo | undefined`. File forward-only, no explicit
`BEGIN` (migrate wraps it).

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db` fails on the new cases; every other test file passes
- Green: `node_modules/.bin/vitest run src/core/db` passes
- Deliberate break + meta-check: (a) append `INSERT INTO transcripts (item_id, status, last_attempt_at) SELECT id, 'ok', seen_at FROM items;` to `0002` → the populated-table proof goes red while the fresh-open case stays green (meta-check: the proof sees a statement that fails only on data); (b) drop `ON DELETE CASCADE` → the cascade case red; (c) drop the `status <> 'ok'` guard → the ok-protection case red; (d) `>` → `>=` in the young window → the 48 h boundary case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 24 files / 461 tests + delta: +1 file, the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read `0002_transcripts.sql`: forward-only, no `BEGIN`/`COMMIT`, numbered without a gap, every CHECK matches `TranscriptStatus`; no test opens `data/ai-digest.db`

---

## Phase 2: Audio language captured at collect, test-first

Driver: tdd
Driver why: nothing reads `defaultAudioLanguage` or writes `audio_language`; client, collect and recorded tests fail first.
Full e2e in phase gate: no

### Overview

The writer of `items.audio_language`, from the answer the engine already requests.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/youtube/client.test.ts`, `src/core/youtube/client.recorded.test.ts`, `src/core/collect.test.ts`,
`src/core/db/db.test.ts` (`describe("item store")`)

**Intent**: Pin the language path end to end.

**Contract**: cases — `lookupVideos` maps `snippet.defaultAudioLanguage` (present → the string, absent or blank →
null) next to the length; recorded: the three `videos.json` items give `pl`; collect stores `audio_language` for a
fresh accepted item and for a pending item resolved later; `insertItem` / `resolvePending` write it; a
`too_short` item stores it too (harmless, keeps one path).

#### 2. Client, collect, store

**Files**: `src/core/youtube/client.ts`, `src/core/youtube/doc-shaped-samples.ts` (if a builder needs the field),
`src/core/collect.ts`, `src/core/db/items.ts`

**Intent**: `videosSchema` reads `defaultAudioLanguage` (optional). `lookupLengths` becomes `lookupVideos`, its map
value `{ length: Length; audioLanguage: string | null }`. `NewItem` gains `audioLanguage`; `resolvePending` gains
it. No extra request, no new quota.

**Contract**: `YouTubeClient.lookupVideos(ids): Promise<Map<string, VideoFacts>>`; `NewItem.audioLanguage: string |
null`; `ItemStore.resolvePending(id, durationSec, audioLanguage, status)`. Value stored as returned (no
normalisation; base code is taken at pick time).

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/youtube src/core/collect.test.ts src/core/db` fails on the new cases
- Green: the same command passes; `rg -n "lookupLengths" src` prints nothing
- Deliberate break + meta-check: (a) pass `null` instead of the language in `resolvePending`'s caller → the pending-resolved case red while the fresh-item case stays green (meta-check: both write paths are proven separately); (b) read `defaultLanguage` instead of `defaultAudioLanguage` → the doc-shaped case with differing values goes red (the recording has both `pl`, so it alone cannot tell them apart). Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta, no new file)

#### Manual Verification:

- [reviewer] `client.recorded.test.ts` still reads the scrubbed recording, not a hand-written answer (test-plan risk #4: recorded samples, not invented ones)

---

## Phase 3: Production fetchers on the probe internals, test-first

Driver: tdd
Driver why: no function returns transcript text, picks a track, de-duplicates VTT or knows `age_restricted`; fixture-driven cases fail first.
Full e2e in phase gate: no

### Overview

`fetchPrimary` and `fetchFallback` return text, language and a six-value status, sharing observation,
classification and the yt-dlp runner with the probe. The probe stays byte-for-byte in behaviour.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/transcripts/text.test.ts` (new), `src/core/transcripts/primary.test.ts`,
`src/core/transcripts/fallback.test.ts`, `src/core/transcripts/doc-shaped-samples.ts`

**Intent**: Pin every rule in Critical Implementation Details on recordings and doc-shaped samples.

**Contract**: cases —
- `text.test.ts`: `formatTimestamp` (0 → `00:00`, 59.9 s → `00:59`, 3600 s → `1:00:00`); `pickTrack` (known
  `en-US` with tracks `en` manual + `en` asr → `en`; known `pl` absent, asr `de` → `de`; no audio language, asr `pl`
  first-listed `en` → `pl`; no tracks → undefined); `parseVtt` on a doc-shaped rolling VTT with distinct words →
  each line once, stamped with its first cue; on `ytdlp-ok-en.vtt` (manual) → same line count as cues with text;
- `primary.test.ts` (new `describe("fetchPrimary")`): recorded `pl` asr → `ok`, lines start `[00:28]` (srv3 `t=28519`
  ms), `language` `pl`, `trackKind` `asr`; a doc-shaped classic `<text start="28.5">` body → `[00:28]` (seconds);
  unknown audio language with `en` first and asr `pl` → two library calls, `pl` text; known `en-US` with `pl`
  first and `en` second → two calls, the second with `lang: "en"`; preferred track listed first → one call, no
  `lang`; InnerTube failing and the watch page carrying the tracks → tracks and `trackKind` read from the inline
  player response; age-gate playability (`LOGIN_REQUIRED`, "Sign in to confirm your age") → `age_restricted`, not `blocked`;
  bot wall → `blocked`; the existing classification cases mapped to the six-value status;
- `fallback.test.ts` (new `describe("fetchFallback")`): argv `--sub-langs pl,pl-orig` for `pl`, `.*-orig` with no
  language; `ytdlp-ok-pl.vtt` → `ok`, de-duplicated timestamped text, language from the file name without
  `-orig`; stderr "Sign in to confirm your age" → `age_restricted`; "not a bot" → `blocked`; a run ended by a
  signal → detail names it (`signal SIGKILL`, P6);
- `doc-shaped-samples.ts`: an age-gate player answer and stderr line, marked as doc-shaped (wording not observed
  live), a rolling VTT with distinct words, a classic timedtext body;
- every existing `probePrimary` / `probeFallback` / `proxy.test.ts` / `run-probe-transcripts.test.ts` case
  untouched and green.

#### 2. Fetchers

**Files**: `src/core/transcripts/text.ts` (new), `src/core/transcripts/primary.ts`, `src/core/transcripts/fallback.ts`,
`src/core/transcripts/types.ts`

**Intent**: `Observation` records tracks as `{ languageCode, kind }` (player answer and inline watch-page player
response) and the last timedtext body's format; the classifier
returns `TranscriptStatus` with the age gate first; `probePrimary` / `probeFallback` map `age_restricted` →
`blocked` and keep `vttText` and their output. `YtDlpOutcome` gains `signal`. `sanitizeDetail` keeps its cap; a new
`scrubUserinfo` (no cap) is what it calls first (Phase 4 reuses it).

**Contract**: `fetchPrimary(req: { id: string; audioLanguage: string | null }, deps: PrimaryDeps):
Promise<MechanismResult>`; `fetchFallback(req: { id: string; lang: string | null }, deps: FallbackDeps):
Promise<MechanismResult>`; `MechanismResult = TranscriptAttempt & { ms: number }` with `language` set whenever a
track was picked, also on failure; `text.ts` exports `formatTimestamp`, `pickTrack`, `parseVtt`;
`scrubUserinfo(text: string): string` in `types.ts`. Probe exports and `ProbeResult` unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests and samples changed, `node_modules/.bin/vitest run src/core/transcripts src/core/run-probe-transcripts.test.ts` (sandbox disabled: `proxy.test.ts` spawns `tsx`) fails on the new cases (a file importing a missing export fails as a whole); `proxy.test.ts` and `run-probe-transcripts.test.ts` pass
- Green: the same command passes, pre-existing probe cases unedited (`git diff main -- src/core/transcripts/primary.test.ts src/core/transcripts/fallback.test.ts` shows only added lines)
- Deliberate break + meta-check: (a) treat every offset as ms → the classic-body case red while the srv3 case stays green (meta-check: the format, not the magnitude, decides); (b) remove the equal-to-previous check in `parseVtt` → the rolling case red; (c) test `BLOCK_REASON` before the age regex → both `age_restricted` cases red and the probe cases still green (meta-check: the probe mapping hides the new class from probe output); (d) drop `signal` → the P6 case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–2 delta + 1 file)

#### Manual Verification:

- [reviewer] The age-gate sample is labelled doc-shaped and unobserved; no recording was edited; the probe's `summary mechanism=` line format is untouched

---

## Phase 4: `transcripts` command, test-first

Driver: tdd
Driver why: no command, chain, merge, exit codes or top-level scrub exist; `run-transcripts.test.ts` with fakes fails first.
Full e2e in phase gate: no

### Overview

The chain primary → fallback, the merge, persistence, batch and single-id modes, exit codes, the CLI entry and the
userinfo scrub in the top-level handler (test-plan risks #3, #4, #7).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/run-transcripts.test.ts` (new), `src/core/fatal.test.ts` (new)

**Intent**: Prove the command on a temporary database with fake mechanisms, plus one real entry-point child.

**Contract**: cases —
- chain: primary `ok` → fallback not called, `mechanism` primary; primary `no_captions` + fallback `ok` → `ok`,
  `mechanism` fallback, fallback got primary's language; merge table (`blocked` + `no_captions` → `blocked`;
  `error` + `no_captions` → `no_captions`; `unavailable` + `blocked` → `unavailable`); detail carries both
  mechanisms;
- batch: only `waitingVideos` are handled, in order, `sleep(2000)` between videos (not before the first);
  `attempts` grows on a retried `blocked`; 3 consecutive `blocked` stop the batch with the `stopped:` line and exit
  1, a 4th waiting video untouched; zero waiting → `No videos waiting for a transcript`, exit 0; all handled
  without `blocked`/`error` → exit 0; any `blocked`/`error` → exit 1; header
  `transcripts: <n> videos waiting proxy=<none|set>`; one line per video
  `video=<id> status=<s> mechanism=<primary|fallback|none> lang=<code|-> chars=<n> attempts=<n>[ detail="…"]`;
  summary `transcripts: ok=<a> no_captions=<b> unavailable=<c> age_restricted=<d> blocked=<e> error=<f>`;
- single id: an accepted video → text to `out`, status line to `err`, exit by the same rule; an `ok` row → stored
  text, no mechanism called; unknown id, a `pending`/`too_short` item or a post → message, exit 2; two arguments or
  a malformed id (not 11 chars of `[A-Za-z0-9_-]`) → usage, exit 2; the database cannot open → exit 2 with a
  scrubbed message;
- `fatal.test.ts`: `fatalLine(new Error("connect http://u:s3cret@100.64.1.2:8888 failed"))` contains
  `http://***@100.64.1.2:8888`, not `s3cret`, and is not cut at 200 chars; a non-Error is stringified;
- entry point under `tsx` (pattern `run-fetch.test.ts` `real entry point under tsx`, temporary `AI_DIGEST_ROOT`,
  no proxy env): `transcripts a b` → exit 2 with the usage line, no database created.

#### 2. Command

**Files**: `src/core/transcripts/chain.ts` (new), `src/core/run-transcripts.ts` (new), `src/core/fatal.ts` (new),
`src/core/cli.ts`, `package.json`

**Intent**: `chain.ts` runs the two mechanisms and merges (Critical Implementation Details). `run-transcripts.ts`
mirrors `run-fetch.ts`: injectable deps, opens `<root>/data/ai-digest.db` through `deps.openDatabase`, closes it in
`finally`, prints through `out`/`err`. `cli.ts` dispatches `transcripts` after root and `.env` like `fetch`, usage
line names it, rejection handler prints `fatalLine(err)`. `package.json` gains
`"transcripts": "tsx src/core/cli.ts transcripts"`.

**Contract**: `runTranscripts(deps: RunTranscriptsDeps, args: string[]): Promise<number>`;
`RunTranscriptsDeps { root; proxy: ProxyReport; openDatabase; now: () => Date; sleep; primary: (req) =>
Promise<MechanismResult>; fallback: (req) => Promise<MechanismResult>; out; err }`; `defaultRunTranscriptsDeps(root)`
wires `fetchPrimary` (global `fetch`) and `fetchFallback` (`defaultFallbackDeps`). Exit 0 / 1 / 2 as above.
`fatalLine(err: unknown): string` = `scrubUserinfo` of the message.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/run-transcripts.test.ts src/core/fatal.test.ts` fails
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`)
- Deliberate break + meta-check: (a) rank `error` above `no_captions` → the merge case red; (b) remove the consecutive-blocked stop → the stop case red; (c) let single-id refetch an `ok` row → the stored-text case red (meta-check: the store guard alone would keep the row, the test proves no network call); (d) print `err.message` in `cli.ts` instead of `fatalLine` → `rg -n "fatalLine" src/core/cli.ts` empty and the `fatal.test.ts` case still green (meta-check: the unit test proves the helper, the grep proves the wiring). Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–3 delta + 2 files); `pnpm build`

#### Manual Verification:

- [reviewer] `runTranscripts` never opens a path other than `<root>/data/ai-digest.db`, never logs text in batch mode, never sets proxy variables

---

## Phase 5: Docs, follow-ups, live check and seam sweep

Driver: impl
Driver why: documentation, follow-up records and a live run against a copied database, with no logic a failing test could lead.
Full e2e in phase gate: no

### Overview

What agents read, what is carried, the live proof on the Mac, and the cleanup of seams left by Phases 1–4.

### Changes Required:

#### 1. Agent docs

**File**: `AGENTS.md`

**Intent**: Commands: `pnpm run transcripts [<videoId>]` (what it selects, the 48 h rule, primary then
`yt-dlp`, text to stdout only with an id, exit 0/1/2, proxy from the process environment only, needs no secret,
`yt-dlp` on PATH for the fallback). Project Structure: `run-transcripts.ts`, `fatal.ts`, `transcripts/` now also
fetches, `db/` holds `transcripts`.

#### 2. Follow-ups

**File**: `context/changes/video-transcripts/follow-ups/review-fixes.md` (new)

**Intent**: Each with `Trigger:` — attempt limit over `transcripts.attempts` (S-08); engine container env-file and a
server transcript run (S-07); audit P5, P7, P9 (S-07); age-gate wording unobserved (first live `age_restricted`
row or an age-gated video in `sources.yaml`); `.*-orig` for an unknown language (first `no_captions` from fallback
with `lang=-`); `audio_language` NULL for items collected before S-03 (S-05, if the digest needs it);
`youtube-transcript-plus` (1.3.1 breaks); probe `vttText` still not de-duplicated by design (a change of the § 12
`chars` comparison).

#### 3. Live check (temporary root)

**Intent**: Copy the database read-only (`node -e` with `new Database("data/ai-digest.db", { readonly: true })
.backup(<tmp>/data/ai-digest.db)`), never write `data/`. `AI_DIGEST_ROOT=<tmp> pnpm run transcripts` (sandbox
disabled, network) on the Mac; fallback via the image when `yt-dlp` is not on PATH: `docker build --platform
linux/amd64 -t ai-digest:local .` then `docker run --rm -v <tmp>:/srv/ai-digest ai-digest:local transcripts
<videoId>`. Results go to the handoff; the temp root is removed.

#### 4. Seam sweep

**Intent**: One name per concept (`TranscriptStatus`, `transcripts`, `audio_language`, `lookupVideos`); no stale
`lookupLengths`, no comment calling the transcripts probe-only, no duplicated sanitizer or yt-dlp runner, `classify`
"suspect" notes still true for the probe only; `ProbeClass` and `TranscriptStatus` not redefined twice.

### Success Criteria:

#### Automated Verification:

- Seam sweep: `rg -n "lookupLengths" src AGENTS.md` prints nothing; `rg -c "pnpm run transcripts" AGENTS.md` ≥ 1; `rg -n "function sanitizeDetail|function scrubUserinfo|function defaultRunYtDlp" src` shows one definition each; `rg -n "spawn\\(\"yt-dlp\"" src` shows one call; `follow-ups/review-fixes.md` has 8 `Trigger:` lines
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `package.json`, `AGENTS.md`, `context/foundation/roadmap.md` and the change dir
- Deliberate break + meta-check: rename the command to `pnpm run transcript` in `AGENTS.md` → the `rg -c` check prints 0; restore (meta-check: the check reads the command, not just the file)
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: 28 files, + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Live check on a temporary root (never `data/`): primary gives `ok` for at least one `pl` and one `en` accepted video, text lines start `[mm:ss]`, `language` matches the channel; status lines and `attempts` as specified; `data/ai-digest.db` mtime unchanged
- [reviewer] Fallback live via `ai-digest:local` on one video: `mechanism=fallback` reachable (or fallback-only run), de-duplicated chars within ~1.5× of primary's on the same video (was ~3×); one run with an unknown language shows whether `.*-orig` found a track (result recorded in the follow-up)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — the line kind seen as `Test Files 24 passed (24)` in `scripts/ci-local.sh --log f7d0d4753d79bf33daaf26a84e841912da4dc695 gate`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has `PASS: probe-transcripts offline: 8 error rows, exit 1` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log f7d0d4753d79bf33daaf26a84e841912da4dc695 image` (the probe still behaves as before in the image)
- [human] Confirm or reverse: the YouTube Terms (restrictions 1–3: no download, no circumvention, no automated access) conflict is accepted as a personal, non-commercial risk with minimal volume; if confirmed, record it in the PRD (`/10x-prd`, Open Question 2 or Guardrails)
- [human] Confirm or reverse: transcripts live in SQLite table `transcripts`, not `data/transcripts/<id>.txt` (plan § 2), and `no_captions` is retried for 48 h after publication
- [human] First real `pnpm run transcripts` on `data/` (the author's own run): rows look right; `yt-dlp` installed locally or the run done in the image

**Implementation Note**: The live rows need the network and the Docker socket (sandbox disabled). Never `--platform`
on a pull or run of a shared base image (profile § 8); the build of `ai-digest:local` is the command in `AGENTS.md`.

---

## Testing Strategy

### Unit Tests:

- `text.test.ts`: timestamps, track choice, VTT de-dup.
- `primary.test.ts`, `fallback.test.ts`: production fetchers on recordings and doc-shaped samples; probe cases as
  regression.
- `fatal.test.ts`: userinfo scrub without a cap (test-plan risk #7).

### Integration Tests:

- `db.test.ts`: migration on a populated v1 database; `transcripts.test.ts`: constraints, cascade, guard, selection
  on temporary files.
- `run-transcripts.test.ts`: the command on a temporary database with fake mechanisms (risks #3, #4) and the real
  entry point under `tsx`.

### Manual Testing Steps:

1. Reviewer: the live rows of Phase 5 on a temporary root, then the CI rows at ship.
2. Maintainer: the three `[human]` rows.

## Performance Considerations

Sequential with a 2 s pause; a video costs ~1–3 s primary, up to 90 s fallback (kill timer). A first run over the
backlog of accepted videos may take minutes; the 3-blocked stop bounds a blocked run. Text ~100k chars a video,
~20 videos a week: a few MB a week in SQLite.

## Migration Notes

`0002_transcripts.sql` applies when any command opens the database (local `data/` at the author's next command; on
the server with the first engine run, S-07). Forward-only; rollback = restore the database file from before the
upgrade (the code refuses a database newer than itself). The ALTER leaves existing rows with `audio_language` NULL.

## References

- Change: `context/changes/video-transcripts/change.md`; research: `context/changes/video-transcripts/research.md`
- Contract: `context/runs/2026-11-10-s03-s04/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 7
- Format example: `context/archive/2026-11-09-transcript-home-proxy/plan.md`
- Code: `src/core/transcripts/primary.ts` `observingFetch`, `classify`, `BLOCK_REASON`, `probePrimary`;
  `fallback.ts` `vttText`, `probeFallback`, `defaultRunYtDlp`, `FallbackDeps`; `types.ts` `sanitizeDetail`;
  `src/core/run-probe-transcripts.ts` `proxyReportFromEnv`; `src/core/youtube/client.ts` `videosSchema`,
  `lookupLengths`; `src/core/collect.ts`; `src/core/db/items.ts` `createItemStore`; `src/core/db/open.ts` `migrate`;
  `src/core/run-fetch.ts`; `src/core/cli.ts` `main`
- Test plan: `context/foundation/test-plan.md` risks #3, #4, #7
- Follow-ups closed by this slice (at archive): `2026-11-08-server-transcript-probe` #2 (de-dup, storage), #4 (age
  gate); `2026-11-09-transcript-home-proxy` #1 (P6 only), #6 (cli scrub); `2026-11-07-first-video-fetch` "YouTube
  terms" (recorded, `[human]` row)

## Known risks

- **Age-gate wording is unobserved**: doc-shaped sample only; a different phrase reads as `blocked` (retried, not
  lost) — follow-up.
- **`.*-orig` unverified** for an unknown language; worst case `no_captions` after 48 h for a video primary also
  missed — follow-up and live row.
- **The library picks manual vs ASR within one language** (first match); the stored `track_kind` says which.
- **YouTube Terms** forbid automated access; accepted as personal risk pending the `[human]` row.
- **Phase 3 is the largest phase** (text helpers, both fetchers, track observation on two paths, age gate, P6).
  Plan review judged it finishable by one agent (pure logic on fixtures, one module family). If its agent nears
  the context limit, the clean cut is `text.ts` + `fetchFallback` first, `fetchPrimary` second, each committed
  green.
- **Library format branch**: if 1.3.1 changes units in a patch release, the classic/srv3 cases catch it (pinned
  version).

## Autonomous decisions

- **Storage = SQLite table `transcripts`**, not `data/transcripts/<id>.txt` (plan § 2). Why: one atomic upsert of
  status, attempts and text; phase-2 search (plan § 8); the S-05 "Bez transkryptu" query is a join. Not against the
  PRD (FR-014 names no medium); against the working plan → `[human]` confirm row. Would change it: the author
  wanting raw files for external tools.
- **Statuses and the 48 h `no_captions` window** (research recommendation). Rejected: `no_captions` final at once
  (ASR captions appear after upload, and the daily fetch catches fresh videos). Would change it: S-08's limit
  covering it, or live data showing captions never arrive late.
- **Fallback runs on every non-`ok` primary** (FR-004 "gdy podstawowy zawiedzie"), including `unavailable`.
  Rejected: skipping it for final primary statuses (saves one yt-dlp call, risks a wrong final status). Would change
  it: fallback cost or 429s observed on the server.
- **Merge order** `ok > unavailable = age_restricted > blocked > no_captions > error`. Why: final, informative
  statuses win; `blocked` beats `no_captions` so a blocked fallback is retried rather than frozen. Would change it:
  live rows showing a mechanism's final status is unreliable.
- **`ok` never overwritten; single-id on an `ok` row prints the stored text.** Rejected: a forced refetch flag
  (nothing needs it yet). Would change it: S-04 prompt tuning wanting fresher text.
- **3 consecutive `blocked` stop the batch.** Not in research; added for test-plan risk #4 and to avoid hammering
  a blocked IP. Would change it: S-07/S-08 owning run-level circuit breaking.
- **Language from `defaultAudioLanguage`** stored at collect; no backfill for older rows (the track rule covers
  them). Would change it: live data showing the field mostly absent or wrong.
- **Probe unchanged**: `vttText` stays un-deduplicated, `age_restricted` maps to `blocked` in probe output. Why:
  § 12 rows stay comparable and `ad-ops-root` parsing needs no change. Would change it: the maintainer wanting
  probe `chars` comparable to production text.
- **Command `transcripts [<videoId>]`**, not a `runFetch` step and not plan § 7's singular `transcript`. Would
  change it: S-07 wanting one entry point (it composes both).
- **Exit codes** 0 / 1 (any `blocked`/`error`, or the stop) / 2 (usage, unknown or non-accepted id, database
  failure). `no_captions`/`unavailable`/`age_restricted` are outcomes, not failures (exit 0).
- **Five phases as research proposed** (tdd ×4, impl ×1); Phase 3 kept whole (pure logic on fixtures, one module
  family). Migration with its own store only (Phase 1); its other reader/writer (collect) is Phase 2. Seam sweep
  in Phase 5 (last impl phase). No `e2e` phase (E2E off, no UI).
- **ToS: non-blocking**, recorded as a `[human]` row (product decision for the owner; research recommendation).
  No PRD edit by the run.
- **No decision against the PRD's literal text.** The deviations are from the working plan (§ 2 storage, § 7
  command name) and are recorded above; storage has a `[human]` row.
- **Roadmap S-03 → `planning` committed with this plan** (contract overrides the skill's "leave it uncommitted").
- **No interview, no subagents**: research answered every codebase question; the skill's questions are replaced by
  the decisions above (unattended run). Would change it: an interactive session.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Transcript schema and store, test-first

#### Automated

- [x] 1.1 Red first: the new db cases fail, other files pass — 1c1be31
- [x] 1.2 Green: src/core/db passes — 1c1be31
- [x] 1.3 Deliberate breaks (data-only statement in 0002, cascade, ok guard, 48 h boundary) go red and are restored — 1c1be31
- [x] 1.4 Local gate green (baseline + delta) — 1c1be31

#### Manual

- [x] 1.5 [reviewer] 0002 forward-only, no BEGIN/COMMIT, CHECKs match TranscriptStatus; no test opens data/ — impl-review

### Phase 2: Audio language captured at collect, test-first

#### Automated

- [x] 2.1 Red first: the new client, collect and store cases fail — eaa201c
- [x] 2.2 Green: those tests pass; no lookupLengths left in src — eaa201c
- [x] 2.3 Deliberate breaks (resolvePending without language, defaultLanguage read) go red and are restored — eaa201c
- [x] 2.4 Local gate green (baseline + delta) — eaa201c

#### Manual

- [x] 2.5 [reviewer] client.recorded.test.ts reads the scrubbed recording — impl-review

### Phase 3: Production fetchers on the probe internals, test-first

#### Automated

- [x] 3.1 Red first: the new fetcher cases fail, proxy and probe-runner tests pass — 9515408
- [x] 3.2 Green: transcripts tests pass with the probe cases unedited — 9515408
- [x] 3.3 Deliberate breaks (offset units, VTT de-dup, age before block, signal) go red and are restored — 9515408
- [x] 3.4 Local gate green (baseline + delta) — 9515408

#### Manual

- [x] 3.5 [reviewer] Age-gate sample labelled doc-shaped; no recording edited; probe summary format untouched — impl-review

### Phase 4: transcripts command, test-first

#### Automated

- [x] 4.1 Red first: run-transcripts and fatal tests fail — bc91c10
- [x] 4.2 Green: run-transcripts and fatal tests pass — bc91c10
- [x] 4.3 Deliberate breaks (merge order, blocked stop, ok refetch, cli wiring) go red and are restored — bc91c10
- [x] 4.4 Local gate green (baseline + delta) — bc91c10

#### Manual

- [x] 4.5 [reviewer] runTranscripts opens only the root database, logs no text in batch mode, sets no proxy — impl-review

#### Orchestrator

- [x] 4.6 [orchestrator] prod-deploy test flake: generous default timeout in scripts/prod-deploy.test.ts, 2 s only for timeout cases, per-test vitest timeout; 3+ full suites green — bc91c10

### Phase 5: Docs, follow-ups, live check and seam sweep

#### Automated

- [x] 5.1 Seam sweep: no lookupLengths, AGENTS.md command, one definition per helper, eight Trigger lines — 3b7bc87
- [x] 5.2 validate-rule-files.sh PASS — impl-review
- [x] 5.3 Scope: diff lists only the planned files — 3b7bc87
- [x] 5.4 Deliberate break (renamed command in AGENTS.md) is caught and restored — 3b7bc87
- [x] 5.5 Local gate green (baseline + all deltas) — 3b7bc87

#### Manual

- [x] 5.6 [reviewer] Live primary run on a temporary root: pl and en ok, timestamped, data/ untouched — af7ff72
- [x] 5.7 [reviewer] Live fallback via ai-digest:local: de-dup ratio and the .*-orig observation recorded — impl-review
- [x] 5.8 [reviewer] (CI at ship) gate log Test Files passed, none failed — CI ci-local@59ea89e
- [x] 5.9 [reviewer] (CI at ship) image log keeps the probe offline PASS line and ALL PASSED — CI ci-local@59ea89e
- [x] 5.10 [human] Confirm or reverse: YouTube Terms conflict accepted as personal non-commercial risk; record in PRD — decyzja właściciela 2026-11-11: ryzyko warunków YouTube przyjęte (użytek osobisty, niekomercyjny); zapis w PRD przez /10x-prd (follow-up #13)
- [x] 5.11 [human] Confirm or reverse: SQLite table instead of data/transcripts files; 48 h no_captions retry — decyzja właściciela 2026-11-11: potwierdzone
- [x] 5.12 [human] First real pnpm run transcripts on data/ by the author — decyzja właściciela 2026-11-12: zamknięte: pierwsze prawdziwe transkrypty działają na serwerze (codzienne runy od 2026-11-12, `ok=2`); lokalny run na data/ nie jest już potrzebny
