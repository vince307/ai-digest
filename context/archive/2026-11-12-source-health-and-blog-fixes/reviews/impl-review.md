<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Source health in the digest, blog-post fixes, runbook host name

- **Plan**: context/changes/source-health-and-blog-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-12
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this review, branch at 111adfe)

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 51 files, 1167 tests passed. Baseline main `ab76610`: 50 / 1133 → +1 file (`src/core/db/source-health.test.ts`), +34 tests. Per-file `it(` deltas: run-wrapper +1, feed +2, collect-blogs +9, db +1, digests +1, source-health +9, render +3, run-build-digest +3, run-fetch +4, input +1, compose 0 = 34 |
| `pnpm build` | exit 0 |
| Deliberate break A (Phase 3, tdd): `postId` scopes every key by feed URL (`collect-blogs.ts` `postId`) | red: 2 tests (`derives post-<16 hex>…`, `keeps the id of an http(s) guid and of a urn guid exactly as stored today`); restored from a saved copy, 40/40 green, `git status` clean. Meta: the pinned literals `post-8e2c99e82868c910` and `post-0bca645045724764` equal `sha256(key)[:16]` computed independently with `shasum`, i.e. main's formula — the test proves back-compat, not just self-consistency |
| Deliberate break B (Phase 2, tdd): drop `(last_ok_at IS NULL OR last_ok_at <= @prev)` in `source-health.ts` `failingSince` | red: `does not list a source that was ok after prev, even when it failed later`; restored |
| RED evidence of phases 1–4 (handoff commits 504a06d, 1925697, 8e6b5ad, 2165166) | each names real assertions (`expected 7 to be 8`, `expected null to be '2026-11-06T05:00:00.000Z'`, `expected 'post-6b86b273ff34fce1' to be 'post-2c5556e27804920e'`, the `0/0` wrapper case); break A re-executes the Phase 3 one |
| Hook bypass | none: no `.claude/`, settings, eslint or vitest config in `git diff --name-only main...HEAD`; no `--no-verify` in the log |
| Migration 0008 on data | populated v7 DB built from **main's** `0001`–`0007` files (`git show main:…`) in a scratchpad `AI_DIGEST_ROOT` (7 items incl. 1 post, 6 transcripts, 7 summaries, 1 post_text, sent week W45 with 3 claims). `pnpm run build-digest` applied 0008: `user_version` 8, every row kept (items 7, summaries 7, post_texts 1, digests W45 sent + W46), `source_health` 0, build line `… posts=1 sources_failing=0`, exit 0. Then two simulated daily checks through `createSourceHealthStore.record` (2026-11-08, 2026-11-11; a source ok on day 1 and failing on day 2) and a same-week rebuild: `… sources_failing=2`, last section `## ⚠️ Źródła z błędami` with `- IndyDevDan (YouTube) — błąd pobierania od 2026-11-08` and `- latent.space (blog) — pusty feed od 2026-11-08`; the flaky source not listed; `last_reason` stored as `HTTP 404 https://***@x.example/`. The maintainer's `data/` was not read or written (a copy was refused by the permission system, so the fill script was used) |
| Real source (read-only) | GET `https://www.latent.space/feed`: 200, 1.1 MB; `parseFeed` 20 entries, 6 with enclosure, 20/20 guids URL/URI (ids unchanged by #10); `collectBlogs` on an in-memory DB with every other URL refused: `twins=2`, `empty=null`, 18 stored of which 4 enclosure items with no twin, 20 distinct ids — matches research § 9 |
| Registry | `pnpm view fast-xml-parser@5.12.0`: version 5.12.0, published 2026-11-03T12:15:08.693Z, integrity `sha512-/pXxRBtw…oIOiFg==` = `pnpm-lock.yaml` |
| Host-name grep `git grep -nE 'srv[0-9]{5,}'` | empty (rc 1), also after the research.md wording fix |
| `validate-rule-files.sh` | PASS (151 paths, missing 0) after the AGENTS.md fix |

Not applicable: two-account / access-control checks (SQLite, single user, no accounts); write endpoints (the slice adds none — CLI only); E2E (phase 1, E2E=off).

## Seam review (phase by phase)

- Phase 3's fetch output vs Phase 1's line contract and the wrapper's `daily_alerts`: new lines are `<url>: empty: …`, `post=<id> incomplete detail="…"`, per-feed `… twins=<n>` and `source_health: record=failed | …`; none starts with `blogs:` or contains ` channels ok`; the `blogs:` prefix and the channel line only gain appended ` empty=<n>` (tests assert whole lines). The `detail` values are fixed strings or body/URL-free `getBounded` messages (`http.ts` `transportTags`). `record=failed` is grepped by the wrapper only in the `transcripts | summarise` branch; `fetch` exit 2 alerts as `fetch-exit2` before that, under both wrapper generations.
- Twins never make a feed "empty" (an enclosure entry is dropped only when an article stays); empty detection runs over the post-twin list.
- `oneLine` is one exported helper (`summarise/input.ts`), imported by `render.ts` (same dependency direction as `blogLabel`).
- `previousBuiltAt` excludes the current week, so the 07:30 rebuild keeps the section (also proven on data above).
- Prune is safe: `collect` and `collectBlogs` report every configured source (per-source `try`/`catch`), so no configured source loses its `problem_since`.

## Findings

### F1 — AGENTS.md put the detail line after the feed line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md, `pnpm run fetch` command row
- **Detail**: AGENTS.md said each `post=<id> incomplete detail="<cause>"` line prints "after its feed line"; `collect-blogs.ts` `collectFeed` prints `incompleteLines` before the per-feed info line, as the plan (Phase 3 (d)) and the test „…before the feed line” require. An agent reading journals by AGENTS.md would misattribute lines to the next feed.
- **Fix**: "after its feed line" → "before its feed line".
- **Decision**: FIXED (this review's commit)

### F2 — compose.test.ts touched although the plan said "unchanged"

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/core/mail/compose.test.ts `render`
- **Detail**: The only change is `sources: []` in the `renderDigest` call, forced by the now-required `RenderModel.sources`; no assertion changed and `compose.ts` is untouched.
- **Fix**: none needed.
- **Decision**: ACCEPTED

### F3 — Twin rule title containment can over-match very short article titles

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/collect-blogs.ts `isTwin`
- **Detail**: `x.includes(y)` drops an enclosure entry whose normalised title contains a short article title (or shares a generic ` - ` tail) published within 24 h. The live Latent Space feed today gives exactly the 2 research pairs and keeps the 4 genuine episodes, so the rule is conservative enough for the configured feeds; only enclosure items are ever dropped.
- **Fix**: none now; revisit if a genuine episode goes missing (`twins=` on the per-feed line makes it visible).
- **Decision**: ACCEPTED

### F4 — research.md host-name sentence read unnaturally after the scrub

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/changes/source-health-and-blog-fixes/research.md § 13 Host name
- **Detail**: „serwer the server host name” (left by the Phase 5 regex scrub).
- **Fix**: reworded with a `<name>` placeholder; the grep stays empty.
- **Decision**: FIXED (this review's commit)

### F5 — Rows left for ship and for the maintainer

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Progress` 4.6, 5.9, 5.10 (`[reviewer] (CI at ship)`), 4.7, 5.11, 5.12 (`[human]`)
- **Detail**: Each CI row names its job and log line: 4.6 `scripts/ci-local.sh --log <sha> ops-check` → `PASS: systemd units installed and verified` + `ALL PASSED`; 5.9 `… gate` → `Test Files .*51 passed`, none `failed`; 5.10 `… image` → `PASS: summarise loads in the image: nothing waiting, exit 0` + `ALL PASSED`. Reviewer rows 1.5, 2.5, 3.5 were performed here and ticked.
- **Fix**: none; ship step and maintainer.
- **Decision**: ACCEPTED

MERGE: CLEAR — no open CRITICAL, all automated criteria and reviewer rows 1.5/2.5/3.5 pass, suites green (51 files / 1167 tests = baseline 50 / 1133 + 1 / +34), migration 0008 proven on a populated database and the twin rule on the real feed.
