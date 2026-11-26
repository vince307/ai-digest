<!-- PLAN-REVIEW-REPORT -->
# Plan Review: verdict-skim-narrowing Implementation Plan

- **Plan**: `context/changes/verdict-skim-narrowing/plan.md`
- **Mode**: Deep (code checks done inline; no sub-agent)
- **Date**: 2026-11-26
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 2 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1–F3 fixes |
| Plan Completeness | WARNING → PASS after F4 fix |

## Grounding

Grounding: 7/7 paths ✓ (`src/core/prompts/summarise.md`, `summarise-post.md`, `src/core/summarise/input.test.ts`,
`src/core/settings/effective.ts`, `src/core/run-summarise.ts`, `src/core/digest/render.ts`,
`src/core/settings/operations.ts`), symbols ✓ (`runSummarise`, `effectiveSummariseConfig`, `verdict` bullets, sha8s
`e3fad1a8`/`e3536bfd` recomputed), corpus ✓ (scratchpad `corpus-2026-11-26`: `user_version` 8, 0 summaries, `ids.txt`
20 + 10 ids), schema ✓ (`summaries.json`, `items.kind/title` exist for the read-out query), archived anchors ✓
(`tuning.md`: ANeMTAvDlxs watch, RYIV5E2Xq60 skim, XzjSx7u9mGw/1v7ldJiyH-Y skip), brief↔plan ✓.
Driver lines: both `impl`, right (model output; the guard test is not a red-green driver). `Full e2e in phase gate: no`
on both: right (no rendered UI or route code changes; /settings shows the new default through `imagePrompt`).
Progress↔Phase: 6+1 / 6+4 rows match the criteria 1:1.

## Findings

### F1 — Stop rule relies on a `stopped:` line single-id mode never prints

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Current State Analysis (single-id bullet); Critical Implementation Details step 3
- **Detail**: The plan claimed a single-id `summarise <id>` "runs the batch path" and prints `stopped: usage or rate
  limit …`. In `src/core/run-summarise.ts` `runSummarise` the `ids.length === 1` branch returns before the batch: a
  limit prints `video=<id> failed attempts=<n> reason="…"` with no `class=` word and exits **1**. Under the plan's rule
  ("stop on `stopped:` or exit 2; exit 1 = single item failure, retry once") a usage limit would be retried and the
  loop would walk all remaining ids into the limit — the retry loop AGENTS.md forbids. "3 in a row" also does not
  exist in single-id mode.
- **Fix**: Stop rule rewritten: stop on exit 2, on an exit-1 `failed` line without `class=`, and after 3 failing ids
  in a row; capture `2>&1`; Current State bullet corrected.
- **Decision**: FIXED in plan.md

### F2 — Prompt proof reads a `summarise:` header single-id mode never prints

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details step 4; Phase 1 contract and criterion 1.2; Phase 2 § 4 and criterion 2.3
- **Detail**: The `summarise:` header (with `prompt=<data|image>/<sha8>`) is printed only in the batch path; criteria
  1.2 and 2.3 could never pass as written. The per-item stderr line carries `prompt=<sha8>` and the stored row carries
  `prompt_sha256`; "image" is proven by the absence of `data/settings.db` in the temp root
  (`effectiveSummariseConfig` falls back to `imagePrompt`).
- **Fix**: Step 4, both contracts and rows 1.2/2.3 now check `test ! -e <root>/data/settings.db`, the per-item
  `prompt=` sha8 and the stored `prompt_sha256` against `shasum` of the prompt files.
- **Decision**: FIXED in plan.md

### F3 — Re-tune `--force` overwrites the version-1 after rows

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 4
- **Detail**: The re-tune runs `--force` on `root-after`, which replaces each row; the plan asks for both versions'
  tables but did not say to read version 1 out first.
- **Fix**: Phase 2 § 4 now writes the version-1 after table into `tuning.md` before the first `--force`.
- **Decision**: FIXED in plan.md

### F4 — Follow-up `2026-11-10-video-verdict-summary` #8 trigger fires and was not addressed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 5 (follow-ups)
- **Detail**: #8 (prompt-input hardening) has `Trigger: … or the next edit of src/core/summarise/`. change.md said it
  fires only if the plan edits `src/core/summarise/`, but Phase 2 edits `src/core/summarise/input.test.ts`. Deferral
  is justified (input.ts/summaries.ts hardening, unrelated to verdict wording; carried the same way twice before), but
  it must be recorded.
- **Fix**: Phase 2 § 5 now writes a "Carried" line for #8 with the reason. Other verdict/prompt follow-ups re-checked
  (verdict-summary #3, #6; blog-post-summaries #7; item-browse #6; filters-prompts-model #12; run-and-source-status
  dashboard sentence): not fired or already included (#6 → follow-up 3) — change.md's table holds.
- **Decision**: FIXED in plan.md

### F5 — `git status --porcelain data/` proves nothing

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: criterion 1.3
- **Detail**: `data/` is gitignored, so the check is always empty; the mtime comparison is the real guard. Harmless.
- **Fix**: Recorded under Open Risks & Assumptions.
- **Decision**: RECORDED

### F6 — Phase 2 is heavy for one agent

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 2
- **Detail**: Prompt edits, ≤ 30 after calls, ≤ 30 re-tune calls, guard tests, gate and follow-ups. Each call's output
  goes to a log, not the context, so it fits; the resumable roots make a `NEEDS_CONTINUATION` cheap.
- **Fix**: Recorded under Open Risks & Assumptions (continuation point named).
- **Decision**: RECORDED

## Other checks (no finding)

- Live tuning safety: absolute literal scratchpad paths, `cp -R` of the frozen corpus, never `data/`; `env -u
  ANTHROPIC_API_KEY` and the CLI's own refusal (`runSummarise` returns 2 before opening the DB); the temp root has no
  `.env`, so `CLAUDE_CODE_OAUTH_TOKEN`/local login is the only auth; hard cap 90 calls counted from `usage:` lines;
  daytime window; resume idempotent (stored id → no call). Corpus rebuild recipe in research § 3 with the
  no-replacement rule. Record committed (`tuning.md`, titles + abridged reasons only).
- Deliberate breaks: P1 (API key → exit 2, count unchanged) proves only the refusal, and the plan says so; P2 (delete
  the tie-break from `summarise-post.md` → post guard red) proves the guard pins the text, not model behaviour — stated.
- Product decisions vs PRD: the stricter reading of „przydatna jest jedna sekcja”, the `skip` examples, the lost TL;DR
  of a `skip` video and the no-backfill choice are all `[human-review]` / `[human]` rows (2.8–2.10). H-001's „tune on
  /settings preview before saving” is kept as the owner's post-deploy row 2.8 (the run cannot touch production).

VERDICT: PROCEED — the approach (measure, edit two prompts, re-measure on a frozen corpus) is sound; the two CRITICALs were wrong assumptions about single-id output and are fixed in plan.md.
