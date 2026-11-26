# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-tdd` Phase 4 step: digest build and render, committed as `16d2a5b`. Phase 5 (wrapper, alarm mail, seam, docs) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | docs steps, `f356dd5` Phase 1, `6148e58` Phase 2, `7bac271` Phase 3, `16d2a5b` Phase 4 (+ this handoff docs commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing`-equivalent (unchanged by this step) |
| Progress rows remaining | 18 (`grep -c '^- \[ \]' plan.md`); 1.5, 2.6, 3.6, 4.4 are not mine |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/digest/render.ts` | `renderDigest` counts `watch/skim/skip` for readable video entries only; `verdictOf` uses the column only when it is in `VERDICTS`, else `skim`; new `counts.postWatch/postSkim/postSkip` (readable posts); returns `unreadableIds: {id, reason}[]` (videos and posts) |
| `src/core/run-build-digest.ts` | prints `item=<id> skipped reason=<…> claimed=yes` per unreadable id (stderr, after the unchanged `eligible.invalid` lines); the line gains ` post_watch= post_skim= post_skip= unreadable=` before ` sources_failing=` |
| Tests | `render.test.ts` (OB-339 subject count, OB-341 unknown word, OB-336 ids with reason, posts by verdict); `run-build-digest.test.ts` (claimed-then-corrupt row: claimed=yes line, exit 1, watch=1; unclaimed line has no claimed word; line shape in four existing rows) |
| `AGENTS.md` | build-digest text carries the new words |
| `plan.md` | Progress 4.1-4.3 ticked with `16d2a5b` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run) | 12 red by assertion, e.g. `expected undefined to deeply equal [ { id: 'p1', …(1) }, …(1) ]` (unreadableIds), `expected '# AI Digest — tydzień 46 (9–15 listop…' to contain '1 nowych · 1 warto obejrzeć · 0 przej…'`, `expected false to be true` (claimed=yes line), `expected { watch: +0, skim: 1, skip: +0, …(3) } to match object { skim: +0, unreadable: 1 }`; the two `real entry point under tsx` rows failed only in the sandbox (rerun with sandbox disabled: green) |
| GREEN | render + run-build-digest + mail suites: 70 / 151 tests pass |
| Break (a) count before readable check | 4 rows red (3 render rows incl. the subject-header row, 1 build row); restored. Meta-check: the header row asserts the `N nowych · M warto obejrzeć` line that `mail/compose.ts` `SUMMARY_LINE` reads, so it proves the user-visible number |
| Break (b) drop `VERDICTS` guard | 1 row red (unknown column word); restored |
| lint + format:check, typegen + tsc | OK |
| Vitest (sandbox disabled) | 206 files / 3918 tests (baseline 3877; Phase 3 gave 3912; +6 this phase) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` (no server left on 3100) |
| E2E | skipped (`Full e2e in phase gate: no`) |

Driver stays `tdd`: no redirect. Hooks reported nothing to fix.

## 4. Next command

`/10x-tdd summarise-failure-visibility phase 5`

## 5. Open

- Human checklist: 2.6 item-hold rule; 5.9 `verdict-skew`; 5.10 `summarise-exhausted`; 5.11 `digest-skipped`; 5.12 three Polish sentences; 5.13 post-deploy nightly run; 5.14 first Friday after the deploy.
- Reviewer rows: 1.5 map in `agent.ts` against research (a); 3.6 no E2E spec or seed depends on an invalid summary; 4.4 rendered sample shows the unreadable entry under its column verdict, subject counts readable watch only.
- Phase 5 must also keep the new `build-digest:` words (`post_watch= post_skim= post_skip= unreadable=`) matching every parser/fixture (`deploy/engine-line-fixtures.ts`); `item=<id> skipped … claimed=yes` is a new stderr line, the wrapper's `digest-skipped` grep must tolerate the tail.
- Phase 5 must read the new summary-line words in the wrapper (`watch= … recent_*`, `uncounted=`); an old wrapper ignores them.
- Follow-ups to file in Phase 5: `src/core/chat/agent.ts` `AUTH_ERRORS` gap, by-id `weekEntries` suffix (still carried: needs a stored claim cause); single-id save still throws instead of `record=failed`.
- Known risk F4 (accepted): a reclaimed invalid row has an old `waitingSince`, so environment failures while reclaiming it count at once (`counted=age`).

## 6. Autonomous decisions

1. **Mixed question / gates**: none asked; everything TDD'd, no inline scaffolding part.
2. **Exhausted counters use the unclaimed filter too** (same set as the waiting lists), so a claimed invalid row is neither waiting nor exhausted; its week entry shows it through `summaryFailed`. Would change: owner wants claimed invalid rows counted in the header.
3. **`summaries.ts` imports `validateSummary` from `digests.ts`** rather than moving it; `digests.ts` does not import `summaries.ts`, so no cycle. Would change: a later phase needs the reverse import.
4. **Portal readers needed no code edit**: they follow `classifyVideo`/`classifyPost` and the validated `get`; Phase 3 only added the proving tests.
5. **Phase 4**: no mixed question; all TDD'd. Unreadable post entries are counted in `unreadable` and listed in `unreadableIds` too (the plan said ids for unreadable entries without limiting to videos). Unreadable ids print on stderr like the existing skipped lines. `skipped=` already included `counts.unreadable`, unchanged.
