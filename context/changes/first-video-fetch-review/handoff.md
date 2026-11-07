# Handoff — `first-video-fetch-review` (slice non-roadmap fix)

Written by the `/10x-tdd` step for Phase 1 (store and filter hygiene). Phase 1 is committed (`c5a2796`) and green; Phases 2 and 3 are untouched. The one thing the next agent must not get wrong: `lookupLengths` still seeds every requested id with `"unknown"` (Phase 2 changes that to a Map miss), and Phase 2 must update the old-behaviour tests named in §5.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch-review`, cut from `main` at `e73e5a8` |
| Commits | plan-review state plus `c5a2796` (`test(first-video-fetch-review): higiena sklepu i filtra (p1)`) and this step's docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`); Phase 1 rows 1.1–1.6 ticked with `c5a2796` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/youtube/client.ts` | `playlistSchema`: `publishedAt` and `videoPublishedAt` are `z.iso.datetime()`; `lookupLengths` returns `{ seconds: 0 }` for a parsed zero of a `none` broadcast |
| `src/core/filter.ts` | `isTooOld` throws on an unparseable date |
| `src/core/db/items.ts` | `resolvePending` returns `boolean`; `knownIds` uses one prepared `json_each` statement |
| `src/core/collect.ts` | `report.resolved` counts only when `resolvePending` returned true |
| `src/core/youtube/client.test.ts`, `filter.test.ts`, `db/db.test.ts`, `collect.test.ts` | New tests (below) and the changed `zero` assertion |
| `context/changes/first-video-fetch-review/plan.md` | Progress rows 1.1–1.6 ticked |
| `context/changes/first-video-fetch-review/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch-review` |
| First RED (sandbox disabled), 11 failures | quoted assertion: `AssertionError: expected undefined to be true` at `store.resolvePending("p", 600, "accepted")` (db.test.ts); `expected 1 to be +0` for `report.resolved` (collect.test.ts); `expected 'ok' to be 'failed'` for the malformed `publishedAt` channel; `expected [Function] to throw an error` for `isTooOld("not-a-date", …)`; 6 schema cases red; the `PT0S` case red. No stub needed: every symbol existed. |
| GREEN / REFACTOR | After the four production edits everything passed; the one failure left was my own over-narrow assertion (see §6), fixed in the test. `knownIds` tests passed already (behaviour-preserving refactor, not a RED). |
| `pnpm lint` | OK |
| `pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 97 tests in 8 files (baseline 85 in 8, +12) |
| `pnpm build` | OK |
| E2E | Skipped: E2E=off, `Full e2e in phase gate: no` |
| Deliberate break 1 | `publishedAt`/`videoPublishedAt` loosened to `z.string()`: 7 tests red (6 schema cases and the malformed-date `collect` test), restored |
| Deliberate break 2 | `resolvePending` always `true`: 2 red (`resolvePending returns true only when…`, `report.resolved stays 0…`), restored |
| Meta-check | The `collect` test asserts the reason contains `unexpected shape` (the schema's `bad_response` message) and not `unparseable` (the `isTooOld` message); under break 1 `isTooOld` still fails the channel, yet the test went red, so it proves the schema and not the defence in depth. The race test pre-resolves the row inside a wrapped `pendingIds`, so the always-true break is the only thing that makes it red. |
| Isolation | `grep -rnE "loadEnvFile\|defaultRunFetchDeps" src/core --include='*.test.ts'` finds nothing; `data/ai-digest.db` mtime 1794016131 before and after |
| Hooks | No hook complaints at edit or end of turn |

## 4. Next command

`/10x-tdd first-video-fetch-review phase 2`

## 5. Open

- Phase 2 must change these old-behaviour tests: `client.test.ts` "upcoming, live, PT0S and a missing id are unknown" (`gone` becomes a Map miss); `listUploads` empty-items test "a 2xx with empty items from listUploads is empty_uploads…" and `collect.test.ts` "a channel whose uploads come back empty is failed…" (with `totalResults > 0`).
- `plan.md` `## Known risks` 1–3 stay open; the manual rows (checklist): 3.10 `[reviewer]` live fetch on a temporary root, 3.11 `[human]` drop `cd` from the cron line after merge, 3.12 `[human]` confirm deletion and malformed-date decisions.
- Phase 3 follow-ups to write in `context/changes/first-video-fetch-review/follow-ups/review-fixes.md`: zero-upload channel answering 404 (`listUploads`), S-05 re-entry `seen_at` and stuck premiere (FR-013), cron `cd` (F-02).
- Run Vitest with the Bash sandbox disabled; `git commit` also needs it (index.lock).

## 6. Autonomous decisions

- **Collect test asserts the message, not the word `bad_response`.** The plan says the reason contains `bad_response`, but `collect` reports `err.message`, which for a schema violation is `playlistItems response has an unexpected shape`; `reason` (`bad_response`) is a separate field of `YouTubeError`. Chosen: assert `unexpected shape` and not `unparseable`. Rejected: changing `collect` to put the reason code in the report. Would change it: a reason-code field added to `ChannelReport`.
- **Race test through a wrapped store.** The test wraps `pendingIds` to resolve the rows after listing them (simulation through the store, as the plan says).
- **Mixed phase.** No inline scaffolding was needed; the phase keeps `Driver: tdd`.
- **Commit.** Chose `test(...)` type with the proposed Polish title; staged by path; the Progress sha went into a follow-up docs commit.
- **Lessons file.** Absent; nothing applied.
