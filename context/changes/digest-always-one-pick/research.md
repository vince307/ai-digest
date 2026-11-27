---
date: 2026-11-27T12:00:00+01:00
researcher: Claude (autonomous run 2026-11-27-one-pick, research step)
git_commit: 3878686852310a7745d4aac5a53bc8985b54acc7
branch: feat/digest-always-one-pick
repository: ai-digest
topic: "How the digest always gets one automatic pick when every item sits in „Pomiń”"
tags: [research, digest, render, compose, build-digest, summarise-schema, rollback]
status: complete
last_updated: 2026-11-27
last_updated_by: Claude (autonomous run 2026-11-27-one-pick, research step)
---

# Research: one automatic pick for an all-„Pomiń” digest

**Date**: 2026-11-27 · **Git Commit**: `3878686` (branch `feat/digest-always-one-pick`, cut from `main` `74b8780`)

## Research Question

From `change.md` (§ Notes, § Claims, § Autonomous decisions 2–4) and the step prompt: when no item of a week's
digest (videos and posts together) sits outside „Pomiń”, exactly one item, the best by an internal weighting, is
promoted and visibly marked as an automatic pick. Decide HOW the weighting is obtained — (a) a model score as a new
optional summary field, (b) a deterministic ranking from stored data, (c) a hybrid — plus: where the pick shows, the
mark text, the mail subject count, stability across rebuilds, ties, empty / no-transcript-only digests, the
`build-digest:` line and any parser it touches, rollback safety, live-tuning budget, and a phase shape.

## Summary

**Recommendation: (b) a deterministic, render-time ranking over the week's readable „skip” summaries, stored verdict
unchanged, no prompt / schema / migration change.** Reasons, each sourced below:

1. Old rows dominate the target week. Every row stored before the change has no score (`summarySchema` has no such
   field, `src/core/summarise/schema.ts` `summarySchema`), and `run-build-digest.ts` `runBuildDigest` re-renders the
   whole week from `store.entries(week)`; W49 (sent 2026-12-04) is summarised nightly from 2026-11-27 on, so most or all
   of its rows predate any deploy of this change. Under (a)/(c) the fallback would decide W49 anyway — the deterministic
   ranking has to be built and tested in every option; (a)/(c) only add cost on top.
2. A prompt score does not reach every summary. `summarise` uses the **stored active prompt** when the owner saved one
   on `/settings` (`src/core/settings/effective.ts` `effectiveSummariseConfig`); a score instruction added to the image
   prompts `src/core/prompts/summarise.md` / `summarise-post.md` would not be in a stored prompt, so the field would be
   silently absent for those rows. Making it required in the output schema instead would turn every stored-prompt
   summary into `invalid structured output` (`src/core/summarise/agent.ts` — `summarySchema.safeParse(m.structured_output)`
   → `kind: "retry"`), i.e. failures.
3. (a)/(c) touch the shared output schema `cliJsonSchema()` (`src/core/summarise/agent.ts`, also used by
   `src/core/settings/preview-agent.ts`), add live prompt tuning (Claude calls, § Live-call budget) and a second
   verdict-like signal the model is told to bias toward „skip” (`summarise.md`: „W razie wątpliwości między `skim` a
   `skip` wybierz `skip`”) — a score for skip items is a new, untuned judgement.
4. (b) is rollback-free by construction: nothing stored changes, the previous image never sees a new field, and the
   Markdown summary line keeps the prefix the previous image's `compose.ts` `SUMMARY_LINE` reads.

The owner's „jakiś sposób ważenia musi być wewnętrzny” is met by (b): the weighting is internal to the engine, fixed in
code, testable, and needs no model call. What would change the answer: the owner judging the deterministic pick
poor on a real all-„Pomiń” week (then (c), with the fallback already in place, is the next step — follow-up below).

**Proposed ranking key** (lexicographic, highest first; `src/core/digest/render.ts` sees all of it on `DigestEntry`):
1. `summary.whats_new.length` — the prompts define it as the concrete tools, functions or workflows named (0–6);
2. `summary.highlights.length` — timestamped sections (videos 0–5; posts always 0 by `summarise-post.md`);
3. complete text before partial (`textComplete === false` last; videos are `null` = complete);
4. newer `publishedAt` first;
5. `id` ascending — a total order, so ties are always broken the same way.

**Mark (proposal, Polish, needs owner acceptance → `[human]` row):** a section placed first,
`## ⭐ Wybór automatyczny`, with one line under it: „W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę
wybrano automatycznie jako najlepszą z „Pomiń”.” and the item as a full entry (TL;DR, Nowe, Dla kogo, Fragmenty).
The item leaves the „⏭ Pomiń” list (listed once). Subject: `AI Digest W49 — 0 warto obejrzeć, 1 wybór automatyczny`
(the honest count stays; the pick is named). Summary line: unchanged prefix, ` · wybór automatyczny: 1` appended at
the end. `build-digest:` line: ` auto_pick=<0|1>` appended after `sources_failing=`.

## Detailed Findings

### Where verdicts become sections (render)

- `src/core/digest/render.ts` `renderDigest` sorts the week's entries by `publishedAt, id`, sends readable videos to
  `groups[verdict]` and posts to `posts[verdict]` by `verdictOf` (the validated JSON verdict; the `verdict` column only
  for an unreadable entry). Sections: „🎯 Warto obejrzeć”, „👀 Przejrzeć”, „⏭ Pomiń” (skip videos as `line`, readable skip
  posts as `postLine`), „📝 Blogi” (readable watch/skim posts as `postFull`), „⚠️ Bez transkryptu”, „⚠️ Źródła z błędami”.
- „Outside Pomiń” in counts: `counts.watch + counts.skim + counts.postWatch + counts.postSkim` — these four count
  **readable** summaries only (`if (e.summary?.ok === true) counts[v]++`, `if (e.summary.ok) counts[POST_COUNT[v]]++`).
  An unreadable entry is in `counts.unreadable`, may still be listed in the watch/skim group as a one-line item
  (`video()` falls back to `line`), and is useless to read. **Recommendation:** the pick fires iff those four counts are
  0 and at least one readable skip entry exists (`counts.skip + counts.postSkip > 0`); an unreadable entry never blocks
  and is never a candidate.
- Candidates are `groups.skip` and `posts.skip` filtered by `readable` — exactly the entries that today print in
  „⏭ Pomiń” with a `verdict_reason` tail. Videos and posts compete in one pool (owner scope: one pick for the whole
  digest).
- Empty digest: `listed.length === 0` prints „Brak nowych pozycji od poprzedniego digestu.” — no candidate, no pick.
  A week of only no-transcript, summary-failed (`summaryFailed` → `summary: null`) or unreadable entries: no readable
  skip entry → no pick (owner: „an empty digest stays empty”; there is nothing readable to promote).
- `fullEntry(e, who, short)` already renders a video or a post (post meta adds `POST_VERDICT` and `PARTIAL`); for the
  pick the post meta would read „pomiń” — the plan replaces that meta word with the mark or drops it for the picked
  entry (a detail for the plan; the stored verdict stays `skip`).

### Stability across rebuilds

- `src/core/run-build-digest.ts` `runBuildDigest`: inside one `db.transaction`, a week with `sentAt` or
  `sendStartedAt` returns early (file not rewritten); otherwise it claims new items and renders **all**
  `store.entries(week)` again (`src/core/db/digests.ts` `createDigestStore` `entries`, query `weekEntries`, ordered by
  `published_at, id`).
- Consequence: a render-time pick is a pure function of the week's entries. A rebuild of an unsent week recomputes
  it: the same pick if nothing new arrived (the key is a total order), a different pick if a better skip item was
  appended, no pick if a watch/skim item arrived. Once sent (or sending) the file is frozen, so the mailed pick never
  changes afterwards. No persistence (and no `digest_items` column) is needed. Manual `build-digest` from the portal
  (S-08) goes through the same function.

### Rollback safety (prd-v3.md § Constraints & Compatibility, „Kompatybilność danych”)

- PRD text: „Zmiany bazy tylko do przodu: nie psują działającego silnika ani starszej wersji przy wycofaniu
  wdrożenia.” (`context/foundation/prd-v3.md` § Constraints & Compatibility). The phase-1 `prd.md` has no Constraints
  section; the rule lives in prd-v3 and AGENTS.md § Database access.
- (b): no stored byte changes. The only cross-image artefact is the digest Markdown file: the previous image's
  `composeDigestMail` needs `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m`; appending ` · wybór
  automatyczny: 1` after the existing tail keeps that prefix, so a file built by the new image and sent by a rolled-back
  image still composes (subject without the pick — harmless). Build and send run in the same Friday wrapper run
  (`deploy/systemd/ai-digest-run.sh`, `step build-digest` then send), so a mixed pair needs a rollback between them.
- (a)/(c) for comparison: `summarySchema` is a plain `z.object` (strip on read — verified in the `/10x-new` step with
  the installed zod), so the previous image reads a row with an extra `score` as valid and drops it; the `summaries`
  CHECK (`0003_summaries.sql`, `verdict IN ('watch','skim','skip')`) is untouched. Rollback-safe for reads, but a row
  re-summarised by the old image loses the score (fallback again).
- Rejected because not rollback-safe: a channel weight in `sources.yaml` — `src/core/config/sources.ts` uses
  `z.strictObject` for channels, so the previous image would refuse a data file carrying a new key; a fourth verdict
  value — breaks the previous image's `VERDICTS` enum and the CHECK.

### Mail subject

- `src/core/mail/compose.ts` `composeDigestMail` builds `AI Digest W<ww> — <n> warto obejrzeć` from the summary line's
  watch count (readable **video** watch only, `RenderCounts.watch`). The summary line is parsed only there (searched
  `src`, `deploy`, `scripts`, `tests` for `nowych · ` / `warto obejrzeć ·`: one parser, `compose.ts`; text occurrences
  in tests `compose.test.ts`, `render.test.ts`, `run-send.test.ts`, `run-build-digest.test.ts`).
- Recommendation: the new compose reads an optional ` · wybór automatyczny: (\d+)` from the same summary line and,
  when 1, writes `AI Digest W<ww> — <n> warto obejrzeć, 1 wybór automatyczny`. Counts in the summary line stay the
  stored verdicts (the pick is still counted in `pomiń`), so `total` arithmetic and `verdict-skew` stay honest.
  Rejected: counting the pick as „1 warto obejrzeć” (would claim a verdict the model did not give).

### Journal line and parsers

- `build-digest:` line (`runBuildDigest`) is parsed by the wrapper only through `BUILD_SKIPPED_ERE =
  "^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]"` (`deploy/engine-line-fixtures.ts`, spelled verbatim in
  `deploy/systemd/ai-digest-run.sh` `friday_alerts` path). An appended ` auto_pick=<0|1>` after `sources_failing=<n>`
  keeps it matching; no wrapper, `ad-ops-root` or ERE change is needed. Recommendation: informational word, no alarm;
  add one fixture line with `auto_pick=1` and `skipped=1` to the seam test so the ERE is proven against the new spelling
  (cheap, same phase). E2E references to `build-digest` (`tests/e2e/manual-run.spec.ts`, `support/engine-seed.ts`)
  use synthetic log text and the step name, not this line.
- `verdict-skew` reads the `summarise:` line (stored verdicts) — untouched by a presentation-only pick.

### Weighting options compared

| | (a) model score (optional field) | (b) deterministic from stored data | (c) hybrid |
|---|---|---|---|
| Covers rows stored before | no (needs fallback = b) | yes | yes (via b) |
| Covers stored owner prompts | no (field absent, or failures if required) | yes | partly |
| Schema / prompt change | `summarySchema`, `cliJsonSchema`, both prompts, preview | none | as (a) |
| Live Claude calls | ~20–40 for tuning (below) | 0 | ~20–40 |
| Rollback | read-safe (strip), score lost on old-image re-summary | nothing to roll back | as (a) |
| Quality of signal | model judgement, untuned, biased to skip | proxy (named tools, sections) | best when present |
| Testability | needs fake-query tests + live check | pure unit tests | both |

Deterministic signals checked and rejected: `durationSec` (long ≠ useful; news roundups are long and skip-typical
per `summarise.md`), `tags` matched against the prompt's example list (duplicates prompt text that the owner can
edit on `/settings`), `summaries.input_chars`/`trimmed` (not on `DigestEntry`, needs a query change for a weak signal),
channel (no weight in `sources.yaml`, and adding one is not rollback-safe, above).

**Evidence gap:** the local `data/ai-digest.db` holds 0 summaries (read-only `count(*)`), so the key's behaviour on
real skip rows was not measured; production data is not read by a research step. Impact: the key is a reasoned proxy;
the owner's acceptance row on the first real all-„Pomiń” digest is the check.

### Live-call budget

- (b): **0 Claude calls** (none in research, none in the plan).
- (a)/(c) if ever chosen: ~10 skip items × 2–3 prompt iterations ≈ 20–30 calls, plus ~5 for the post prompt —
  ≈ 25–40 calls, only on a temporary `AI_DIGEST_ROOT` under the scratchpad with a copied database (profile § 8), never
  `data/`, never with `ANTHROPIC_API_KEY`.

### Portal

- The portal shows stored verdicts (`src/core/status/verdict.ts`, `src/core/status/items.ts` via `validateSummary`);
  with (b) nothing stored changes, so the portal stays truthful and out of scope. No screen for a pick mark exists in
  `designs/signal/` → a portal mark would be a DESIGN-GAP. No route or rendered UI is touched.

## Code References

- `src/core/digest/render.ts` `renderDigest`, `verdictOf`, `fullEntry`, `RenderCounts` — sections, counts, summary line.
- `src/core/run-build-digest.ts` `runBuildDigest` — whole-week re-render, closed week, the `build-digest:` line.
- `src/core/db/digests.ts` `DigestEntry`, `createDigestStore` `entries` / `weekEntries`, `validateSummary`.
- `src/core/mail/compose.ts` `SUMMARY_LINE`, `composeDigestMail` — subject.
- `src/core/summarise/schema.ts` `summarySchema`, `VERDICTS`; `src/core/summarise/agent.ts` `cliJsonSchema`,
  `createAgentSummariser`; `src/core/settings/preview-agent.ts` (second `cliJsonSchema` user);
  `src/core/settings/effective.ts` `effectiveSummariseConfig`.
- `src/core/prompts/summarise.md`, `summarise-post.md` — `whats_new` / `highlights` definitions, skip bias.
- `deploy/engine-line-fixtures.ts` `BUILD_SKIPPED_ERE`; `deploy/systemd/ai-digest-run.sh` (the verbatim grep).
- `src/core/config/sources.ts` (`z.strictObject`) — why no channel weight.
- `src/core/db/migrations/0003_summaries.sql` — verdict CHECK.

## Architecture Insights

- The digest is a pure render of stored state per week; presentation rules belong in `render.ts` and are frozen by
  the send markers. A pick fits that shape as a pure function (`autoPick(entries)`, e.g. a new
  `src/core/digest/auto-pick.ts` beside `render.ts`) feeding `renderDigest`.
- Stored verdicts are shared by the portal, `verdict-skew` and the archive; keeping them the model's honest output is
  the existing pattern (`change.md` decision 2).

## Historical Context (from prior changes)

- `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` entry 3 („A digest is never
  all „Pomiń””, `Trigger: digest-always-one-pick opened`) — the owner's source quote; this change closes it.
- `context/archive/2026-11-26-verdict-skim-narrowing/` — the H-053 narrowing that makes all-skip weeks likely; its
  follow-up 5 (post bar) stays carried, not fired.
- `2026-11-11-digest-email-delivery` #1 (summary-failed suffix lost on rebuild, `weekEntries`): fires on a
  `render.ts` edit; **carry** — the archived summarise-failure-visibility #2 says the real fix needs a `digest_items`
  migration, outside this change.

## Phase shape for the plan (2–3 coarse phases)

1. **Pick and render** — `Driver: tdd`. Pure ranking (`autoPick`) + the pick section, mark line, removal from
   „⏭ Pomiń”, summary-line suffix, `RenderCounts.autoPick`; cases: all-skip videos, all-skip posts, mixed, one
   watch/skim present (no pick), unreadable-only watch (pick still fires), empty, no-transcript-only, ties (publishedAt,
   id), rebuild with a better item appended. `src/core/digest/render.test.ts`.
2. **Subject, journal word, seam** — `Driver: tdd`. `compose.ts` optional pick count in the subject (and the previous
   `SUMMARY_LINE` still matching a new file — rollback test), `runBuildDigest` ` auto_pick=` word, seam fixture row for
   `BUILD_SKIPPED_ERE`, AGENTS.md `build-digest`/`send` command text; `[human]` row: owner accepts the Polish mark and
   subject.
3. (optional, may fold into 2) docs/follow-ups: carry items, portal DESIGN-GAP follow-up.

No phase touches rendered UI or routes; every phase `Full e2e in phase gate: no` (impl-review/CI run the suite).

## Open Questions

- Owner acceptance of the mark text, the section name and the subject wording (proposal above) — `[human]` row in the
  plan; not blocking.
- Whether the owner wants the pick rendered as a full entry (recommended) or as a short one (TL;DR + Dla kogo).
