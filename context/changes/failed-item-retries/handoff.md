# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-tdd failed-item-retries phase 2` step of autonomous run `2026-11-11-s05-s08-s06`. Phases 1 and 2
are done test-first and committed (`dd81c5a`, `a47abc2`); phases 3–4 are untouched. The next agent (Phase 3) records
summary failures through `SummaryStore.recordFailure`, never for limit/auth outcomes.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | phase 1 `dd81c5a`, phase 2 `a47abc2` (plus docs commits for handoff and sha suffixes) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/migrations/0005_summary_failures.sql` | new: table `summary_failures` (PK + FK `ON DELETE CASCADE` to items, `attempts >= 1` CHECK) |
| `src/core/db/summaries.ts` | `recordFailure`, `failure`, `countExhausted`; `save` is an upsert plus failure delete in one transaction; `waiting` excludes `attempts >= ATTEMPT_LIMIT`, orders by failures then `published_at`, `id`; reason via `sanitizeDetail(…, 500)` |
| `src/core/db/db.test.ts` | user_version 4 to 5; new populated-v4 proof (`applies 0005 to a populated v4 database…`) |
| `src/core/db/summaries.test.ts` | new `describe("summary failures")` |
| `src/core/run-fetch.test.ts` | tsx entry point user_version 5 |
| `context/changes/failed-item-retries/plan.md` | Progress 2.1–2.4 ticked; 2.5 left for the reviewer |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub store: `recordFailure` 0, `failure` undefined, `countExhausted` -1; no 0005) | 11 failed: `expected 4 to be 5` (fresh open), `expected +0 to be 1` (populated v4: `migrate` applied 0 migrations; also recordFailure), `expected -1 to be 2` (countExhausted), `expected [ 'b', 'c', 'v1', 'a' ] to deeply equal [ 'v1', 'a', 'b' ]` (waiting); the other 35 files green |
| GREEN | `vitest run src/core/db`: 74 passed |
| Break a: data INSERT appended to 0005 | red only the populated-v4 proof; fresh open stayed green (meta-check: the proof sees data); restored |
| Break b: drop `ON DELETE CASCADE` | red: populated-v4 proof (cascade assertion); restored |
| Break c: `attempts >= 0` | red: populated-v4 proof (attempts 0 case); restored |
| Break d: failure delete before and outside the transaction | red: `a save whose upsert throws leaves the failure row`; restored |
| Break e: `<= ?` in `waiting` | red: the waitingForSummary failures case; restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files (baseline 38, +0); 733 tests passed (phase 1 end 724, +9) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |

Note: a first run inside the sandbox failed the tsx entry-point tests (network); they pass with the sandbox off.

## 4. Next command

`/10x-tdd failed-item-retries phase 3`

## 5. Open

- `[reviewer]` row 2.5 not ticked. `[human]` rows 4.11 (limit 3), 4.12 (429 stop, never counted), 4.13 (digest wording).
- Risks O1, O2 and the Phase 4 bookkeeping as in `plan.md` `## Known risks`.
- `save` now throws on a bad verdict inside a transaction (CHECK), leaving the failure row; Phase 3 should treat a
  `save` throw as a summary failure only if the plan says so.

## 6. Autonomous decisions

1. **TDD gate**: no `summary_failures` table or store methods existed; driver stays `tdd`, no redirect.
2. **Manual gate, commit message, dirty paths, next-phase prompts** decided in place: planned set only, proposed
   message, stop after Phase 2.
3. **Stub for RED**: store methods stubbed with wrong values so failures are assertions.
4. **Reason scrubbing** reuses `sanitizeDetail(reason, 500)` from `transcripts/types.ts` (one line, userinfo
   hidden, quotes turned to apostrophes). Would change: a wish to keep double quotes in stored reasons.
5. **Populated-v4 proof deletes the `digest_items` claim before the item** because `digest_items` is
   `ON DELETE CASCADE` too but the proof asserts the three tables listed in the plan; the claim row is deleted first
   only to keep assertions simple. Would change: a reviewer wanting the claim's cascade asserted as well.
