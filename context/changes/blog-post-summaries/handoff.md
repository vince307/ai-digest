# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-plan` step of run `2026-11-11-audit-fixes-s09`. `plan.md` (5 phases, tdd ×4 / impl ×1) and
`plan-brief.md` are written; nothing is implemented. The one thing not to get wrong: the schedule is LIVE — the
`fetch` channel line stays the LAST line and byte-identical (the `blogs:` line goes before it), `summarise` keeps
`No videos waiting for a summary` for "nothing waits at all" (the image smoke greps it), and no file under
`deploy/systemd/` or `deploy/ops/` changes.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 3 on the branch: change identity, research, `docs(blog-post-summaries): plan` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`): 26 automated, 6 `[reviewer]` (2 of them `(CI at ship)`), 3 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/blog-post-summaries/plan.md` | Plan: 5 phases with `Driver:` lines, Critical Implementation Details (line contract, post id, bounds, incomplete test, first-fetch bound, cap), `## Autonomous decisions` A1–A12, `## Progress` |
| `context/changes/blog-post-summaries/plan-brief.md` | Two-page brief with the Key Decisions table |
| `context/changes/blog-post-summaries/change.md` | `status: preparing → planned`, `updated` |
| `context/foundation/roadmap.md` | S-09 `proposed → planning` (At a glance row and `### S-09` body), frontmatter `updated: 2026-11-12` |
| `context/changes/blog-post-summaries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/blog-post-summaries` |
| `npm view <pkg> time` (sandbox disabled) | `fast-xml-parser` 5.11.2 = 2026-09-29 (5.12.0 = 11-03, too new); `linkedom` 0.18.14 = 2026-10-21 (0.18.15 = 11-01, too new); `@mozilla/readability` 0.6.0 = 2025-03-03 |
| `scripts/ci-local.sh --log 277659f95dd54fa9ba223142e5d46bc756dc851f` | `gate success`, `ops-check success`, `image success`; gate log `Test Files  46 passed (46)`, `Tests  1029 passed`; image log `PASS: summarise loads in the image: nothing waiting, exit 0`, `ALL PASSED` (cited in rows 2.7, 5.7). `--log c1041158…` prints only `reused fa4ad53… same tree` |
| `src/core/db/open.ts` `migrate` read | an older image throws „database version N is newer than the code” → rollback after the first post-deploy run is exit 2 (loud); recorded in plan Migration Notes |
| `metadata-guard.mjs inspect` / `mark-planned` | `{"changed":true}` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. Baseline (contract, inherited, unverified here): `c104115: … unit OK 46 passed … (1029 tests per ci-local@277659f)` |

## 4. Next command

`/10x-plan-review blog-post-summaries`

## 5. Open

- Phases: 1 posts collected with feed text — 0007 `post_texts`, parser, collector, `blogs:` line, first-fetch bound,
  AS-6 (tdd); 2 page fallback + image smoke line (tdd); 3 post summaries in `runSummarise`, `POST_BATCH_CAP` 15
  (tdd); 4 digest „📝 Blogi” + DG-1 (tdd); 5 docs, follow-ups, seam sweep, owner rows (impl).
- `deploy/`: only `deploy/README.md` § 15 text changes (Phase 5); nothing under `deploy/systemd/` or `deploy/ops/`,
  so no reinstall row.
- Human checklist (plan rows): 5.8 confirm PRD Open Question 5 (verdict for posts, decision A1); 5.9 first daily run
  after the deploy with posts (`ssh ad-ops runs`: `blogs:` line, ≤ 15 `post=` lines, timeouts); 5.10 first Friday
  digest with „📝 Blogi”.
- Follow-ups to create in Phase 5 (`context/changes/blog-post-summaries/follow-ups/review-fixes.md`): all-feeds-failed
  alert in `deploy/systemd/ai-digest-run.sh` `daily_alerts`; DG-2 carried; autodiscovery carried; Latent twins;
  page-fetch retry; post length floor. Closed lines: observability-fixes #9 (AS-6, AS-7), audit-fixes-batch #1, #11.
- Risk carried: server egress to the blog hosts untested (`fetch` has no proxy).

## 6. Autonomous decisions

- P1 — Complexity HIGH, 0 questions asked, phase structure approved in place (run contract: no `AskUserQuestion`).
  Would change: nothing in this run.
- P2 — PRD Open Question 5 decided: posts keep a verdict (plan A1), `[human]` row 5.8. Rejected: no verdict (needs a
  `summaries` rebuild). Would change: the owner answering „no verdict”.
- P3 — First-fetch bound after the latest `digests.built_at` (else 7 d) and `POST_BATCH_CAP` 15, videos first (A2,
  A3). Would change: owner wanting a backfill, or a usage-limit stop on a post-heavy day.
- P4 — Page fallback: one GET only for incomplete feed text, page wins only when ≥ 200 chars longer (A4). Rejected:
  „longer wins” by any margin (paywall page marked complete). Would change: an excerpt-only feed whose article pages
  differ in length by less.
- P5 — Libraries pinned `fast-xml-parser` 5.11.2, `linkedom` 0.18.14, `@mozilla/readability` 0.6.0; `htmlparser2`
  dropped against research (A5). Would change: `linkedom` text extraction proving inadequate in Phase 1.
- P6 — AS-6 via `checkFeed` throwing on transient statuses so `run-add-source.ts` stays untouched (A7). Would change:
  owner wanting exit 1.
- P7 — DG-1 included; DG-2 judged not fired (its trigger is a `summarySchema` change, not an `eligible` edit —
  research said fired) (A9). Would change: a plan change touching `summarySchema`.
- P8 — No `deploy/systemd/`/`deploy/ops/` change; all-feeds-failed alert deferred (A8). Would change: owner wanting it now.
- P9 — `[reviewer] (CI at ship)` rows cite `277659f…` logs (the full-sha log of `c104115` is a reuse pointer only).
