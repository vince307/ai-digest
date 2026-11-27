# digest-always-one-pick Implementation Plan

## Overview

Only change of run `2026-11-27-one-pick`, non-roadmap (`fix:digest-always-one-pick`), branch
`feat/digest-always-one-pick` from `main` at `74b8780`. Source: owner decision 2026-11-26 (follow-up 3 of
`context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md`): „Nigdy nie może być tak, że
wszystko pójdzie do Pomiń… z automatu jeden wybieramy”. Scope fixed by the owner: **one** pick for the **whole**
digest (videos and posts together), only when no item sits outside „Pomiń”; a digest with at least one watch/skim
item is unchanged; an empty digest stays empty.

Approach (research recommendation (b), adopted): a deterministic, render-time ranking over the week's readable „skip”
summaries. The stored verdict, the summary schema, the prompts and every database track stay as they are; the pick
lives only in the digest Markdown (and so in the mail), in the mail subject and in one informational word on the
`build-digest:` line.

Binding rules applied: digest text is Polish and the new mark copy has no source in the design kit or
`ai-digest-2-PLAN.md` § 5 → a `DESIGN-GAP` comment, a note in `change.md` and a `[human]` acceptance row (profile
§ 6); the journal word is added with its parser and seam test in the same phase (contract); no Claude call, no
`summarise` against `data/` (profile § 8). `context/foundation/lessons.md` does not exist (checked), so no lesson
applies.

## Current State Analysis

From `research.md` (commit `3878686`, code identical to `74b8780`), symbols re-read for this plan:

- `src/core/digest/render.ts` `renderDigest` sorts entries by `publishedAt, id`; readable and unreadable videos go to
  `groups[verdictOf(e)]`, posts to `posts[verdictOf(e)]` (summary-failed posts to `postsFailed`). Counts
  `watch/skim/skip/postWatch/postSkim/postSkip` count **readable** summaries only; an unreadable entry is in
  `counts.unreadable` and may still sit in `groups.watch`/`groups.skim` as a one-line item. „⏭ Pomiń” lists
  `groups.skip.map(line)` (unreadable skip videos included) and `posts.skip.filter(readable).map(postLine)`.
  `fullEntry(e, who, short)` renders a video or a post; a post's meta line carries `POST_VERDICT[verdict]`
  („pomiń” for a skip post). The summary line is
  `${total} nowych · ${watch} warto obejrzeć · ${skim} przejrzeć · ${skip} pomiń[ · blogi: ${posts}]`.
- `src/core/mail/compose.ts` `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m` is the only parser of the
  summary line (research grep over `src deploy scripts tests`); subject `AI Digest W<ww> — <n> warto obejrzeć`.
- `src/core/run-build-digest.ts` `runBuildDigest` re-renders the whole week from `store.entries(week)` inside one
  transaction; a sent or sending week returns early (file frozen). The `build-digest:` line ends
  ` unreadable=<n> sources_failing=<n>` (the ending AGENTS.md documents).
- The `build-digest:` line is parsed only by `deploy/systemd/ai-digest-run.sh` `friday_alerts` through
  `BUILD_SKIPPED_ERE = "^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]"` (`deploy/engine-line-fixtures.ts`;
  verbatim check in `deploy/systemd/ai-digest-run.test.ts`, real-line check in `src/core/run-build-digest.test.ts`).
  `deploy/ops/ad-ops-root` does not read it (only `MANUAL_REQ_RE` names `build-digest`).
- No E2E spec, seed or portal reader reads the digest Markdown or calls `renderDigest`/`composeDigestMail`
  (grep `tests/e2e`, callers only `run-build-digest.ts`, `run-send.ts`).
- Stale doc text that this change makes wrong: AGENTS.md `verdict-skew` clause „a separate rule guaranteeing one pick
  is planned” and `deploy/README.md` § 15 „osobna reguła gwarantująca jeden wybór w digeście jest planowana”.

## Desired End State

- A week whose readable `watch + skim + postWatch + postSkim` is 0 and which has at least one readable skip entry
  renders, first among the item sections, `## ⭐ Wybór automatyczny` with one explanatory line and the chosen item as
  a full entry (TL;DR, Nowe, Dla kogo, Fragmenty); that item is no longer listed in „⏭ Pomiń”; the summary line keeps
  its text and counts and ends ` · wybór automatyczny: 1`.
- Every other week (a readable watch/skim item present, empty, only no-transcript / summary-failed / unreadable
  entries) renders byte-identically to today.
- The mail of a pick week has the subject `AI Digest W<ww> — 0 warto obejrzeć, 1 wybór automatyczny`; other subjects
  unchanged. A file built by the new image still composes with the previous image's `SUMMARY_LINE` (rollback).
- The `build-digest:` line carries ` auto_pick=<0|1>` just before ` sources_failing=`; `BUILD_SKIPPED_ERE` still
  matches a skipped build and still does not match a clean one.
- Verify: `node_modules/.bin/vitest run src/core/digest src/core/mail/compose.test.ts src/core/run-build-digest.test.ts
  deploy/systemd/ai-digest-run.test.ts` green; the local gate green.

### Key Discoveries:

- Candidates must be filtered by `readable`: `groups.skip` also holds unreadable entries whose column says `skip`.
- The pick is a pure function of the week's entries (total order), so a rebuild of an unsent week recomputes it and a
  sent week's file is never rewritten — no persistence needed (`runBuildDigest` closed-week branch).
- Appending to the summary line after the optional ` · blogi: <n>` keeps the previous `SUMMARY_LINE` prefix.
- New words on the build line go before ` sources_failing=` (precedent of `summarise-failure-visibility` Phase 4):
  the documented ending stays.

## What We're NOT Doing

- No change to the stored verdict, `summarySchema`, `cliJsonSchema`, the prompts, `summaries`, `digest_items` or any
  migration track; no model score (research options (a)/(c), carried as a follow-up).
- No portal mark (no screen in `designs/signal/` → DESIGN-GAP, carried as a follow-up); the portal keeps showing the
  stored verdict.
- No alarm on an all-„Pomiń” week, no wrapper or `ad-ops-root` change, no `deploy/systemd/` or `deploy/ops/` edit (so
  no reinstall at ship).
- No change to the `summarise:` line or `verdict-skew` (they read stored verdicts).
- No fix of carried follow-ups `2026-11-11-digest-email-delivery` #1 (needs a `digest_items` migration) and
  `2026-11-26-verdict-skim-narrowing` #5 (post bar).
- The PRD text is not hand-edited (FR-009 „pogrupowane według werdyktu”; `/10x-prd` after ship).

## Implementation Approach

Two phases, both test-led (`tdd`): the pick and every new string are absent, and `render.test.ts`,
`compose.test.ts`, `run-build-digest.test.ts` can fail first on fixture entries. Phase 1 is the pure engine
behaviour (ranking + Markdown). Phase 2 carries everything that reads it (subject, journal word, seam rows) plus the
docs and the seam sweep. No phase renders UI or touches a route: `Full e2e in phase gate: no` in both; impl-review
and CI run the full suite.

## Critical Implementation Details

- **Ranking key** (lexicographic, highest first): `summary.whats_new.length`; `summary.highlights.length`; complete
  text before partial (`textComplete === false` last; a video's `null` counts as complete); newer `publishedAt`;
  `id` ascending by plain code-unit comparison (`a < b`), not `localeCompare` (total order: `items.id` is the primary
  key, so identical inputs always give the same pick, independent of ICU data). Posts always have 0 highlights, so an
  equal-`whats_new` video beats a post — accepted.
- **Pick condition** on readable counts only: fires iff `watch + skim + postWatch + postSkim === 0` and at least one
  readable skip entry (video or post) exists. An unreadable entry never blocks and is never a candidate.

## Phase 1: Pick and render

Driver: tdd
Driver why: `autoPick` and the pick section are absent and a `render.test.ts` row on fixture entries can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/digest/`); **`deploy/` affected: no**. No rendered UI, no route.

### Changes Required:

#### 1. The ranking

**File**: `src/core/digest/auto-pick.ts` (new), test `src/core/digest/auto-pick.test.ts` (new)

**Intent**: one pure function that returns the single automatic pick of a week, or none, so the rule is testable
apart from the Markdown.

**Contract**: `autoPick(entries: DigestEntry[]): DigestEntry | null` — implements the pick condition and ranking key
of § Critical Implementation Details over `section === "summary" | "post"` entries with `summary?.ok === true`; never
mutates its input; no I/O.

#### 2. The pick in the digest

**File**: `src/core/digest/render.ts`

**Intent**: when `autoPick` returns an entry, render it as a full entry in a new first item section with the mark,
remove it from „⏭ Pomiń”, and append the pick to the summary line; otherwise output stays byte-identical.

**Contract**: `RenderCounts` gains `autoPick: 0 | 1`. Section `## ⭐ Wybór automatyczny`, placed before
„🎯 Warto obejrzeć”, with the line „W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano
automatycznie jako najlepszą z „Pomiń”.” followed by `fullEntry(pick, who, false)`; for a picked post the meta line
omits the `POST_VERDICT` word (keeps `PARTIAL`). Summary line: existing text unchanged, then
` · wybór automatyczny: 1` at the very end (after an optional ` · blogi: <n>`). The verdict counts stay the stored
verdicts (the pick is still counted in `pomiń`). A `DESIGN-GAP` comment names the section title and the line as
proposed copy awaiting owner acceptance.

#### 3. Copy note

**File**: `context/changes/digest-always-one-pick/change.md`

**Intent**: record the DESIGN-GAP (mark title, explanatory line, subject suffix) under `## Portal and design`, as
profile § 6 requires for missing copy.

**Contract**: one bullet naming the strings and the `[human]` row 2.8.

### Success Criteria:

#### Automated Verification:

- `auto-pick.test.ts`: all-skip videos, all-skip posts, mixed videos+posts (one pick for the whole pool), one readable
  watch or skim (video or post) present gives no pick, only an unreadable watch present still picks, empty week,
  no-transcript-only / summary-failed-only / unreadable-only weeks give no pick, each key level decides (whats_new,
  highlights, complete text, publishedAt, id tie), input order does not change the result
- `render.test.ts`: pick week shows the section first with the mark line and a full entry, the item absent from
  „⏭ Pomiń”, the summary line ends ` · wybór automatyczny: 1` (with and without ` · blogi:`), counts unchanged,
  `counts.autoPick` 1; a picked post's meta has no „pomiń”; a week with a watch/skim item and an empty week render
  byte-identical to the pre-change output (existing rows unchanged); a rebuild with a better skip item appended
  changes the pick, one with a watch item appended removes it
- Deliberate breaks (drop the `readable` filter on candidates; invert the `whats_new` order; skip the removal from
  „⏭ Pomiń”) each turn a named row red, restored; meta-check recorded in handoff §3
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] A sample all-„Pomiń” digest printed from a test fixture reads well as Markdown and as the composed HTML

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Subject, build word, seam, docs and the seam sweep

Driver: tdd
Driver why: the subject suffix and the `auto_pick=` word are absent and `compose.test.ts` / `run-build-digest.test.ts` rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`compose.ts`, `run-build-digest.ts`); **`deploy/` affected: docs and the test-only
fixtures file only** (no reinstall). No rendered UI, no route.

### Changes Required:

#### 1. Mail subject

**File**: `src/core/mail/compose.ts`, test `src/core/mail/compose.test.ts`

**Intent**: name the pick in the subject without claiming a verdict the model did not give.

**Contract**: `SUMMARY_LINE` unchanged; a second pattern reads the optional ` · wybór automatyczny: <n>` at the end of
the summary line, anchored to that line itself (e.g. `/^\d+ nowych · \d+ warto obejrzeć · [^\n]* · wybór automatyczny: (\d+)$/m`),
never a bare `/ · wybór automatyczny: (\d+)$/m`, which could match a model-written `verdict_reason` at the end of a
„⏭ Pomiń” line; when `n === 1` the subject is `AI Digest W<ww> — <watch> warto obejrzeć, 1 wybór automatyczny`,
otherwise unchanged. Rollback row: the previous image's pattern, frozen in the test as a literal copy of
`/^\d+ nowych · (\d+) warto obejrzeć · /m`, matches a pick digest produced by `renderDigest`; an old file (no suffix)
gives today's subject from the new code.

#### 2. Build line word

**File**: `src/core/run-build-digest.ts`, test `src/core/run-build-digest.test.ts`

**Intent**: make an automatic-pick week visible in the journal, informational only.

**Contract**: ` auto_pick=<counts.autoPick>` inserted between ` unreadable=<n>` and ` sources_failing=<n>`; existing
expected lines in the test gain ` auto_pick=0`. Seam rows (parser `deploy/systemd/ai-digest-run.sh` `friday_alerts`,
ERE `BUILD_SKIPPED_ERE`): a real pick-week line with `skipped=1` matches, a clean pick-week line does not — the ERE is
unchanged, so the previous and the current wrapper (same ERE) both keep matching (rollback of either side).

#### 3. Fixture

**File**: `deploy/engine-line-fixtures.ts`

**Intent**: document the new spelling next to the ERE it must keep matching.

**Contract**: the comment above `BUILD_SKIPPED_ERE` names ` auto_pick=` as informational and not parsed; no ERE
change (the existing verbatim check in `deploy/systemd/ai-digest-run.test.ts` stays green).

#### 4. Docs and the seam sweep

**File**: `AGENTS.md`, `deploy/README.md` (§ 15)

**Intent**: describe the pick where the digest, the mail and the journal words are documented, remove the stale
„planned” wording, and record the deploy path change the orchestrator owes.

**Contract**: AGENTS.md `pnpm run build-digest` entry gains the pick (condition, section, mark, removal from „Pomiń”,
summary-line suffix, ` auto_pick=<0|1>` before ` sources_failing=`); `pnpm run send` entry gains the subject form;
the `verdict-skew` clause „a separate rule guaranteeing one pick is planned” → the pick exists (`build-digest`
`auto_pick=`); the `.github/workflows/deploy.yml` bullet gains one clause: the GitHub `Deploy` workflow is disabled
since 2026-11-27 (owner, billing) and deploys go through `scripts/prod-deploy-local.sh` only. `deploy/README.md` § 15
`verdict-skew` sentence: „osobna reguła … jest planowana” → names the automatic pick (digest only, no alarm). Sweep:
no second ranking or summary-line pattern, no stale comment in `render.ts`/`compose.ts`/`run-build-digest.ts`; the PRD
is not edited.

### Success Criteria:

#### Automated Verification:

- `compose.test.ts`: pick subject, no-pick subject unchanged, old-file subject unchanged, frozen previous
  `SUMMARY_LINE` matches a rendered pick digest, `n` other than 1 or a missing suffix gives the plain subject, a
  no-pick digest whose „⏭ Pomiń” line ends ` · wybór automatyczny: 1` keeps the plain subject
- `run-build-digest.test.ts`: ` auto_pick=1` on a pick week and `auto_pick=0` otherwise, placed before
  ` sources_failing=`; pick week with a skipped item matches `BUILD_SKIPPED_ERE`, clean pick week does not;
  `deploy/systemd/ai-digest-run.test.ts` verbatim ERE check green (its fixture lines may gain ` auto_pick=`), wrapper
  and ops scripts unchanged (`git diff --stat main -- deploy/systemd/ai-digest-run.sh deploy/ops` empty)
- Deliberate breaks (subject regex anchored to the start of the line; `auto_pick=` placed after ` sources_failing=`
  with the ordering row) each red, restored; meta-check recorded
- Seam sweep greps: one definition of the ranking (`autoPick`), one summary-line parser module (`compose.ts`),
  no „planowana”/„is planned” left for the pick in `AGENTS.md` and `deploy/README.md`
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md build-digest/send entries and the deploy.yml clause, deploy/README.md § 15 match the code; PRD untouched
- [reviewer] (CI at ship) ci-local e2e: the whole suite green with no selector changed — line `113 passed` seen in `scripts/ci-local.sh --log fa0b82e601fe33c803fe6cce77b041046b5e2690 e2e` (regex `^\s+[0-9]+ passed`)
- [human] Owner accepts the Polish copy: section „⭐ Wybór automatyczny”, its explanatory line, the subject „0 warto obejrzeć, 1 wybór automatyczny” and the summary-line suffix
- [human] Owner accepts the deterministic ranking and checks the pick on the first real all-„Pomiń” digest
- [human] Owner accepts the departure from PRD FR-009 „pogrupowane według werdyktu”; PRD update through /10x-prd after ship

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `src/core/digest/auto-pick.test.ts`, `src/core/digest/render.test.ts` (Phase 1); `src/core/mail/compose.test.ts`,
  `src/core/run-build-digest.test.ts`, `deploy/systemd/ai-digest-run.test.ts` (Phase 2).

### Integration Tests:

- `run-build-digest.test.ts` runs the real build over a temporary database (pick week end to end: claim, render,
  file, line); the full Playwright suite and the image smoke at impl-review and CI.

### Manual Testing Steps:

1. Owner reads the copy rows above.
2. First real all-„Pomiń” week: the mail subject names the pick and the picked item is a sensible one.

## Performance Considerations

One extra pass over the week's entries (tens of rows) at render time.

## Migration Notes

No migration, no stored byte changes. Rollback of the image: the previous image renders without a pick and sends a
new-image file with its plain subject (prefix kept, compose rollback row). No `deploy/` reinstall.

## References

- Research: `context/changes/digest-always-one-pick/research.md`; identity and claims: `change.md`
- Owner source: `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` entry 3
- Format: `context/archive/2026-11-26-summarise-failure-visibility/plan.md`
- Code: `src/core/digest/render.ts` `renderDigest`, `fullEntry`, `RenderCounts`; `src/core/mail/compose.ts`
  `SUMMARY_LINE`, `composeDigestMail`; `src/core/run-build-digest.ts` `runBuildDigest`;
  `deploy/engine-line-fixtures.ts` `BUILD_SKIPPED_ERE`

## Open Risks & Assumptions

- The ranking key is a proxy, not measured on real skip rows (local `summaries` is empty; research evidence gap); the
  owner row checks it on the first real week.
- A rebuild of an unsent week may change the pick when a better skip item arrives (intended; the mailed file is frozen
  once the send starts).

## Known risks

- (plan-review F4) With only unreadable entries in „🎯 Warto obejrzeć”/„👀 Przejrzeć” the pick still fires (by design:
  readable counts only) and the explanatory line „żadna pozycja nie przeszła progu „przejrzeć”” sits beside those
  one-line unreadable items; the owner judges the wording in row 2.8.
- (plan-review F5) The AGENTS.md clause „GitHub `Deploy` disabled since 2026-11-27 (owner, billing)” has no source on
  disk besides this run's plan-step prompt and the handoff; `context/foundation/autonomous-run.md` § Deploy provider
  still describes the workflow as enabled (skill-owned, not edited here). Impl-review checks the clause against the
  orchestrator's run log before ship.

## Autonomous decisions

- **Weighting (b), deterministic at render time; stored verdict unchanged** (research). Rejected: (a) model score and
  (c) hybrid (old rows dominate W49, stored owner prompts would not emit a score, live calls, shared schema); a stored
  pick or rewritten verdict (lies to the portal and `verdict-skew`, not distinguishable on rollback). Would change: the
  owner judging the pick poor on a real week → (c) on top of the same fallback (follow-up).
- **Two phases, both `tdd`, `Full e2e in phase gate: no`**: research proposed 2–3; its optional docs phase is folded
  into Phase 2 (every phase pays a fixed gate cost). Would change: plan-review finding Phase 2 too large.
- **` auto_pick=` before ` sources_failing=`**, not after it as research proposed: AGENTS.md documents the line's
  ending and the previous change set this precedent; the wrapper ERE is position-free. Would change: a parser that
  anchors on `auto_pick=` at the end (none exists).
- **Pick rendered as a full entry** (research recommendation), not short (TL;DR + Dla kogo): it is the only item worth
  the reader's time that week. Would change: owner preferring the short form (row 2.8).
- **Picked post's meta drops „pomiń”** (the section carries the mark; „pomiń” next to „Wybór automatyczny” reads as a
  contradiction). Would change: owner wanting the stored verdict word shown.
- **Subject keeps the honest watch count and adds „, 1 wybór automatyczny”**; summary-line counts stay stored
  verdicts. Would change: owner wanting „1 warto obejrzeć”.
- **No alarm on an all-„Pomiń” week**: `verdict-skew` already covers a skewed window. Would change: owner asking for
  one (then wrapper + seam in the same phase).
- **Portal out of scope (DESIGN-GAP follow-up)**. Would change: owner asking to see the pick in the portal.
- **PRD FR-009 departure** `[human-review]`: the owner's rule (change.md, contract line 4) decides over „pogrupowane
  według werdyktu”; `[human]` row 2.10; PRD updated through `/10x-prd` after ship, not by hand.
- **AGENTS.md `Deploy`-disabled clause in Phase 2**: owed by the orchestrator (step prompt); placed on the
  `deploy.yml` bullet. Would change: the owner re-enabling the workflow.
- **Roadmap**: no item has this change id (checked); no roadmap edit.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Pick and render

#### Automated

- [x] 1.1 auto-pick.test.ts: pool, pick condition on readable counts, empty and no-readable weeks, every key level, order-independence — ded2f50
- [x] 1.2 render.test.ts: pick section first with mark and full entry, removed from Pomiń, summary-line suffix, counts unchanged, picked post meta, no-pick weeks byte-identical, rebuild rows — ded2f50
- [x] 1.3 Deliberate breaks (readable filter, whats_new order, Pomiń removal) red then restored, meta-check recorded — ded2f50
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — ded2f50

#### Manual

- [x] 1.5 [reviewer] A sample all-„Pomiń” digest printed from a test fixture reads well as Markdown and as the composed HTML — impl-review (reviews/sample-auto-pick.md)

### Phase 2: Subject, build word, seam, docs and the seam sweep

#### Automated

- [x] 2.1 compose.test.ts: pick subject, plain subjects unchanged, frozen previous SUMMARY_LINE matches a pick digest — 4de0df6
- [x] 2.2 run-build-digest.test.ts: auto_pick= before sources_failing=, BUILD_SKIPPED_ERE rows on pick weeks; wrapper and ad-ops-root unchanged — 4de0df6
- [x] 2.3 Deliberate breaks (subject regex anchor, auto_pick placement) red then restored, meta-check recorded — 4de0df6
- [x] 2.4 Seam sweep greps: one autoPick, one summary-line parser module, no stale planned wording in AGENTS.md and deploy/README.md — 4de0df6
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 4de0df6

#### Manual

- [x] 2.6 [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md build-digest/send entries and the deploy.yml clause, deploy/README.md § 15 match the code; PRD untouched — impl-review
- [x] 2.7 [reviewer] (CI at ship) ci-local e2e: the whole suite green with no selector changed — line `113 passed` seen in `scripts/ci-local.sh --log fa0b82e601fe33c803fe6cce77b041046b5e2690 e2e` (regex `^\s+[0-9]+ passed`) — CI ci-local@38ff8b4
- [x] 2.8 [human] Owner accepts the Polish copy: section „⭐ Wybór automatyczny”, its explanatory line, the subject „0 warto obejrzeć, 1 wybór automatyczny” and the summary-line suffix — decyzja właściciela 2026-11-27: tekst przyjęty; linia podsumowania nie liczy wybranego filmu w „pomiń”
- [x] 2.9 [human] Owner accepts the deterministic ranking and checks the pick on the first real all-„Pomiń” digest — decyzja właściciela 2026-11-27: ranking przyjęty na start; ocena modelu dopiero gdy wybory okażą się słabe (pierwszy prawdziwy przypadek do obejrzenia w digeście)
- [x] 2.10 [human] Owner accepts the departure from PRD FR-009 „pogrupowane według werdyktu”; PRD update through /10x-prd after ship — decyzja właściciela 2026-11-27: odejście przyjęte; zdanie PRD poprawić przez /10x-prd przy najbliższej sesji PRD
