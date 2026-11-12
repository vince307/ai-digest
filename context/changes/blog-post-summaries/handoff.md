# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-plan-review` step of run `2026-11-11-audit-fixes-s09`. The plan is reviewed (VERDICT: PROCEED) and
revised in place; nothing is implemented. The one thing not to get wrong: the schedule is LIVE — the `fetch` channel
line stays the LAST line and byte-identical (the `blogs:` line goes before it), `summarise` keeps `No videos waiting for
a summary` for "nothing waits at all", and Phase 1 now also adds ONE grep to `deploy/systemd/ai-digest-run.sh`
`daily_alerts` (`^blogs: 0/[1-9][0-9]* feeds ok` → `fetch-blogs-failed`) with its wrapper test — no unit file and
nothing under `deploy/ops/` changes.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 4 on the branch: change identity, research, plan, `docs(blog-post-summaries): plan review` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`): 27 automated, 6 `[reviewer]` (2 `(CI at ship)`), 4 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/blog-post-summaries/reviews/plan-review.md` | Review report: 1 CRITICAL, 2 WARNING, 4 OBSERVATION, all triaged; ends `VERDICT: PROCEED` |
| `context/changes/blog-post-summaries/plan.md` | Revised: Phase 1 item 6 (wrapper grep + test, row 1.6; reviewer row now 1.7), `PAGE_FETCH_CAP = 10` (Bounds, Phase 2, rows 2.4/2.8), Phase 3 (e) and Phase 4 (e) name the existing assertions rewritten on purpose, eager post-prompt load, row 5.11 `[human]` reinstall, scope check 5.5, follow-up count ≥ 5, A8 revised, Known risks, autodiscovery deferral reason |
| `context/changes/blog-post-summaries/change.md` | `status: planned → plan_reviewed` |
| `context/changes/blog-post-summaries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/blog-post-summaries` |
| registry.npmjs.org `time` read (curl, 2026-11-12) | `fast-xml-parser` 5.11.2 = 2026-09-29 (latest 5.12.0 = 11-03); `linkedom` 0.18.14 = 2026-10-21 (latest 0.18.15 = 11-01); `@mozilla/readability` 0.6.0 = 2025-03-03 — all real, ≥ 2 weeks old |
| Read `deploy/systemd/ai-digest-run.sh` `daily_alerts` | `fetch` exit 1 alerts only on `(^|[^0-9])0/[0-9]+ channels ok`; `summarise` on `^stopped: ` and `(record|count)=failed` — post lines reusing them alert correctly; nothing anchors a line end |
| Code checks (sub-agent) | `transcripts` queries all filter `kind='video'` (posts never enter that step); `items` CHECKs accept a post row; `renderDigest` drops `section='post'` today (Phase 4); `SUMMARY_LINE` unanchored; `migrate` throws „newer than the code” (rollback loud); `loadPrompt(PROMPT_PATH)` eager in `defaultRunSummariseDeps`; `Dockerfile` copies `src/core` whole |
| Progress↔phase consistency | 5 `Driver:` lines (tdd ×4, impl ×1), 5 `Full e2e in phase gate: no`, every criterion has a row |
| Local gate | not run: docs-only step, no code changed. Baseline inherited, unverified here: `c104115: … unit OK 46 passed … (1029 tests per ci-local@277659f)` |

## 4. Next command

`/10x-tdd blog-post-summaries phase 1`

## 5. Open

- Phases: 1 posts with feed text — 0007 `post_texts`, parser, collector, `blogs:` line, first-fetch bound, AS-6, and
  the `fetch-blogs-failed` grep in `deploy/systemd/ai-digest-run.sh` `daily_alerts` with `ai-digest-run.test.ts` cases
  (tdd); 2 page fallback with `PAGE_FETCH_CAP` 10 + image smoke line (tdd); 3 post summaries, `POST_BATCH_CAP` 15,
  always-present `posts_waiting=`/`posts_exhausted=`/`posts_deferred=` suffixes (tdd); 4 „📝 Blogi” + DG-1 (tdd);
  5 docs, follow-ups, seam sweep, owner rows (impl).
- Human checklist (plan rows): 5.8 confirm PRD Open Question 5 (verdict for posts, A1); 5.9 first daily run with posts
  (`ssh ad-ops runs`); 5.10 first Friday digest with „📝 Blogi”; 5.11 reinstall the wrapper after the deploy
  (`deploy/README.md` § 15 commands; until then an all-feeds-failed day stays silent — safe in both orders).
- Follow-ups to create in Phase 5 (`follow-ups/review-fixes.md`): DG-2 carried; autodiscovery carried; Latent twins;
  page-fetch retry; post length floor. Closed lines: observability-fixes #9, audit-fixes-batch #1, #11 (now with the
  grep).
- Risks carried: server egress to the blog hosts untested (`fetch` has no proxy); a VPS reaching no feed mails
  `fetch-blogs-failed` daily until fixed (same as channels).

## 6. Autonomous decisions

- R1 — F1 overturned plan A8: all-feeds-failed now alerts through one wrapper grep (Phase 1, reinstall row 5.11).
  Rejected: keep deferral (violates audit-fixes-batch #11 and the run's "no new silent path"); `fetch` exit 2 (breaks
  „exit 2 = nothing ran”). Would change: the owner preferring no blog alert.
- R2 — Wrapper change placed in Phase 1 (tdd, where the `blogs:` line is born; a failing wrapper test can lead it), not
  Phase 5 (impl), so row numbers 5.8–5.10 stay. Would change: Phase 1 proving too large for one agent → move it to
  Phase 5 with `Driver: impl`.
- R3 — F2 `PAGE_FETCH_CAP = 10` chosen over a time budget (simpler, deterministic test). Would change: an excerpt-only
  feed needing more than 10 pages a day.
- R4 — A1 (PRD Open Question 5, verdict kept) not overturned: not clearly wrong; row 5.8 names it. Would change: the
  owner answering „no verdict”.
- R5 — Review triaged in place without AskUserQuestion (run contract); verdict PROCEED, `change.md` → `plan_reviewed`.
