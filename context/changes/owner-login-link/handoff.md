# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-tdd owner-login-link phase 1` step of run 2026-11-13-obsfix-s01: phase 1 (portal auth store) is committed
test-first (`88a82ad`), `change.md` is `implementing`. The thing the next agent must not get wrong: `portalMigrationsDir` and
`defaultMigrationsDir` are `join(dirname(fileURLToPath(import.meta.url)), …)` (build-safe), and `openPortalDb` is the only
portal DB opener (throws in the build phase and on a blank root; callers must fail closed).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | 6: identity, research, plan, plan review, `88a82ad` phase 1, handoff p1 |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` (unchanged by this step; see §6.5) |
| `## Progress` rows remaining | 41 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/portal-auth.ts` | store: `portalDbPath`, `openPortalDb`, `recordLinkRequest`, `issueLoginToken`, `consumeLoginToken`, `findSession`, `deleteSession`, `pruneExpired`, constants, `portalMigrationsDir` |
| `src/core/db/portal-migrations/0001_portal_auth.sql` | `login_tokens`, `sessions`, `login_requests` (+ index on `at`) |
| `src/core/db/open.ts` | `openDatabase(path, migrationsDir?)`; `defaultMigrationsDir` via `fileURLToPath(import.meta.url)`; `/*turbopackIgnore: true*/` on fs calls |
| `src/core/db/portal-auth.test.ts` | 13 new cases (store, track, engine-untouched sha256) |
| `src/core/db/db.test.ts` | + `migration tracks` describe (3 cases) |
| `context/changes/owner-login-link/plan.md` | rows 1.1–1.4 ticked with `88a82ad`; 1.5 left (reviewer) |
| `context/changes/owner-login-link/handoff.md` | this file |

## 3. Verification

First RED (stubs that throw, then the one real assertion): `db.test.ts > migration tracks > openDatabase with a directory applies that track` failed with `AssertionError: expected 8 to be 1`; the 13 `portal-auth.test.ts` cases failed on the stub (`Error: not implemented`), other db files passed (14 failed total).

| Command | Result |
|---|---|
| `vitest run src/core/db` (green) | 7 files, 141 tests passed |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 59 files / 1380 tests passed (baseline 58 / 1364, +1 file, +16 tests) |
| `pnpm build` | exit 0; `data/` not touched (only the maintainer's pre-existing `ai-digest.db*`) |
| `scripts/portal-local.sh smoke 3100` | PASS x3, `portal-local: ok`, port free |
| `playwright` | skipped: phase says `Full e2e in phase gate: no` |

Deliberate breaks (each restored, suite back to 40/40 in the two files):
- B1 consume `UPDATE` without `used_at IS NULL`: 3 red (consumes once, invalidates older, two consumes one success).
- B2 `openDatabase` ignoring `migrationsDir`: 12 red incl. `openDatabase with a directory applies that track`.
- B3 `portalDbPath` -> `<root>/data/ai-digest.db`: 2 red incl. `leaves an engine ai-digest.db byte-identical`.
- B4 `openPortalDb` also opens the engine db: 11 red.
Meta-check: B3 turns the byte-identical case red because the portal track really creates tables in the engine file (a byte change, not only a version change), so that case proves the file separation; B2 leaves the engine file untouched (as the plan said) and is caught by the track cases only.

## 4. Next command

`/10x-tdd owner-login-link phase 2`

## 5. Open

- Row 1.5 `[reviewer]`: no raw token column (verified by the `stores only hashes` test), UTC ISO times, short synchronous transactions (`.immediate()`).
- Later manual rows unchanged from plan.md (3.7, 3.8, 5.12–5.15; CI-at-ship 5.10, 5.11).
- Known risks and DESIGN-GAPs 1–6 unchanged; follow-ups for P5 unchanged.

## 6. Autonomous decisions

1. Mixed-phase and commit-message prompts: commit only the planned set, take the proposed message, stop after phase 1. Would change: none.
2. Stub-first RED: `portal-auth.ts` stub (throws) gave a non-import failure; the `openDatabase` track case is the natural assertion RED.
3. `now` parameters are `Date`, throttle windows use strict `>` on ISO text (lexicographic = chronological for UTC `toISOString`). Would change: P2 needing a string clock.
4. Older unused tokens are invalidated by setting `used_at`, not deleting (kept for audit until `pruneExpired`).
5. `change.md` status left `implementing` as already set; tdd Setup step 5 needed no edit beyond that. Would change: none.
