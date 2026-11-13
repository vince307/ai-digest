# Handoff — `item-browse-and-page` (slice S-03)

Phases 1 and 2 are committed (`94b76bf`, `8a3b2ba`). The next agent must not get two things wrong:
- **Row 1.1 stays unticked** (phase 1: classifier/verdict/label cases were never seen red).
- **Phase 3 is `Driver: impl` and runs the full E2E suite**; the seed (`engine-seed.ts`) stores the handle as `source_id`, so extend it as the plan says (channels.json + `UC…e2e` id). `src/core/status/items.fixture.ts` is a vitest-only seed (not imported by product code).

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (p1), `8a3b2ba` (p2), plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` is not set by this run (unchanged: `plan_reviewed`) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/item-browse.ts` (+test) | `createItemBrowseStore(db)`: `rows(cutoff)`, `row(id, cutoff)`, `weeks()`; `BrowseRow`; the only SQL of the slice, never a text column |
| `src/core/db/post-texts.ts` | `PostTextStore.get(itemId)` added |
| `src/core/status/items.ts` (+test) | `readItemList`, `readItem`, `itemExists(env, rawId, now, deps?)`; types `ItemView`, `ItemDetail`, `ItemListOk`, `ItemState` |
| `src/core/status/item-query.ts` (+test) | `parseItemQuery`, `ItemQuery`, `itemIdFromParam`, `PAGE_SIZE` 50, `MAX_QUERY` 200, `TAG_OPTIONS` 20 |
| `src/core/status/items.fixture.ts` | test-only seed: every state, claimed weeks, removed source, `IDS`, `seedMany` |

Contract notes for phase 3: `ItemView.source` is the display label (handle, raw channel id, or blog host), `sourceKey` the `source` filter value (handle or feed URL); `sources` options are `{value,label}`; `weeks` is `{week,count}[]` newest first (filter value `none` is for the UI to add); `empty` is `none|no_items|no_match`; `itemExists` takes the raw (percent-encoded) param; a fragment post has `partial: true`; detail has `summary`, `invalidReason`, `failureReason`, `transcriptStatus`, `text`.

## 3. Verification

| Command | Result |
|---|---|
| RED on stubs (`vitest run` of the 3 new files) | 11 failed (store/query) then 25 failed (status); first assertions: `expected [] to have a length of 15 but got +0`, `expected { stub: true } to deeply equal { Object (q, source, ...) }`, `expected '../x' to be null`, `list is stub` for the status cases. Two cases first passed on a trivially wrong stub (row undefined, identity id); stubs were changed to wrong values and re-run red |
| GREEN | `vitest run` the 3 files: 41 passed; full suite 78 files, 1731 tests passed (baseline after P1: 75 / 1695; +3 files, +36 tests) |
| Break 1: list SQL also selects `t.text`, fold searches it | 1 failed: "never matches JSON key names, and never searches a transcript or a post text" |
| Break 2: page offset `+1` after page 1 | 1 failed: the paging union case (`seen` has fewer rows than `total`: one row lost per boundary, so it counts rows, not pages) |
| Break 3: verdict read from raw JSON, not the validated summary | 4 failed, among them "does not take a verdict from an invalid stored summary" |
| Break 4: `readOnlyHandle` given `openDatabase` as opener | 4 failed (write-refused case via the recorded opener, missing-DB case, busy case, itemExists unknown) |
| Meta-check | Each break restored and `cmp` identical. Break 4 is caught because the test injects an opener and asserts it was the one used (`opened` length 1) and that a write through it is refused `readonly`; swapping the module that opens the file is what turns it red, not the policy alone |
| `pnpm lint`, `pnpm format:check`, `next typegen`, `tsc --noEmit` | OK |
| `git grep -E "SELECT\|prepare\(" -- src/core/status` | only `dashboard.test.ts` (existing tests); no product SQL |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok`, port free |
| E2E | skipped: phase says `Full e2e in phase gate: no` and no `src/app`, `src/proxy.ts`, `tests/e2e` or `playwright.config.ts` edit |

## 4. Next command

`/10x-implement item-browse-and-page phase 3`

## 5. Open

- Row 1.1 unticked (see above); rows 1.6 and 2.8 are `[reviewer]`; manual 5.8 (visual), 5.9 to 5.11, 6.7 (human), 6.6 (reviewer) unchanged.
- Risks carried: the 404 rewrite under `cacheComponents` (P5 probe, else variant B); VPS cold-cache timing.
- A list pass parses every accepted item's summary (2 000 items: well under 250 ms in the test); revisit only if 10 000-item timing matters (P5 manual 5.11).

## 6. Autonomous decisions

1. **Driver stays `tdd`**: the implementation did not exist (no redirect). Would change: nothing.
2. **Test seed in `items.fixture.ts`** (non-test file in `src/core/status/`), shared by three test files. Rejected: copying the seed three times. Would change: a lint or build rule against non-test files there (none hit).
3. **`itemExists` and `readItem` take the raw param** and validate with `itemIdFromParam` themselves, so the proxy (P5) passes the path segment untouched.
4. **Source filter key** is the handle for a video (channel id mapped through `channels.json`, raw id when unknown) and the feed URL for a post; yaml sources plus removed ones are offered.
5. **Search fields**: title, TL;DR, whats_new, for_whom, verdict_reason, highlight notes, tags, folded with `toLocaleLowerCase("pl")`. Would change: the owner wanting a narrower field set.
6. **Manual-confirmation gate, commit message, next-phase prompt** decided in place: committed the planned set only, stopped after phase 2.
