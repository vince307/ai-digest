# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-tdd failed-item-retries phase 3` step of autonomous run `2026-11-11-s05-s08-s06`. Phases 1–3 are
done test-first and committed (`dd81c5a`, `a47abc2`, `6252f96`); phase 4 is untouched. The next agent (Phase 4) must keep
one `ATTEMPT_LIMIT` and must not touch `agent.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | phase 1 `dd81c5a`, phase 2 `a47abc2`, phase 3 `6252f96` (plus docs commits for handoff and sha suffixes) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 16 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-summarise.ts` | `summariseOne` records a per-item failure via `store.recordFailure` (skipped for `auth`/`limit`), returns `attempts`; prints `video=<id> exhausted failures=<n>` at `>= ATTEMPT_LIMIT` (batch stdout, single id stderr); header `… no_transcript=X exhausted=N`; summary `summarise: ok=… failed=… exhausted=<new this batch>` |
| `src/core/run-summarise.test.ts` | new `describe("stored failures")` (6 cases); existing header/summary assertions updated for `exhausted=` |
| `context/changes/failed-item-retries/plan.md` | Progress 3.1–3.4 ticked with sha; 3.5 left for the reviewer |

## 3. Verification

| Command | Result |
|---|---|
| RED (no stub needed: the store methods already exist; only the runner lacked the behaviour) | 7 failed: `expected undefined to match object { attempts: 1, reason: 'bad output' }` (failure row not recorded), `expected 'summarise: 1 videos waiting no_transc…' to be …` (header lacks `exhausted=`), `expected [ …(4) ] to include 'summarise: ok=1 failed=1 exhausted=0'` |
| GREEN | `vitest run src/core/run-summarise.test.ts`: 23 passed (incl. tsx entry point) |
| Break a: record before the `limit`/`auth` check | red: `never records a usage or rate limit or an auth failure` (meta-check: the test reads the table, so it proves "never counted", not "stopped"); restored |
| Break b: no `recordFailure` in single-id mode | red: `a single-id failure is recorded; an exhausted video is still summarised by id…`; restored |
| Break c: exhausted line at `> ATTEMPT_LIMIT` | red: `records each failed batch attempt, announces exhaustion on the third…`; restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files (baseline 38, +0); 739 tests passed (phase 2 end 733, +6) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |

## 4. Next command

`/10x-tdd failed-item-retries phase 4`

## 5. Open

- `[reviewer]` rows 2.5 and 3.5 not ticked. `[human]` rows 4.11 (limit 3), 4.12 (429 stop, never counted), 4.13 (digest wording).
- Risks O1, O2 and the Phase 4 bookkeeping as in `plan.md` `## Known risks`.
- `save` throwing inside `summariseOne` (bad verdict CHECK) is not counted as a summary failure; it propagates as before.
  `run-summarise.ts` `summariseOne`; a follow-up if it shows in real logs.
- The `skipped reason` path (`findInput` rejects) records nothing; pinned for the single-id path only (a batch cannot reach such a video).

## 6. Autonomous decisions

1. **TDD gate**: the runner had no failure recording; driver stays `tdd`, no redirect.
2. **Manual gate, commit message, dirty paths, next-phase prompts** decided in place: planned set only, proposed
   message, stop after Phase 3.
3. **No RED stub**: store methods from Phase 2 already exist, so RED is an assertion failure with the current runner.
4. **Streak test adapted**: with a seeded failure on the oldest video, the three never-tried videos fail first and the
   failed one stays untried (`not_tried=1`); the plan's "newer one tried first" is asserted that way.
   Would change: a plan wanting the stop line to name the untried id.
5. **Exhausted line on single id goes to stderr** (like the other single-id status lines); batch uses stdout.
   Would change: a reader parsing single-id output on stdout.
