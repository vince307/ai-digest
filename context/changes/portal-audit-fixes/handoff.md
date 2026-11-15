# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-e2e portal-audit-fixes phase 6` step of run `2026-11-15-obsfix4-s04-s06-s05`. All six phases are committed and green; `change.md` is `implemented`. Do not tick the open `[reviewer]`/`[visual]`/`[human]` rows without their own verification.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | `b30d9a8` (p1), `6b78f9d` (p2), `e1953e2` (p3), `60c5fee` (p4), `059986a` (p5), `4908025` (p6, E2E), then the docs commit with this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | only `[reviewer]`, `[visual]`, `[human]` rows |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `tests/e2e/run-and-source-status.spec.ts` | new test `dashboard-matches-engine (#1): a stopped run record is marked stale` (Piątkowy item has the mark, Dzienny and Kontrola do not) |
| `tests/e2e/support/engine-seed.ts` | Piątkowy run now ended 9 days ago (still exit 0) |

## 3. Verification

| command | result |
|---|---|
| Single spec | 5 passed (setup and seed included), new test green |
| Deliberate break: `isStale` returns `false` | new test red: `Expected substring: "Brak nowszego przebiegu"`, `Received string: "PiątkowyZakończono6 lis, 23:01e2e0e2e"`; the existing "Zakończono" test stayed green (the red is the mark, not the seed); restored by `git checkout` (an earlier sed attempt did not apply, so that run was not a break) |
| Full e2e | 26 passed (baseline 25 + 1) |
| `pnpm lint` | OK |
| Ports 3102/3103 | free after |
| Other gate commands | not re-run: test-only change (typecheck/unit/build/smoke unchanged since p5) |

## 4. Next command

`/10x-impl-review portal-audit-fixes`

## 5. Open

**Manual rows**: `[reviewer]` 6.4 (spec asserts inside the Piątkowy list item; the seed change moves only the Piątkowy run, other specs stayed green), 5.6, 5.7, 4.5, 3.7, 3.8, 1.5, 1.6, 2.5, 2.6; `[visual]` 1.7, 4.6; `[human]` 3.9, 3.10, 4.7, 5.8.

**Carried risks**: as in phase 5 (Deploy run red when the portal restarts unhealthy; server needs the installer re-run for the new `ad-ops runs`). `prettier --check tests/e2e` reports pre-existing style warnings (three files, outside the `format:check` scope).

## 6. Autonomous decisions

- E2E gate: browser-level, feature built (phase 4), no existing test; one test, no prompts needed.
- Last phase: epilogue applied (status `implemented`) with manual rows open, per the step prompt.
- Commit message taken as proposed.
