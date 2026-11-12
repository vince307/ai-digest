# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-tdd phase 3` step of run `2026-11-12-source-health-fixes`: Phase 3 committed as 3d983bc.
The next agent must not get wrong: `postId` now takes `(entry, feedUrl)`; `BlogReport` ok has `twins`; the per-feed line ends ` twins=<n>`.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes` |
| Commits | `63cc6a6` (P1), `3409d8b` (P2), `3d983bc` (P3) and the handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` (not touched by this step) |
| `## Progress` rows remaining | 22 (3.1-3.4 ticked; 3.5 is `[reviewer]`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/blogs/feed.ts` | `FeedEntry.enclosure` (RSS `<enclosure>`, Atom `rel="enclosure"`) |
| `src/core/collect-blogs.ts` | `postId(entry, feedUrl)`, twin rule (`isTwin`), `twins` counter, `post=<id> incomplete detail="..."` lines before the feed line |
| `src/core/summarise/input.ts` | `buildPostMessage` title and URL one line + `neutralisePost` (`buildUserMessage` untouched, video twin deferred) |
| `src/core/blogs/recordings/rss-twins.xml` | neutral twin fixture (2 twin pairs, 1 lone enclosure, 1 enclosure 25 h apart) |
| tests | `feed.test.ts` (2), `collect-blogs.test.ts` (twins 2, postId 2, detail 2), `input.test.ts` (1) |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, no code) | `AssertionError: expected [ undefined, undefined, ...(5) ] to deeply equal [ Array(7) ]` (enclosure); `expected 'post-6b86b273ff34fce1' to be 'post-2c5556e27804920e'` (postId scope); `expected [] to deeply equal [ Array(1) ]` (detail line); `expected [ 'Tytuł: Real' ] to deeply equal [ Array(1) ]` (input); `expected { ...(9) } to have property "twins" with value 2` (twins) |
| GREEN | blogs, collect-blogs, run-fetch, summarise: 9 files, 144 passed |
| Break 1: every guid feed-scoped | red (pinned-id tests), restored |
| Break 2: every enclosure item dropped | red (both twins tests), restored |
| Break 3: detail line for complete posts | red (both detail tests), restored |
| Break 4: raw title in header | red (input header test), restored. Meta: only the title was broken; the URL half is asserted by the same test |
| `pnpm lint` / typecheck | OK / OK |
| `vitest run --passWithNoTests` (sandbox off) | 51 files, 1166 tests passed (baseline 50 / 1133; after P2 1157; P3 delta +9, no new test file) |
| `pnpm build` | OK |
| e2e | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd source-health-and-blog-fixes phase 4`

## 5. Open

- Manual rows: `[reviewer]` 1.5, 2.5, 3.5; `[human]` 4.7, 5.11, 5.12; CI-at-ship 4.6, 5.9, 5.10.
- "Feed of only twins is not empty" is covered by the `empty: null` assertion in the twins test; `run-fetch.test.ts` unchanged (detail and twins lines pass through the same `log`).
- Residual from research: an enclosure item collected a run before its article is stored (rare).

## 6. Autonomous decisions

- **Driver stayed `tdd`.** No stubs needed: the new cases failed on assertions against the old code.
- **Commit set:** six source/test paths plus the fixture; plan Progress and this handoff in separate docs commits.
- **Mid-phase slip fixed:** a replace briefly also edited `buildUserMessage` (video); reverted before the commit, the diff shows only `buildPostMessage`.
- **No manual gate pause, next-phase question:** stop after this phase.
- Deliberate breaks restored from saved copies, never `git checkout`.
