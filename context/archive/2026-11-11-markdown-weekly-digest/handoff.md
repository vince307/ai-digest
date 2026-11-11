# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-impl-review` step of run `2026-11-11-s05-s08-s06`; final pre-merge state set by the ship step (archive + PR). The full-plan review is APPROVED with `MERGE: CLEAR` (0 critical, 2 warnings: one fixed in `6037886`, one deferred to S-06); `change.md` is `impl_reviewed`. The next agent must not lose follow-up #8 (HTML escaping) when S-06 renders this Markdown with `marked`.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | `71cd426`..HEAD: docs commits, `91a9531` (p1), `3005dd3` (p2), `f1bb610` (p3), `7929cff` (p4), `6037886` (review fix), plus this step's `docs(markdown-weekly-digest): impl review` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-s05-s08-s06/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-11-11-markdown-weekly-digest/`, commit `chore(archive): close markdown-weekly-digest`) |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): 4.10, 4.12 `[reviewer] (CI at ship)`; 4.13, 4.14 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/markdown-weekly-digest/reviews/impl-review.md` | review report, findings F1–F6, evidence table, ends with `MERGE: CLEAR — …` |
| `AGENTS.md` | `pnpm run build-digest` exit 2 now names the failed build (F1), commit `6037886` |
| `context/changes/markdown-weekly-digest/plan.md` | rows 1.5, 2.5, 3.5, 4.11 ticked `— impl-review`; Phase 4 `[human]` deviations bullet extended (F3) |
| `context/changes/markdown-weekly-digest/follow-ups/review-fixes.md` | follow-up #8 (raw HTML in titles/summary fields, `Trigger: S-06`) |
| `context/changes/markdown-weekly-digest/change.md` | `status: impl_reviewed` |
| `context/changes/markdown-weekly-digest/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files / 711 tests passed = baseline 34 / 652 + 4 files / +59 tests |
| `pnpm build` | exit 0 |
| shellcheck v0.11.0 (AGENTS.md form, sandbox off) | exit 0, no output |
| `docker build --platform linux/amd64 -t ai-digest:s05-review .` + `scripts/image-smoke.sh ai-digest:s05-review` | `PASS: build-digest in the image: Polish header`, `ALL PASSED` |
| Deliberate break (repeated-item boundary) | removed the `NOT EXISTS digest_items` filter in `createDigestStore` `candidates` and made `insertClaim` `INSERT OR IGNORE` → 10 red (L1–L4, R1–R4; command-level same-week rebuild `added=1 listed=2` and second-connection `added=0 listed=1`); restored, diff clean. Meta-check: the eligibility filter is tested independently of the `item_id` PRIMARY KEY |
| Migration 0004 on data | backup copy of `data/ai-digest.db` (v3: 350 items, 4 transcripts, 0 summaries) under `/private/tmp/claude-501/s05-review`; `openDatabase` → `user_version 4`; `items`/`transcripts`/`summaries` identical to the pre-migration copy; integrity ok, FK check empty; PK/CHECK/FK constraints hold on real ids (rolled-back transaction) |
| Non-empty live build | `summarise 1v7ldJiyH-Y` (skim) and `summarise ANeMTAvDlxs` (watch) on the copy, subscription login, exit 0. `build-digest` #1 `added=2 listed=2 watch=1 skim=1 skip=0 no_transcript=0 held=13 skipped=0`, exit 0; header `# AI Digest — tydzień 46 (2–4 listopada 2026)`, `2 nowych · 1 warto obejrzeć · 1 przejrzeć · 0 pomiń`. #2 same day `added=0 listed=2`, file byte-identical. `data/ai-digest.db` mtime unchanged; no repo `digest/` |
| CI-at-ship rows | `scripts/ci-local.sh --log 6a6e1f7… image` shows `ALL PASSED`; `… gate` shows `Test Files  34 passed (34)` |
| E2E | not run: E2E=off |
| Hooks | no bypass; settings and hook files predate the run |

## 4. Next command

`none — shipped`

## 5. Open

- Ship: rows 4.10 (job `image`, line `PASS: build-digest in the image: Polish header` and `ALL PASSED`) and 4.12 (job `gate`, `Test Files 38 passed`, none failed) on the PR head's `ci-local` logs.
- Restated triggers for later slices: follow-ups #1, #2, #8 `Trigger: S-06` (sent digests must not grow; HTML mail from the same Markdown; escape HTML in third-party text before `marked`); #3, #4 `Trigger: S-08` (attempt limit in the `no_transcript` predicate; one-time floor). Archived at `context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md`.
- Archive: open [human] rows 4.13, 4.14 are a post-run owner checklist (listed in the PR), not an archive blocker; 4.10, 4.12 are ticked by the ship step from the PR head's `ci-local` logs.
- Human checklist: 4.13 read the first real digest, decide on a one-time floor; 4.14 confirm or reverse the plan § 5 deviations listed in plan.md Phase 4 (now incl. unreadable-summary handling, the empty-week sentence, the `., ` join in `**Fragmenty:**`).
- Follow-ups in `follow-ups/review-fixes.md`: #8 HTML escaping of third-party text in `render.ts` `linkText`/`oneLine` before `marked` (S-06); #1–#2 S-06; #3–#4 S-08; #7 `scripts/image-smoke.sh` vs observability #14.
- Maintainer cleanup: temp roots `/private/tmp/claude-501/s05-review` (this step) and `/private/tmp/claude-501/s05-live` (phase 4) hold database copies only; Docker tags `ai-digest:s05-review` and `ai-digest:s05-p4` can be removed (`docker rmi`).
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **No subagents** for drift/quality: 7 production files read in full in the main context. Rejected: two subagents (overhead larger than the diff). Would change: a diff over ~15 production files.
2. **Live summaries by real `summarise`** (2 videos via `summarise <id>`, not the batch, to cap at 2). Rejected: fixture SQL rows (the subscription worked). Would change: an auth or network failure.
3. **F2 deferred, not fixed**: escaping HTML in the Markdown would put `&lt;` in the reader's file; the risk exists only once HTML is produced (S-06). Would change: S-05's file being fed to an HTML renderer before S-06.
4. **F3 fixed in the plan body, not in the Progress step title** (titles must not be renamed). Would change: the orchestrator reading [human] scope from Progress titles only.
5. **Reviewer rows ticked with `— impl-review`** instead of a sha (they verify, not change code). Would change: a Progress convention requiring a sha.
6. **Triage taken in place** (skill's "how to proceed" → saved report, decisions recorded in it).
7. **Archive despite warnings** (ship step): `/10x-archive` warned 4 pending rows (0 automated, 4 manual: 4.10, 4.12 CI at ship; 4.13, 4.14 [human]) and 5 rows with `— impl-review` instead of a sha; chosen `Continue archiving (Recommended)`. Rejected: `Resume implementation` (nothing left to implement). SHA re-point not offered: every cited sha is on this branch and survives a merge commit. Would change: an automated row pending or a sha missing from the branch.
