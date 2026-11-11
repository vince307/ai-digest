# Markdown weekly digest (S-05) — Plan Brief

> Full plan: `context/changes/markdown-weekly-digest/plan.md`
> Research: `context/changes/markdown-weekly-digest/research.md`

## What & Why

The author runs `pnpm run build-digest` and gets `digest/<YYYY>-W<ww>.md`: everything that became ready since the
previous digest, labelled with the ISO week of the build (Europe/Warsaw), headed with the actual date range, grouped
watch / skim / skip / no transcript (PRD FR-009, US-01 Markdown half). The main risk is the boundary "since the
previous digest": an item must never be lost or repeated, and one item's error must never stop the build.

## Starting Point

Videos, transcripts and verdict summaries are stored in SQLite (`items`, `transcripts`, `summaries`, migrations
0001–0003). Nothing records that a digest was built or what it contained, and every existing timestamp loses or
repeats items as a boundary (research).

## Desired End State

One command writes the week's Markdown file from stored data only and records membership; a rebuild in the same week
appends newly ready items; a corrupt summary is skipped, logged and counted while the file is still written (exit 1).
The image renders Polish dates. A live run on a copy of the author's database shows the header and counts.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Boundary | Claim per item: `digest_items.item_id` PRIMARY KEY | Schema-level "one item, one digest"; ready-but-unclaimed lands next time | Research |
| Ready | Valid summary → verdict section; `unavailable` / `age_restricted` / `no_captions` > 48 h → Bez transkryptu | Mirrors the transcript retry set | Research |
| `blocked` / `error` | Held and counted, not listed | FR-013: listed once after the attempt limit (S-08) | Research |
| Week label | ISO week-year of the Warsaw date of the build | FR-009 "tydzień wysyłki"; year-boundary safe | Research |
| Header range | Min–max Warsaw publication date of listed items; empty → build date | "Faktyczny zakres" of the content | Plan |
| Empty week | File still written (`0 nowych`, `Brak nowych pozycji…`) | A silent Friday looks like a failure | Plan |
| First digest | No floor | FR-009 literal; age filter bounds it | Plan |
| Layout | Blank lines between fields, `Nowe` joined by `; `, empty sections omitted, fixed count form | Pin's consecutive lines merge into one paragraph | Plan |
| Command | `build-digest`, no arguments | `digest` is the S-07 full run; `send <week>` is S-06 | Plan |
| Handles | Strip leading `@`; unknown channel → raw id | Matches the pin; never stops the build | Plan |
| Corrupt summary | Not claimed, logged, exit 1, file written; claimed-then-corrupt → link "streszczenie nieczytelne" | Never lose, never stop | Research + Plan |
| Atomicity | Claim → render → atomic write inside one SQLite transaction | Failed write leaves no claim | Research |

## Scope

**In scope:** migration 0004 (`digests`, `digest_items`), digest store, ISO week + Polish dates, renderer, the
`build-digest` command, image smoke check, `AGENTS.md`, follow-ups, live check on a copied database.

**Out of scope:** e-mail/HTML/`sent_at` writes (S-06), full chained run (S-07), attempt limit (S-08), blogs (S-09),
`--since`/`--week`, edits to `src/core/summarise/**` or `summaries.ts`.

## Architecture / Approach

`createDigestStore` (eligible / held / invalid, saveDigest, claim, entries) → pure `isoWeek` / `polishRange` /
`renderDigest` → `runBuildDigest` wraps them in one transaction with `writeFileAtomic` and returns 0/1/2.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Migration 0004 + digest store (tdd) | Membership schema, proof on populated v3, lost/repeated tests | Boundary bug hidden by weak tests |
| 2. Week, dates, renderer (tdd) | Golden Markdown, ISO week at edges | Time zone / week-year mistakes |
| 3. `build-digest` command (tdd) | Transaction (`.immediate()`), containment, exit codes, concurrent builds, tsx entry | Write/commit ordering |
| 4. Image proof, docs, follow-ups, live check, seam sweep (impl) | Polish header in the image, AGENTS.md, follow-ups for S-06/S-08, live counts | ICU missing in the image; writing to `data/` by mistake |

**Prerequisites:** S-04 done (summaries stored); Docker for Phase 4; a readable `data/ai-digest.db` to copy.
**Estimated effort:** ~4 agent sessions, one per phase (plan-review merged the image phase into the docs/live phase).

## Open Risks & Assumptions

- First digest may be long (no floor) — `[human]` row decides.
- Unsent earlier digest keeps its claims; S-06 decides send-or-fold.
- A `no_transcript` item later summarised stays listed only as claimed (summary kept in the archive).

## Success Criteria (Summary)

- No item lost or repeated across builds, proven by named tests on a real temporary database.
- One corrupt item never stops the build; the file is always written unless the database or the write fails.
- `[human]`: the first real digest reads well as a Friday decision list; layout deviations confirmed or reversed.
