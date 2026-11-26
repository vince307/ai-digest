# Handoff — `verdict-skim-narrowing` (slice fix:verdict-skim-narrowing)

Written by the `/10x-implement` Phase 1 step: baseline verdicts on the HEAD prompts measured and committed in `tuning.md`.
The next agent must keep `root-after` separate from `root-before` and stop on a usage limit (single-id mode prints no
`stopped:` line: an exit-1 `failed` line with no `class=` word is a limit; never retry).

## 1. State

| | |
|---|---|
| Branch | `feat/verdict-skim-narrowing`, cut from `main` at `000ded3` |
| Commits | `2c16390` identity, `eaf7a00` research, `e906db1` plan, `ec642e5` plan review, then the Phase 1 commit `feat(verdict-skim-narrowing): ... (p1)` and a sha-citation commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 11 (`grep -c '^- \[ \]' plan.md`): 1.6 [reviewer] and Phase 2 |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/verdict-skim-narrowing/tuning.md` | new: method, before tables for 20 videos and 10 posts, distributions, anchors; empty „After” header |
| `context/changes/verdict-skim-narrowing/plan.md` | Progress rows 1.1–1.5 ticked with the phase sha |
| `context/changes/verdict-skim-narrowing/handoff.md` | this file |
| scratchpad `root-before/` (not in the repo) | 30 stored summaries on the HEAD prompts, `summarise.log`; `before-readout.txt`, `loop-before.sh` beside it (the loop script is reusable for `after`) |

## 3. Verification

| Command | Result |
|---|---|
| corpus check (`sqlite3 -readonly` integrity + count on the corpus) | `ok`, `0` before the run |
| 30 single-id `summarise` calls on `root-before` | 30 stored rows, 0 failures, 0 retries; `summary_failures` 0 |
| prompt proof | no `data/settings.db` in `root-before`; every per-item line and stored `prompt_sha256` `e3fad1a8` (videos) / `e3536bfd` (posts) = `shasum` of the files |
| `pnpm run usage` on `root-before` | summarise 20 calls 455149 tokens 1.635766 USD; summarise_post 10 calls 77738 tokens 0.307005 USD; 30 calls total (cap 33; plan cap 90 for the change) |
| Before distribution | videos: watch 1, skim 9, skip 10; posts: skim 5, skip 5; anchors equal the archived verdicts (no drift) |
| `data/ai-digest.db` mtime | `1794351681` before and after; `git status --porcelain data/` empty; no `<transcript>`/`<post>` in `tuning.md` |
| Deliberate break `ANTHROPIC_API_KEY=x … summarise TWoS5Nmyoc8` | red: exit 2, message without the value, `summaries` count still 0. Restored by not setting it (the loop then ran with `env -u`). Meta-check: proves the subscription-only refusal comes before the database/call, not the verdict logic |
| lint + format:check | OK |
| typecheck (`next typegen` + `tsc`) | OK |
| Vitest | 206 files / 3875 tests (baseline 206 / 3875, +0 / +0) |
| build | OK |
| smoke 3100 | `portal-local: ok`, all PASS |
| E2E | skipped (`Full e2e in phase gate: no`) |

Note: `sqlite3 -readonly` on a WAL database in the sandbox-less shell printed `unable to open database file` in the loop's
"already stored" guard, so the guard was inert; harmless (a stored id prints without a call) and no id was double-run (30 calls).
Read-outs on `root-before` used plain `sqlite3`.

## 4. Next command

`/10x-implement verdict-skim-narrowing phase 2`

## 5. Open

- Phase 2 baseline to beat (see `tuning.md`): videos skim 9 -> must be <= 8 and skip >= 8 (plan criteria; already skip 10, so
  mainly skim must fall); posts skip 5 of 10 already (criterion: >= 3 skip, not all skim — already met before, so judge by
  moved items). Consider that the plan's thresholds are weak against this baseline: the real aim is moving the skim items
  that are only "interesting concept" (e.g. `TWoS5Nmyoc8`, `k87Iqft91j8`, `r5iPi8RL7A8`, `9KvI-zg4mfo`, `0q0UbO4oqgQ`).
- Corpus and `root-before` in the scratchpad (`/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad/`); rebuild per `research.md` § 3 if gone. Create `root-after` from `corpus-2026-11-26`, not from `root-before`.
- Human checklist (Progress rows, after the deploy): 2.8 [human], 2.9 [human], 2.10 [human].
- Reviewer rows: 1.6, 2.7, 2.8's precondition (`src/core/settings/effective.ts` `effectiveSummariseConfig`).
- Follow-ups to write in Phase 2 (`follow-ups/review-fixes.md`): `src/core/digest/render.ts` `verdictOf` fallback; re-grading stored verdicts; model-bump tuning procedure; carried `2026-11-10-video-verdict-summary` #8.

## 6. Autonomous decisions

1. **Single-id loop with a script** (`loop-before.sh`), stop rule per plan step 3; no stop triggered. Would change it: a limit line.
2. **Abridged reasons truncated mechanically** (~170 chars at a word boundary) in `tuning.md`. Would change it: a reviewer wanting full reasons.
3. **Sha citations in a second commit** (no amend allowed by the contract). Would change it: the orchestrator preferring a different scheme.
4. **E2E skipped** per the phase's `Full e2e in phase gate: no`.
