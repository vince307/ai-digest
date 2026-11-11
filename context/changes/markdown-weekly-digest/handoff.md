# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-new` step of run `2026-11-11-s05-s08-s06`. The change folder exists with `change.md` (status
`new`); no research, plan or code yet. The next agent must not use any single timestamp (`seen_at`,
`published_at`, `summaries.created_at`) as the "since the previous digest" boundary without proving it against
the lost-item and repeated-item cases listed in `change.md`.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | 1 on the branch: `docs(markdown-weekly-digest): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/markdown-weekly-digest/change.md` | Change identity: binding format sections (plan § 5, FR-009, US-01), migration expectation, roadmap-claim correction table, triggered follow-ups with scope, autonomous decisions |
| `context/changes/markdown-weekly-digest/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/markdown-weekly-digest` |
| `grep -rn 'Trigger:.*(S-05\|markdown-weekly-digest)' context/archive/*/follow-ups/review-fixes.md` | 8 items found, all listed in `change.md` |
| `ls src/core/db/migrations` | `0001_items.sql`, `0002_transcripts.sql`, `0003_summaries.sql` → next is `0004` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main `6a6e1f7` per contract, not re-measured) |

## 4. Next command

`/10x-research markdown-weekly-digest`

## 5. Open

- Research questions for the boundary (see `change.md` "Roadmap claims checked"): `resolvePending` in
  `src/core/db/items.ts` keeps the first `seen_at`; `createSummaryStore().save` in `src/core/db/summaries.ts`
  uses `INSERT OR REPLACE` (rewrites `created_at` on `--force`); transcript retry rules in
  `src/core/db/transcripts.ts` decide when a video lands in "Bez transkryptu".
- Rebuilding the same week must reproduce the same membership (idempotency for S-06 re-send and S-07 rerun).
- Command name for the build (plan § 2 reserves `digest` for the full run, S-07) — decide in the plan.
- Follow-ups out of scope stay open in their archived files: `2026-11-10-video-transcripts` #6,
  `2026-11-10-video-verdict-summary` #8 (prompt-side parts), `2026-11-11-observability-fixes` #24, the attempt-limit
  halves of `2026-11-07-first-video-fetch-review` #2 and `2026-11-11-observability-fixes` #23 (→ S-08).
- No `DESIGN-GAP` (phase 1 has no UI). No `[human]` rows yet.

## 6. Autonomous decisions

Recorded in full in `context/changes/markdown-weekly-digest/change.md` `## Autonomous decisions`:
1. Next step `/10x-research` (fixed by the step prompt) instead of the skill default `/10x-plan` — would change if
   research already existed.
2. Polish title matching the roadmap heading — would change with an English-title convention.
3. Migration expected (additive `0004`, `digests` + membership table) — would change if research proves a
   lossless, repeat-free query over existing columns, including a same-week rebuild.
4. Follow-up scope split (digest-reader side in, writer side out) — would change if the plan edits
   `src/core/summarise/` or `channel-cache.ts`.
5. Clipboard copy of the next command skipped (unattended run; nothing reads the clipboard).
