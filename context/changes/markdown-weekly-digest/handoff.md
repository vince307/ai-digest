# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-plan-review` step of run `2026-11-11-s05-s08-s06`. Verdict PROCEED; `plan.md` now has 4 phases
(the thin image phase was merged into the docs/live phase) and 29 Progress rows; `change.md` is `plan_reviewed`; no
code yet. The next agent must not accept any timestamp as the "since the previous digest" boundary, and must run the
populated-v3 constraint cases with `foreign_keys = ON` (a bare `new Database` has them off).

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | 4 on the branch: change identity, research, plan, `docs(markdown-weekly-digest): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/markdown-weekly-digest/reviews/plan-review.md` | Review report: 0 critical, 4 warnings (fixed), 4 observations; ends `VERDICT: PROCEED` |
| `context/changes/markdown-weekly-digest/plan.md` | Fixed: Phase 1 proof (`foreign_keys = ON`, 0002/0003 proof counts), break (d)/(d2) split, `.immediate()` transaction + Phase 3 concurrent-build cases, Phases 4+5 merged into Phase 4 (Progress 4.1–4.14), follow-ups intent records deferred #6/#24, Known risks F5–F7, Autonomous decisions |
| `context/changes/markdown-weekly-digest/plan-brief.md` | Phases table and effort updated for 4 phases |
| `context/changes/markdown-weekly-digest/change.md` | `status: plan_reviewed` |
| `context/changes/markdown-weekly-digest/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/markdown-weekly-digest` |
| Read `src/core/db/open.ts` `openDatabase` / `migrate` | `foreign_keys = ON`, `busy_timeout = 5000` only in `openDatabase`; `migrate(db, dir)` accepts a directory (proof pattern works) |
| Read `src/core/db/db.test.ts` `describe("migrations")` | 0002 and 0003 proofs both call real `migrate` and assert `user_version` 3 → both move with 0004 (F1) |
| Read `src/core/db/transcripts.ts` `waitingVideos` | `NO_CAPTIONS_WINDOW_MS` unexported; planned held/`no_transcript` split is its exact complement |
| Read `src/core/db/items.ts` `createItemStore` | `insertItem` `ON CONFLICT DO NOTHING`; only `deletePending` deletes (pending only) |
| `ls src/core/digest` | absent → `tdd` drivers for P1–P3 correct |
| `grep` `.ci-local/6a6e1f7…/image.log`, `gate.log` | `ALL PASSED`; `Test Files  34 passed (34)` (ANSI-coloured; regex still matches) |
| `grep -c '^- \[ \]' plan.md`; phase headers | 29 rows; 4 `## Phase N` ↔ 4 `### Phase N`; each body has `Driver:`, `Driver why:`, `Full e2e in phase gate: no` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main `6a6e1f7`: 34 test files, inherited) |

## 4. Next command

`/10x-tdd markdown-weekly-digest phase 1`

## 5. Open

- Human checklist (Progress rows, `[human]`): 4.13 read the first real digest, decide a one-time floor; 4.14
  confirm/reverse plan § 5 layout deviations, header range = min–max publication date, empty week still writes a
  file, `blocked`/`error` held until S-08.
- `[reviewer] (CI at ship)` rows: 4.10 (image log `^PASS: build-digest in the image: Polish header$` + `ALL PASSED`),
  4.12 (gate `Test Files .*passed`, none failed).
- Known risks added (plan.md `## Known risks`): file written/commit failed across a week rollover (S-06 must send
  only weeks with a `digests` row); CASCADE on `digest_items.item_id`; CI smoke only proves the single-date header.
- For S-06: `digests.sent_at` freeze, unsent-earlier-digest handling, send only weeks with a `digests` row.
- For S-08: extend `createDigestStore` `eligible` `no_transcript` predicate with the attempt limit.
- Writer-side follow-up #8 parts, `2026-11-10-video-transcripts` #6 and `2026-11-11-observability-fixes` #24 stay
  open (recorded by Phase 4's follow-ups file).
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **Triage done in place** (skill asks how to proceed / per finding): fixed every WARNING with an obvious fix,
   OBSERVATIONs to Known risks or plan text. Would change: a maintainer note rejecting a fix.
2. **Merged Phase 4 (image) into Phase 5** → 4 phases, below the 5–6 shape. Why: one script edit is too thin for its
   own session and cannot join tdd Phase 3. Rejected: keep 5. Would change: the image build needing its own
   debugging session (split back).
3. **`.immediate()` transaction + two-connection tests** (F2). Rejected: leave deferred (spurious exit 2 on a
   concurrent build). Would change: S-07 adding a process-level lock.
4. **Product decisions kept** (header range, empty week file, no floor, layout, held `blocked`/`error`): none clearly
   contradicts the PRD; all sit in `[human]` 4.14 / 4.13. Would change: maintainer reading.
5. **Deep mode without a subagent**: the risky claims were few and targeted; checked inline. Would change: a plan
   touching many modules.
