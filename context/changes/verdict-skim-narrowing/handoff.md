# Handoff — `verdict-skim-narrowing` (slice fix:verdict-skim-narrowing)

Written by the `/10x-plan-review` step: plan reviewed, 2 CRITICAL + 2 WARNING fixed in `plan.md`, verdict PROCEED.
The next agent must know that a single-id `summarise <id>` prints **no** `summarise:` header and **no** `stopped:`
line (`src/core/run-summarise.ts` `runSummarise`, single-id branch): a usage limit is exit 1 with a `failed` line
without `class=` — stop the loop on it (plan Critical Implementation Details step 3), never retry.

## 1. State

| | |
|---|---|
| Branch | `feat/verdict-skim-narrowing`, cut from `main` at `000ded3` |
| Commits | 4 on the branch after this step: `2c16390` identity, `eaf7a00` research, `e906db1` plan, then `docs(verdict-skim-narrowing): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 16 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/verdict-skim-narrowing/reviews/plan-review.md` | the review: F1–F6, verdict PROCEED |
| `context/changes/verdict-skim-narrowing/plan.md` | fixed: single-id output facts (Current State), stop rule (step 3), prompt proof without header (step 4, P1 contract, rows 1.2/2.3, P2 criterion), version-1 read-out before re-tune (P2 § 4), carried follow-up #8 (P2 § 5), two risk lines (F5, F6) |
| `context/changes/verdict-skim-narrowing/change.md` | `status: plan_reviewed` |
| `context/changes/verdict-skim-narrowing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/verdict-skim-narrowing` |
| `ls -l` of 7 plan paths | all exist |
| `shasum -a 256 src/core/prompts/summarise{,-post}.md \| cut -c1-8` | `e3fad1a8`, `e3536bfd` (match the plan) |
| corpus `sqlite3 -readonly … pragma user_version; select count(*) from summaries` | `8`, `0`; `ids.txt` 20 videos + 10 posts |
| `.schema summaries` / `.schema items` | `json`, `prompt_sha256`, `kind`, `title` exist (read-out query valid) |
| `runSummarise` read | API-key refusal returns 2 before the DB opens; single-id branch prints no header / no `stopped:` (F1, F2) |
| `.env` variable names | no `ANTHROPIC_API_KEY`; the temp root has no `.env`, so only the local login / OAuth token authenticates |
| Progress rows | 16, unchanged count; Driver/Full-e2e lines present and right in both phases |
| Local gate | not run: docs-only step |
| Claude calls in this step | 0 |

## 4. Next command

`/10x-implement verdict-skim-narrowing phase 1`

## 5. Open

- Corpus in the scratchpad (`/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad/corpus-2026-11-26/`), present on 2026-11-26; rebuild per `research.md` § 3 if gone.
- Human checklist (Progress rows, after the deploy): 2.8 [human] /settings active default + preview on 2–3 items, then
  W49 digest (2026-12-04), closes H-001; 2.9 [human] accept the `skip` examples/tie-break and the lost TL;DR of a `skip`
  video; 2.10 [human] PRD § Business Logic wording (and `ai-digest-2-PLAN.md` § 4) via `/10x-prd` or not.
- Reviewer rows: 1.6, 2.7, 2.8's precondition (`src/core/settings/effective.ts` `effectiveSummariseConfig`).
- Follow-ups to write in Phase 2 (`follow-ups/review-fixes.md`): `src/core/digest/render.ts` `verdictOf` fallback;
  re-grading stored verdicts; model-bump tuning procedure; carried `2026-11-10-video-verdict-summary` #8.

## 6. Autonomous decisions

1. **F1/F2 fixed in place, not RETHINK.** They are wrong facts about the single-id CLI output, not a wrong approach;
   the fix is the stop rule and the proof source. Would change it: the implementer finding the single-id path cannot
   distinguish a limit from an item failure at all (then a `src/core` change would be needed — out of scope, BLOCKED).
2. **Prompt source proven by the absence of `<root>/data/settings.db`**, not by running the batch path for a header
   (the batch path would summarise all 31 videos + 15 posts, beyond the call cap). Would change it: a stored
   settings.db appearing in the corpus.
3. **Follow-up #8 carried, not done**: input.ts/summaries.ts hardening is unrelated to verdict wording; same reason as
   two earlier carries. Would change it: the owner asking for it in this change.
4. **Product decisions left to the existing `[human]` rows 2.8–2.10 and `[human-review]` decisions**; none clearly
   contradicts the PRD (a stricter reading of „przydatna”). Would change it: the owner's preview pushing good items to
   `skip`.
