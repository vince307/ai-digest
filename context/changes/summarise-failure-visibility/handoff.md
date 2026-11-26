# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-tdd` Phase 2 step: item-failure hold, write order and the summary-line words are done and committed (`6148e58`). Phase 3 (reclaim invalid stored summaries) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | docs steps, `f356dd5` Phase 1, `6148e58` Phase 2 (+ this handoff docs commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing`-equivalent (unchanged by this step) |
| Progress rows remaining | 26 (`grep -c '^- \[ \]' plan.md`); 1.5 and 2.6 are not mine |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-summarise.ts` | `summariseOne` writes nothing (success returns `commit`); item failures go to a second `pendingItems` instance (pass counts both, a stop drops both into `uncounted=`, natural end `end(true)`); `counted=age` for item and environment; single id counts an item failure at once; outcome line printed before `commit()`, a throwing save is `record=failed` (not pending, streak +1, not counted in `ok`); `stopped: authentication failure error=<word> not_tried=<n>` (no `error=` when the outcome has none); summary line gains ` watch= skim= skip= post_watch= post_skim= post_skip= recent_watch= recent_skim= recent_skip=` before `tokens=`; nothing-waiting prints the summary line after the note |
| `src/core/db/summaries.ts` | `recentVideoVerdicts(sinceIso)` (video summaries `created_at >=`, grouped by verdict) |
| `src/core/run-summarise.test.ts` | new describes "item failures are held like environment ones (OB-325)", "outcome first, then the write (OB-327)", "the summary line says what the night decided (OB-316, OB-332)"; helper `legacy()` strips the new words so older rows still compare the rest of the line; two old rows flipped (streak of three records nothing; item recordFailure throw is now `count=failed`) |
| `AGENTS.md` | summarise command text: held failures, write order, auth stop word, new summary words, nothing-waiting line |
| `plan.md` | Progress 2.1-2.5 ticked with `6148e58` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run) | 11 new rows red by assertion, e.g. `expected { attempts: 1, …(2) } to be undefined` (3 item failures in a row recorded), `expected -1 to be greater than or equal to 0` (verdict line absent before record=failed), `expected 'summarise: ok=3 failed=0 exhausted=0 …' to match / watch=0 skim=0 skip=2 post_watch=0 …/`, `expected undefined to be 'summarise: ok=0 failed=0 … recent_skip=0 …'` (nothing-waiting line) |
| GREEN | `run-summarise.test.ts` 84 passed |
| Break (a) item `end(true)` -> `end(hadPass)` | 5 rows red (incl. the lone-item row); restored |
| Break (b) item `recordFailure` back at once in the loop | 9 rows red (3-in-a-row, pass, lone, aged, count=failed rows); restored. Meta-check: this is the OB-325 bug itself, so the rows prove the fix |
| Break (c) window 168 h -> 240 h | 1 row red (the 8-days row); the 6-days part stays green by design; restored |
| `git diff --stat main -- src/core/pending-failures.ts src/core/run-transcripts.ts` | empty |
| lint + format:check, `next typegen` + `tsc --noEmit` | OK |
| Vitest (sandbox disabled) | 206 files / 3898 tests (baseline 3877; Phase 1 gave 3886; +12 this phase) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` |
| E2E | skipped (`Full e2e in phase gate: no`) |

Driver stays `tdd`: no redirect. Hooks reported nothing to fix. Deploy parsers (`deploy/**` tests) stayed green: the new words sit between ` posts_deferred=` and ` tokens=`, nothing renamed.

## 4. Next command

`/10x-tdd summarise-failure-visibility phase 3`

## 5. Open

- Human checklist: 2.6 item-hold rule; 5.9 `verdict-skew`; 5.10 `summarise-exhausted`; 5.11 `digest-skipped`; 5.12 three Polish sentences; 5.13 post-deploy nightly run; 5.14 first Friday after the deploy.
- Reviewer rows: 1.5 map in `agent.ts` against research (a).
- Phase 5 must read the new words in the wrapper (`watch= … recent_*`, `uncounted=`); an old wrapper ignores them.
- Follow-ups to file in Phase 5: `src/core/chat/agent.ts` `AUTH_ERRORS` gap, by-id `weekEntries` suffix; the single-id save still throws (propagates) instead of printing `record=failed` (batch-only in the plan).

## 6. Autonomous decisions

1. **Mixed question / gates**: none asked; TDD of everything, no inline scaffolding part.
2. **`error=` placement**: `stopped: authentication failure error=<word> not_tried=<n>`, so `^stopped: ` and the `not_tried=` tail both still match; omitted when the outcome carries no `error` (old tests keep the old line).
3. **Order of settled entries**: environment entries before item entries in one `settle` (two instances); order inside the journal is not parsed.
4. **Legacy comparison helper** `legacy()` in the test instead of rewriting ~20 assertions; the new words are asserted by their own rows.
5. **Single-id save**: not wrapped (a throw propagates as before); the plan's write-order rows are batch rows. Would change: owner wants `record=failed` for the by-id path too.
