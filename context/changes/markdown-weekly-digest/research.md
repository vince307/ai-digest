---
date: 2026-11-11T11:33:06+0100
researcher: Claude (autonomous run 2026-11-11-s05-s08-s06, step /10x-research)
git_commit: 71cd426c6845d63558de995804413f6eeaa0b485
branch: feat/markdown-weekly-digest
repository: ai-digest
topic: "S-05 markdown-weekly-digest: membership of 'since the previous digest', week label, rebuild, 'Bez transkryptu', error containment, schema"
tags: [research, codebase, digest, db, migrations, summaries, transcripts]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-11-s05-s08-s06)
---

# Research: Tygodniowy digest w Markdownie od poprzedniego digestu (S-05)

**Date**: 2026-11-11T11:33:06+0100
**Researcher**: Claude (autonomous run, step `/10x-research`)
**Git Commit**: `71cd426` (branch head; base `main` at `6a6e1f7`)
**Branch**: `feat/markdown-weekly-digest`
**Repository**: ai-digest

Anchors are file + symbol (run contract: symbols, never line numbers).

## Research Question

Derived from `change.md` (roadmap corrections, unknowns (a)–(d), triggered follow-ups) and the step prompt:

1. Membership model for "since the previous digest": which items are eligible; how a **lost** item and a **repeated**
   item are prevented (`summarise --force`, same-week rebuild, late-resolved premieres, items summarised after a
   digest was built).
2. Week label (ISO week of sending, Europe/Warsaw) and the header's "actual date range".
3. What a rebuild of the same week does.
4. Which items go under "Bez transkryptu".
5. How one item's error is contained.
6. Schema: migration shape and its proof tests.
7. Exact format (plan § 5 pins) and a coarse phase grouping for `/10x-plan`.

## Summary

- **No existing column is a safe boundary** (confirmed in code, see "Why no timestamp works"). The recommended
  model is **membership by claim**: a new table `digest_items` with `item_id` as PRIMARY KEY records which digest an
  item went into. An item is eligible when it is *ready* and *unclaimed*. The primary key makes "an item in two
  digests" impossible at the schema level; "unclaimed" makes "an item ready after the previous build" land in the
  next one. Proven on a temporary database with a draft migration (experiment below).
- **Migration `0004_digests.sql`** (additive, two new tables, no `ALTER` of existing ones): `digests(week PK, path,
  created_at, built_at, sent_at NULL)` and `digest_items(item_id PK → items ON DELETE CASCADE, week → digests,
  section CHECK IN ('summary','no_transcript','post'), added_at)`. Proof test follows the `db.test.ts` pattern
  ("applies 0003 to a populated v2 database…"): apply 0004 to a populated v3 database, every row kept, new tables
  empty.
- **Ready** = accepted video, and either a stored summary (→ verdict section) or a *terminal* no-transcript state
  (`unavailable`, `age_restricted`, or `no_captions` older than the 48 h window used by
  `createTranscriptStore().waitingVideos`) (→ "Bez transkryptu"). `blocked`/`error`/no row/young `no_captions`/ok
  transcript without summary/`pending` are **held** (not claimed, counted in the log) until they become ready; their
  attempt limit is S-08 (FR-013).
- **Week label**: ISO 8601 week-year and week of the build moment's **Europe/Warsaw** calendar date →
  `digest/<YYYY>-W<ww>.md`. Verified: 2027-01-01 (Friday) → `2026-W53`; Sunday 2026-11-08 23:30 UTC (Monday 00:30
  Warsaw) → `2026-W46`.
- **Same-week rebuild**: appends newly ready unclaimed items to that week's existing digest (never removes a claim),
  then re-renders the whole file from its claims and the *current* stored summaries. With nothing new, the rebuild
  reproduces the same membership (idempotent). S-06 freezes a week once `sent_at` is set.
- **Error containment**: a summary row that fails `summarySchema.safeParse` (or JSON parse) is not claimed, is logged
  per item and counted; the build still writes the file and exits 1. Missing channel label → raw-id fallback
  (`labelFor`). Claim + render + atomic file write happen inside one SQLite transaction, so a failed write leaves no
  claim.

## Detailed Findings

### Why no timestamp works as the boundary (observed)

| Candidate | Breaks because | Source |
|---|---|---|
| `items.seen_at` | A `pending` premiere resolved later keeps its first `seen_at`: `resolve` updates only `duration_sec`, `audio_language`, `filter_status` → a premiere seen before the previous build but accepted after it is **lost**. A deleted pending row that reappears gets a new `seen_at` on insert. | `src/core/db/items.ts` `createItemStore` (`resolve`, `remove`, `insert`); `src/core/collect.ts` `collectChannel` (`seenAt: current.toISOString()`, `resolvePending`, `deletePending`) |
| `items.published_at` | An item published before the previous build whose transcript or summary arrives after it is **lost** (the transcript batch and summarise run separately; a summarise failure leaves no row and retries next batch). | `src/core/run-summarise.ts` `runSummarise` (failure → no `save`); `src/core/db/summaries.ts` `waitingForSummary` |
| `summaries.created_at` | `save` is `INSERT OR REPLACE`, and `runSummarise` with `--force` writes `createdAt: deps.now()` → an item already sent would be **repeated** in the next digest after re-tuning. | `src/core/db/summaries.ts` `createSummaryStore` (`upsert`); `src/core/run-summarise.ts` `summariseOne` |
| `transcripts.last_attempt_at` | Rewritten on every non-ok attempt; terminal states have no "became terminal" time; `no_captions` turns terminal by the clock (48 h after `published_at`), with no write. | `src/core/db/transcripts.ts` `createTranscriptStore` (`upsert`, `waiting`, `NO_CAPTIONS_WINDOW_MS`) |

Conclusion: membership has to be recorded state, not derived from a timestamp. This supports `change.md` autonomous
decision 3 (migration expected) and closes the `2026-11-07-first-video-fetch` follow-up "Digest membership must not
rely on `seen_at`".

### Membership model (recommended): claim on build

- **Eligible set** at build time = accepted videos (`items.kind = 'video' AND filter_status = 'accepted'`) with no
  row in `digest_items`, that are *ready*:
  - `summaries` row exists → section `summary` (rendered under its current `verdict`);
  - else transcript status `unavailable` or `age_restricted`, or `no_captions` with
    `julianday(published_at) <= julianday(now − 48 h)` (the complement of `waitingVideos`' `no_captions` clause)
    → section `no_transcript`.
- **Held, not claimed** (logged with counts, picked up by a later build when they become ready): `pending` items;
  accepted videos with no transcript row, `blocked`, `error`, or `no_captions` inside the 48 h window
  (`createTranscriptStore().waitingVideos`); `ok` transcript but no summary (`createSummaryStore().waitingForSummary`).
- **Claim**: on build, insert one `digest_items` row per eligible item into the week being built. `item_id` PRIMARY
  KEY → second claim fails with `SQLITE_CONSTRAINT_PRIMARYKEY` (observed).
- **Case table** (the tests the plan needs; ✓ = observed in the experiment below):

| Case | Outcome under claim-on-build |
|---|---|
| Lost: summarised after the previous build, published/seen before it | unclaimed + ready → next build ✓ |
| Lost: premiere resolved late (`pending` → `accepted`), old `seen_at` | unclaimed + ready → next build ✓ |
| Lost: transcript `blocked` at build time, `ok` + summary later | held, then next build ✓ (held in experiment) |
| Repeated: `summarise --force` after the item was in a digest | `INSERT OR REPLACE` on `summaries` leaves the claim (FK is on `items`, not `summaries`) → not eligible ✓ |
| Repeated: same-week rebuild | claimed items not eligible; existing claims re-rendered, not re-inserted ✓ (double claim rejected) |
| Repeated: deleted pending row re-entered with new `seen_at` | `pending` rows are never claimed (never eligible), so re-entry cannot duplicate |
| `no_captions` claimed under "Bez transkryptu", later fetched by `transcripts <id>` and summarised | stays claimed as `no_transcript`; summary kept in the archive (FR-014) but not re-listed. Accepted edge (explicit single-id command only: `runTranscripts` single-id path re-attempts any non-ok row) |

- **First digest** (no `digests` row at all): every ready accepted video ever collected is eligible. The author's
  database had 350 items by S-03 (`2026-11-10-video-transcripts` follow-up #6), most `too_old`/`too_short` or
  accepted; how many are ready is unknown (research does not read `data/`). FR-009 says "everything since the previous
  digest" with no floor; see Open Questions.

### Experiment (temporary DB, draft migration)

Scratch dir `$TMPDIR`-style scratchpad `…/scratchpad/s05` (fresh DB, migrations 0001–0003 copied + draft 0004 above,
`better-sqlite3` from the repo). Items: A accepted + ok + summary; B accepted + ok, no summary; C pending; D accepted
`unavailable`; E accepted `blocked`; F `too_short`. Results:

- Build 1 eligible = `D (no_transcript), A (summary)`; B, C, E, F held/excluded.
- After: B summarised, C resolved + transcript + summary, A re-summarised with `INSERT OR REPLACE` → claims still
  `A, D`; build 2 eligible = `C, B` (A not repeated; late B and C not lost).
- Second claim of A → `SQLITE_CONSTRAINT_PRIMARYKEY`; week `2026-45` → `SQLITE_CONSTRAINT_CHECK`.

`data/` was not touched.

### Week label and date range

- PRD FR-009 Socrates note: membership = everything since the previous digest, label = **week of sending**, header =
  **actual date range**. US-01: Friday run at 06:00 Europe/Warsaw.
- Label = ISO week-year + week of the **Warsaw-local date** of the build moment. Algorithm checked with
  `Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" })` + ISO Thursday rule: `2026-11-13T05:00Z` → `2026-W46`;
  `2026-11-08T22:30Z` → `2026-W45`; `2026-11-08T23:30Z` → `2026-W46`; `2027-01-01T05:00Z` → `2026-W53`;
  `2027-01-04T05:00Z` → `2027-W01`. File name uses the ISO week-year, not the calendar year.
- Header "tydzień <ww>": `ww` without leading zero in the header per the pin (`tydzień 45`), file name zero-padded
  (`2026-W45.md`) — plan decides for weeks 1–9 (`tydzień 1` vs `tydzień 01`); recommend no padding in prose.
- Polish range formatting is native: `new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric",
  month: "long", year: "numeric" }).formatRange(a, b)` on Node 22.22.3 (ICU 78.2) prints `3–9 listopada 2026`,
  `28 października – 3 listopada 2026`, `29 grudnia 2026 – 2 stycznia 2027`; `format(d)` prints `5 listopada 2026`.
  The image base is `node:22.22.3-bookworm-slim` (`Dockerfile`); official Node binaries ship full ICU, so the same
  output is *expected* in the image (inferred, not run in the image here) — an image check belongs to the plan.
- "Actual date range" is not defined further by the PRD. Recommendation: min–max of the Warsaw-local
  `published_at` dates of the items listed in that file (the same dates each entry shows). Alternative: previous
  build date → this build date (the collection window). See Open Questions.

### Same-week rebuild

- S-05 has no sending; `sent_at` is added now (NULL) because plan § 2's data model names it and S-06 needs it
  (a later `ALTER` would trigger the populated-table proof rule).
- Rule recommended for S-05: build for week W → if `digests` has W, append newly eligible items to W, update
  `built_at`, re-render the whole file from W's claims; else insert W and claim. Earlier weeks are never modified by a
  build. Repeating a build with nothing new gives the same claims and the same file except for summaries changed by
  `--force` in between (the file reflects the current stored summary; the claim's `section` stays as claimed).
- For S-06 (recorded so it is not lost): once `sent_at` is set, a rebuild of that week must not append (only
  re-render or nothing), and `send <week>` reuses W's claims. An *unsent* earlier digest (e.g. e-mail failed and the
  next week was built) keeps its claims; whether S-07 sends it, or the next build folds it, is an S-06/S-07 decision
  (test-plan risk #2: "także po nieudanym tygodniu", "moment oznaczenia pozycji jako wysłanej").

### "Bez transkryptu"

- Transcript statuses: `ok`, `no_captions`, `unavailable`, `age_restricted`, `blocked`, `error`
  (`0002_transcripts.sql` CHECK). Retry set today: no row, `blocked`, `error`, `no_captions` younger than 48 h after
  `published_at` (`createTranscriptStore().waitingVideos`).
- Listed under "Bez transkryptu" (claimed `no_transcript`): `unavailable`, `age_restricted`, `no_captions` past the
  48 h window — exactly the accepted videos that `waitingVideos` no longer returns and that have no `ok` row.
- `blocked`/`error`: **held**, not listed. Listing them now would claim them and hide a later successful summary;
  FR-013 Socrates note says an item reaches "Bez transkryptu" **once**, after the attempt limit — S-08's job. Until
  then they are visible only in the build's log counts (`2026-11-11-observability-fixes` follow-up #23 asks the digest
  side to "list such videos"; the in-scope part here is the explicit held count). S-08 extends the `no_transcript`
  predicate with "attempts ≥ limit".
- Plan § 5 renders them as `- [Tytuł](url)`; PRD US-01 "Film bez transkryptu pojawia się w sekcji „Bez
  transkryptu” jako link".

### Error containment

- `createSummaryStore().get` does `JSON.parse(r.json) as Summary` with no validation (`src/core/db/summaries.ts`).
  The digest is the first batch reader of `summaries`; `2026-11-10-video-verdict-summary` follow-up #8 asks for
  `summarySchema.safeParse` there. Recommendation: the digest's read path validates each row; an invalid row is
  skipped (not claimed), logged `item=<id> skipped reason=…`, counted, exit 1 — the file is still written. Not
  claiming means it retries on the next build once fixed by `summarise --force <id>`.
- Channel label: `channelLabels(join(root,"data","channels.json"))` returns an empty map on a missing/corrupt file
  and `labelFor` falls back to the raw channel id (`src/core/summarise/input.ts`), so a missing label degrades, never
  throws (follow-ups `video-verdict-summary` #5, `observability-fixes` #10 digest half). Labels are handles like
  `@IndyDevDan` (`sources.yaml`); the pin shows `IndyDevDan` → strip one leading `@` for display (plan decides).
- Null `duration_sec`: omit the `· N min` segment (accepted rows always have it per `collectChannel`, but the column
  is nullable).
- Atomicity: `writeFileAtomic` (`src/core/fs-atomic.ts`) is synchronous, so it can run inside the better-sqlite3
  transaction (`db.transaction(fn)`, as `createItemStore().inTransaction` does): claim → render → write → commit. A
  throw from the write rolls the claims back; the reverse (file written, commit fails) leaves an unclaimed set the
  next build re-renders.
- Batch patterns to mirror: `runTranscripts` catches per video and goes on; `runSummarise` counts ok/failed and
  prints a summary line; exit codes 0 / 1 / 2 (`src/core/run-transcripts.ts`, `src/core/run-summarise.ts`).

### Format (plan § 5, pins copied)

File `digest/<YYYY>-W<ww>.md` under the same root as `data/` (`resolveRoot` in `src/core/paths.ts`; `digest/` is
gitignored and dockerignored). No `DIGEST_DIR` variable exists; plan § 6 names one — recommend `join(root, "digest")`
only, so `AI_DIGEST_ROOT` isolates live checks.

```markdown
# AI Digest — tydzień 45 (3–9 listopada 2026)

12 nowych · 3 warto obejrzeć · 5 przejrzeć · 4 pomiń

## 🎯 Warto obejrzeć
### [Tytuł filmu](url) — IndyDevDan · 24 min · 2026-11-05
TL;DR …
**Nowe:** …
**Dla kogo:** …
**Fragmenty:** 03:12 — …, 14:40 — …

## 👀 Przejrzeć
…

## ⏭ Pomiń
- [Tytuł](url) — kanał · powód jednym zdaniem

## 📝 Blogi
…

## ⚠️ Bez transkryptu
- [Tytuł](url)
```

Exact section titles: `## 🎯 Warto obejrzeć` (watch), `## 👀 Przejrzeć` (skim), `## ⏭ Pomiń` (skip),
`## 📝 Blogi` (posts, S-09), `## ⚠️ Bez transkryptu`.

Field mapping (`summarySchema` in `src/core/summarise/schema.ts`): `tldr` → `TL;DR …`; `whats_new` (0–6 strings) →
`**Nowe:**`; `for_whom` → `**Dla kogo:**`; `highlights` (0–5 `{t, note}`) → `**Fragmenty:** t — note, …`;
`verdict_reason` → Pomiń reason; `tags` not in the format. Entry date = Warsaw-local `published_at`; minutes from
`items.duration_sec`. Skim entries are full entries (pin: Przejrzeć `…` follows the watch layout per `change.md`).

Format facts the pin implies:
- Count line: the example has a "Bez transkryptu" entry and `12 = 3 + 5 + 4`, so `N nowych` = watch + skim + skip
  (+ posts later), excluding no-transcript links.
- Empty arrays (`whats_new`, `highlights`) → omit the line (plan decides). Empty sections → recommend omit
  (`Blogi` is always empty until S-09).
- Markdown safety: titles are creator-controlled; `[`/`]`/`\` in link text and newlines in any field must be
  escaped/collapsed (same concern as follow-up #8's header-field whitespace, digest side).
- Order within a section: recommend `published_at, id` (the order every existing store query uses).

### Command and wiring

- `src/core/cli.ts` `main` dispatches `fetch | add-source | probe-transcripts | transcripts | summarise`, loads `.env`
  from `resolveRoot`; `summarise` is imported lazily so other commands do not load the Agent SDK. The digest build
  needs no secret and no SDK.
- Plan § 2 reserves `digest` for the full run (S-07) and `send <week>` for S-06. Recommend `pnpm run build-digest`
  (`tsx src/core/cli.ts build-digest`), no argument; injected `now` for tests (as `RunSummariseDeps.now`).
- Exit codes recommended: 0 file written, nothing skipped; 1 file written, some item skipped; 2 nothing written
  (usage, database cannot open, write failed).

### Schema and proof tests (pattern)

- `src/core/db/open.ts` `migrate`: files `NNNN_name.sql` without gaps, one transaction per file, `user_version`.
- `src/core/db/db.test.ts` "migrations": "fresh open reaches user_version 3" (→ 4), "applies 0002 to a populated 0001
  database…" asserts `user_version` 3 after open (→ 4), "applies 0003 to a populated v2 database, keeps every row and
  leaves summaries empty" (the template for a 0004 test on a populated v3 database). "throws on a database newer than
  the code" sets 5 — still newer with 4 files.
- 0004 creates tables only, so the "alters an existing table" rule does not bind; the populated-database test is
  still the pattern and cheap.
- FK: `digest_items.item_id → items(id) ON DELETE CASCADE` matches `transcripts`/`summaries`; the only item deletion
  path is `deletePending`, which touches `pending` rows only, and those are never claimed.
- CHECK on `section` includes `'post'` now: SQLite cannot change a CHECK without a table rebuild, and S-09 will need it.
- Follow-up #8's `ON CONFLICT DO UPDATE` instead of `INSERT OR REPLACE`: not needed for correctness here, because
  claims reference `items`, not `summaries` (observed). Leave it with the writer-side follow-up.

## Code References

- `src/core/db/items.ts` `createItemStore` — `insert` (sets `seen_at`), `resolve` (keeps `seen_at`), `remove`
- `src/core/collect.ts` `collectChannel` — pending resolution and deletion, `seenAt`
- `src/core/db/summaries.ts` `createSummaryStore` — `upsert` (`INSERT OR REPLACE`), `get` (unvalidated parse), `waitingForSummary`, `countNoTranscript`
- `src/core/db/transcripts.ts` `createTranscriptStore` — `waiting`, `NO_CAPTIONS_WINDOW_MS`, `upsert` (never overwrites `ok`)
- `src/core/run-summarise.ts` `runSummarise` / `summariseOne` — `--force`, `createdAt`, batch counts
- `src/core/run-transcripts.ts` `runTranscripts` — per-item catch, exit codes
- `src/core/summarise/input.ts` `channelLabels`, `labelFor`
- `src/core/summarise/schema.ts` `summarySchema`, `VERDICTS`
- `src/core/fs-atomic.ts` `writeFileAtomic`
- `src/core/paths.ts` `resolveRoot`; `src/core/cli.ts` `main`
- `src/core/db/open.ts` `migrate`, `openDatabase`; `src/core/db/db.test.ts` describe "migrations"
- `src/core/db/migrations/0001_items.sql`, `0002_transcripts.sql`, `0003_summaries.sql`

## Architecture Insights

- Stores are thin `create*Store(db)` factories with prepared statements; runners take a `Deps` object with injected
  `now`, `openDatabase`, `out`/`err` and return an exit code; tests use temporary files. A `createDigestStore` +
  `runBuildDigest(deps)` + pure `renderDigest(model)` split fits the pattern and makes the renderer testable without
  a database.
- The engine has no time-zone code yet; all stored times are UTC ISO strings. Warsaw conversion lives only in the
  digest (week label, entry dates, header range).

## Historical Context (from prior changes)

- `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "Digest membership and `pending` rows"
  (Trigger: S-05) — supported: `seen_at` is unsafe; closed by claim-based membership.
- `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` #2 — `seen_at` half moot (pending
  never claimed); attempt-limit half → S-08.
- `context/archive/2026-11-10-video-verdict-summary/follow-ups/review-fixes.md` #5 (labels) — in scope; #8 — `get`
  validation in scope, the rest writer-side.
- `context/archive/2026-11-10-video-transcripts/follow-ups/review-fixes.md` #6 (`audio_language`/`language`) — the
  digest does not print `language`; stays open.
- `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #10 (digest half: raw-id fallback),
  #23 (held count; limit → S-08), #24 (`agent.ts`, out of scope).
- `ai-digest-2-PLAN.md` § 2 data model (`items.transcript_status`, `digests(week, path, sent_at)`) — partially stale:
  transcript state lives in `transcripts.status`; `digests` adopted with a membership table added. § 6 failure policy
  `transcript_status = 'failed'` — stale, superseded by `transcripts` statuses.
- `context/foundation/test-plan.md` risks #2 (each item in exactly one digest, also after a failed week) and #3 (one
  item's error does not stop the digest) — Phase 1 of the test rollout is to be extended at S-05.

## Related Research

- `context/archive/2026-11-10-video-transcripts/research.md`, `context/archive/2026-11-10-video-verdict-summary/research.md`
  (stores and statuses this slice reads); not re-read beyond the follow-ups above.

## Proposed phase shape for `/10x-plan` (5 coarse phases, none touches UI or routes)

1. **Schema + digest store** (driver `tdd`): `0004_digests.sql`, populated-v3 proof test, `createDigestStore`
   (eligible query, held counts, claim, week row upsert, read claims with item + summary + transcript facts),
   validated summary read. Tests: lost-item cases (late summary, late premiere, `blocked` → later ok) and
   repeated-item cases (`--force`, same-week rebuild, double claim) on a real temporary database.
2. **Week + dates** (driver `tdd`): ISO week-year label in Europe/Warsaw (year-boundary and Sunday-midnight cases),
   Warsaw-local entry dates, Polish header range via `Intl.formatRange`.
3. **Renderer** (driver `tdd`): pure `renderDigest(model)` → Markdown per plan § 5 (section titles, count line,
   entries, Pomiń one-liners, Bez transkryptu links, empty fields/sections, Markdown escaping, raw-id label
   fallback).
4. **Command** (driver `tdd`/`impl`): `runBuildDigest` + `build-digest` in `cli.ts` and `package.json`; transaction
   claim → render → `writeFileAtomic`; per-item skip with log + exit 1; held counts in the summary line; exit codes;
   root from `AI_DIGEST_ROOT`.
5. **Docs + live check** (driver `impl`): `AGENTS.md` command entry and `src/core/` list, live run on a temporary
   absolute `AI_DIGEST_ROOT` under the scratchpad with a **copied** database (never `data/`), follow-up updates.

## Open Questions (for `/10x-plan`; research recommends, the plan decides)

1. Header date range when defined: min–max `published_at` of listed items (recommended) vs. collection window.
   Empty digest: write the file with `0 nowych` and a single-date header (recommended), or write nothing.
2. First digest has no floor and may be large on the author's database; FR-009 gives none. Recommend no floor; a
   one-time `--since` is a possible addition if the live check shows an unreadable first digest.
3. `**Nowe:**` rendering for several entries (inline `; ` vs. sub-bullets) and omission of empty lines/sections.
4. Command name (`build-digest` recommended) and whether it takes `--week` (recommend no; S-06's `send <week>` covers
   older weeks).
5. Unsent earlier digests when a new week is built (S-06/S-07, recorded above; not for S-05).
6. Strip the leading `@` from handles in entry lines (recommended, matches the pin).
