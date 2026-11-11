# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-research` step of run `2026-11-11-s05-s08-s06`. Research is on disk (`research.md`,
`status: complete`); `change.md` is `preparing`; no plan or code yet. The next agent must not use any timestamp as the
"since the previous digest" boundary: research recommends **claim-on-build membership** (`digest_items.item_id`
PRIMARY KEY) and proves on a temporary database that `seen_at`, `published_at` and `summaries.created_at` each lose or
repeat items.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | 2 on the branch: `docs(markdown-weekly-digest): change identity (autonomous run)`, `docs(markdown-weekly-digest): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/markdown-weekly-digest/research.md` | Research: why no timestamp works, claim-on-build membership with case table, experiment on a temporary DB, week label/date range (ISO, Europe/Warsaw, `Intl.formatRange` pl-PL), same-week rebuild rule, "Bez transkryptu" predicate, error containment, format pins (plan § 5), draft migration 0004, 5 proposed phases, open questions |
| `context/changes/markdown-weekly-digest/change.md` | Frontmatter only: `status: new → preparing`, `updated` (by the skill's metadata guard) |
| `context/changes/markdown-weekly-digest/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/markdown-weekly-digest` |
| Draft `0004_digests.sql` + eligibility query on a fresh temporary DB (scratchpad, `better-sqlite3` from the repo; `data/` untouched) | build 1 claims `D (no_transcript), A (summary)`; after late summary B, late premiere C and `INSERT OR REPLACE` of A, claims stay `A,D` and build 2 eligible = `C,B`; second claim of A → `SQLITE_CONSTRAINT_PRIMARYKEY`; week `2026-45` → `SQLITE_CONSTRAINT_CHECK` |
| ISO-week function, Europe/Warsaw (node 22.22.3) | `2027-01-01T05:00Z` → `2026-W53`; `2026-11-08T23:30Z` → `2026-W46`; `2026-11-08T22:30Z` → `2026-W45`; `2027-01-04T05:00Z` → `2027-W01` |
| `Intl.DateTimeFormat("pl-PL", …).formatRange` (ICU 78.2) | `3–9 listopada 2026`, `28 października – 3 listopada 2026`, `29 grudnia 2026 – 2 stycznia 2027` (not run inside the image: inferred from full-ICU official Node builds) |
| `metadata-guard.mjs mark-researched` | `changed: true` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main `6a6e1f7` per contract, not re-measured) |

## 4. Next command

`/10x-plan markdown-weekly-digest`

## 5. Open

- Plan decisions listed in `research.md` "Open Questions": header date range definition and empty-digest behaviour;
  no floor for the first digest (author's DB had 350 items at S-03); `**Nowe:**` layout and empty lines/sections;
  command name (`build-digest` recommended, no `--week`); strip `@` from handles.
- For S-06/S-07 (not this slice): once `digests.sent_at` is set a rebuild must not append; an unsent earlier digest
  keeps its claims when a new week is built — S-06/S-07 decide whether it is sent or folded (test-plan risk #2).
- For S-08: `blocked`/`error` (and summaries that keep failing) are **held**, not listed; S-08 extends the
  `no_transcript` predicate in the digest store's eligible query with the attempt limit.
- Accepted edge: a video claimed under "Bez transkryptu" and later summarised via `transcripts <id>` + `summarise`
  stays listed only as claimed (summary kept in the archive).
- `ON CONFLICT DO UPDATE` in `createSummaryStore` `upsert` stays with follow-up #8 (claims reference `items`, so
  `INSERT OR REPLACE` is harmless for membership).
- Follow-ups out of scope stay open in their archived files (`2026-11-10-video-transcripts` #6,
  `2026-11-10-video-verdict-summary` #8 prompt-side parts, `2026-11-11-observability-fixes` #24, attempt-limit halves
  → S-08).
- Image check for pl-PL `Intl` output (full ICU in `node:22.22.3-bookworm-slim`) belongs to the plan's verification.
- No `DESIGN-GAP` (phase 1 has no UI). No `[human]` rows.

## 6. Autonomous decisions

1. **Research question derived from `change.md` + step prompt, no clarification asked** (skill would ask on
   ambiguity). Would change: a maintainer note narrowing scope.
2. **Membership = claim-on-build (`digest_items.item_id` PK)**. Rejected: timestamp boundary on `seen_at` /
   `published_at` / `summaries.created_at` (each loses or repeats, shown in the experiment); a `digest_week` column on
   `items` (alters an existing table, needs populated-table proof, same semantics). Would change: a requirement that
   membership be fixed at *send* time rather than build time (S-06 may revisit for unsent digests).
3. **Same-week rebuild appends newly ready items and re-renders; never removes a claim.** Rejected: frozen at first
   build (a Wednesday manual build would leave Friday's digest stale with no send yet); full recompute (repeats/loses
   on `--force`). Would change: S-06 setting `sent_at` (then a sent week freezes).
4. **`blocked`/`error` held, not listed under "Bez transkryptu".** Rejected: listing now (claims them and hides a
   later summary; FR-013 says "once, after the limit"). Would change: S-08's attempt limit landing first.
5. **Corrupt summary row → not claimed, logged, counted, exit 1; file still written.** Rejected: render a degraded
   entry (would claim it and never show the fixed summary). Would change: a maintainer preference to show broken
   items.
6. **Include `sent_at` and `'post'` in 0004 now** to avoid a later `ALTER`/table rebuild. Would change: S-06/S-09 owning
   their own migrations by convention.
7. **5 coarse phases** (schema+store, week+dates, renderer, command, docs+live check). Would change: plan-review
   asking to merge week+renderer.
8. Clipboard copy of the next command skipped (unattended run).
