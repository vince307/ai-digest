# Handoff — `item-browse-and-page` (slice S-03)

Written by the `/10x-new` step of run `2026-11-13-obsfix3-s02`. The change folder holds only `change.md` (identity,
roadmap-claim table, kit binding, DESIGN-GAPs, follow-up takes, autonomous decisions). The next agent must not get this
wrong: the portal reads `ai-digest.db` only through `src/core/db/read-only.ts` (`readOnlyHandle` + `withReadPass`), no
migration, and every new query is a store method in `src/core/db/`, never SQL in `src/app/`.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `b7d0a31` (change identity), this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-browse-and-page/change.md` | identity; 13-row "roadmap claim / repo now / correction" table; migration answer (none); text-filter approach; kit binding (DESIGN.md Items list + Item detail, SCREENS.md item variants, `ItemsSketch`, `ItemRow`, `VerdictBadge`, `TagChip`, `Input`, `FilterSelect`); DESIGN-GAPs 1–8; performance notes; follow-up table; owner-decision note; autonomous decisions 1–10 |
| `context/changes/item-browse-and-page/handoff.md` | this file |

## 3. Verification

Docs-only step; no gate run (no code changed). Observed in this step:

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-browse-and-page` |
| uniqueness check `context/changes/item-browse-and-page`, `context/archive/*item-browse-and-page` | none existed |
| `grep -rn 'Trigger:' context/archive/*/follow-ups/review-fixes.md` for S-03 / item list | 8 hits, all tabled in `change.md` (1 in, 7 out) |
| `grep sourceId src/core/collect.ts src/core/collect-blogs.ts` | videos `entry.channelId`, posts the feed `url` — basis for claim row 7 |
| lessons file in the foundation folder | absent; none applied |

## 4. Next command

`/10x-research item-browse-and-page`

## 5. Open

Research questions (from `change.md`):
- Map `items.source_id` (channel id / feed URL) to the `sources.yaml` key and label (`loadSources`, `blogLabel`); removed sources.
- Post ids containing `/`, `:`, `?` in `/items/[id]` (Next 16 param decoding, `node_modules/next/dist/docs/01-app/`); round-trip test shape.
- Store read methods: list with filters (source, verdict incl. „bez werdyktu”, digest week incl. unclaimed, text, tag) and paging; item detail; `PostTextStore` `get`; reuse of `DigestStore.entries` vs a new query.
- Text filter cost: escaped `LIKE` over `items.title` + `summaries.json` on a year-sized synthetic DB; transcript/post text scan cost; Polish case folding.
- Thumbnail/player origin (DESIGN-GAP 8, Autonomous decision 5): no CSP in the repo; default no third-party request.
- Which waiting/held items are listed and how (DESIGN-GAP 2).
- Pass time < 1 s and phone layout proof.

Follow-up in scope: run-and-source-status #7 — shared verdict classification in `src/core/status/` (`readEngineStatus` counts loop and `tests/e2e/support/engine-expected.ts`).

DESIGN-GAPs 1–8 in `change.md`; S-02 DESIGN-GAP copy (its row 5.10) still pending owner acceptance — reused, not accepted.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` 1–10 (each with chosen, rejected, why, what would change it). In short:
next step `/10x-research` (step prompt); no migration (read-only v8; would change if LIKE over summaries > 1 s on a
year-sized DB); „Tydzień” = digest claim week, unclaimed grouped (would change if the owner means publication week);
text filter = title + summary JSON, transcripts out by default (would change on measured cost); no third-party
thumbnail/embed by default (would change if research finds a safe, cheap option); accepted items only; tag filter in if
cheap; follow-up #7 in; no roadmap status edit (precedent); title from the roadmap outcome.
