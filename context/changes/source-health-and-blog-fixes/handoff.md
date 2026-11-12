# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-tdd phase 1` step of run `2026-11-12-source-health-fixes`: Phase 1 committed as 63cc6a6 (source
memory recorded by `fetch`). The next agent must not get wrong: the `blogs:` line now ends ` empty=<n>` (every
test asserting the whole line moved), and Phase 2 adds the reader to `src/core/db/source-health.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes` |
| Commits | plan-review state plus `63cc6a6` (feat, Phase 1) and the handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` (unchanged by this step; see §6) |
| `## Progress` rows remaining | 30 (Phase 1 rows 1.1-1.4 ticked with 63cc6a6; 1.5 is `[reviewer]`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/migrations/0008_source_health.sql` | the `source_health` table |
| `src/core/db/source-health.ts` | `createSourceHealthStore(db).record(checks, now)`, `SourceCheck` (Phase 2 adds `failing(prev)`) |
| `src/core/db/source-health.test.ts` | store tests (5) |
| `src/core/collect-blogs.ts` | `BlogReport` ok gains `empty`; warn `<url>: empty: <cause>` |
| `src/core/run-fetch.ts` | `sourceChecks`, record before `db.close()`, ` empty=<n>`, exit 1 for empty alone, exit 2 on record failure |
| tests | `db.test.ts` (0008 proof, version bumps), `collect-blogs.test.ts` "empty feeds", `run-fetch.test.ts` (4 new, empty=0 on blogs lines) |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, 0008/store stub) | `AssertionError: expected 7 to be 8` (fresh open user_version); `expected undefined to be 'no entries'` (collect-blogs); `expected +0 to be 1` (empty feed exit) |
| GREEN | `vitest run src/core/db src/core/collect-blogs.test.ts src/core/run-fetch.test.ts`: 7 files, 164 passed |
| Break 1: empty feed counted as failed in the `blogs:` numerator | red (`counts an empty feed as ok…`), restored. Meta: the whole `blogs:` line is asserted, so the numerator is proven |
| Break 2: prune removed | red (`prunes sources…`, `drops the row of a source removed…`), restored |
| Break 3: `problem_since` reset on a switch (`excluded.problem_since`) | red (`keeps problem_since across … switch`), restored |
| Break 4: 0008 file deleted | red (6+ store, user_version and proof tests), restored |
| `pnpm lint` | OK |
| typecheck (`next typegen` + `tsc --noEmit`) | OK |
| `vitest run --passWithNoTests` (sandbox off) | 51 files, 1146 tests passed (baseline 50 files / 1133, delta +1 file, +13 tests) |
| `pnpm build` | OK |
| e2e | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd source-health-and-blog-fixes phase 2`

## 5. Open

- Manual rows: `[reviewer]` 1.5 (and 2.5, 3.5); `[human]` 4.7, 5.11, 5.12; CI-at-ship 4.6, 5.9, 5.10.
- An attribute-less `<rss></rss>` (parser yields an empty string) still fails as "not an RSS/Atom feed"; only
  `<rss …>` without `<channel>` is reported empty. Acceptable; noted for the reviewer.
- Carried risks and Phase 5 follow-ups as in the plan-review handoff (rollback image older than 0008; twin-rule
  gap; follow-ups list).

## 6. Autonomous decisions

- **Driver stayed `tdd`.** No mixed phase; migration SQL and wiring were written as the GREEN step.
- **Commit set:** the eight planned paths only; subject `feat(...)` (production code dominates), Polish body.
- **No manual gate pause, next-phase question:** stop after this phase per the step prompt.
- **`change.md` status left at `plan_reviewed`** (not touched; the orchestrator owns status). Would change: a
  contract line requiring `implementing`.
- A first break attempt used `git checkout` on an uncommitted file and lost it; restored from a backup copy before
  anything was committed (no effect on the commit).
