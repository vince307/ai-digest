# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-plan` step of run `2026-11-12-source-health-fixes`: `plan.md` (5 phases, 34 Progress rows) and
`plan-brief.md` are written; no product code exists yet. The next agent must not get wrong: the `blogs:` line keeps
empty feeds in its `ok` numerator (OLD-wrapper safety), and "previous digest" is `max(built_at) WHERE week < current
label`, never `latestDigestBuiltAt`.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes`, cut from `main` at `ab76610` |
| Commits | 3 on the branch: change identity, research, then `docs(source-health-and-blog-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`, 2026-11-12) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/source-health-and-blog-fixes/plan.md` | full plan: 5 phases with Driver lines, Critical Implementation Details (line contract, upsert and listing rules, twin rule), Autonomous decisions D1–D12, `## Progress` |
| `context/changes/source-health-and-blog-fixes/plan-brief.md` | two-page brief |
| `context/changes/source-health-and-blog-fixes/change.md` | status `planned`; the server host name in the claims table replaced by words |
| `context/changes/source-health-and-blog-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/source-health-and-blog-fixes` |
| Success Criteria ↔ Progress rows per phase | 5 / 5 / 5 / 7 / 12 = 34, one-to-one |
| `grep -n '^Driver\|^Full e2e' plan.md` | 15 lines (3 per phase body) |
| `git grep -nE 'srv[0-9]{5,}'` (after this step) | only `deploy/README.md` (2) and `research.md` (3) remain — Phase 5 row 5.2 removes them |
| `.ci-local/db4b31fc…/` logs (read to cite CI rows) | gate `Test Files  50 passed (50)`, `Tests  1133 passed`; image and ops-check `ALL PASSED`, `PASS: summarise loads in the image: nothing waiting, exit 0`, `PASS: systemd units installed and verified` |
| Gates (lint, typecheck, Vitest, build) | not run: docs-only step (baseline on `main` `ab76610` per contract, inherited, unverified) |

## 4. Next command

`/10x-plan-review source-health-and-blog-fixes`

## 5. Open

- Manual rows (human checklist): 4.7 `[human]` wrapper reinstall per `deploy/README.md` § 15 (exact commands in the
  plan); 5.11 `[human]` first daily run after the deploy; 5.12 `[human]` first real digest with „⚠️ Źródła z błędami”
  and confirmation of rule D1/D2 against blog follow-up #14. `[reviewer]` rows 1.5, 2.5, 3.5; `(CI at ship)` 4.6,
  5.9, 5.10.
- Carried risk: a rollback image older than 0008 refuses the migrated DB (`src/core/db/open.ts` `migrate`).
- Carried risk: `src/core/collect-blogs.ts` `collectFeed` twin rule misses an enclosure item stored a run before its
  article (follow-up in Phase 5).
- Version assertions to move 7 → 8: `src/core/db/db.test.ts` „fresh open reaches user_version 7”,
  `src/core/run-fetch.test.ts` „…user_version is 7”.
- Follow-ups to file in Phase 5 (`follow-ups/review-fixes.md`): video-verdict-summary #7/#9 and #8 rest
  (`buildUserMessage`), digest-email-delivery #1 (`createDigestStore` `weekEntries`), audit OB-9 (`buildPostMessage`),
  #3 residual.
- Scratch leftovers from research (outside the repo): `$TMPDIR/feeds/`, `$TMPDIR/fxp/`, scratchpad `dbcopy/`.

## 6. Autonomous decisions

- **Complexity / questions**: 0 questions (contract: no human); research + owner decision #14 settle the design;
  every research recommendation adopted. Would change: a plan-review finding a gap.
- **D1 every `fetch` is a check; D2 listing rule with `previousBuiltAt`; D3 prune in `fetch`; D4 section last, no raw
  reason; D5 empty feed ok-numerator + exit 1; D6 health write failure exit 2; D7 twin rule; D8 feed-scoped non-URL
  ids; D10 „serwer produkcyjny”; D11 appended counters** — chosen, rejected and reversal conditions in `plan.md`
  `## Autonomous decisions`.
- **D9 `fast-xml-parser` 5.12.0 now** (9 days old) against the S-09 plan's two-week practice (A5), which is no repo
  rule; owner put #12 in scope. Would change: the owner stating a two-week rule → 5.11.2 back, bump on/after 2026-11-17.
- **No PRD deviation, no PRD `[human]` row**: the PRD is silent on source health. D1 interprets #14's „every daily
  run” → confirmation folded into `[human]` row 5.12.
- **Five phases, not six**: the wrapper regex stays its own small tdd phase (different test runner area, `[human]`
  reinstall row) rather than being merged into Phase 1, which already carries migration + store + runner.
  Would change: plan-review asking to merge it.
- **Host name scrubbed from `change.md` in this step** (the file was edited anyway); `research.md` and
  `deploy/README.md` in Phase 5. Git history keeps the old text (no rewrite).
- Non-roadmap change: no roadmap row edited (`roadmap.md` has no `source-health-and-blog-fixes` Change ID).
