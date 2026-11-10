<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Video transcripts (S-03) Implementation Plan

- **Plan**: context/changes/video-transcripts/plan.md
- **Mode**: Deep (code checked inline, no sub-agent: the risky claims sat in five files and one library file)
- **Date**: 2026-11-10
- **Verdict**: SOUND after fixes (REVISE before them)
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, fixed) |
| Plan Completeness | WARNING (F1, F3, fixed) |

## Grounding

Grounding: 8/8 paths ✓ (`primary.ts`, `fallback.ts`, `types.ts`, `client.ts`, `collect.ts`, `db/items.ts`, `db/open.ts`, `cli.ts`; `migrations/` holds only `0001_items.sql`), 9/9 symbols ✓ (`observingFetch`, `classify`, `BLOCK_REASON`, `innertubeFailure`, `vttText`, `defaultRunYtDlp` (no `signal`), `sanitizeDetail`, `lookupLengths`, `resolvePending`), brief↔plan ✓.

Checked against code, not the plan's word:
- `node_modules/youtube-transcript` 1.3.1 `fetchTranscriptFromTracks`: `lang` needs an exact `languageCode`, else `captionTracks[0]`; `fetchViaInnerTube` swallows every error and falls back to the watch page; `parseTranscriptXml` tries the srv3 `<p t d>` regex first (offset ms), then classic `<text start>` (offset s). Confirms research § 1, and grounds F1–F3.
- Recordings: both `timedtext-*.xml` are srv3 with `format="3"`; `player-eifcDbiHfFw.json` has `kind: "asr"`; `youtube/recordings/videos.json` has `defaultAudioLanguage: "pl"` (and `defaultLanguage: "pl"`, so Phase 2's doc-shaped break case is needed, as planned).
- Blast radius of the Phase 2 rename: `lookupLengths` is used in `client.ts`, `collect.ts`, `client.test.ts`, `client.recorded.test.ts` only; `resolvePending`/`NewItem` in `collect.ts`, `collect.test.ts`, `db.test.ts`. All listed in Phase 2. `db.test.ts` `fresh open reaches user_version 1` is replaced in Phase 1, as planned.
- `openDatabase` sets `foreign_keys` outside `migrate`'s transaction (pragma would be a no-op inside one) — the planned place is right. `Dockerfile` `ENTRYPOINT` is `tsx src/core/cli.ts` with `AI_DIGEST_ROOT=/srv/ai-digest`, so Phase 5's `docker run … ai-digest:local transcripts <id>` works.
- Follow-ups with `Trigger:` S-03: first-video-fetch "YouTube terms" → `[human]` row 5.10; server-transcript-probe #2 → de-dup + storage in, `youtube-transcript-plus` carried; #4 → age gate in (Phase 3); transcript-home-proxy #1 → P6 in, P5/P7/P9 carried (S-07 trigger); #3 → S-07 with reason (no server run in S-03); #6 → `fatal.ts` + wiring check (Phase 4). All included or convincingly deferred.
- PRD: FR-004 (fallback when primary fails), FR-013 (retry; limit is S-08), FR-014 (archive, no medium named). No decision contradicts the PRD; product calls (ToS, storage medium, 48 h retry) carry `[human]` rows 5.10/5.11.
- Phase gates: `Driver:` tdd for 1–4 (nothing exists, failing tests can lead), impl for 5 (docs, follow-ups, live run); `Full e2e in phase gate: no` on all five — right (no UI, no routes, E2E=off). Progress ↔ Success Criteria 1:1.

## Findings

### F1 — "Known language → first call with that track's exact code" cannot be done

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details — Track choice; Phase 3 tests
- **Detail**: Track codes are known only after the player answer. With `audio_language` `en-US` and a track `en`, a first call with `lang` misses; 1.3.1 then swallows the InnerTube answer (`fetchViaInnerTube` catch → undefined), refetches the watch page and throws `NotAvailableLanguageError` — an extra request and a classification as `no_captions` before any retry. The test "known audio language → one call" pinned the broken branch.
- **Fix**: One rule for every video: first call without `lang`, observe tracks, `pickTrack`, second call with the picked code only if it differs from `captionTracks[0]`. Tests: `en-US` with `pl` first, `en` second → two calls (second `lang: "en"`); preferred track first → one call.
- **Decision**: FIXED (plan.md Critical Implementation Details "Track choice", Phase 3 contract)

### F2 — Tracks are unobserved when the library falls back to the watch page

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 — `Observation`, `fetchPrimary`
- **Detail**: `observingFetch` reads `captionTracks` only from `/youtubei/v1/player`; on `/watch` it reads playability and captcha only. The watch-page path is real (`innertubeFailure`, `path=watch` detail from F-03). There `pickTrack` would get nothing, `track_kind` would be unknown and the second-call rule undefined.
- **Fix**: Read `{ languageCode, kind }` also from the inline `ytInitialPlayerResponse` `captionTracks`; tracks still unobserved → no second call, `language` = segments' `lang`, `track_kind` NULL. Test case added to Phase 3.
- **Decision**: FIXED (new Critical Implementation Details bullet "Tracks on both library paths", Phase 3 intent and contract)

### F3 — Offset unit keyed on `format="3"` instead of the library's own branch

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details — Text
- **Detail**: `parseTranscriptXml` chooses ms vs seconds by whether the srv3 `<p t d>` regex matches, not by the header. Keying on the header can diverge from what the library did; with the F1 second call two bodies are observed. `chars` had no unit.
- **Fix**: Decide by the **last** observed timedtext body with the library's own srv3 regex; `chars` = length of stored `text`.
- **Decision**: FIXED (plan.md Critical Implementation Details "Text")

### F4 — Phase 3 is large but finishable

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 3
- **Detail**: Text helpers, both fetchers, track observation on two paths (F2), age gate and P6 in one phase. Pure logic on fixtures in one module family; one fresh agent can finish it. Splitting would give 6 phases with Phase 3a tiny; Phase 2 is thin but a different module, so no merge either.
- **Fix**: Kept whole; `## Known risks` names the cut (`text.ts` + `fetchFallback`, then `fetchPrimary`) if its agent nears the context limit.
- **Decision**: RECORDED (Known risks)

### F5 — Product calls are flagged, not overturned

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 5 `[human]` rows; Autonomous decisions
- **Detail**: SQLite table vs `data/transcripts/` files (working plan § 2), 48 h `no_captions` retry, ToS risk: none contradicts the PRD's text; all three have `[human]` rows (5.10, 5.11). The 3-blocked batch stop and exit 1 on `blocked`/`error` are technical and reversible; S-07 composes the run and keeps FR-013's "digest goes out despite errors".
- **Fix**: None.
- **Decision**: RECORDED

VERDICT: PROCEED — approach sound and grounded in the code; three warnings on primary track choice, watch-page track observation and the offset-unit rule fixed in plan.md; drivers and e2e lines correct.
