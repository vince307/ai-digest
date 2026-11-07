<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Add Source Command Implementation Plan

- **Plan**: context/changes/add-source-command/plan.md
- **Mode**: Deep (claims checked directly against `src/core/`; no sub-agent — the touched code is ~10 small files, all read in full)
- **Date**: 2026-11-07
- **Verdict**: REVISE → SOUND after the fixes below were applied to plan.md
- **Findings**: 1 critical, 4 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F2 |
| Plan Completeness | WARNING → PASS after F3, F5 |

## Grounding

Grounding: 7/7 existing paths ✓ (`cli.ts`, `config/sources.ts`, `youtube/client.ts`, `youtube/channel-cache.ts`, `youtube/doc-shaped-samples.ts`, `youtube/recordings/channels.json`, `package.json`); new paths absent as claimed (`src/core/blogs/`, `fs-atomic.ts`, `source-url.ts`, `run-add-source.ts`) ✓; symbols ✓ (`resolveHandle` pinned to `part=contentDetails` in `client.test.ts` "YouTube client requests"; `secrets` = `[apiKey, encodeURIComponent(apiKey)]`; `superRefine` case-sensitive; `renameSync` only in `createChannelCache.set`; `childEnv` deletes `YOUTUBE_API_KEY` and sets `AI_DIGEST_ROOT`); no `parseSources`/`lookupChannel`/`classifySource`/`checkFeed`/`writeFileAtomic` exists yet, so `Driver: tdd` is right for all 4 phases; brief↔plan ✓.

Mechanical checks: every phase has `Driver: tdd`, `Driver why:` and `Full e2e in phase gate: no` — correct (CLI only, no rendered UI or routes, E2E=off). Progress↔Phase: 5/5, 7/7, 3/3, 10/10 rows, one `## Progress` at the end, no checkboxes in phase bodies. Triggered follow-ups: "Check what the first live run did not show" (channels.list recording + `redact` encoding in Phase 2; the collector parts keep their condition trigger — justified) and "Stale handle cache" (overwrite on add/re-add in Phase 4; expiry/refresh/remove re-filed) — both included.

## Findings

### F1 — Non-channel youtube.com URLs fall through to the blog branch and get fetched

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — `classifySource` contract
- **Detail**: The classifier lists the YouTube path forms it knows and then says "Any other `http:`/`https:` URL → blog". `https://www.youtube.com/mkbhd` (legacy vanity), `music.youtube.com/…` or `youtube.com/feeds/videos.xml?channel_id=…` match no listed form, so they become blog targets and `checkFeed` would GET a youtube.com page — the agent contract (run notes) forbids that, and the `videos.xml` feed would even pass the root sniff and be stored as a "blog".
- **Fix**: Any URL whose host is `youtube.com`, `youtu.be`, `youtube-nocookie.com` or a subdomain, not matching a channel form, is `rejected`, never `blog`; three cases added to the Phase 2 classifier table criterion.
- **Decision**: FIXED (plan Phase 2 §1 contract and success criterion 2.1)

### F2 — Post-write failures misreport the outcome; temp file on rename failure

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 — Runner; Phase 1 — `writeFileAtomic`
- **Detail**: Order is write `sources.yaml` → `cache.set`. If `cache.set` throws (unwritable `data/`), the generic catch would exit 2 "nothing ran" while the file did change. `writeFileAtomic` removed the temp file only on a write failure, not a rename failure, so "no `*.tmp` left" was not guaranteed. The refusal paths themselves do keep `sources.yaml` byte-identical: every refusal (rejected form, not found, duplicate incl. the same-handle cache refresh, schema throw in `addSourceEntry`, feed refused) returns before `writeFileAtomic`, which is the only writer of the file; cache writes during the id comparison touch `data/channels.json` only.
- **Fix**: Post-write `cache.set` failure → warn, exit 0 (new runner test); `addSourceEntry` throw → exit 1, `writeFileAtomic` throw → exit 2; `writeFileAtomic` cleans up the temp file on write or rename failure.
- **Decision**: FIXED

### F3 — Live recording row: network path and key handling under-specified

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §4 — Recording and builder
- **Detail**: The plan prescribed "Bash sandbox disabled" for a single Data API call and left open whether the raw (unscrubbed) body touches disk and whether a failure could print the request URL (which carries `key=`).
- **Fix**: Bash with `allowed_domains: ["www.googleapis.com"]` and `NODE_USE_ENV_PROXY=1`, sandbox disabled only if the proxy refuses; the `$TMPDIR` script loads `.env` itself, never logs the key, the URL or caught error text, scrubs in memory and writes only the scrubbed JSON into the repo; criterion 2.3 adds a `grep -cF` for the key's value (read inside the command, never echoed).
  - Strength: smallest network grant; no raw third-party text or key ever on disk.
  - Tradeoff: the proxy path may need one retry with the sandbox disabled.
  - Confidence: HIGH — contract run notes name `NODE_USE_ENV_PROXY=1` for live Node fetches.
  - Blind spot: whether the filtering proxy passes `www.googleapis.com` without a prompt in this session.
- **Decision**: FIXED

### F4 — Blog duplicate normalization misses `www.` and scheme variants

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §1 — `normalizeBlogUrl`
- **Detail**: Research shows latent.space redirects `www.` → apex, and the file holds `https://www.latent.space/feed`; adding `https://latent.space/feed` (the URL a browser shows) would pass the duplicate check. Same for `http:` vs `https:`.
- **Fix**: Scheme ignored, one leading `www.` dropped; criterion 1.1 gains both cases.
- **Decision**: FIXED

### F5 — Operator-facing product choices missing from the `[human]` row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 Manual — row 4.10
- **Detail**: Checked against PRD FR-002 ("dodać źródło jedną komendą, podając jego URL"; Socrates: verify and resolve at add time). The decisions are sound and none is clearly wrong, but several were taken without the maintainer and only the URL-form narrowing reached the `[human]` row: English console messages (CLAUDE.md classes digest/e-mail/prompts as Polish, CLI output unstated), a re-add refused yet refreshing the cache, zero-upload channel added with a warning, a broken existing handle skipped in the alias check.
- **Fix**: Row 4.10 (body and Progress title) now names these choices.
- **Decision**: FIXED

### F6 — Feed probes may not reflect Node's default User-Agent

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — `checkFeed`
- **Detail**: Research does not say its feed probes used Node's `fetch`; Substack hosts can 403 non-browser agents. A 403 surfaces as a named refusal, not silent.
- **Fix**: Recorded in `## Known risks`; reviewer row 4.9 observes it with a Substack feed.
- **Decision**: RECORDED

### F7 — Four phases for a small slice; Phase 3 thin

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 2–4
- **Detail**: Four phases is honest for this scope: each is independently green and sized for one agent (Phase 4 is the largest — ~17 runner tests, CLI, docs, sweep — but every piece is wiring of finished parts). Phase 3 is thin, yet merging it into Phase 2 would tie it to the live-recording BLOCKED risk, and into Phase 4 would overload the largest phase. Padding to 5–6 is not warranted. Also clarified that the follow-ups file's closure notes sit in a separate section, so the "4 entries with `Trigger:`" count is unambiguous.
- **Fix**: Kept as is; noted in `## Known risks`.
- **Decision**: RECORDED

VERDICT: PROCEED — approach sound and grounded in the code; one critical (youtube.com URLs reaching the feed fetch) and four warnings fixed in plan.md, no phase reshaping needed.
