# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-tdd two-weekly-editions phase 1` step of run 2026-11-28-m3 wrote this. Phase 1 is built test-first and committed (`7faf7bd`); nothing calls the new code yet.

The next agent must not get the slot rule wrong. It is the **caller's flag, never the weekday** (plan decision 16, review F1): `editionFor(now, slot = 5)` in `src/core/digest/edition.ts` takes the week from Warsaw time and the slot only from its argument. Phase 2 passes slot 2 only from `--tuesday`.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` |
| Commits | 6 on the branch: identity, research, plan, plan review, `7faf7bd` phase 1, `docs(two-weekly-editions): postęp p1` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the orchestrator moves it) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`): 1.1–1.5 ticked, 1.6 is `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/editions-migrations/0001_editions.sql` | `editions` and `edition_items`, with the label/week/slot CHECKs |
| `src/core/db/editions.ts` | `editionsMigrationsDir`, `editionsDbPath(root)`, `openEditionsWriter(root)`, `withEditionsRead(env, fn)`, `closeEditionsDbs`, `createEditionStore(db)` |
| `src/core/db/editions.test.ts` | store rows: absent, lazy create, idempotent 0001, too-new reader, CHECKs, `beginSend`, `unsentBefore` |
| `src/core/digest/edition.ts` | `editionFor`, `parseEdition`, `EDITION_LABEL`, `SLOT_WORD`/`SLOT_SHORT`, `hasTuesday`, `membership`, `editionSendState`, `missingEditionState`, `legacyState` |
| `src/core/digest/edition.test.ts` | slot rule and membership/send-state rows |
| `next.config.ts`, `scripts/image-smoke.sh` | track in `outputFileTracingIncludes`; `PASS: editions track in the image` (not run here: needs the Docker image, row 1.6 is `[reviewer]`) |
| `context/changes/two-weekly-editions/plan.md` | Progress rows 1.1–1.5 ticked with `7faf7bd`; Phase 1 `Driver: tdd` kept (no redirect) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| First RED (stubs returned wrong values, none threw) | assertion failures in `editions.test.ts` and `edition.test.ts`, e.g. `AssertionError: expected '' to be '2026-W49-5'`, `expected { ok: false, state: 'unavailable' } to deeply equal { ok: false, state: 'none' }`, `expected { '2': '', '5': '' } to deeply equal { '2': 'wtorek', '5': 'piątek' }` |
| GREEN | 2 files, 40 tests passed |
| Deliberate break 1: drop the „differs from every own `sentAt`” clause in `sentByTheWeek` | red: `editionSendState … Tuesday stays fresh (the narrowed rule)` (`expected 'sent' to be 'fresh'`) and `missingEditionState … not_built …`; restored. Meta-check: these rows are the F3 rule itself, so the break proves the clause |
| Deliberate break 2: weekday-derived default slot (Tue–Thu → 2) in `editionFor` | red: the Tuesday, Wednesday and Thursday `editionFor` rows; restored. Meta-check: Monday/Friday/weekend rows stayed green, so only the weekday dependence is caught |
| Deliberate break 3: the reader runs `openDatabase` first | red: `a reader answers none and creates nothing` and `a newer user_version is unavailable for the reader`; restored. Meta-check: it proves the reader never creates or migrates |
| `pnpm lint && pnpm format:check` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| `node_modules/.bin/vitest run --passWithNoTests` (last run, after the final edit) | 231 files / 4296 tests passed (baseline 229 / 4256, +2 files, +40 tests) |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| E2E | not run: `Full e2e in phase gate: no`; the first full E2E is Phase 4 |
| Image smoke / Docker | not run in this step (row 1.6 is `[reviewer]`, CI at ship) |

## 4. Next command

`/10x-tdd two-weekly-editions phase 2`

## 5. Open

- Manual-only Progress rows (human checklist), unchanged from the plan step:
  - `[reviewer]` 1.6, 3.10 and 4.10: CI lines at ship.
  - `[visual]` 4.8: the dashboard tiles.
  - `[reviewer]` 4.9: the seam sweep.
  - `[human]` 4.11: enable the Tuesday timer, on Friday–Monday per the runbook.
  - `[human]` 4.12: the rollback cost.
  - `[human]` 4.13: the copy, now including `BUILD_HELPER` „…piątkowe wydanie…”.
  - `[human]` 4.14: the Tuesday 06:00 slot.
  - `[human]` 4.15: the first real Tuesday edition.
- Risk (F1 residue): with the Tuesday timer on, a manual dashboard `build-digest` on Monday or early Tuesday puts items
  into Friday's edition. See `src/core/digest/edition.ts` `editionFor` and plan `## Known risks`.
- Risk (F4): `src/core/chat/guards.ts` `QUIET_WINDOWS` `days: [2, 5]` pauses chat on Tuesday mornings even with the
  timer off. Accepted.
- Risk (F2 design): the Tuesday/Friday split of `friday` rows relies on the two `weekday_gate`s. It lives in
  `src/core/db/runs.ts`, in the new slot read beside `latestByMode`.
- Risk carried: the cross-file write order in `src/core/run-build-digest.ts` `runBuildDigest` and
  `src/core/run-send.ts` `sendOneWeek`. It is proven by the fault row of `editions-rollback.test.ts`.
- DESIGN-GAP list unchanged (`change.md` note). `BUILD_HELPER` wording changed to „piątkowe”.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOneWeek` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none

## 6. Autonomous decisions

1. **Triage without `AskUserQuestion`** (contract rule 1). CRITICAL findings were fixed in the plan, obvious WARNINGs
   were fixed, the rest went to Known risks, and OBSERVATIONs were recorded.
2. **F1: a flag instead of a stamp of the timer state.**
   - Rejected: a wrapper stamp the engine reads, because it adds more ops state.
   - Would change: the owner wanting a manual build to target Tuesday.
3. **F2: `friday`-mode rows split by weekday instead of a `runs.db` 0002.**
   - Rejected: 0002, because it breaks the previous image's `record-run` and the portal runs card on a rollback.
   - Would change: a later `runs.db` migration made for another reason.
4. **F3 fixed in the mirror rule** rather than with decision 7's fallback (a per-week mirror record in `editions.db`).
   The rule fix is smaller and keeps the single invariant.
5. **Phase 3 not split** (F7). Each of its changes is a list or a known shape, and each names its test.
6. **VERDICT PROCEED, not RETHINK.** Both CRITICAL findings are local contract fixes; the store-C approach and the
   rollback walk hold against the code.
7. **Phase 1 prompts decided in place:** commit only the planned set, stop after the phase, no clipboard hand-off; the phase keeps `Driver: tdd` (no implementation existed).
8. **Store API shape:** `editionsDbPath`/`openEditionsWriter` take the root (the engine commands know it); `withEditionsRead` takes an env like `withPlanRead`. `attribute` uses `ON CONFLICT DO NOTHING`, so a claim stays in its first edition. `missingEditionState` counts a week `sent` only when the week's `sent_at` is not an own edition `sent_at` and is not older than the last built edition (an empty week gives `not_built` unless that holds). Would change: Phase 2 finding the no-edition case needs `legacyState` instead.
