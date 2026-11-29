<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: two-weekly-editions

- **Plan**: context/changes/two-weekly-editions/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-29
- **Verdict**: APPROVED (after the fixes in `97ee712`; before them NEEDS ATTENTION)
- **Findings**: 1 critical (fixed), 3 warnings (2 fixed, 1 recorded), 4 observations

Reviewed against the code (`git diff 3d0a8d8...HEAD`), not the phase reports. Read in full: `run-build-digest.ts`,
`run-send.ts`, `run-check-sent.ts`, `digest/edition.ts`, `db/editions.ts`, the `digests.ts` mirror, `render.ts`,
`compose.ts`, `db/runs.ts`, `status/runs.ts`, `status/dashboard.ts`, `schedule.ts`, the dashboard views, the wrapper
diff, `ad-ops-root`, `install-ops.sh`, both prod scripts, the units, `run-notify-failure.ts`, the seam fixtures, the
rollback walk and the docs diff. Claims were checked with a new failing test where they could fail (F1).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING (E2E seed weekday fix outside the file list, harmless; decision 17) |
| Safety & Quality | PASS after F1 (FAIL before `97ee712`) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Verification observed in this step

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (before the fixes) | 232 files / 4419 tests passed |
| same, after `97ee712` | 232 files / 4421 tests passed (+2: F1 row, F2 row) |
| `pnpm exec playwright test --reporter=list` (whole suite, after the fixes, ports 3102/3103 free first) | `128 passed (2.2m)`, no flaky (baseline 128, +0) |
| `pnpm lint && pnpm format:check`, `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| `pnpm build` (in the E2E webServer) + `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| shellcheck v0.11.0 on `prod-reinstall-local.sh`, `ai-digest-run.sh`, `ad-ops-root`, `prod-deploy-local.sh` | clean |
| Docker installer test | not re-run here (no `deploy/ops` or unit change in this step); row 3.10 at ship |
| Deliberate break (F1): the new row run against the unfixed build | red twice: edition `2026-W46-2` left in `editions.db`, and with that assertion lifted the Friday mails held item 2 twice (`[1, 2, 2]`); green after `recordBuild`. Meta-check: the fault is injected on the second `INSERT INTO edition_items` only, so the red is the partial cross-file write, not the fault itself |

## Answers to the step's questions

- **(a) Tuesday timer off after deploy.** Friday file, subject and header are byte-identical to the previous image's
  (rollback row „Tuesday timer off”, and `hasTuesday` gates every slot word); journal lines gain only ` edition=` (after
  `week=`, after `sent` on the sent line) and every wrapper ERE still matches (seam rows); exit codes unchanged; daily and
  check wrapper output unchanged (`tuesday_enabled` is a quiet reader, the check keeps `--previous` Tue–Thu). Not
  identical: the dashboard tile reads `W49 · pt` / `piątek 06:00 · …` (planned copy, F4), chat pauses Tuesday 05:50–08:30
  and 09:05–09:30 (plan Known risk F4), and alarm-mail copy says „wydanie” (decision 10, `[human-review]`). A `friday`
  record started Tue–Thu cannot arise while the timer is off: the Friday gate admits only Fri–Sun before `RUN_STARTED`,
  and manual runs are never written to `runs.db` (`record_run` mode list), so „Wtorkowy” never appears.
- **(b) Rollback.** The week row stays the previous image's contract (mirror of the first edition's markers); the
  previous image never opens `editions.db`. `editions-rollback.test.ts` walks Tuesday sent / failed / uncertain, roll
  forward, `editions.db` lost (two rows), the F3 resend and the cross-file faults: no item claimed twice, no mail repeats
  an item. The one accepted cost (Tuesday sent → previous Friday skips the week, items wait one week, no alarm) is owner
  row 4.12.
- **(c) Claim once.** Uncertain Tuesday: Friday builds and sends its own edition; `W-2` is printed `uncertain` (exit 1,
  Friday alarm) and never re-sent automatically; the week mirror is not moved by Friday (`start` only when null or own).
  Certain-failed Tuesday: Friday sends `W-2` (its own file and subject) then `W-5`, each item once; the narrowed rule 3
  keeps `W-5` fresh because the week `sent_at` equals `W-2`'s own. Explicit resend moves the mirror only when it holds the
  edition's previous own value (F3). A partial `editions.db` write could break claim-once: fixed (F1).
- **(d) Clock.** `editionFor` reuses `isoWeek` (Warsaw, DST rows), `slotOf` uses `Intl` Europe/Warsaw, the wrapper gate
  `TZ=Europe/Warsaw date +%u`; the check asks per edition. Windows: reinstall Tue 05:00–09:15, deploy Tue 05:00–09:59
  (`20[5-9]`, the Friday precedent) even with the timer off — right: the script cannot see the owner's timer word cheaply
  and the cost is five morning hours a week (F7).

## Findings

### F1 — A part-way editions.db write mails an item twice

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-build-digest.ts `runBuildDigest` (the two editions writes); src/core/db/editions.ts `createEditionStore`
- **Detail**: `saveBuilt` and `attribute` ran as separate autocommit statements on `editions.db`. A fault on the second
  `edition_items` insert rolled back the `ai-digest.db` claims but left the edition row and the first attribution. The
  next Friday then sent the stale Tuesday file (both items) and the Friday edition (the unattributed item again): item 2
  in two mails. The plan's „an `editions.db` error … rolls the `ai-digest.db` transaction back” held only for the first
  statement (the existing fault rows hit `INSERT INTO editions` or the first `edition_items` insert).
- **Fix**: `EditionStore.recordBuild` wraps both writes in one `editions.db` transaction; new rollback row „an editions.db
  fault part-way through a Tuesday build …”.
- **Decision**: FIXED — `97ee712`

### F2 — Reinstall names the Tuesday window „Friday”

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/prod-reinstall-local.sh (window check)
- **Detail**: The shared condition `day == 5 || day == 2` refused Tuesday with „Friday 05:00-09:15 window”.
- **Fix**: one line per slot; test row „names the slot of the digest window it refuses in”.
- **Decision**: FIXED — `97ee712`

### F3 — Runbook and AGENTS.md say slightly different things than the code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 15 check row, § 15 „Wyłączenie”, § 17 editions sentence; AGENTS.md `check-sent` entry
- **Detail**: § 15 said the check asks `--tuesday` „jeszcze” (in addition); the code asks it instead of `--previous`.
  „Wyłączenie” omitted the Tuesday timer. § 17 called the week file identical to the Friday edition (true only without a
  Tuesday edition). AGENTS.md said `check-sent` reads „the `digests` row only”.
- **Fix**: wording corrected in all four places.
- **Decision**: FIXED — `97ee712`

### F4 — With the Tuesday timer off the dashboard copy still changes

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: src/app/dashboard/dashboard-view.tsx `editionShort`, `StatTileNext`
- **Detail**: After the first Friday edition the tile shows `W49 · pt` and the next-digest detail `piątek 06:00 · …`,
  while the mail subject and header keep today's text for a Friday-only week. Planned (Phase 4 contract), DESIGN-GAP;
  row 4.13 names only the Tuesday forms.
- **Fix**: keep as planned; the owner decides with row 4.13 (handoff §5 QUESTION). Alternative: slot word only when the
  week `hasTuesday`, matching the subject.
  - Strength: no change before the owner's answer; the plan and the visual row 4.8 expect these forms.
  - Tradeoff: the dashboard is the one surface that changes while Tuesday is off.
  - Confidence: MED — cosmetic, no test or parser reads the tile.
  - Blind spot: whether the owner reads `· pt` as noise.
- **Decision**: ACCEPTED — follow-up 11, QUESTION in handoff §5

### F5 — Editions sent „by the week” stay in `unsentBefore` forever

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/editions.ts `unsentBefore`; src/core/run-send.ts `runSend` (older list)
- **Detail**: after a rollback and roll forward, each automatic send prints `… already sent at …; nothing sent` for such an
  edition (exit 0, no alarm).
- **Fix**: follow-up 9.
- **Decision**: RECORDED

### F6 — `since` prefers an older edition over a later legacy week

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-build-digest.ts `runBuildDigest` (`since`)
- **Detail**: only after a rollback period: header span and `sources_failing` reach back too far.
- **Fix**: follow-up 10 (take the later of the two).
- **Decision**: RECORDED

### F7 — Tuesday deploy refusal while the timer is off

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: scripts/prod-deploy-local.sh (window `case`)
- **Detail**: refuses Tue 05:00–09:59 regardless of the timer; judged right (fail-safe), message says 09:15 like Friday's.
- **Fix**: follow-up 12.
- **Decision**: RECORDED

### F8 — `latestDigestSlots` scans every `friday` row while no Tuesday run exists

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/runs.ts `latestDigestSlots`
- **Detail**: at most 200 rows (the doubled prune) per dashboard render; negligible. The previous image prunes `friday`
  back to 100 on its next record, losing history only.
- **Fix**: none needed.
- **Decision**: RECORDED

MERGE: CLEAR — the one critical finding (a part-way editions.db write mailing an item twice) is fixed with a test in 97ee712, unit 232/4421 and E2E 128 passed after the fix, lint/typecheck/build/smoke/shellcheck clean, and the remaining items are planned copy for the owner or recorded follow-ups.
