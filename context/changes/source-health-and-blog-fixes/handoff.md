# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-plan-review` step of run `2026-11-12-source-health-fixes`: verdict PROCEED, two warnings fixed in
`plan.md`; no product code exists yet. The next agent must not get wrong: migration 0008 moves EVERY version-bound
assertion in `src/core/db/db.test.ts` `describe("migrations")` (counts +1, `toBe(7)` → 8, newer-than-code test → 9),
and a `source_health` write failure prints both summary lines first, then `source_health: record=failed | …`, exit 2.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes`, cut from `main` at `ab76610` |
| Commits | 5 on the branch: change identity, research, plan, then two `docs(source-health-and-blog-fixes): plan review` commits (the second removes a synthetic host-like value the first wrote, which row 5.2's grep would have hit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (five files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/source-health-and-blog-fixes/reviews/plan-review.md` | review report: 0 critical, 2 warnings (fixed), 3 observations; answers (a)–(d); `VERDICT: PROCEED` |
| `context/changes/source-health-and-blog-fixes/plan.md` | F1: Phase 1 Tests (d) lists every migration-count/user_version bump; F2: Critical Implementation Details, Phase 1 Tests (c), D6 and the Phase 5 AGENTS.md item — record failure caught locally, summary lines first, stderr line, exit 2; F3: synthetic value (`srv` plus five zeros, written only in the working tree) for the Phase 5 break; F5: row 5.12 and its body bullet ask the owner to accept D9 |
| `context/changes/source-health-and-blog-fixes/plan-brief.md` | „Health write failure” row: „after both summary lines” |
| `context/changes/source-health-and-blog-fixes/change.md` | status `plan_reviewed` |
| `context/changes/source-health-and-blog-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/source-health-and-blog-fixes` |
| Progress ↔ phase bodies | 5 subsections, 34 rows, one `## Progress`, no checkboxes in bodies; every phase has `Driver:` and `Full e2e in phase gate: no` (all correct) |
| `grep -n 'migrate(old)).toBe\|toBe(7)\|user_version = ' src/core/db/db.test.ts` | 6 count assertions, 7 `toBe(7)`, `user_version = 8` in the newer-than-code test → F1 |
| `git grep -nE 'srv[0-9]{5,}'` | 5 tracked hits: `deploy/README.md` ×2, `research.md` ×3 — all covered by Phase 5 item 2 / row 5.2 |
| `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `mode_daily`; `ai-digest-daily.service` `SuccessExitStatus=1` | read: exit 2 → `fetch-exit2`, alert, no stamp; exit 1 with no matching grep → `alert=no`, stamp, systemd success |
| Gates (lint, typecheck, Vitest, build) | not run: docs-only step (baseline on `main` `ab76610` per contract, inherited) |

## 4. Next command

`/10x-tdd source-health-and-blog-fixes phase 1`

## 5. Open

- Manual rows (human checklist): 4.7 `[human]` wrapper reinstall per `deploy/README.md` § 15; 5.11 `[human]` first
  daily run after the deploy; 5.12 `[human]` first real digest with „⚠️ Źródła z błędami”, D1/D2 against blog
  follow-up #14, and D9 (`fast-xml-parser` 5.12.0 before two weeks) accepted. `[reviewer]` rows 1.5, 2.5, 3.5;
  `(CI at ship)` 4.6, 5.9, 5.10.
- Carried risk: a rollback image older than 0008 refuses the migrated DB (`src/core/db/open.ts` `migrate`).
- Carried risk: `src/core/collect-blogs.ts` `collectFeed` twin rule misses an enclosure item stored a run before its
  article (follow-up in Phase 5).
- Follow-ups to file in Phase 5 (`follow-ups/review-fixes.md`): video-verdict-summary #7/#9 and #8 rest
  (`buildUserMessage`), digest-email-delivery #1 (`createDigestStore` `weekEntries`), audit OB-9 (`buildPostMessage`),
  #3 residual.

## 6. Autonomous decisions

- **F2 / question (a): keep D6's exit 2, reorder output.** Chosen: catch the `record` throw in `runFetch`, print the
  `blogs:` and channel lines, then `source_health: record=failed | <cause>` (stderr), exit 2. Rejected: plain
  `fatalLine` (drops the collection summary from the alert journal); non-fatal exit 1 (no grep under either wrapper
  → silent, stale table, empty digest section); a new wrapper grep (needs the reinstall). Would change: the owner
  preferring a best-effort silent record.
- **F4: Phase 4 not merged.** Five phases is the floor of the intended shape; separate test area and `[human]` row.
  Would change: an orchestrator rule of fewer phases.
- **F5: D9 not overturned, named in `[human]` row 5.12.** Owner put the bump in scope; advisory path unused.
  Would change: the owner stating a two-week rule.
- **Deep mode without a sub-agent.** The risky claims (wrapper exits, migration tests, `postId` callers, collector
  error handling) were checked inline by direct reads. Would change: nothing for this step.
