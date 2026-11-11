# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-11-s05-s08-s06`. Phase 1 (migration 0004 and digest store) is
committed `91a9531`; Progress rows 1.1–1.4 ticked, 1.5 is `[reviewer]` and left. The next agent starts Phase 2
(week label, Polish dates, Markdown renderer) test-first; `DigestEntry` and `Section` types are exported from
`src/core/db/digests.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | 5 docs commits + `91a9531` feat Phase 1, plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 25 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/migrations/0004_digests.sql` | `digests`, `digest_items` (item_id PRIMARY KEY, CASCADE, section CHECK incl. `post`), index |
| `src/core/db/digests.ts` | `createDigestStore`: `eligible`, `saveDigest`, `claim`, `entries`; types `Section`, `HeldReason`, `DigestEntry` |
| `src/core/db/digests.test.ts` | eligibility, held reasons, lost L1–L4, repeated R1–R4, saveDigest, entries |
| `src/core/db/db.test.ts` | user_version 4 cases, new populated-v3 proof with `foreign_keys = ON` constraint cases |
| `src/core/db/transcripts.ts` | `NO_CAPTIONS_WINDOW_MS` now exported (only change) |
| `src/core/run-fetch.test.ts` | tsx entry-point case `user_version` 3 → 4 (stale assertion found by the full suite) |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `digests.ts` with wrong values, no 0004) | 21 failed; first assertions: `expected 3 to be 4` (fresh open), `expected [] to deeply equal [ 'v0' ]` (L1), `expected { ready: [], invalid: [], …(1) } to deeply equal { ready: [ { id: 'v1', …(1) } ], …(2) }` |
| GREEN `vitest run src/core/db` | 4 files, 60 passed (one test-side fix: the `2026-46` CHECK case moved to the `digests` insert, where the CHECK lives) |
| Break (a) data statement in 0004 | red: populated-v3 proof only; fresh-open stayed green (it has no items) |
| Break (b) composite key `(week, item_id)` | red: populated-v3 proof (second-week claim) and R4 |
| Break (c) drop CASCADE | red: populated-v3 proof (delete of the item) |
| Break (d) `seen_at > last built_at` | red: L1, L2 (also L3, L4, R1–R4: the replaced query lists nothing) |
| Break (d2) `summaries.created_at > last built_at` | red: R1 (also L2–L4, R2–R4, entries cases; blunt replacement) |
| Break (e) no_captions age condition off | red: "holds a no_captions video younger than 48 h" |
| All breaks restored | `git status` showed only the intended files; `src/core/db` 60 passed |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` (sandbox off) | baseline 34 files + 1 = 35 files passed; 671 tests passed (baseline 652 per ci-local: +19 net) |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | no complaints at edit or end of turn |

## 4. Next command

`/10x-tdd markdown-weekly-digest phase 2`

## 5. Open

- Rows left: 1.5 `[reviewer]` (0004 forward-only etc.; impl-review), all of Phases 2–4, the CI `[reviewer]` rows
  4.10/4.12 and `[human]` 4.13/4.14.
- Phase 2 renderer takes `DigestEntry` from `src/core/db/digests.ts` (`summary: {ok,summary}|{ok:false,reason}|null`).
- Phase 3 must call `saveDigest` before `claim` (FK on `digests.week`) inside `db.transaction(fn).immediate()`.
- Known risks in plan.md unchanged; no `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **Mixed phase**: TDD the store; `0004_digests.sql` and the one-word `export` of `NO_CAPTIONS_WINDOW_MS` written inline
   (scaffolding; the proof test leads it anyway). Phase keeps `Driver: tdd`. Would change: nothing.
2. **Manual gate, commit message, next-phase and dirty-paths prompts** decided in place: committed the planned set
   only (code, tests, plan.md, change.md), stopped after the phase.
3. **Stale assertion fixed**: `src/core/run-fetch.test.ts` hard-coded `user_version=3` (the plan listed only
   `db.test.ts`); updated to 4 as a direct consequence of 0004. Would change: none.
4. **Test-side fix of the plan's contract**: week `2026-46` CHECK is a `digests` constraint (a `digest_items` insert
   hits the FK first), so it is asserted on the `digests` insert.
5. **`invalid` is checked before the transcript status**: a stored summary row wins over transcript state (a summary
   with a later non-ok transcript is still `summary`/`invalid`). Would change: a reviewer preferring transcript-first.
