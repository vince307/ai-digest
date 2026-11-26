<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: summarise-failure-visibility

- **Plan**: context/changes/summarise-failure-visibility/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-26
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings (both fixed), 3 observations

Reviewed against the code on `feat/summarise-failure-visibility` (`git diff main...HEAD`, phases `f356dd5`, `6148e58`,
`7bac271`, `16d2a5b`, `a1a24f3`), plus the review fixes `94de9ea` and `472e50a`. Autonomous step: no triage questions
asked; every finding was decided in place (contract rule 1).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after fixes F1, F2) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Plan adherence, file by file: `agent.ts` map (13 SDK words, `sdk.d.ts` `SDKAssistantMessageError`) = research (a) word
for word, precedence auth → limit → item evidence → environment as plan-review F1; `run-summarise.ts` second pending
instance `pendingItems` (`end(true)`, dropped on every stop, `counted=age` for both classes), outcome line before
`commit`, `databaseFailure` no longer adds to `pending`, `stopped: authentication failure error=<word>`, summary line words
before `usageWords()`, nothing-waiting run prints the summary line; `summaries.ts` `UNCLAIMED` filter + code-side
`needsSummary`, validated `get`, `recentVideoVerdicts`; `digests.ts` invalid + exhausted → `summary_failed`, `entries`
code-side `summaryFailed`; `render.ts` readable-only counts, `VERDICTS` guard, `unreadableIds`; `run-build-digest.ts`
`claimed=yes` lines and `post_* unreadable=` before ` sources_failing=`; wrapper `summarise_alerts` before the rc gate,
`friday_alerts build-digest`, `only_advisory_reasons`; `ADVISORY_REASONS` and sentences. `pending-failures.ts`,
`run-transcripts.ts`, `Dockerfile`, `.dockerignore` unchanged (`git diff --stat main` empty). No EXTRA scope.

## Specific risks judged (step prompt a–f)

- **(a) by-id save throw**: it propagated (`r.commit!()` unguarded in the single-id branch). Fixed, F2.
- **(b) producer/parser pairs, old installed wrapper with the new image** (`git show main:deploy/systemd/ai-digest-run.sh`):
  it greps `^summarise: .* settings=` (head -n 1, the header; the new summary line carries no `settings=`), `^stopped: `
  (prefix kept; ` error=` is a suffix), `(record|count)=failed` (spellings kept; the single-id fix uses the same words on
  stderr, which the wrapper never runs), `fetch`/`send` lines (untouched). It reads no `build-digest:` line and no
  `item=… skipped`. Exit codes of `summarise`/`build-digest` keep their meaning. `ad-ops-root runs` keeps only `run:` and
  `portal:` lines. So the minutes between deploy and reinstall are safe. New wrapper + old image (rollback): the fixture
  rows (old summary line without `recent_*`, header `exhausted=40`) give no reason, seam rows green.
- **(c) 400 → environment**: no nightly loop that burns the subscription. A permanent bad request on one item is counted
  as soon as another item passes (rule R) and at once when the item waits ≥ `STUCK_AFTER_MS` (`counted=age`), so it
  exhausts in ≤ 3 nights; an all-items 400 stops at the 3-streak (≤ 3 items × 2 attempts a night), and a 400 is rejected
  before generation (no output tokens). Bounded.
- **(d) reclaim vs portal readers**: the portal opens `ai-digest.db` read-only and only reads; `items.ts` `stateOf` and
  `dashboard.ts` go through `validateSummary`/the validated `get` (Phase 3 rows: invalid + exhausted → `summary_failed`,
  `counts.invalid` excludes it, exhausted invalid post under `withoutVerdict`). The reclaim write is the engine's ordinary
  upsert, so a reader sees either the old invalid row or the new valid one. No E2E seed holds an invalid row.
- **(e) window SQL**: `summaries.created_at` is always app-supplied `toISOString()` (column has no default; upsert rewrites
  it), and the bound is `toISOString()` too, so the lexical `>=` is exact; joined to `items.kind = 'video'`; grouped by
  the CHECKed `verdict` column. Advisory repeat = Known risk F3 (observation F3 below).
- **(f) seams**: `ADVISORY_REASONS` equals the wrapper's `only_advisory_reasons` list (same order; seam test
  `ai-digest-run.test.ts`); the three tokens `verdict-skew`, `summarise-exhausted`, `digest-skipped` fit record-run's
  `^(?!sk-)[a-z0-9-]{1,40}$`; `digest-skipped` is Friday-only (`FRIDAY_SENTENCE`), not advisory.

## Findings

### F1 — Invalid-output reason carries zod's quotes inside `reason="…"`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/summarise/agent.ts `attempt` (invalid structured output branch)
- **Detail**: Phase 1 scrubbed `"` in `oneLine`, but the new `at <path>: <message>` reason bypassed it. zod 4's enum
  message is `Invalid option: expected one of "watch"|"skim"|"skip"`, so the commonest schema failure (a bad verdict)
  printed `reason="invalid structured output at verdict: Invalid option: expected one of "watch"|…"` — the broken line the
  plan's follow-up #1/#3 closure promised away. Red test observed first (`expected '…' not to contain '"'`).
- **Fix**: path and message through `oneLine` (caps 100/300).
- **Decision**: FIXED — `94de9ea` (test `agent.test.ts` "an invalid enum issue keeps no quotes").

### F2 — `summarise <id>` save that throws still escapes as an exception

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-summarise.ts `runSummarise` single-id branch
- **Detail**: The batch wraps `commit` (OB-327) but the single-id branch called `r.commit!()` bare, so a paid success with a
  failing save threw out of `runSummarise` (handoff phase-2 note, follow-up 3). Red test observed first (`Error: disk I/O
  error` thrown).
- **Fix**: catch, print `<kind>=<id> failed class=environment record=failed | <cause>` on stderr after the verdict line,
  exit 1, no attempt spent; AGENTS.md summarise text updated (`472e50a`).
- **Decision**: FIXED — `94de9ea`, `472e50a`; follow-up 3 moved to "Closed with evidence".

### F3 — `verdict-skew` repeats every night while the window stays skewed

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `summarise_alerts`
- **Detail**: Known risk F3 of the plan: no edge trigger; with the corpus skip share an all-`skip` 168 h window is
  ≈ 4–9 % likely and then usually lasts several nights (several advisory mails). Advisory only; the stamp is still written.
  The owner's planned `digest-always-one-pick` change (follow-up 3) touches the same concern.
- **Fix**: none now; owner row 5.9 decides. Would change: more than one such episode a month → stamp-based edge trigger
  or a higher `VERDICT_SKEW_MIN`.
- **Decision**: ACCEPTED (plan Known risks F3, row 5.9 open)

### F4 — Header count line „N nowych” after the readable-only counts

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/digest/render.ts `renderDigest`
- **Detail**: With one valid `watch` and one unreadable entry the summary line reads „1 nowych · 1 warto obejrzeć …”
  (render test OB-339): the unreadable entry is listed in the file but no longer counted anywhere in that line. Intended
  by the plan (subject counts readable only); noted so the owner is not surprised that „nowych” is below the listed count
  in such a week.
- **Fix**: none.
- **Decision**: ACCEPTED

### F5 — Reclaimed invalid rows are „aged” at once

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/summaries.ts `waiting` (`waitingSince` = transcript / post-text time)
- **Detail**: Plan Known risk F4: an environment failure while reclaiming an old invalid row is counted at once
  (` counted=age`). Rare (invalid rows need a schema change or a hand edit); bounded by `ATTEMPT_LIMIT`.
- **Fix**: none.
- **Decision**: ACCEPTED (plan Known risks F4)

## Success criteria

Automated rows 1.1–5.5 re-run on the final tree (see handoff § 3 for the quoted counts):

| Command (final tree `472e50a`) | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 206 files / 3938 tests passed (baseline 3877, +61; +2 from this review) |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / `portal-local: ok` |
| `pnpm exec playwright test` (full suite, 3102/3103 free before and after) | 113 passed (baseline 113) |
| shellcheck v0.11.0 over `deploy/*.sh`, `scripts/*.sh`, `deploy/ops/ad-*` | exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh` | 49 PASS lines, `ALL PASSED` |

Manual `[reviewer]` rows:

- 1.5 ticked: `KNOWN_WORDS` = the 13 words of `sdk.d.ts` `SDKAssistantMessageError` (0.3.322), classes = research (a)
  table; ` error=` is written only from `KNOWN_WORDS` (reason) or `word ?? status_<n>` / `api_key` (auth), never free text.
- 3.6 ticked: `grep -rn "nieczytelne\|invalid" tests/e2e` hits only addresses (`*.invalid`) and a fake manual-run log
  string; `tests/e2e/support/engine-seed.ts` saves only valid summaries.
- 4.4 ticked: `render.test.ts` "never counts an unreadable entry as warto obejrzeć" renders a digest where the unreadable
  entry with column `watch` sits under „🎯 Warto obejrzeć” with „streszczenie nieczytelne” and the summary line says
  „1 warto obejrzeć” (the readable one only).
- 5.6 ticked: no second copy of the word map (`KNOWN_WORDS` only in `summarise/agent.ts`; the chat set is the filed
  follow-up 1) or of the pending end rule; comments in `run-summarise.ts` (`summariseOne`, rule-R lines), `agent.ts`,
  `summaries.ts` (`UNCLAIMED`, `needsSummary`), wrapper `summarise_alerts`/`friday_alerts` headers match the code; runbook
  § 7 and AGENTS.md name the three reasons, the 168 h window and `VERDICT_SKEW_MIN`; AGENTS.md single-id text fixed
  (`472e50a`); no address, host or message text in a new line (`item=… reason=` carries the `validateSummary` reason
  through `scrubUserinfo`, as before).
- 5.7 ticked: image built from the final tree, `scripts/image-smoke.sh ai-digest:local` printed 49 `PASS:` lines and
  `ALL PASSED` (incl. `PASS: usage track in the image`); `git diff --stat main -- Dockerfile .dockerignore` empty.
- 5.8 stays open: `[reviewer] (CI at ship)`.
