# Handoff — `item-browse-and-page` (slice S-03)

The `/10x-research` step of run `2026-11-13-obsfix3-s02` wrote this handoff. `research.md` answers the step's six
questions (a)–(f), with timings measured on throw-away SQLite files, and proposes six coarse phases. The next agent must
not get two things wrong:
- **Transcript text stays out of the text filter**, and the filter folds Polish case in JS over the title and the
  parsed summary fields. SQL `LIKE` on the raw JSON is wrong: it folds ASCII case only and matches key names.
- **Item ids are already route-safe** (`post-<hex16>` or a YouTube id). The page still decodes the param and validates
  the id, because Next 16 hands params over percent-encoded.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `b7d0a31` (change identity), `4959861` (handoff after `/10x-new`), `16307a3` (research), and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by the `metadata-guard.mjs mark-researched` step) |
| `## Progress` rows remaining | n/a (there is no `plan.md` yet) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-browse-and-page/research.md` | Holds:<br>- answers (a)–(f) with symbol anchors;<br>- the measurement table (2 000 and 10 000 items);<br>- the DESIGN-GAP 1–8 recommendations with the nearest kit copy;<br>- the 6-phase table (driver and e2e flag per phase);<br>- open questions. |
| `context/changes/item-browse-and-page/change.md` | Frontmatter only: status `new` → `preparing`. |
| `context/changes/item-browse-and-page/handoff.md` | This file. |

## 3. Verification

This was a docs-only step, so no gate ran (no product code changed). What this step observed:

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-browse-and-page` |
| Throw-away script `measure.mts` (session scratchpad, run through `tsx` with the sandbox disabled; the DB was built with `openDatabase` in a scratchpad temp dir and read with `readOnlyHandle` + `withReadPass`) | 2 000 items:<br>- list page 4.8 ms<br>- title + summary `LIKE` 5.0 ms<br>- including transcripts 71 ms<br>- JS Polish fold 9.3 ms<br>- detail with transcript 0.1 ms<br><br>10 000 items:<br>- list page 36 ms (cold max 382 ms)<br>- title + summary `LIKE` 32 ms<br>- transcripts 398 ms (max 777 ms)<br>- folding UDF with transcripts 1 270 ms |
| Temp DB dirs | each run removed its own dir. One early failed run left `…/T/s03-measure-*` under the unsandboxed TMPDIR; it was removed by its exact path. `data/` was never touched. |
| `node …/metadata-guard.mjs inspect` then `mark-researched` | `changed: true` |
| Lessons file in the foundation folder | absent; none applied |

Nothing was broken on purpose in this step: no test or code changed.

## 4. Next command

`/10x-plan item-browse-and-page`

## 5. Open

**Corrections to `change.md` for the plan:**
- Claim row 9 (ids containing `/`, `:`, `?`) is contradicted by `src/core/collect-blogs.ts` `postId`.
- Video `source_id` is the channel id. Its handle comes only from `data/channels.json` (`summarise/input.ts`
  `channelLabels`). That module is not portal-bundle-safe, so it must move beside `summarise/blog-label.ts`.

**Open questions for the plan to settle** (research § Open Questions):
- 404 status vs Suspense streaming under `cacheComponents: true`. Check existence outside Suspense, or accept a 200
  not-found UI. Verify in the detail phase.
- Next's param re-encoding (`getParamValue` in `node_modules/next/dist/shared/lib/router/utils/get-dynamic-param.js`)
  was read from source, not run. Pin it with a test.
- The absolute VPS timing is unmeasured. The unit timing test needs a generous bound (< 250 ms suggested).

**DESIGN-GAPs** (copy proposed in research § (d)):
- 1 filters/count;
- 2 waiting row;
- 3 partial post;
- 4 transcript states;
- 5 `verdict_reason` and timestamp links;
- 6 pager;
- 7 busy/unavailable/404/not-configured;
- 8 no thumbnail or embed.

All of them, and S-02's row 5.10, are pending owner acceptance.

**Follow-ups to record in the plan** (Trigger lines):
- Transcript full-text search. Trigger: the owner asks, or accepted items exceed 5 000. Then an FTS engine migration
  with a tolerance answer.
- Thumbnails/embed. Trigger: the owner asks for previews. It would need a referrer exception and a CSP decision.

**Follow-up #7** (S-02) is in scope: research § (e), the `classifyVideo`/`classifyPost` extraction from
`DigestStore.eligible` and `src/core/status/verdict.ts`.

## 6. Autonomous decisions

1. **Text filter.**
   - Chosen: JS `toLocaleLowerCase("pl")` substring over the title and the parsed summary fields.
   - Rejected: SQL `LIKE` on `summaries.json`, because it folds ASCII case only and matches JSON keys.
   - Why: 9 ms per year (63 ms at 5×), and Polish-correct.
   - Would change if: accepted items grow past about 20 000 (fold cost about 250 ms), which makes SQL pre-filtering
     worth it.
2. **Transcripts out of the text filter.** This confirms `change.md` decision 4.
   - Why: 71 ms per year now, but 398–777 ms at 5×, and 1.27 s with Polish folding. That is not "well under 1 s"
     over the product's life.
   - Would change if: the owner asks for full-text search (then FTS through an engine migration, an owner decision),
     or if the plan accepts ASCII-only folding for transcripts with a size trigger.
3. **No index or migration.** This confirms `change.md` decision 2: every structured filter takes ≤ 36 ms at 5×.
   - Would change if: a measured server pass goes over 1 s.
4. **Route `/items/[id]` with decode, validate and `notFound()`; no catch-all.**
   - Why: ids are `[A-Za-z0-9_-]`, and Next re-encodes params.
   - Would change if: a new id shape appears (a `postId` change).
5. **No remote thumbnail or embed.** This confirms `change.md` decision 5.
   - Why: Caddy's `Referrer-Policy no-referrer`, no CSP, the owner's IP sent to Google, and no network in E2E.
   - Would change if: the owner wants previews and accepts the third-party request.
6. **Waiting/held items are listed** with a fourth row variant under „Bez werdyktu” (DESIGN-GAP 2).
   - Why: they are accepted items, and the kit rule says "Missing/error content must not become `skip`".
   - Would change if: the owner wants terminal items only.
7. **Six phases, with the list UI split in two** (rows, then filters) so that no phase adds more than about 3 new
   components. Phase 1 has the full e2e gate because it changes the dashboard counts code (S-02 plan-review F1
   precedent).
   - Would change if: the plan merges the seed extension earlier for visual checks (research allows moving it to
     phase 3 as test data).
8. **No `AskUserQuestion`.** The scope came from `change.md` and the step prompt (contract rule 1).
