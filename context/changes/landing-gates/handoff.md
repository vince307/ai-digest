# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-tdd landing-gates phase 4` (run `2026-11-23-audit-fixes-2`). Phase 4 is committed (`9b46d89`) after the full local gate incl. E2E (113 passed).
Must not be got wrong: row 4.3 is NOT ticked (break (c) cannot go red, §3); `deploy/` changed, so the post-ship reinstall (runbook § 15) now covers P4 and P5.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | docs commits, `bdd1799` (p1), `3da16cb` (p2), `df3f12c` (p3), `9b46d89` (p4, `feat(landing-gates): stan miniatury i zgłoszenie masowej awarii (p4)`), this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`): 4.1, 4.2, 4.4, 4.5 ticked with `9b46d89`; 4.3 and 4.6 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/thumb-report.ts` (+ `.test.ts`) | `thumbStateOf`, `createThumbTracker` (once per node, 3rd failure with 0 loads reports once) |
| `src/components/reading-desk/thumb-image.tsx` | `ThumbImage` keeps its node, `hidden` + `data-thumb` once settled, module tracker sends `kind=thumb reason=all_failed` |
| `src/lib/client-error.ts` | `thumb` kind, `THUMB_REASON`, `reasonWords(kind)` used by sender and `src/core/portal/client-error.ts` (`thumb` needs a reason, `all_failed` only on `thumb`) |
| `deploy/systemd/ai-digest-run.sh`, `deploy/engine-line-fixtures.ts` | `thumb` ERE, subtracted from `client_owner`, line ends ` thumb=<n>`, no threshold |
| `deploy/systemd/ai-digest-run.test.ts`, `src/core/portal/journal-seam.test.ts`, `src/lib/client-error.test.ts`, `src/lib/report-client-error.test.ts`, `src/core/portal/client-error.test.ts` | new and updated rows |
| `tests/e2e/support/reports.ts` | `isErrorReport` (ignores `kind=thumb`); used by action-skew, client-errors, client-errors.anon, manual-run, stream-reports, team-summary-share specs |
| `tests/e2e/support/test.ts`, `offline-fixture.spec.ts`, `signal-portal.spec.ts`, `items.spec.ts` | fixture fulfils i.ytimg with a fixed 320x180 SVG; thumbnail specs use `toBeHidden()` + `data-thumb`; new test `landing-gates: every aborted thumbnail is marked error and one thumb report is sent` |
| `AGENTS.md`, `deploy/README.md` | `thumb=` word and the fixture sentence |
| `plan.md`, `handoff.md` | Progress, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED: `thumb-report.test.ts` against a stub | `AssertionError: expected 'ok' to be 'error'` and `expected "vi.fn()" to be called 1 times, but got 0 times` |
| RED: client-error rows | `AssertionError: expected 400 to be 204` (thumb refused before the change); report body row `expected { kind: 'thumb', …(4) } to deeply equal …`; wrapper rows `client_owner` and the missing ERE in the script |
| Break (a) drop `- thumb` in `portal_errors_line` | red: `Received: "...client_owner=6 skew=0 capped=0 thumb=6"` vs expected `client_owner=0`; restored. Meta-check: real wrapper over the shell line, proves the shipped exclusion |
| Break (b) report on every failure (`loaded === 0` only) | red: `expected "vi.fn()" to not be called at all, but actually been called 2 times` (2 rows); restored |
| Break (c) helper removed from `manual-run.spec.ts` | stayed GREEN (79 passed): with the fixture fulfilling the host no thumb report is sent in that test, so the helper is only a second guard. Plan premise wrong; row 4.3 left unticked; restored |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 200 files / 3610 tests (P3 199 / 3602; +1 file, +8) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| shellcheck `ai-digest-run.sh` (Docker) | clean |
| `install-ops.test.sh` container test | ALL PASSED |
| `pnpm exec playwright test` | 113 passed (baseline 112, +1); ports 3100-3103 free afterwards |

## 4. Next command

`/10x-tdd landing-gates phase 5`

## 5. Open

- Row 4.3: break (c) cannot go red (above); a reviewer may accept (a)+(b) or ask for a spec that routes thumbs to fail and uses the helper. Row 4.6 `[reviewer]`.
- Carried: ARTIFACT GAP from P2 (served `Cache-Control` is Next's own, Phase 5 uses the token rule); row 2.3 for the reviewer.
- Manual rows: 1.5 `[visual]`; 2.6, 2.7, 3.5, 4.6, 5.6, 6.8, 6.9 reviewer; 5.7, 5.8 `[human]`.
- Engine image: `src/lib/client-error.ts`, `src/lib/thumb-report.ts` (imports `./youtube-thumbnail`) and `src/core/portal/client-error.ts` changed; `src/lib` is already copied, no new path, Dockerfile unchanged; impl-review builds the image.
- `deploy/` changed (`ai-digest-run.sh`): reinstall after the deploy, never Friday 05:00-09:15 Warsaw; until then the old wrapper counts thumb lines into `client_owner`.
- DESIGN-GAPs: none; follow-up (noscript thumbnail un-hide) unchanged.

## 6. Autonomous decisions

- **Testable seam**: the tracker and state rule live in `src/lib/thumb-report.ts` (Vitest includes `src/lib`; no DOM env), the component only wires them; no component render test (Vitest has no `src/components` include), the E2E test covers the states. Would change: a jsdom setup.
- **Report name**: sent with `error: new Error("thumb")` so the line says `name=Error` as planned.
- **Seam row** for the thumb line lives in `journal-seam.test.ts` with the real `acceptClientError`.
- **Break (c)** recorded honestly as green; row 4.3 not ticked. Would change: reviewer accepting it.
- **Commit message** proposed form accepted; set = the changed paths above (no plan.md in the code commit; Progress ticks go in the handoff commit). Interactive skill steps decided in place: stop after this phase.
