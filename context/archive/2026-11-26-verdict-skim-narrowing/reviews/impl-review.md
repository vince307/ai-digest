<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: verdict-skim-narrowing

- **Plan**: context/changes/verdict-skim-narrowing/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-26
- **Verdict**: APPROVED (after the re-tune fix `7fac098`)
- **Findings**: 0 critical, 1 warning (fixed), 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F2: the re-tune changed the video `watch` bullet the plan kept unchanged; documented) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (re-run by this step, sandbox disabled)

| Check | Result |
|---|---|
| Diff scope `git diff 000ded3..HEAD` | `src/core/prompts/summarise.md`, `summarise-post.md` (`verdict` bullets only), `src/core/summarise/input.test.ts` (+2 rows), change docs; no `Dockerfile`, schema, migration, UI, `deploy/` |
| Hook bypass | none: `.claude/settings.json` not in any commit or the tree, no `--no-verify` in the log, hooks not muted |
| lint + format:check | OK |
| typecheck (`next typegen` + `tsc --noEmit`) | OK |
| Vitest | 206 files / 3877 tests = baseline 206 / 3875 + 0 files / +2 tests |
| build, smoke 3100 | OK, `portal-local: ok` |
| E2E full suite (ports 3102/3103 free before and after) | 113 passed = baseline 113 + 0 |
| Deliberate break (re-executed, a different row than the implement step's): drop „W `verdict_reason`” from the video `skim` bullet | video guard row red (1 failed, 17 passed); restored, sha8 back to `f2ebb397`, 18 passed. Meta-check: proves the text pin of the video prompt, not model obedience (that is the corpus run) |
| Stale-text sweep | `grep -rn 'gdy przydatna jest jedna' src AGENTS.md` empty; no other prompt, portal copy or AGENTS.md line defines the `skim` meaning (`AGENTS.md` says only „watch/skim/skip verdict”) |
| Re-tune run (`root-retune`) | 30 `--force` calls, 0 failures, stored sha8s `f2ebb397`/`6d868e99` = `shasum` of the files, no `settings.db`; `data/ai-digest.db` mtime `1794351681` unchanged; 90 calls in all (cap 90) |
| What runs by itself | only the nightly `summarise`; the tuning runs went through the real CLI (`pnpm run summarise <id> [--force]` → `effectiveSummariseConfig` → image prompt → Agent SDK → `summaries`), the same prompt resolution and adapter the nightly batch uses (the batch loop itself is unchanged code) |

## Findings

### F1 — Version 1 removed „Przejrzeć” and inflated „Obejrzeć”

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: src/core/prompts/summarise.md, src/core/prompts/summarise-post.md (`verdict` bullets)
- **Detail**: On the corpus version 1 gave videos watch 4 / skim 0 / skip 16 (before 1 / 9 / 10) and posts 0 / 0 / 10. H-001 asked to narrow „Przejrzeć”, not remove it. Three before-`skim` videos (`0q0UbO4oqgQ`, `TWoS5Nmyoc8`, `jVBlkOF8sHk`) became `watch` with an unchanged `watch` bullet; `jVBlkOF8sHk`'s own before reason is section-shaped (69 min, work on someone else's project, value in two sections), so the move is the prompt's doing: an applicable item that could no longer meet `skim` (a)–(c), especially (c) „not already in `tldr`/`whats_new`” which the model's own TL;DR always satisfies, fell into the loose `watch` bullet. Judged a defect, not sampling.
- **Fix**: One re-tune round within the plan's cap: `watch` needs the whole film (or most of it); one applicable section with the rest intro/opinion/sponsor/someone else's project is `skim`; (c) softened to „gives more than its mention in `tldr`/`whats_new` (shows how)”; the pinned tie-break sentence kept, plus „a section meeting (a)–(c) is `skim` even when the rest is `skip`” (posts: (c) and tie-break the same).
  - Strength: v2 gives videos watch 1 / skim 3 / skip 16, the three promoted items back to `skim` with timestamped reasons, anchors kept, no `watch`→`skip`.
  - Tradeoff: posts still 0 `skim` (F3); one run per version.
  - Confidence: MED — single sample per item, but the v1→v2 move of exactly the three items matches the edit.
  - Blind spot: real weekly mix (row 2.8).
- **Decision**: FIXED — `7fac098` (`tuning.md` § Re-tune round)

### F2 — The video `watch` bullet changed although the plan kept it

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/prompts/summarise.md (`watch` bullet); plan.md § Desired End State („`watch` wording is unchanged”)
- **Detail**: The re-tune tightened `watch` (the orchestrator's review directive and the plan's re-tune clause allow a second prompt edit). The meaning narrows toward the PRD's intent („worth watching”), it does not add a verdict.
- **Fix**: Documented in `tuning.md` § Re-tune round and row 2.7; the owner's rows 2.8/2.9 cover it.
- **Decision**: ACCEPTED

### F3 — Posts have no `skim` on the corpus

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: src/core/prompts/summarise-post.md (`skim` bullet)
- **Detail**: Posts 0 / 0 / 10 in v1 and v2. The five before-`skim` posts are news, interviews, a retrospective and a release note; each `skip` reason is concrete. Bounds met (skim < 5, ≥ 3 skip), but „📝 Blogi” may show no „przejrzeć” post. The change's 90-call cap is spent.
- **Fix**: `[human]` follow-up 5 (`follow-ups/review-fixes.md`, Trigger: owner feedback in row 2.8 or a W49 digest with no blog post outside „Pomiń”).
- **Decision**: DEFERRED (follow-up 5)

### F4 — Anchor `RYIV5E2Xq60` skim → skip

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/verdict-skim-narrowing/tuning.md (Acceptance)
- **Detail**: Not on the plan's anchor list; `skip` in v1 and v2 with the same reason (the setup is only announced for a later video). Stable across two versions, consistent with „a concept without a way to apply it is not enough”.
- **Fix**: Accepted; recorded in the v2 acceptance table.
- **Decision**: ACCEPTED

### F5 — Stale „no re-tune round was needed” line

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/verdict-skim-narrowing/tuning.md (After, version 1 — call count paragraph)
- **Fix**: Reworded to point at the re-tune round and the 90-call total.
- **Decision**: FIXED — `7fac098`

## Reviewer rows

- 1.6 ticked: before table has all 30 ids of `ids.txt` (checked by script), 1+9+10 = 20 and 0+5+5 = 10, anchors compared with the archived `tuning.md`, only titles and abridged reasons, 30 calls ≤ 33.
- 2.7 ticked: before/v1/v2 per id, every moved item named with reasons, acceptance per criterion for v1 and v2, re-tune round with sha8s `f2ebb397`/`6d868e99`, 90 calls ≤ 90; prompt diff touches only the `verdict` bullets, Polish with tool names in English.

## Autonomous decisions

1. **Overshoot = defect, one re-tune round** (step prompt). Rejected: accepting v1 (removes the category H-001 wanted narrowed; `watch` inflation contradicts „worth watching in full”). Would change it: the owner saying an empty „Przejrzeć” is what he wants.
2. **No separate 3-call stability check**: 60 + 3 + 30 > 90 cap; the re-tune itself is the stronger test (exactly the three items moved back). Would change it: a higher cap.
3. **Kept v2** (meets every bound). The pinned tie-break sentence stayed verbatim so the guard rows still hold.
4. **Inline review, no subagents**: the diff is three source files; both drift and safety checks were done in the main context with full evidence above. Would change it: a wider diff.
5. **Re-tune root is a copy of `root-after`** (keeps v1 rows untouched for evidence); its `usage.db` carries the 30 v1 calls, subtracted in `tuning.md`.

MERGE: CLEAR — no open CRITICAL, every automated criterion met and re-run green (Vitest 206/3877, E2E 113), the overshoot fixed by one re-tune round within the 90-call cap; the post-`skim` residue is a [human] follow-up.
