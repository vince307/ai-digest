# Handoff — `verdict-skim-narrowing` (slice fix:verdict-skim-narrowing)

Written by the `/10x-impl-review` step, final pre-merge state by the ship step: review APPROVED, `MERGE: CLEAR`; the v1 overshoot (skim 0, three skim→watch) was judged a defect and fixed by one re-tune round (`7fac098`), which spent the change's 90-call cap.
The next agent must not run any further corpus or `--force` call for this change, and must ship the v2 prompts (sha8 `f2ebb397` videos / `6d868e99` posts).

## 1. State

| | |
|---|---|
| Branch | `feat/verdict-skim-narrowing`, cut from `main` at `000ded3` |
| Commits | `2c16390`..`a101fca` (8, identity → implement handoff), `7fac098` fix (re-tune), then `docs(verdict-skim-narrowing): impl-review` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-26-verdict-skim/run-log.md |
| `change.md` status | `archived` (ship step, `/10x-archive`) |
| Progress rows remaining | 3 (`grep -c '^- \[ \]' plan.md`): 2.8, 2.9, 2.10 [human] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/prompts/summarise.md` | v2 `verdict` bullets: `watch` = whole film worth watching (one applicable section → `skim`); `skim` (a)–(c) with (c) „gives more than its mention in `tldr`/`whats_new`”; pinned tie-break + „a section meeting (a)–(c) is `skim`”. sha8 `f2ebb397` |
| `src/core/prompts/summarise-post.md` | v2: same (c) softening and tie-break addition; `watch` unchanged. sha8 `6d868e99` |
| `context/changes/verdict-skim-narrowing/tuning.md` | § Re-tune round: why, edits, v1/v2 tables, distribution of all versions, v2 acceptance, 90 calls; stale v1 call-count line fixed |
| `context/changes/verdict-skim-narrowing/follow-ups/review-fixes.md` | follow-up 5 rewritten as `[human]` (posts still 0 `skim`) with a Trigger |
| `context/changes/verdict-skim-narrowing/reviews/impl-review.md` | review report, F1–F5, ends `MERGE: CLEAR` |
| `context/changes/verdict-skim-narrowing/plan.md` | rows 1.6, 2.7 ticked with `7fac098` |
| `context/changes/verdict-skim-narrowing/change.md` | status `impl_reviewed` |
| scratchpad `root-retune/`, `loop-retune.sh`, `retune-readout.txt` (not in the repo) | 30 v2 summaries |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | 206 files / 3877 tests (baseline 206 / 3875, +0 / +2) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` (3102/3103 free before and after) | 113 passed (baseline 113, +0) |
| Deliberate break: removed „W `verdict_reason`” from the video `skim` bullet | video guard row red (1 failed / 17 passed); restored, sha8 `f2ebb397`, 18 passed. Meta-check: pins the video prompt text, not model behaviour (that is the corpus run) |
| Re-tune corpus run, 30 × `summarise <id> --force` on `root-retune` | 0 failures, stored sha8s = file shasums, no `settings.db`; videos 1/3/16, posts 0/0/10; three promoted items back to `skim` with `mm:ss`; anchors kept; no watch→skip |
| `pnpm run usage` on `root-retune` | summarise 40, summarise_post 20 (30 copied from `root-after`) → change total 90 calls (cap 90), re-tune ≈ 1.92 USD estimate |
| `data/ai-digest.db` mtime | `1794351681` unchanged |
| Hook bypass check | `.claude/settings.json` untouched, no `--no-verify` in the branch log |
| What runs by itself | only the nightly `summarise`; the tuning used the real CLI path (`effectiveSummariseConfig` → image prompt → Agent SDK → `summaries`); the unchanged batch loop was not run |

## 4. Next command

none — shipped

## 5. Open

- Human checklist (after deploy): 2.8 [human] /settings shows the image prompts active (`src/core/settings/effective.ts` `effectiveSummariseConfig`) and the preview + W49 digest look right; 2.9 [human] owner accepts the `skip` examples, tie-break and the tightened `watch` (`src/core/prompts/summarise.md` `verdict` bullets); 2.10 [human] PRD wording via `/10x-prd`.
- Posts have no `skim` on the corpus (v1 and v2): follow-up 5 `[human]` in `follow-ups/review-fixes.md` (`src/core/prompts/summarise-post.md` `skim` bullet), needs a new change (cap spent).
- Follow-ups 1–4 unchanged (`src/core/digest/render.ts` `verdictOf`, regrade, model-bump procedure, carried #8).
- Ship: the prompts ship in the image (`Engine image affected: yes`); verify after deploy that `summarise:` prints `prompt=image/f2ebb397 post_prompt=image/6d868e99`.

## 6. Autonomous decisions

1. **v1 overshoot is a defect; one re-tune round run** (step prompt). Rejected: accept v1 (removes „Przejrzeć”, `watch` inflation against „worth watching in full”). Would change it: the owner wanting an empty „Przejrzeć”. `[human-review]` via row 2.9.
2. **Video `watch` bullet tightened** although the plan kept it unchanged (review F2, orchestrator directive). Would change it: the owner preferring the original `watch` wording.
3. **No 3-call stability check**: it plus the re-tune would exceed the 90-call cap; the re-tune moving exactly the three items back is the evidence. Would change it: a higher cap.
4. **v2 kept**: meets every bound; tie-break sentence kept verbatim (guard rows). Would change it: owner's W49 read.
5. **Review done inline, no subagents**: 3 source files in the diff. Would change it: a wider diff.
6. **Re-tune root copied from `root-after`** to keep v1 rows as evidence; its `usage.db` includes the 30 v1 calls, subtracted in `tuning.md`.
7. **Archived with 3 open `[human]` rows (2.8–2.10)** (ship step): they are a post-run checklist for the owner, not a blocker; the SHA-repoint offer of `/10x-archive` declined (phase SHAs are the run's evidence). Would change it: an automated row left open.
