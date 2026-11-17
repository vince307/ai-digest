# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-tdd phase 1` step: Phase 1 (OB-158, `transportTags` keeps level 0 code/syscall) is committed `031472d`, rows 1.1-1.4 ticked. Do not tick 1.5 (`[reviewer]`); Phases 2-4 are untouched.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | 5 on the branch: identity, research, plan, plan review, `fix(audit-fixes-ob158): przyczyna transportu na ścieżce guarded-fetch (p1)` (`031472d`) plus this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/blogs/http.ts` | `transportTags` now flattens code/syscall over all levels incl. level 0 |
| `src/core/blogs/http.test.ts` | new: `transportTags` rows, `getBounded` byte-identity rows |
| `src/core/sources/operations.test.ts` | new `describe("through the production guarded transport")`: dns (ENOTFOUND, EAI_AGAIN), refused, reset, tls, `checkFeed` message |
| `context/changes/audit-fixes-ob158/plan.md` | Progress 1.1-1.4 ticked with sha |
| `context/changes/audit-fixes-ob158/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (before the fix) | `expected 'Error' to be 'Error ENOTFOUND getaddrinfo'`; `addSource` rows `cause: "other"` instead of dns/refused/reset/tls; `checkFeed` `got 'feed request failed (Error)'`; 9 failing, all assertions |
| GREEN | `src/core/blogs`, `src/core/sources` 119 passed |
| Break A (`levels.slice(1)` restored) | 9 red (transportTags x3, dns x2, refused, reset, tls, checkFeed); restored |
| Break B (only level 0 read, deeper dropped) | 9 red (undici shape, `getBounded` undici text, the existing per-code `it.each` rows); restored |
| Break C (code before name) | 4 red (transportTags x3, `checkFeed` message); restored |
| Meta-check | A runs real Node errors through the real `createGuardedFetch` (stub lookup, closed port, destroyed socket), so it proves the transport path; the tls row is a modelled raw level-0 `CERT_HAS_EXPIRED` (no cert fixture), B uses the modelled undici shape, so it proves the tag-order contract, not undici itself |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| Vitest | 117 files / 2469 tests (baseline 116 / 2456, +1 file, +13 tests), all pass |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | OK; port 3100 free after |
| E2E | skipped (`Full e2e in phase gate: no`) |

Lessons: `context/foundation/lessons.md` absent.

## 4. Next command

`/10x-tdd audit-fixes-ob158 phase 2`

## 5. Open

- `[reviewer]` row 1.5: `transportTags` emits only name/code/syscall; `sourceCause` regexes unchanged (diff touches only `http.ts` tags line).
- `[human]` rows 4.8, 4.9; `[reviewer] (CI at ship)` rows 3.7, 4.7; other `[reviewer]` rows 2.5, 3.6, 4.6.
- `plan.md` `## Known risks` unchanged (`EPROTO` stays `other`; `add-source` timeout detail now `AbortError ABORT_ERR`).
- Follow-ups for `follow-ups/review-fixes.md` are written in Phase 4.

## 6. Autonomous decisions

1. **Phase kept `Driver: tdd`**: implementation was absent; RED observed first. Would change: none.
2. **Test placement**: new `http.test.ts` for the pure/byte-identity rows, `operations.test.ts` for the `addSource` rows (existing layout had no `http.ts` test file). Would change: none.
3. **Commit set**: only `http.ts`, the two test files and `plan.md`; no unrelated dirty paths existed.
