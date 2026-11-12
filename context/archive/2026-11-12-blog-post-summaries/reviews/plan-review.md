<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Blog post summaries in the weekly digest

- **Plan**: context/changes/blog-post-summaries/plan.md
- **Mode**: Deep
- **Date**: 2026-11-12
- **Verdict**: REVISE → SOUND after the fixes below (applied in plan.md by this review, autonomous run `2026-11-11-audit-fixes-s09`)
- **Findings**: 1 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F2 |
| Plan Completeness | WARNING → PASS after F3 |

## Grounding

Grounding: 9/9 paths ✓ (`src/core/collect.ts`, `run-fetch.ts`, `run-summarise.ts`, `db/summaries.ts`, `db/digests.ts`,
`digest/render.ts`, `mail/compose.ts`, `blogs/feed-check.ts`, `deploy/systemd/ai-digest-run.sh`), 12/12 symbols ✓
(`collectChannel`, `isTooOld` in `filter.ts`, `VIDEO_ID` in `transcripts/types.ts`, `createSummaryStore`
`waiting`/`exhausted`/`findInput`, `eligible`/`candidates` `i.kind = 'video'`, `SUMMARY_LINE` with no end anchor,
`migrate` „newer than the code”, `checkFeed` non-2xx → `refused`, `daily_alerts` fetch grep, `loadPrompt` eager in
`defaultRunSummariseDeps`), brief↔plan ✓. Dependencies on registry.npmjs.org (read 2026-11-12): `fast-xml-parser`
5.11.2 = 2026-09-29, `linkedom` 0.18.14 = 2026-10-21, `@mozilla/readability` 0.6.0 = 2025-03-03 — real, exact, all
≥ 2 weeks old (5.12.0 and 0.18.15 correctly rejected as too new).

Code checks (sub-agent, file evidence): every `transcripts` waiting/exhausted/find query filters `kind='video'`, so the
daily `transcripts` step never touches post rows; `items` has no CHECK that rejects a post (`duration_sec` nullable);
`renderDigest` today silently drops a `section='post'` entry (Phase 4 adds the branch; posts are claimed only from
Phase 4, one release); no production consumer anchors the `summarise` header/summary line or the `held:`/build line
(`scripts/image-smoke.sh` substring-matches `No videos waiting for a summary`; the wrapper greps `^stopped: ` and
`(record|count)=failed` only); migration proof pattern in `db.test.ts` `describe("migrations")` matches plan item (f).

Live-server checks: first-run posts bounded by the first-fetch cutoff (latest `digests.built_at`, else 7 days), model
calls hard-capped at `POST_BATCH_CAP` 15 per batch, videos first; post failure lines reuse `stopped: `,
`record=failed`, `count=failed` with the same meaning; Friday `build-digest`/`send` keep `SUMMARY_LINE` and the
subject (` · blogi: n` after `pomiń` still matches); `check-sent` reads no file; a rollback image against a v7 database
exits 2 on every command (`migrate` throws) → `fetch-exit2` alert, loud.

Follow-ups with `Trigger:` S-09: observability-fixes #9 (AS-6, AS-7) included; audit-fixes-batch #1 (DG-1) included;
#2 (DG-2) not fired (trigger is a `summarySchema` change; none planned) — convincing; #11 — NOT satisfied by the
original plan (F1, fixed); add-source autodiscovery — re-deferred, justification added (add-source untouched, feeds
already configured); observability-fixes #7 (AS-4, AS-10) not fired (`run-add-source.ts` unchanged, AS-6 via a throw
in `checkFeed`).

PRD: FR-001 (blogs + global `max_age_days`) and FR-008 (feed text, page when incomplete) covered by Phases 1–2. Open
Question 5 decided in the owner's place (verdict kept, A1) — not clearly wrong (no `summaries` rebuild, separate
section as plan § 5 draws it); `[human]` row 5.8 names it.

Drivers: Phases 1–4 `tdd` (no implementation exists, fake fetch / fake summariser / temp SQLite tests can fail first),
Phase 5 `impl` (docs, bookkeeping, sweep) — right. Every phase has `Full e2e in phase gate: no` (E2E=off).

## Findings

### F1 — All-feeds-failed `fetch` is a new silent path; audit-fixes-batch #11 not honoured

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: What We're NOT Doing, A8, Phase 5 follow-ups
- **Detail**: `deploy/systemd/ai-digest-run.sh` `daily_alerts` alerts on `fetch` exit 1 only for `0/N channels ok`.
  The plan made `blogs: 0/N feeds ok` exit 1 with no alert and deferred it. Follow-up #11 of audit-fixes-batch
  (Trigger: S-09) says the `fetch` signal must keep meaning „every source failed”, „or the wrapper and its test must
  be updated”; with blogs added `0/N channels ok` no longer covers every source. A blocked egress from the VPS to all
  feeds would ship weeks of digests without „📝 Blogi” and no mail. The plan's reason (reinstall, two-order safety) is
  cheap here: old wrapper + new image = today's silence; new wrapper + old image = no `blogs:` line, no match.
- **Fix**: One fixed grep `^blogs: 0/[1-9][0-9]* feeds ok` → `add_reason fetch-blogs-failed` in `daily_alerts`
  (`fetch` branch), with red-first wrapper tests (0/3 alerts; 1/3 and 0/0 do not; both reasons together), shellcheck,
  in Phase 1 (where the `blogs:` line is born, tdd); `[human]` reinstall row 5.11 with the § 15 commands; README § 15
  text, scope check, follow-up list, A8 and Known risks updated. Rejected: `fetch` exit 2 on all feeds failed (breaks
  „exit 2 = nothing ran”).
  - Strength: same rule as channels; no unit change; safe in both install orders.
  - Tradeoff: a reinstall by the maintainer; a VPS that cannot reach any feed mails daily until fixed.
  - Confidence: HIGH — the existing `fetch-all-failed` grep and its test are the template.
  - Blind spot: real VPS egress to Substack untested (row 5.9).
- **Decision**: FIXED (autonomous run; plan Phase 1 item 6, rows 1.6, 5.11, A8 revised)

### F2 — Page GETs not hard-bounded; a `fetch` timeout would repeat every day

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Bounds; Phase 2
- **Detail**: The plan says „worst case ≈ 15 posts × 15 s”, but nothing caps page GETs: every accepted incomplete
  post on the first fetch (up to all posts since the last build) gets one. Because the per-feed transaction runs after
  the GETs, a `fetch` killed at 900 s stores nothing for that feed and the next day repeats the same GETs (daily
  `fetch-exit124` alert).
- **Fix**: `PAGE_FETCH_CAP = 10` page GETs per run across feeds; past the cap the post keeps feed text, `complete=0`,
  `detail='page not tried (cap)'`; cap test and deliberate break added (Phase 2, rows 2.4, 2.8). Blog part worst case
  195 s.
- **Decision**: FIXED

### F3 — Existing exact-match assertions the plan rewrites were unnamed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 tests (c), Phase 4 tests (e)
- **Detail**: `run-summarise.test.ts` checks the header with `toBe`, whole outputs with `toEqual` and ~9 summary
  lines with `toContain` (exact element match); `summaries.test.ts` asserts posts are never waiting and
  `findInput(<post>)` → `not_accepted_video`; `run-build-digest.test.ts` checks the build line exactly. Whether the
  new suffixes are always present was not stated.
- **Fix**: Suffixes always present (`posts_waiting=`/`posts_exhausted=` on the header, `posts_deferred=` on the summary
  line, even at 0); the rewritten assertions are listed in Phase 3 (e) and Phase 4 (e) and in Known risks.
- **Decision**: FIXED

### F4 — Post prompt presence in the image

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Store and runner
- **Detail**: `defaultRunSummariseDeps` loads `PROMPT_PATH` eagerly; the post prompt must be loaded the same way so the
  image smoke's fresh-root `summarise` proves `summarise-post.md` ships (`Dockerfile` copies `src/core`).
- **Fix**: Stated in the Phase 3 contract.
- **Decision**: FIXED

### F5 — `@mozilla/readability` on a `linkedom` document is unproven until Phase 2

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2, A5
- **Detail**: A known pairing, but no test in the repo yet; Phase 2's red-first page tests on recorded fixtures prove it
  before anything else depends on it, and A5 names the fallback.
- **Decision**: RECORDED

### F6 — PRD Open Question 5 decided in the owner's place

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: A1, row 5.8
- **Detail**: Keeping the verdict avoids a rebuild of the populated `summaries` table and still renders posts in a
  separate „📝 Blogi” section as plan § 5 shows; not clearly wrong, so not overturned. `[human]` row 5.8 names it.
- **Decision**: RECORDED

### F7 — First-fetch bound depends on server `digests` rows

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — First-fetch bound
- **Detail**: With no digest on the server yet the cutoff is 7 days (≈ 33 posts measured); with the 15-post cap they
  drain over about three daily runs, all before the next Friday build. Bounded either way.
- **Decision**: RECORDED

VERDICT: PROCEED — approach sound; the one live-safety gap (silent all-feeds-failed fetch, audit-fixes-batch #11) and the unbounded page GETs are fixed in plan.md, the rest is recorded.
