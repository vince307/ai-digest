# Markdown weekly digest (S-05) Implementation Plan

## Overview

Roadmap slice S-05 (PRD FR-009, US-01 Markdown half): the author runs one command and gets on disk
`digest/<YYYY>-W<ww>.md` — everything that became ready since the previous digest, labelled with the ISO week of the
build (Europe/Warsaw), headed with the actual date range of its content, grouped by verdict (plan § 5 format), with
videos that will never have a transcript listed as links under "Bez transkryptu". "Since the previous digest" is
decided by **recorded membership** (a claim per item in a new table), never by a timestamp, so no item is lost or
repeated. One item's error never stops the build. Reader-facing text is Polish; code and comments English.

## Current State Analysis

- No digest code, no `digests` state: tables `items` (0001), `transcripts` (0002), `summaries` (0003). CLI
  `src/core/cli.ts` `main` dispatches `fetch | add-source | probe-transcripts | transcripts | summarise`.
- Research (`research.md` "Why no timestamp works") shows each candidate boundary breaks: `items.seen_at` (a late
  premiere keeps its first `seen_at` in `createItemStore` `resolve`), `items.published_at` (summaries and transcripts
  arrive later than publication), `summaries.created_at` (`INSERT OR REPLACE` + `summarise --force` rewrites it),
  `transcripts.last_attempt_at` (rewritten per attempt; `no_captions` turns terminal by the clock).
- Readiness facts: `createTranscriptStore().waitingVideos` (`src/core/db/transcripts.ts`, `NO_CAPTIONS_WINDOW_MS`
  48 h) defines the retry set; `createSummaryStore().waitingForSummary` the summary queue; `createSummaryStore().get`
  parses the stored JSON without validation (`src/core/db/summaries.ts`).
- Helpers to reuse: `resolveRoot` (`src/core/paths.ts`), `writeFileAtomic` (`src/core/fs-atomic.ts`, synchronous),
  `channelLabels` / `labelFor` (`src/core/summarise/input.ts`; empty map on a missing/corrupt `channels.json`),
  `summarySchema` / `Verdict` (`src/core/summarise/schema.ts`), `openDatabase` / `migrate` (`src/core/db/open.ts`),
  `scrubUserinfo` (`src/core/transcripts/types.ts`).
- Runner pattern: `runSummarise(deps, args)` / `runTranscripts` — `Deps` with injected `now`, `openDatabase`, `out`,
  `err`; exit 0/1/2; `try/finally db.close()`; per-item catch. Proof-test pattern: `src/core/db/db.test.ts`
  `describe("migrations")` "applies 0003 to a populated v2 database, keeps every row and leaves summaries empty".
- Image: `node:22.22.3-bookworm-slim`, `AI_DIGEST_ROOT=/srv/ai-digest` (writable by `node`), entrypoint `tsx
  src/core/cli.ts`; `scripts/image-smoke.sh` runs commands in throwaway containers. Polish `Intl` output is expected
  (official Node binaries ship full ICU) but was never observed inside the image.
- `digest/` is ignored by git and docker. No `context/foundation/lessons.md` exists (nothing to apply). E2E off, no
  UI, no DESIGN-GAP.

## Desired End State

- `pnpm run build-digest` (no argument) on any root (`AI_DIGEST_ROOT` rules as `fetch`) writes
  `<root>/digest/<YYYY>-W<ww>.md` for the build moment's ISO week in Europe/Warsaw and records the digest and its
  members in SQLite. It prints one summary line (`build-digest: week=… file=… added=… listed=… watch=… skim=… skip=…
  no_transcript=… held=… skipped=…`) plus one `held:` breakdown line.
- An item appears in exactly one digest: an item ready after a build lands in the next one (lost-item tests), and a
  claimed item never reappears — not after `summarise --force`, not on a rebuild (repeated-item tests).
- A rebuild in the same week appends newly ready items to that week and re-renders its file; earlier weeks never
  change.
- A corrupt summary is skipped (not claimed), logged per item, counted; the file is still written; exit 1.
- Exit 0 file written, nothing skipped; 1 file written, something skipped; 2 nothing written (usage, database cannot
  open, write failed).
- Verify: Vitest green (baseline + 4 files); image smoke prints the new `PASS: build-digest in the image` line and
  `ALL PASSED`; the live check on a copied database writes a digest whose header and counts are quoted in the handoff.

### Key Discoveries:

- `item_id` as PRIMARY KEY of `digest_items` makes "one item in two digests" impossible at the schema level
  (observed `SQLITE_CONSTRAINT_PRIMARYKEY` in research's experiment).
- Claims reference `items`, not `summaries`, so `INSERT OR REPLACE` in `createSummaryStore` `upsert` cannot drop a
  claim (observed).
- `writeFileAtomic` is synchronous, so claim → render → write fits one better-sqlite3 transaction: a failed write
  rolls the claims back.
- `Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "long", year: "numeric" })`
  `formatRange` prints `3–9 listopada 2026`, `28 października – 3 listopada 2026`, `29 grudnia 2026 – 2 stycznia
  2027`, and a same-day range as `5 listopada 2026` (ICU 78.2, observed locally).
- Consecutive Markdown lines merge into one paragraph; plan § 5's entry fields need blank lines between them to
  stay separate lines in S-06's HTML.

## What We're NOT Doing

- No e-mail, HTML, `marked`, `sent_at` writes or `send <week>` (S-06); no chained full run or cron command `digest`
  (S-07).
- No attempt limit: `blocked` / `error` stay **held** (counted, not listed) until S-08 extends the `no_transcript`
  predicate (FR-013 "raz, po wyczerpaniu limitu").
- No blog items (S-09); `'post'` is only allowed by the `section` CHECK now.
- No `--week`, `--since` or floor for the first digest (FR-009 "wszystko od poprzedniego digestu").
- No edits to `src/core/summarise/**`, `src/core/db/summaries.ts` or `channel-cache.ts`: validation of stored
  summaries happens in the digest store's read path; follow-up #8's writer-side parts (`ON CONFLICT DO UPDATE`,
  `buildUserMessage` whitespace, JSON-schema target, SDK `env`) stay open.
- No backfill of `items.audio_language` (S-03 #6): the digest prints no language.
- No PRD or `ai-digest-2-PLAN.md` edit; deviations from plan § 5 go to a `[human]` row.

## Implementation Approach

Data first (migration 0004 + digest store with the membership rules and their lost/repeated tests on a real
temporary database), then the pure week/date/render layer (golden Markdown), then the command that ties them in one
transaction, then the image proof (Polish ICU inside the image), then docs, follow-ups, live check on a copied
database and the seam sweep. Phases 1–3 are test-first (logic absent, a failing test leads); Phase 4 is image, docs
and live work. Every phase is green on its own.

## Critical Implementation Details

- **Eligibility (the boundary).** Eligible = `items.kind = 'video' AND filter_status = 'accepted'`, no
  `digest_items` row, and ready: a `summaries` row whose JSON passes `summarySchema` → section `summary`; else
  transcript status `unavailable` or `age_restricted`, or `no_captions` with `julianday(published_at) <=
  julianday(now − 48 h)` → section `no_transcript`. A summary row that fails JSON parse or `summarySchema` is
  returned as `invalid` (never claimed). Everything else accepted-and-unclaimed is **held**, counted by reason:
  `pending` (filter_status pending), `no_row`, `blocked`, `error`, `no_captions_young`, `no_summary` (ok transcript,
  no summary). The 48 h window must be the same constant as `NO_CAPTIONS_WINDOW_MS` (export it, do not copy it).
- **Order in one transaction** (`db.transaction(fn).immediate()` — the write lock is taken before the eligible read,
  so a concurrent build, e.g. a manual run during the cron run, waits `busy_timeout` and then reads the other build's
  committed claims instead of failing on a stale WAL snapshot; the `item_id` PRIMARY KEY stays the last line of
  defence): read eligible → upsert `digests` row for the week (insert, or set
  `built_at` keeping `created_at`) → insert claims → read the week's entries → render → `writeFileAtomic`. A throw
  anywhere rolls back claims and the digest row. The commit happens after the file is written (the reverse
  failure — file written, commit failed — leaves no claims; the next build re-renders the same items).
- **Week label** = ISO 8601 week-year and week of the Europe/Warsaw calendar date of `now`; file name zero-pads
  (`2026-W05.md`), header does not (`tydzień 5`).
- **Re-render of claimed items** uses the *current* stored summary and verdict; a claimed `summary` item whose JSON
  became invalid is rendered as a link line under its `summaries.verdict` section with `· streszczenie nieczytelne`,
  counted as skipped (exit 1), never dropped from the file.
- **Markdown safety**: titles and summary fields are third-party/model text — collapse whitespace/newlines to one
  space, escape `\`, `[`, `]` in link text; URLs come from `items.url` (YouTube URLs built by the engine).

## Phase 1: Migration 0004 and digest store, test-first

Driver: tdd
Driver why: no `digests` tables or digest store exist; membership, constraint and lost/repeated-item tests on a temporary database can fail first.
Full e2e in phase gate: no

### Overview

Additive migration `0004_digests.sql` with its proof on a populated v3 database, and `createDigestStore` holding the
membership rules (test-plan risk #2: each item in exactly one digest).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/db.test.ts` (`describe("migrations")`), `src/core/db/digests.test.ts` (new)

**Intent**: Pin the schema and every boundary case before writing them; all on temporary files.

**Contract**: cases —
- migrations: "fresh open reaches user_version 4" replaces the 3 case; the 0002 proof asserts `user_version` 4 and
  `migrate(old)` → 3, the 0003 proof `user_version` 4 and `migrate(old)` → 2 (both call the real `migrate`, so both
  move with 0004);
  new "applies 0004 to a populated v3 database, keeps every row and leaves digests empty": a v3 database (via
  `migrate` with a directory holding only 0001–0003) with an accepted video, its `ok` transcript and its summary, a
  `pending` item and a `too_short` item → real `migrate` applies 1, `user_version` 4, every row and column intact,
  `digests` and `digest_items` `count(*) = 0`; then on that same database, **after `old.pragma("foreign_keys =
  ON")`** (the proof opens it with a bare `new Database`, where foreign keys are off; `openDatabase` turns them on in
  production): claiming the video into week `2026-W46`
  succeeds, a second claim into `2026-W47` → `UNIQUE`/`PRIMARYKEY` constraint error (one item in one digest),
  `DELETE FROM items` of the video removes its claim (CASCADE), week `2026-46` and section `x` → `CHECK constraint
  failed`, a claim for a week with no `digests` row → `FOREIGN KEY constraint failed`. "throws on a database newer
  than the code" still red-safe (uses a version above 4);
- eligibility (fixed `now`): summary → `summary` with verdict; `unavailable`, `age_restricted` → `no_transcript`;
  `no_captions` published 49 h before `now` → `no_transcript`, 47 h → held `no_captions_young`; `blocked`, `error`,
  no row, ok-without-summary, `pending` → held with the right reason counts; `too_short`/`too_old` and `kind='post'`
  neither eligible nor held; order `published_at, id`; corrupt JSON and schema-invalid JSON → `invalid` with a
  reason, not eligible;
- **lost items** (two builds through the store: eligible → claim week A; mutate; eligible at a later `now`):
  L1 summarised after build A, published and seen before it → eligible in build B; L2 `pending` at build A,
  resolved to accepted afterwards with its old `seen_at` + summary → eligible in B; L3 `blocked` at A, `ok` +
  summary later → eligible in B; L4 corrupt summary at A (invalid, unclaimed), fixed by a new `save` → eligible in B;
- **repeated items**: R1 claimed in A, then `createSummaryStore().save` again with a new `createdAt` and another
  verdict (the `--force` path) → not eligible in B, claim still points to A; R2 eligible again in the same week
  with nothing new → empty, week A entries unchanged in number; R3 a `pending` row deleted and re-inserted with a new
  `seen_at` → never eligible while pending, claimed once after acceptance; R4 claiming an already claimed id throws;
- `saveDigest(week, path, now)`: first call inserts (`created_at` = `built_at` = now, `sent_at` NULL); second call
  updates `built_at` only;
- `entries(week)`: claimed items with title, url, published_at, duration_sec, source_id, section, current verdict and
  the validated summary (`{ ok: true, summary }` / `{ ok: false, reason }` / `null` for `no_transcript`), ordered
  `published_at, id`; other weeks' claims excluded;
- `entries` of an unknown week → empty array.

#### 2. Migration and store

**Files**: `src/core/db/migrations/0004_digests.sql` (new), `src/core/db/digests.ts` (new),
`src/core/db/transcripts.ts` (export `NO_CAPTIONS_WINDOW_MS` only)

**Intent**: Research's draft schema; the store mirrors `createTranscriptStore` (prepared statements, plain rows) and
validates stored summaries with `summarySchema.safeParse` on its own read path (no edit to `summaries.ts`).

**Contract**: `0004_digests.sql` (forward-only, no `BEGIN`/`COMMIT`, alters no existing table):
`CREATE TABLE digests (week TEXT PRIMARY KEY CHECK (week GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]'), path TEXT NOT
NULL, created_at TEXT NOT NULL, built_at TEXT NOT NULL, sent_at TEXT)`; `CREATE TABLE digest_items (item_id TEXT
PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE, week TEXT NOT NULL REFERENCES digests (week), section TEXT NOT
NULL CHECK (section IN ('summary','no_transcript','post')), added_at TEXT NOT NULL)`; `CREATE INDEX
digest_items_week ON digest_items (week)`.
`createDigestStore(db): DigestStore` with `eligible(now: Date): { ready: { id: string; section: Section }[];
invalid: { id: string; reason: string }[]; held: Record<HeldReason, number> }`, `saveDigest(week: string, path:
string, now: Date): void`, `claim(week: string, items: { id: string; section: Section }[], now: Date): void`,
`entries(week: string): DigestEntry[]`; `type Section = "summary" | "no_transcript" | "post"`; `type HeldReason =
"pending" | "no_row" | "blocked" | "error" | "no_captions_young" | "no_summary"`; `DigestEntry { id; title; url;
publishedAt; durationSec: number | null; sourceId; section; verdict: Verdict | null; summary: { ok: true; summary:
Summary } | { ok: false; reason: string } | null }`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db` fails on the new cases (`digests.test.ts` fails as a whole on the missing module); every other test file passes
- Green: `node_modules/.bin/vitest run src/core/db` passes
- Deliberate break + meta-check: (a) append `INSERT INTO digests SELECT '2026-W01', 'x', seen_at, seen_at, NULL FROM items LIMIT 1;` to `0004` → the populated-v3 proof goes red while the fresh-open case stays green (meta-check: the proof sees a statement that only differs on data); (b) make `digest_items.item_id` a plain column with a composite key `(week, item_id)` → the two-weeks claim case and R4 go red (meta-check: the schema, not the store, enforces one digest per item); (c) drop `ON DELETE CASCADE` → the cascade case red; (d) replace the claim test in `eligible` (`NOT EXISTS digest_items`) with `i.seen_at > <last built_at>` → L1 and L2 (late summary, late premiere) go red (lost); (d2) replace it with `s.created_at > <last built_at>` → R1 (the `--force` re-save) goes red (repeated) (meta-check: each timestamp boundary research rejected is caught — `seen_at` loses items and does not repeat them, `created_at` repeats them, so one break per failure mode); (e) remove `no_captions` age condition → the 47 h case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline + 1 file); `pnpm build`

#### Manual Verification:

- [reviewer] `0004_digests.sql`: forward-only, no `BEGIN`/`COMMIT`, numbered without a gap, alters no existing table, `section` CHECK includes `'post'`; the 48 h window is the exported `NO_CAPTIONS_WINDOW_MS`, not a copy; no test opens `data/ai-digest.db`

---

## Phase 2: Week label, Polish dates and Markdown renderer, test-first

Driver: tdd
Driver why: no ISO-week, Warsaw date or renderer code exists; each is pure logic a failing golden test can lead.
Full e2e in phase gate: no

### Overview

Everything deterministic between stored entries and the file text: the week label, entry dates, header range and the
plan § 5 Markdown.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/digest/week.test.ts` (new), `src/core/digest/render.test.ts` (new)

**Intent**: Pin the label at the edges (year boundary, Sunday midnight in Warsaw) and the whole rendered file as a
golden string, so any format change is a visible diff.

**Contract**: cases —
- `isoWeek(now)`: `2026-11-13T05:00Z` → `{ year: 2026, week: 46, label: "2026-W46" }`; `2026-11-08T22:30Z` → W45;
  `2026-11-08T23:30Z` → W46 (Monday 00:30 Warsaw); `2027-01-01T05:00Z` → `2026-W53`; `2027-01-04T05:00Z` →
  `2027-W01`; a summer date (CEST) `2026-07-05T22:30Z` → the Monday's week;
- `warsawDate(iso)`: `2026-11-05T23:30Z` → `2026-11-06`; `2026-07-05T21:59Z` → `2026-07-05`;
- `polishRange(dates, fallback)`: one date → `5 listopada 2026`; same Warsaw day twice → `5 listopada 2026`; one
  month → `3–9 listopada 2026`; across months → `28 października – 3 listopada 2026`; across years → `29 grudnia
  2026 – 2 stycznia 2027`; empty list → the fallback date alone;
- `renderDigest(model)` golden file for a fixture of watch ×2, skim ×1, skip ×2, no_transcript ×1: header `# AI
  Digest — tydzień 46 (3–9 listopada 2026)`, count line `5 nowych · 2 warto obejrzeć · 1 przejrzeć · 2 pomiń`
  (no-transcript not counted), sections in order `## 🎯 Warto obejrzeć`, `## 👀 Przejrzeć`, `## ⏭ Pomiń`,
  `## ⚠️ Bez transkryptu`; full entry `### [Tytuł](url) — IndyDevDan · 24 min · 2026-11-05` then blank-line separated
  `TL;DR <tldr>`, `**Nowe:** a; b`, `**Dla kogo:** …`, `**Fragmenty:** 03:12 — x, 14:40 — y`; skip one-liner
  `- [Tytuł](url) — IndyDevDan · <verdict_reason>`; no-transcript `- [Tytuł](url)`;
- edges: empty section omitted (no `## 📝 Blogi` without posts); empty `whats_new` / `highlights` → line omitted;
  `durationSec` null → `· N min` omitted; 29 s → `1 min`, 1499 s → `25 min`; label `@IndyDevDan` → `IndyDevDan`,
  unknown channel → raw id; title with `[`, `]`, `\` and a newline → escaped, one line; a `summary` entry whose
  summary is `{ ok: false }` → `- [Tytuł](url) — kanał · streszczenie nieczytelne` in its verdict section; empty
  model → header with the fallback date, `0 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń` and the line `Brak
  nowych pozycji od poprzedniego digestu.`; week 5 → `tydzień 5`; header range uses the min–max Warsaw
  `published_at` of listed entries (including no-transcript ones); file ends with exactly one `\n`.

#### 2. Week and renderer

**Files**: `src/core/digest/week.ts` (new), `src/core/digest/render.ts` (new)

**Intent**: `Intl` only (no date library): Warsaw calendar date via `Intl.DateTimeFormat("en-CA", { timeZone:
"Europe/Warsaw" })`, ISO Thursday rule on that date; Polish range via `formatRange` with `timeZone: "Europe/Warsaw"`.
The renderer is pure: it takes entries and a channel-label map and returns the text.

**Contract**: `DIGEST_TZ = "Europe/Warsaw"`; `isoWeek(now: Date): { year: number; week: number; label: string }`;
`warsawDate(iso: string): string`; `polishRange(isoDates: string[], fallback: Date): string`;
`renderDigest(model: { week: number; buildDate: Date; entries: DigestEntry[]; labels: Map<string, string> }):
{ text: string; counts: { watch: number; skim: number; skip: number; noTranscript: number; unreadable: number } }`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/digest` fails; every other test file passes
- Green: the same command passes
- Deliberate break + meta-check: (a) compute the week from the UTC date instead of the Warsaw date → the `2026-11-08T23:30Z` case red while `2026-11-13` stays green (meta-check: the time zone, not the arithmetic, is tested); (b) use the calendar year instead of the ISO week-year → the `2027-01-01` case red; (c) join entry fields with `\n` instead of `\n\n` → the golden case red; (d) skip the link-text escape → the bracket-title case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta + 2 files); `pnpm build`

#### Manual Verification:

- [reviewer] The golden output matches plan § 5 section titles and line shapes except the recorded deviations (blank lines between fields, `; ` between `Nowe` points); all reader-facing strings are Polish

---

## Phase 3: `build-digest` command, test-first

Driver: tdd
Driver why: no runner, transaction, per-item containment, exit codes or CLI entry exist; a temporary root and injected clock let failing tests lead.
Full e2e in phase gate: no

### Overview

`runBuildDigest` ties store, week and renderer in one transaction and writes the file; `build-digest` in `cli.ts`
and `package.json`. Test-plan risks #2 (exactly one digest per item, across builds) and #3 (one item's error does
not stop the digest).

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-build-digest.test.ts` (new)

**Intent**: Prove the command on temporary roots with seeded databases and an injected `now`; the lost and repeated
cases end-to-end through two real files.

**Contract**: cases —
- first build: writes `<root>/digest/2026-W46.md` with the expected sections; `digests` row with `path`
  `digest/2026-W46.md`; claims for every listed item; summary line with `added`, `listed`, per-section counts,
  `held`, `skipped=0`; `held:` line with per-reason counts; exit 0;
- **lost**: an item summarised after build W46 (published before it) appears in the W47 file and not in W46's;
  a late premiere likewise;
- **repeated**: an item in W46 re-saved with another verdict (the `--force` path) does not appear in W47's file;
  W46's file is not rewritten by the W47 build (mtime/content unchanged);
- same-week rebuild: a second build in W46 with one newly ready item → W46 file lists old + new, `added=1`, no
  duplicate claim; a third build with nothing new → `added=0`, same file content;
- **concurrent builds** (two connections on the same temporary file): (i) a second connection holds `BEGIN
  IMMEDIATE` and the build's connection has `busy_timeout = 0` → exit 2, message on `err`, no file, no `digests` row,
  no claims; (ii) a build through connection B after connection A's build committed in the same week → `added=0`
  for A's items, B's file lists A's items once (no repeat across connections);
- empty build (nothing eligible, new week) → file with `0 nowych …` and `Brak nowych pozycji…`, exit 0;
- containment: one corrupt summary among valid ones → file written without it, `item=<id> skipped reason=<…>` on
  `err`, `skipped=1`, exit 1, item unclaimed; after a valid `save`, the next build lists it; missing
  `channels.json` → raw-id labels, exit 0;
- failures: `writeFile` dep throws → exit 2, message on `err`, no `digests` row and no claims (rollback);
  `openDatabase` throws → exit 2; any argument → `usage: build-digest`, exit 2, database not opened;
- entry point under `tsx` (pattern of `run-summarise.test.ts` / `run-fetch.test.ts` "real entry point", temporary
  `AI_DIGEST_ROOT`): `build-digest` on an empty root → exit 0, `digest/<label>.md` exists; `build-digest x` → exit 2
  with the usage line.

#### 2. Runner, CLI, script

**Files**: `src/core/run-build-digest.ts` (new), `src/core/cli.ts`, `package.json`

**Intent**: Mirror `runSummarise`: deps object, `try/finally db.close()`, messages through `scrubUserinfo`. Paths:
database `<root>/data/ai-digest.db`, labels `<root>/data/channels.json`, output `<root>/digest/<label>.md` (stored
relative as `digest/<label>.md`). `cli.ts` adds `build-digest` to the command check and the usage line; it needs no
secret and no SDK (static import is fine). Script `"build-digest": "tsx src/core/cli.ts build-digest"`.

**Contract**: `runBuildDigest(deps: RunBuildDigestDeps, args: string[]): number` (sync is enough; `Promise` allowed
for symmetry); `RunBuildDigestDeps { root: string; openDatabase: (path: string) => Db; now: () => Date; channels:
() => Map<string, string>; writeFile: (path: string, text: string) => void; out; err }`;
`defaultRunBuildDigestDeps(root)` wires `openDatabase`, `new Date()`, `channelLabels(<root>/data/channels.json)`,
`writeFileAtomic`. Exit 0 / 1 / 2 as in Desired End State.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changed, `node_modules/.bin/vitest run src/core/run-build-digest.test.ts` fails
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`)
- Deliberate break + meta-check: (a) call `writeFile` after the transaction commits instead of inside it → the write-failure rollback case red (meta-check: the order, not the try/catch, is what keeps claims consistent); (b) claim `invalid` items too → the corrupt-summary case red (item claimed, absent from the later file); (c) render entries from `eligible.ready` instead of `entries(week)` → the same-week rebuild case red (old items vanish); (d) throw on the first `invalid` item instead of logging it → the corrupt-summary case red (no file written, exit 2; meta-check: it is the containment the maintainer's rule asks for, not the exit code alone). Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–2 delta + 1 file); `pnpm build`

#### Manual Verification:

- [reviewer] `runBuildDigest` writes only `<root>/digest/` and `<root>/data/ai-digest.db`; no test touches `data/` or `digest/` of the repo; no stack trace or env value printed

---

## Phase 4: Image proof, docs, follow-ups, live check and seam sweep

Driver: impl
Driver why: an image smoke addition proven by building and running the image, documentation, follow-up records, a live run on a copied database and cleanup — no logic a failing unit test could lead.
Full e2e in phase gate: no

### Overview

Prove that the image (full ICU expected in `node:22.22.3-bookworm-slim`) renders Polish month names and that
`build-digest` runs there on a fresh root; then what agents read, what later slices inherit, the live proof on a copy
of the author's database, and the cleanup of seams left by Phases 1–3. (Plan-review merged the former thin image
phase into this one: a single script edit does not need its own agent session.)

### Changes Required:

#### 1. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: One new check after the `summarise` checks: in a throwaway container run `build-digest` on the image's
fresh `/srv/ai-digest` and print the produced file (`--entrypoint sh … -c 'node_modules/.bin/tsx src/core/cli.ts
build-digest >/dev/null && cat /srv/ai-digest/digest/*.md'`); the first line must match `^# AI Digest — tydzień
[0-9]+ \([0-9]+ (stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)
[0-9]{4}\)$`.

**Contract**: new line `PASS: build-digest in the image: Polish header` (via the script's `ok`); `fail` with the
first line quoted otherwise; header comment lists the check.

#### 2. Agent docs

**File**: `AGENTS.md`

**Intent**: Commands: `pnpm run build-digest` — takes no argument; builds `digest/<YYYY>-W<ww>.md` (ISO week of the
build in Europe/Warsaw) from stored data only (no network, no secret); membership "since the previous digest" by
claims in `digest_items`; same-week rebuild appends; `blocked`/`error` held until S-08; exit 0/1/2; same root rules
as `fetch`. Project Structure: `run-build-digest.ts`, `digest/` (`week.ts`, `render.ts`), `db/` holds `digests.ts`
(the `digests` and `digest_items` store, migration 0004).

#### 3. Follow-ups

**File**: `context/changes/markdown-weekly-digest/follow-ups/review-fixes.md` (new)

**Intent**: Each with a `Trigger:` line — S-06: once `digests.sent_at` is set a rebuild must not append; an unsent
earlier digest keeps its claims when a new week is built (send or fold, test-plan risk #2); HTML from the same
Markdown (blank-line layout already fits `marked`). S-08: extend the `no_transcript` predicate in
`createDigestStore` `eligible` with the attempt limit; `blocked`/`error` held counts are the signal. S-08 / first
real digest: if the first digest is unreadably long, a one-time floor (`--since`) is a product call. Closed by this
slice (recorded, not edited in their archives): `2026-11-07-first-video-fetch` "Digest membership and `pending`
rows"; `2026-11-07-first-video-fetch-review` #2 `seen_at` half; `2026-11-10-video-verdict-summary` #5 (labels);
digest halves of `#8` (`get` validation — done on the digest read path) and `2026-11-11-observability-fixes` #10 /
#23 (raw-id fallback, held count). Recorded as still open, with the reason (plan-review F8): `2026-11-10-video-transcripts` #6
(the digest prints no language) and `2026-11-11-observability-fixes` #24 (the digest reads stored summaries, not
`agent.ts` output); #8's writer-side parts.

#### 4. Live check (temporary root, copied database)

**Intent**: `ROOT=<absolute literal path under the scratchpad>/s05-live`; guard `[ -n "$ROOT" ]` and that it is not
the repo; copy the database read-only (`new Database("data/ai-digest.db", { readonly: true }).backup("$ROOT/data/
ai-digest.db")`) and `data/channels.json`; record `stat` mtime of `data/ai-digest.db` before. Run
`AI_DIGEST_ROOT="$ROOT" pnpm run build-digest` once, then a second time (expect `added=0`). Quote in the handoff:
the summary and `held:` lines of both runs, the produced file's header and count line, the section headings present
and their entry counts (`grep -c`), and the exit codes. Never print summary text beyond the header block. Confirm
`data/ai-digest.db` mtime unchanged and no `digest/` under the repo. Remove `$ROOT` afterwards.

#### 5. Seam sweep

**Intent**: One definition each of `isoWeek`, `warsawDate`, `NO_CAPTIONS_WINDOW_MS`, the label `@` strip and the
Markdown escape; no copy of `channelLabels`; no stale comment saying the digest or `digests` table does not exist;
no remaining `user_version 3` assertion; `AGENTS.md` lines for the new command, its exit codes and migration 0004 in
the project structure; usage line in `cli.ts` names `build-digest`.

### Success Criteria:

#### Automated Verification:

- ICU in the image, observed directly (sandbox disabled): `docker build --platform linux/amd64 -t ai-digest:local .` then `docker run --rm --entrypoint node ai-digest:local -e 'console.log(new Intl.DateTimeFormat("pl-PL",{timeZone:"Europe/Warsaw",day:"numeric",month:"long",year:"numeric"}).formatRange(new Date("2026-10-28T10:00Z"),new Date("2026-11-03T10:00Z")))'` prints `28 października – 3 listopada 2026`; output quoted in the handoff
- `scripts/image-smoke.sh ai-digest:local` prints `PASS: build-digest in the image: Polish header` and `ALL PASSED`
- Deliberate break + meta-check (image): change the month list in the regex to English month names → the smoke fails with the header quoted; restore (meta-check: the check reads the rendered file, so a non-ICU build that printed `November` or `M11` would fail it)
- shellcheck as in `AGENTS.md` Commands (sandbox disabled) reports nothing
- Seam sweep: `rg -c "pnpm run build-digest" AGENTS.md` ≥ 1; `rg -n "0004|digest_items" AGENTS.md` ≥ 1 line; `rg -n "export function isoWeek|export function warsawDate|NO_CAPTIONS_WINDOW_MS =" src/core` one definition each; `rg -n "function channelLabels" src` one; `rg -n "toBe\(3\)" src/core/db/db.test.ts` shows no `user_version` assertion; `follow-ups/review-fixes.md` has ≥ 3 `Trigger:` lines
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `package.json`, `scripts/image-smoke.sh`, `AGENTS.md`, `context/foundation/roadmap.md` and the change dir
- Deliberate break + meta-check (docs): rename the command to `pnpm run digest-build` in `AGENTS.md` → the `rg -c` check prints 0; restore (meta-check: the check reads the command, not just the file)
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: +4 files, + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has a line matching `^PASS: build-digest in the image: Polish header$` and the line `ALL PASSED` — `ALL PASSED` was seen in `scripts/ci-local.sh --log 6a6e1f7cf959f334fcfafbd2a6f87aceda2350b6 image`
- [reviewer] Live check on a temporary absolute root with a copied database (never `data/`): first build exit 0 or 1 with the header and counts quoted, second build `added=0` with the same file; `data/ai-digest.db` mtime unchanged; no repo `digest/` created
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — seen as `Test Files  34 passed (34)` in `scripts/ci-local.sh --log 6a6e1f7cf959f334fcfafbd2a6f87aceda2350b6 gate`
- [human] Read the first real digest (built from your own database, e.g. `pnpm run build-digest` on a copy): is it readable as a Friday decision list? If the first one is too long (no floor, FR-009 literal), decide whether S-08/S-07 adds a one-time floor
- [human] Confirm or reverse the deviations from plan § 5 and the open definitions: blank lines between entry fields; `**Nowe:**` points joined by `; `; empty sections (incl. `📝 Blogi`) omitted; count line in the fixed form (`1 nowych`, no plural inflection); header range = min–max publication date of listed items (not the collection window); empty week still writes a file; `blocked`/`error` videos held (not under "Bez transkryptu") until S-08; (added by impl-review) an invalid stored summary is left unclaimed (exit 1) and a claimed one that later turns invalid is shown as a link line `· streszczenie nieczytelne` in its verdict section; the empty-week line `Brak nowych pozycji od poprzedniego digestu.`; `**Fragmenty:**` notes ending with a full stop join as `., ` (seen in the review's live build)

**Implementation Note**: The live check needs the sandbox disabled only if `pnpm`/`tsx` refuses inside it; the root
is an absolute literal path (profile § 8 trap: `$TMPDIR` differs between sandboxed and unsandboxed calls).

---

## Testing Strategy

### Unit Tests:

- `week.test.ts`: ISO week-year in Europe/Warsaw at the edges, Warsaw dates, Polish ranges.
- `render.test.ts`: the golden file, empty/degraded fields, escaping, empty digest.

### Integration Tests:

- `db.test.ts`, `digests.test.ts`: migration 0004 on a populated v3 database, constraints (one digest per item,
  CASCADE, CHECKs, FK), eligibility, held reasons, lost and repeated cases on temporary files.
- `run-build-digest.test.ts`: two-build lost/repeated cases through real files, same-week rebuild, concurrent builds
  on two connections, containment, rollback on write failure, the real entry point under `tsx`.

### Manual Testing Steps:

1. Reviewer: Phase 4 image smoke locally and the live check; CI rows at ship.
2. Maintainer: the two `[human]` rows.

## Performance Considerations

One SQLite transaction and one file per build; the eligible query is a join over accepted videos (hundreds of rows).
The first digest on the author's database may list every ready accepted video ever collected — size is a reading
concern, not a performance one (the `[human]` row).

## Migration Notes

`0004_digests.sql` applies when any command next opens the database (locally at the author's next command; on the
server with the next engine run). New tables only; forward-only; rollback = restore the database file from before
the upgrade (the code refuses a database newer than itself). The profile's migration-on-data command is none: the
populated-v3 proof test is the data proof.

## References

- Change: `context/changes/markdown-weekly-digest/change.md`; research: `context/changes/markdown-weekly-digest/research.md`
- Contract: `context/runs/2026-11-11-s05-s08-s06/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 7, 8
- Format example: `context/archive/2026-11-10-video-verdict-summary/plan.md`
- PRD: FR-009 (+ Socrates note), FR-013, US-01; working plan `ai-digest-2-PLAN.md` § 5 (format), § 2 (`digests`)
- Code: `src/core/cli.ts` `main`; `src/core/run-summarise.ts` `runSummarise`, `defaultRunSummariseDeps`;
  `src/core/db/summaries.ts` `createSummaryStore`; `src/core/db/transcripts.ts` `createTranscriptStore`,
  `NO_CAPTIONS_WINDOW_MS`; `src/core/db/items.ts` `createItemStore`; `src/core/db/open.ts` `migrate`;
  `src/core/db/db.test.ts` populated-db proofs; `src/core/summarise/input.ts` `channelLabels`, `labelFor`;
  `src/core/summarise/schema.ts` `summarySchema`; `src/core/fs-atomic.ts` `writeFileAtomic`; `src/core/paths.ts`
  `resolveRoot`; `scripts/image-smoke.sh`
- Test plan: `context/foundation/test-plan.md` risks #2, #3

## Known risks

- **First digest size**: no floor; on the author's database it may be long. Live check quotes the counts; the
  `[human]` row decides.
- **Unsent earlier digest** (S-06/S-07): a week built but never sent keeps its claims; S-06 decides send-or-fold.
  Recorded as a follow-up, not handled here.
- **A `no_transcript` claim later summarised** (via `transcripts <id>` + `summarise`) stays listed only under its
  claimed week; the summary stays in the archive (FR-014). Accepted edge.
- **ICU in the image** is expected, not yet observed; Phase 4 observes it before anything ships. The CI smoke only
  exercises the single-date header (a fresh root has no items); the `formatRange` two-date form is observed once,
  locally, by Phase 4's direct `docker run … node -e` line (plan-review F7).
- **File written, commit failed** (plan-review F5): the file is written inside the transaction, so a commit failure
  after a successful write leaves a file whose items are unclaimed. In the same week the next build re-renders them;
  if the week rolls over first, the orphan `<week>.md` has no `digests` row and S-06 sends by `digests` row, so it is
  never sent, but the items then also appear in the next week's file. Accepted: a SQLite commit failure after a
  successful synchronous write is very unlikely; S-06 must send only weeks with a `digests` row.
- **`ON DELETE CASCADE` on `digest_items.item_id`** (plan-review F6): only `deletePending` deletes items today, and
  claims hold only accepted items, so nothing removes a claim. A future command deleting accepted items would drop
  their claims and let a re-inserted id appear again; such a command must be reviewed against membership.

## Autonomous decisions

- **Four phases (plan-review merged the image phase into the docs/live phase)**, week merged with renderer (tdd ×3,
  impl ×1). Rejected: separate week and renderer phases (both pure, one agent finishes them); a separate image phase
  (one script edit plus one build; plan-review judged it too thin for its own agent session — the Docker build runs
  inside the merged phase's gate). Would change it: Phase 1's agent nearing its context limit (cut: migration +
  proof first, store second), or the image build failing in a way that needs its own debugging session.
- **Membership by claim (`digest_items.item_id` PRIMARY KEY)**, from research. Rejected: any timestamp boundary.
  Would change it: S-06 requiring membership fixed at send time.
- **Header range = min–max Warsaw publication date of listed items**; empty digest → the build date alone.
  Rejected: previous build → this build (collection window: says when the engine looked, not what the content
  covers; the first digest has no previous build). Why: FR-009 Socrates "faktyczny zakres dat" of the content. Would
  change it: the maintainer reading the range as "the week covered". `[human]` row.
- **Empty digest still writes a file** (`0 nowych` + `Brak nowych pozycji od poprzedniego digestu.`), exit 0.
  Rejected: write nothing (S-06 would then have nothing to send and a silent Friday looks like a failure). Would
  change it: the maintainer preferring no mail on empty weeks (S-06 can skip sending without changing S-05).
- **First digest: no floor.** Rejected: a `--since` flag or a 7-day floor now. Why: FR-009 literal; accepted
  videos are already bounded by the age filter. Would change it: the live check / `[human]` row finding it
  unreadable.
- **Layout**: blank line between entry fields; `**Nowe:**` points joined by `; `; `**Fragmenty:**` `t — note`
  joined by `, ` (pin); empty lines and empty sections omitted; count line fixed form (no Polish plural
  inflection); entries ordered `published_at, id`. Rejected: the pin's consecutive lines (merge into one paragraph
  in Markdown/HTML); sub-bullets for `Nowe` (longer). Deviation from plan § 5 → `[human]` row. Would change it: the
  maintainer's reading preference.
- **Command `build-digest`, no arguments, no `--week`.** Rejected: `digest` (reserved by plan § 2 for the full run,
  S-07); `--week` (S-06's `send <week>` covers older weeks). Would change it: S-07 naming.
- **Strip one leading `@`** from handles in entry lines (pin shows `IndyDevDan`); unknown channel → raw id.
- **`blocked`/`error` held, not listed.** Why: FR-013 says "once, after the limit" (S-08). Would change it: S-08
  landing first. `[human]` row mentions it; it follows the PRD, so no deviation.
- **Corrupt summary not claimed, exit 1, file still written; a claimed one that later turns corrupt is rendered as a
  link with `streszczenie nieczytelne`.** Why: never lose an item, never stop the build (maintainer rule). Would
  change it: a preference to hide broken items.
- **No edit to `src/core/summarise/**` or `summaries.ts`**: validation lives in `createDigestStore`, so follow-up
  #8's writer-side triggers do not fire. Would change it: a reviewer asking for one shared validated reader.
- **`sent_at` and `'post'` in 0004 now** (research): avoids a later table rebuild. Would change it: S-06/S-09
  owning their own migrations by convention.
- **Image proof as a new smoke check** plus a direct `docker run … node -e` line in Phase 4; the CI row cites
  `ALL PASSED` seen in ci-local@6a6e1f7 and a regex for the new line.
- **Decisions against the PRD's literal text: none.** Deviations are from `ai-digest-2-PLAN.md` § 5 layout (blank
  lines, `; `, omitted empty sections) and open definitions (header range, empty week) → `[human]` row 4.14.
- **Concurrent builds use `.immediate()`** (plan-review F2): a manual build during the cron build waits for the
  write lock instead of failing on a stale snapshot; covered by Phase 3's two-connection cases. Would change it: S-07
  adding a process lock around the whole run.
- **Roadmap S-05 → `planning` committed with this plan** (step prompt overrides the skill's "leave it uncommitted").
- **No interview, no subagents**: research answered every codebase question; the skill's complexity/budget/structure
  questions are replaced by these decisions (unattended run; complexity MEDIUM, 0 open product questions after the
  decisions above).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Migration 0004 and digest store, test-first

#### Automated

- [x] 1.1 Red first: new migration and digest store cases fail, other files pass — 91a9531
- [x] 1.2 Green: src/core/db passes — 91a9531
- [x] 1.3 Deliberate breaks (data statement in 0004, composite key, cascade, seen_at and created_at boundaries, no_captions age) go red and are restored — 91a9531
- [x] 1.4 Local gate green (baseline + delta) — 91a9531

#### Manual

- [x] 1.5 [reviewer] 0004 forward-only, no BEGIN/COMMIT, alters no table, section CHECK has post; 48 h window exported not copied; no test opens data/ — impl-review

### Phase 2: Week label, Polish dates and Markdown renderer, test-first

#### Automated

- [x] 2.1 Red first: week and render tests fail, other files pass — 3005dd3
- [x] 2.2 Green: src/core/digest passes — 3005dd3
- [x] 2.3 Deliberate breaks (UTC week, calendar year, single newline, no escape) go red and are restored — 3005dd3
- [x] 2.4 Local gate green (baseline + delta) — 3005dd3

#### Manual

- [x] 2.5 [reviewer] Golden output matches plan § 5 titles and shapes except recorded deviations; reader-facing strings Polish — impl-review

### Phase 3: build-digest command, test-first

#### Automated

- [x] 3.1 Red first: run-build-digest tests fail — f1bb610
- [x] 3.2 Green: run-build-digest tests pass, including the tsx entry point — f1bb610
- [x] 3.3 Deliberate breaks (write after commit, claim invalid, render from eligible, throw on invalid) go red and are restored — f1bb610
- [x] 3.4 Local gate green (baseline + delta) — f1bb610

#### Manual

- [x] 3.5 [reviewer] runBuildDigest writes only root digest/ and root db; no test touches repo data/ or digest/; no stack trace or env value printed — impl-review

### Phase 4: Image proof, docs, follow-ups, live check and seam sweep

#### Automated

- [x] 4.1 ICU in the image observed: docker run node -e prints the Polish range — 7929cff
- [x] 4.2 Image smoke prints the build-digest PASS line and ALL PASSED — 7929cff
- [x] 4.3 Deliberate break (English month regex) fails the smoke and is restored — 7929cff
- [x] 4.4 shellcheck clean — 7929cff
- [x] 4.5 Seam sweep: AGENTS.md command and 0004, one definition per helper, no stale user_version 3, Trigger lines — 7929cff
- [x] 4.6 validate-rule-files.sh PASS — 7929cff
- [x] 4.7 Scope: diff lists only the planned files — 7929cff
- [x] 4.8 Deliberate break (renamed command in AGENTS.md) is caught and restored — 7929cff
- [x] 4.9 Local gate green (baseline + all deltas) — 7929cff

#### Manual

- [x] 4.10 [reviewer] (CI at ship) image log has the build-digest PASS line and ALL PASSED — CI ci-local@9de4319
- [x] 4.11 [reviewer] Live check on a temporary root with a copied database: header and counts quoted, second build added=0, data/ untouched — impl-review
- [x] 4.12 [reviewer] (CI at ship) gate log Test Files passed, none failed — CI ci-local@9de4319
- [x] 4.13 [human] Read the first real digest; decide whether a one-time floor is needed — decyzja właściciela 2026-11-11: bez jednorazowego progu: pierwszy digest obejmuje wszystko od początku zbierania, a przeczytanie go to część aktywacji wysyłki
- [x] 4.14 [human] Confirm or reverse plan § 5 layout deviations and the header range, empty week and held blocked/error definitions — decyzja właściciela 2026-11-11: potwierdzone
