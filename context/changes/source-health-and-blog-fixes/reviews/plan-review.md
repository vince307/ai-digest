<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Source health in the digest, blog-post fixes, runbook host name

- **Plan**: `context/changes/source-health-and-blog-fixes/plan.md`
- **Mode**: Deep (claims checked inline against the code; no sub-agent)
- **Date**: 2026-11-12
- **Verdict**: REVISE → SOUND after triage (both warnings fixed in plan.md)
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2) |
| Plan Completeness | WARNING (F1) |

## Grounding

Grounding: 8/8 paths ✓ (`src/core/run-fetch.ts`, `src/core/collect-blogs.ts`, `src/core/db/db.test.ts`,
`src/core/db/open.ts`, `src/core/run-build-digest.ts`, `src/core/digest/render.ts`, `deploy/systemd/ai-digest-run.sh`,
`src/core/summarise/input.ts`), 9/9 symbols ✓ (`runFetch`, `collectFeed`, `postId`, `migrate`, `daily_alerts`,
`mode_daily`, `renderDigest` `section`, `saveDigest`, `neutralisePost`), brief↔plan ✓. `postId` and `FeedEntry` have no
callers outside `collect-blogs.ts`/`feed.ts` (blast radius contained); Node 22 in the image has `URL.canParse`.

Mechanical checks: 5 phase bodies ↔ 5 Progress subsections, 34 rows one-to-one; no checkboxes in phase bodies; every
phase has `Driver:` and `Full e2e in phase gate: no`. Drivers are right: Phases 1–3 build absent behaviour that a
failing test leads (tdd); Phase 4's `0/0` case fails against today's regex (tdd for a bug fix); Phase 5 is a bump,
docs and bookkeeping (impl). `Full e2e: no` is right for all five (CLI only, E2E=off, no rendered UI or route).

## Findings

### F1 — Migration 0008 breaks more version-bound assertions than the plan lists

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Tests (d)
- **Detail**: The plan names only „fresh open reaches user_version 7” and `run-fetch.test.ts` „…user_version is 7”.
  `src/core/db/db.test.ts` `describe("migrations")` also pins the count in every older proof test:
  `expect(migrate(old)).toBe(6|5|4|3|2|1)` and `user_version` `toBe(7)` six times, and „throws on a database newer
  than the code” sets `user_version = 8`, which with eight migration files is no longer newer (`migrate` throws only
  for `current > files.length`) — that test would fail, not merely need a number change.
- **Fix**: list every bump in Phase 1 (d): counts +1, `toBe(7)` → 8, newer-than-code → 9.
- **Decision**: FIXED (Phase 1 Tests (d))

### F2 — D6: a `source_health` write failure drops the collection summary and misstates "nothing ran"

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (source-memory write), D6, Phase 1 Tests (c)
- **Detail**: As planned, `record` throws inside the `try` before the `blogs:` and channel lines are printed and takes
  the `fatalLine` path. Both collectors already committed their items (`collect`/`collectBlogs` catch per source;
  DB errors there become source failures), so the run did collect, yet the journal of the alert mail would show no
  collection summary and exit 2 reads "nothing ran" (AGENTS.md). Wrapper behaviour, OLD and NEW alike (the only
  wrapper edit is the `rc == 1` channel regex): `daily_alerts` adds `fetch-exit2` for any `rc >= 2` → `alert=yes`,
  `WORST >= 2`, `OnFailure=` mail, no `last-daily-ok` stamp; transcripts and summarise still run. Alternative
  considered: a non-fatal line with exit 1 — under both wrappers `fetch` exit 1 only greps the channel and `blogs:`
  lines (the `(record|count)=failed` grep is limited to transcripts/summarise), so it would be silent, the table would
  go stale and the listing rule (`last_checked_at > prev`) would silently empty the digest section — the exact
  failure this slice exists to surface. A wrapper grep would fix that only after the maintainer's reinstall.
- **Fix ⭐ Recommended (applied)**: keep exit 2, but catch the `record` throw locally, print both summary lines
  unchanged first, then `source_health: record=failed | <cause>` on stderr, return 2.
  - Strength: loud under both wrapper generations with no wrapper change; same class as the existing `db-write`
    alert; the alert journal keeps the collection counts; stdout `out.at(-1)` stays the channel line.
  - Tradeoff: exit 2 no longer means only "nothing ran" — AGENTS.md wording updated in Phase 5.
  - Confidence: HIGH — `daily_alerts` `rc >= 2` branch and `mode_daily` stamp logic read directly.
  - Blind spot: none significant (a DB that cannot write one small table has likely failed collect writes too).
- **Decision**: FIXED (Critical Implementation Details, Phase 1 Tests (c), D6, Phase 5 docs item, plan-brief row)

### F3 — Phase 5 deliberate break would put the real host name back in a tracked file

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 — Automated (row 5.6)
- **Detail**: „host name back in README” invites writing the real name into the working tree; the grep
  `srv[0-9]{5,}` is proved just as well by a synthetic value.
- **Fix**: use a synthetic value (`srv` plus five zeros, written only in the working tree); never spell it out in a tracked doc, or row 5.2's grep would hit the doc itself.
- **Decision**: FIXED

### F4 — Phase 4 is thin

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 4
- **Detail**: One regex plus three wrapper tests and shellcheck. Merging it would leave four phases, below the
  intended 5–6; it is a different test area (deploy/systemd) with its own `[human]` reinstall row (4.7) and a
  separate install-order argument, so it stays.
- **Decision**: RECORDED (no change)

### F5 — D9 departs from the two-week age that follow-up #12 itself named

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: D9, Phase 5 manual rows
- **Detail**: #12 says „5.12.0 is under the two-week age rule today” and triggers on 2026-11-26; no repo rule
  enforces two weeks and the owner put the bump in scope („≥ 5.12.0 by 2026-11-26”); the advisory path
  (`stopNodes`) is unused by `feed.ts`. Not clearly wrong, so not overturned, but no `[human]` row named it.
- **Fix**: row 5.12 (and its body bullet) now asks the owner to accept D9 or ask for 5.11.2 back until 2026-11-17.
- **Decision**: FIXED

## Orchestrator questions

**(a) D5/D6 — `fetch` exit 2 after a fully successful collection.** OLD and NEW wrapper behave the same (the wrapper
change touches only the `rc == 1` channel regex): `daily_alerts` adds `fetch-exit2` → `alert=yes`, exit ≥ 2,
`OnFailure=` alert mail, **no** stamp; transcripts and summarise still run; a stamp missing for one day does not trip
the Friday check (48 h). Decision: keep exit 2 (a non-fatal exit-1 line would alert under neither wrapper and let the
section go silently empty), but print both summary lines first and then `source_health: record=failed | <cause>`
(F2, applied). AGENTS.md documents exit 2 as also "source record could not be written".

**(b) OB-8 empty feed → exit 1.** An empty feed stays in the `ok` numerator, so the `blogs:` line reads e.g.
`blogs: 3/3 feeds ok, 0 failed; …` (even with every feed empty) and `^blogs: 0/[1-9][0-9]* feeds ok` cannot match;
the channel line is unaffected. With `rc == 1` and no reason, `mode_daily` prints `alert=no` and writes the stamp;
`finish 1` → `SuccessExitStatus=1` → no `OnFailure=`. Same under the NEW wrapper (its regex is only narrower). New
lines (`<url>: empty: …`, `post=… incomplete detail=…`) start with a URL or `post=` and carry fixed strings, so
neither grep can hit them. Confirmed: no alert mail, no stamp loss.

**(c) Host name.** `git grep -nE 'srv[0-9]{5,}'` (and the bare number) finds exactly five tracked occurrences:
`deploy/README.md` ×2 (§ 12 „Wyniki”) and this change's `research.md` ×3. `change.md` is already scrubbed. Phase 5
item 2 edits both files and row 5.2 asserts the repo-wide grep is empty, so every tracked occurrence is covered.
This review and the handoff do not quote the name.

**(d) Migration 0008.** `0008_source_health.sql` fits `MIGRATION_NAME` and the gap check in `src/core/db/open.ts`
`migrate`, which applies each file in one transaction and bumps `user_version` itself (no pragma in the SQL);
creates one table, alters none (profile § 4 proof rule not binding, proof test kept anyway on the 0007 template).
The missing piece was the full set of version-bound assertions (F1, applied), including the newer-than-code test → 9.

## Follow-up triggers naming this slice

blog-post-summaries #3, #9, #10, #12, #14: in scope. Fired but out of the owner's list, carried to this change's
follow-ups with reasons in `change.md`: video-verdict-summary #7/#9 and #8 rest, digest-email-delivery #1
(= failed-item-retries #7), audit OB-9 — deferral justified by the run contract's fixed scope. Checked and not fired:
observability-fixes #26 (`collect.ts` not edited), audit-fixes-batch #1 (`eligible`/`held:` not edited), #3 (0008 does
not touch `digests`), #8/#10 (`step`/`HARDEN` not edited); automatic-friday-run „batched audit-fix slice” items are
already closed.

## PRD

The PRD is silent on source health; owner decision #14 is the source. D1/D2 (every `fetch` is a check; listing since
the previous week's digest) and D9 are named in `[human]` row 5.12. No decision is clearly wrong; none overturned.

VERDICT: PROCEED — approach sound and grounded in the code; two warnings (version-assertion list, D6 output order) fixed in plan.md, drivers and e2e lines correct.
