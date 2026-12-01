# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-tdd audit-s09-fixes phase 2` step: phase 2 is implemented test-first and committed (`3b8a475`); phases 3–4 untouched.
Phase 1 (`a98a33c`) is unchanged. Keep both copies of every ERE (fixture + wrapper) in the same phase; do not change visitor-facing copy (H-254) nor the snapshot file set (H-220).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` |
| Commits | phase 1 `a98a33c`, phase 2 `feat(audit-s09-fixes): zdania dziennego maila … (p2)` `3b8a475` (+ this docs commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`): 2.1–2.3 ticked; 2.4, 2.5 human left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-notify-failure.ts` | `portalErrorClauses` (last daily `portal_errors=` line, clauses D and O under DESIGN-GAP comments), `ADVISORY_SENTENCE["verdict-skew"]` new ending |
| `src/core/run-notify-failure.test.ts` | describe „portal-errors names the failing door (OB-411)” (6 rows + 3 `it.each`), verdict-skew row flipped |
| `context/changes/audit-s09-fixes/plan.md` | rows 2.1–2.3 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests first, no implementation) | 5 failed: `AssertionError: expected 'Codzienny run się wykonał i stempel l…' to contain 'digest i tak pokazuje jedną pozycję w…'`; `… to contain 'szczegóły: `ssh ad-ops runs`, runbook…'` (D); `… to contain 'porównaj `PORTAL_PUBLIC_URL` w portal…'` (O); `expected -1 to be greater than -1` (both); last-line row |
| GREEN | `run-notify-failure.test.ts` 57 passed |
| `pnpm lint` | 133 errors, all under gitignored `playwright-report/` (known trap); `pnpm exec eslint --ignore-pattern 'playwright-report/**'` clean; `pnpm format:check` OK |
| `next typegen && tsc --noEmit` | OK |
| Vitest full | 246 files / 4922 tests passed (baseline 246 / 4905 on main; phase 1 left 4915; this phase +7 tests, +0 files) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| Playwright | skipped (`Full e2e in phase gate: no`) |
| Deliberate break: `portalErrorClauses` scans from the first line | red: `reads the LAST daily line, not the first`; restored, 57 green. Meta-check: the red row is the one with an earlier zero line and a later `door_failed=1` line, so it proves the last-line rule, not just clause presence |

## 4. Next command

`/10x-tdd audit-s09-fixes phase 3`

## 5. Open

- Human checklist: 2.4 owner accepts DESIGN-GAP clauses D and O of the `portal-errors` mail; 2.5 owner accepts the `verdict-skew` ending (H-228). Phase 1 rows 1.8–1.11 as before.
- Phase 3 (`orphanedEditions` `sent_at` rule, check `edition-orphaned`, `FRIDAY_SENTENCE["edition-orphaned"]` rewrite DESIGN-GAP) and phase 4 (docs/seam sweep, `deploy/README.md` still says thirteen fields) remain.
- Known flaky E2E: `tests/e2e/team-summary-share.spec.ts:39` (issue #143); run with `CI=true`.

## 6. Autonomous decisions

- TDD gate: implementation absent, driver stays `tdd`; no redirect. Commit set: the two phase-2 files only; message from the plan title in Polish. Would change: nothing.
- Lint gate: `pnpm lint` fails only from `playwright-report/`; used the ignore-pattern run as the lint gate as the orchestrator instructed; eslint config untouched.
- Clause regexes require the field value to be a positive integer followed by space or end of line (`door_failed=0`, `=-`, or a missing field give no clause).
