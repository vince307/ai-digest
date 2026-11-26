# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-tdd` Phase 1 step: the classifier is done and committed (`f356dd5`). The next agent (Phase 2) must know that `SummariseOutcome` now has an optional `error` word (`<word> | status_<n> | api_key`, set only on auth outcomes) for `stopped: authentication failure error=<…>`, and that a bare 4xx status is now environment, not item.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | 5 on the branch: 4 docs steps, `f356dd5` Phase 1 (+ this handoff docs commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing`-equivalent (unchanged by this step) |
| Progress rows remaining | 31 (`grep -c '^- \[ \]' plan.md`); 1.5 is `[reviewer]`, not mine |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/summarise/agent.ts` | `AUTH_ERRORS` 6 words, `ITEM_ERRORS`, `KNOWN_WORDS`, `ITEM_SUBTYPES`; precedence auth, limit, item evidence, else environment; ` error=<word>` and the stderr tail on error results; `at <path>: … issues=<n>`; `describeError` in the catch; `oneLine` drops quotes and control characters; auth outcome carries `error` |
| `src/core/summarise/agent.test.ts` | new `describe` blocks "SDK error words (OB-324)" and "reasons stay one clean line"; the old 400-is-item row now expects environment |
| `context/changes/summarise-failure-visibility/plan.md` | Progress 1.1–1.4 ticked with `f356dd5` |
| `context/changes/summarise-failure-visibility/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, `agent.test.ts`) | 9 assertion failures, e.g. `AssertionError: expected [ 'verification_required', …(1) ] to deeply equal [ 'verification_required', 'auth' ]`; `expected 'item' to be 'environment'`; `expected 'query failed: fetch failed' to contain 'query failed: TypeError: fetch failed'`; `expected 'api error status=500: a "quoted" line…' not to contain '"'` |
| GREEN | `agent.test.ts` 28 passed (19 before + 9 new) |
| Deliberate break (a) drop `verification_required` from `AUTH_ERRORS` | 3 rows red (13-word table, allow-listed word, precedence); restored |
| Deliberate break (b) status < 500 counts as item (the old fallback) | 3 rows red (old item row, 404/400 environment, bare-status row); restored. Meta-check: the word-table rows carry a word so they are not what catches it; the bare-status row (no word) is |
| Deliberate break (c) `"` kept in `oneLine` | 1 row red (quotes and control characters); restored |
| lint + format:check | OK |
| `next typegen` + `tsc --noEmit` | OK (no output) |
| Vitest (sandbox disabled) | 206 files / 3886 tests (baseline 3877, +9) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` |
| E2E | skipped (`Full e2e in phase gate: no`) |

Driver stays `tdd`: no redirect. Hooks reported nothing to fix.

## 4. Next command

`/10x-tdd summarise-failure-visibility phase 2`

## 5. Open

- Human checklist (unchanged): 2.6 item-hold rule; 5.9 `verdict-skew`; 5.10 `summarise-exhausted`; 5.11 `digest-skipped`; 5.12 three Polish sentences; 5.13 post-deploy nightly run; 5.14 first Friday after the deploy.
- Reviewer row 1.5: the map in `src/core/summarise/agent.ts` `AUTH_ERRORS`/`KNOWN_WORDS` against research (a); ` error=` only from `KNOWN_WORDS`.
- Known risks and follow-ups as in `plan.md` `## Known risks` (F3, F4); follow-ups to file in Phase 5: `src/core/chat/agent.ts` `AUTH_ERRORS` gap, by-id `weekEntries` suffix.
- Phase 2 note: `run-summarise.ts` should read `outcome.error` for the auth stop line; the limit outcome has no `error` field by design.

## 6. Autonomous decisions

1. **Unknown assistant word with 401/403**: precedence step 2 uses `assistantError ? AUTH_ERRORS.has(…) : status 401/403`, as the plan's "no word with 401/403". A future unknown word with a 401 therefore falls to environment. Would change: SDK evidence that new words arrive with 401 meaningfully.
2. **`error=` suffix allow-list** is a `KNOWN_WORDS` set (13 words) so an unknown future word never reaches the journal.
3. **Stderr tail on error results** is appended for every error result (also item), per the plan; the test drives it through a wrapping fake `query` that writes to `options.stderr`.
4. **Old test row edited**: "item: … 400 …" flipped to environment (bare status is no item evidence), the only existing row the new rule contradicts.
