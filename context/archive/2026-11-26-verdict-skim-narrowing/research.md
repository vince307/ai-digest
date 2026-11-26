---
date: 2026-11-26T00:58:54+01:00
researcher: Claude (autonomous run 2026-11-26-verdict-skim, research step)
git_commit: 2c163903a251c5cfe6c57f8851e42f0fd51e7690
branch: feat/verdict-skim-narrowing
repository: ai-digest
topic: "Narrowing the `skim` verdict of the summary prompts: test set, target definition, acceptance, consumers, phases"
tags: [research, summarise, prompts, verdict, tuning]
status: complete
last_updated: 2026-11-26
last_updated_by: Claude (autonomous run 2026-11-26-verdict-skim)
---

# Research: narrowing „👀 Przejrzeć” (`skim`) in the summary prompts

**Date**: 2026-11-26T00:58:54+01:00 · **Git Commit**: `2c16390` · **Branch**: `feat/verdict-skim-narrowing` · **Repository**: ai-digest

## Research Question

Derived from `change.md` (H-001 reversal of row 5.8) and the step prompt:

1. Which reproducible tuning set can the implement phase build without production data, and at what cost?
2. What exactly should `skim` mean after the change versus `skip` (positive criteria for each), grounded in the owner's
   answer, the PRD and the W47 numbers?
3. Which measurable acceptance criterion closes the tuning, and what must a human still judge?
4. Does anything that renders or counts verdicts need a code change?
5. Which coarse phases should the plan have, with which driver, and do any touch rendered UI or routes?

No lessons file exists (`context/foundation/lessons.md` absent), so no lesson applies.

## Summary

- **Test set (ARTIFACT GAP closed):** a frozen corpus was built in this step on a temporary root, without `data/` being
  written: a `sqlite3 .backup` copy of `data/ai-digest.db` plus one `fetch` and one `transcripts` run (no Claude call).
  Result: 31 accepted videos with an `ok` transcript (27 fetched now, 0 blocked) and 28 accepted posts with
  `post_texts`. The bounded tuning set is **20 videos + 10 posts = 30 items**, named by id in
  `<scratchpad>/corpus-2026-11-26/ids.txt`: the 16 videos published 2026-11-16..23 (the W47 week and its tail, from the
  same channels the owner reads) plus the 4 `tuning.md` anchors, and 10 posts of the three feeds published 2026-11-18..25.
  Cost: one `summarise <id>` call per item per prompt version → **60 calls** for before + after, plus at most one
  re-tune round of 30 (cap **90 calls**); at the `tuning.md` rate (4 calls = 0.3265 USD API-price estimate) that is
  about 5 USD estimated for 60 calls — subscription quota, not money.
- **Target:** `watch` unchanged; `skim` requires a **named, bounded part** (a timestamped segment / a part of the post)
  that a senior TS/Node engineer could **apply in his own work this week** and that the TL;DR does **not** already
  deliver; `skip` gets **positive** criteria (news, commentary, opinion, model/benchmark impressions without a hands-on
  workflow, business/career/interview content, beginner tutorials, promos, release notes and quotes whose value the
  TL;DR already carries) and a **tie-break: in doubt between `skim` and `skip`, choose `skip`**.
- **Acceptance (on the 20 videos):** `skim` ≤ 40 % (≤ 8 of 20) after, from whatever the before share is; `skip` ≥ 40 %
  (≥ 8 of 20); **no `watch`→`skip`** move and anchor `ANeMTAvDlxs` stays `watch`; anchors `XzjSx7u9mGw`, `1v7ldJiyH-Y`
  stay `skip`; every `skim` after names its part (timestamp or section) in `verdict_reason`; every moved item is named
  in `tuning.md` with both reasons. Posts: not all 10 `skim` after; at least 3 of 10 `skip`; no post `watch`→`skip`.
  The owner still judges real quality: a `[human]` row on the /settings preview after the deploy and on the first
  digest built with the new prompt.
- **Consumers:** no code change is needed in the renderer, mail subject, badges, filters or counts — they switch on the
  verdict value, not on the rule. One consequence to accept knowingly: a `skip` video renders as one line (title +
  channel + `verdict_reason`) in „⏭ Pomiń”, so its TL;DR leaves the digest.
- **Phases:** 2 coarse phases, both `Driver: impl`, neither touches rendered UI or routes (`Full e2e in phase gate: no`):
  P1 baseline evidence (corpus + before run, `tuning.md`), P2 prompt edits + guard test + after run + comparison.

## Detailed Findings

### 1. The rule lives in prompt text only; `skip` is a residual class

- `src/core/prompts/summarise.md` (sha8 `e3fad1a8`, unchanged since commit `7dc4300`, the prompt `tuning.md` measured):
  `watch` „tylko wtedy, gdy film pokazuje workflow lub narzędzie, którego można użyć jeszcze w tym tygodniu”; `skim`
  „gdy przydatna jest jedna sekcja”; `skip` „w pozostałych przypadkach”.
- `src/core/prompts/summarise-post.md` (sha8 `e3536bfd`, last changed in `a198e0c`): `watch` = read in full this week,
  `skim` „gdy przydatna jest jedna część wpisu”, `skip` residual.
- Inference: „przydatna” has no bar (useful to whom, for what, beyond the TL;DR?), and `skip` has no positive content, so
  any item with one plausibly interesting section qualifies for `skim`. This matches W47 (17 videos → 2/14/1, posts all
  `skim`; `context/archive/2026-11-10-video-verdict-summary/plan.md` row 5.8) and the owner's answer „Pomijałem —
  kategoria za szeroka” (`context/foundation/human-ledger.md` § H-001). The breadth comes from the rule text, not from
  input: `src/core/digest/render.ts` `verdictOf` files an item under `skim` only when its stored summary is unreadable
  (`e.verdict ?? "skim"`), which does not explain 14 valid `skim` verdicts. Change decision 2 („would change it: breadth
  from input”) therefore stands.
- The prompts are read at call time: `src/core/summarise/input.ts` `PROMPT_PATH` / `POST_PROMPT_PATH` (`readFileSync`
  over `import.meta.url`), resolved per run by `src/core/settings/effective.ts` `effectiveSummariseConfig` (a stored
  active version in `settings.db` wins; a temp root has none, so the image file runs). The `summarise:` header prints
  `prompt=<data|image>/<sha8>`, which proves which prompt a tuning run used.

### 2. PRD and plan text

- PRD `context/foundation/prd.md` § Business Logic: „„skim”, gdy przydatna jest jedna sekcja; „skip” w pozostałych
  przypadkach (plan §4)”; the verdict is computed „pod profil odbiorcy (czy można tego użyć w tym tygodniu)” (PRD insight
  paragraph) for a senior full-stack TS/Node/React engineer. FR-005/FR-009 fix the three values and the grouping.
- `ai-digest-2-PLAN.md` § 4: „"skim" if one section is useful; "skip" otherwise”.
- Assessment: the PRD is silent on what „przydatna” means; it does not contradict a stricter reading. Reading „useful”
  as „applicable this week by this profile, beyond what the TL;DR says” keeps the PRD sentence literally true and
  aligns `skim` with the PRD's own test for the product's value („czy można tego użyć w tym tygodniu”). Adding positive
  `skip` examples keeps `skip` the residual class (it only names typical members). Recommendation: no PRD edit
  (foundation docs belong to their skills anyway); the plan records the interpretation as a `[human-review]` decision.

### 3. The tuning set (the main open question)

Constraints checked: W47 summaries exist only in production (`ssh ad-ops` has no command that returns them; profile
§ 5), the home device is off-limits, and the local `data/ai-digest.db` holds 4 `ok` transcripts and 0 summaries
(`change.md` claim table). So the set must be rebuilt locally.

Feasibility probe done in this step (sandbox disabled for `pnpm` and network, profile § 8):

| Step | Command (temp root `<scratchpad>/tune-root`, absolute literal path) | Observed |
|---|---|---|
| copy | `cp sources.yaml`, `cp data/ai-digest.db data/channels.json` into the temp root | `data/` only read |
| fetch | `AI_DIGEST_ROOT=<abs> YOUTUBE_API_KEY=<from .env, not printed> pnpm run fetch` | 7/7 channels ok, 39 new (16 accepted); 3/3 feeds ok, 69 new (28 accepted), `incomplete=1 page=1`; DB migrated to `user_version` 8 (copy only) |
| transcripts | `AI_DIGEST_ROOT=<abs> pnpm run transcripts` | `ok=27 … blocked=0 error=0`, all `mechanism=primary` from this Mac |
| freeze | `sqlite3 … ".backup <scratchpad>/corpus-2026-11-26/data/ai-digest.db"` + `channels.json`, `sources.yaml`, `ids.txt` | `integrity_check` ok, `user_version` 8, `summaries` 0, `transcripts` `ok` 31 |

`<scratchpad>` = `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad`.
The corpus holds third-party transcript and post text: it stays in the scratchpad and never enters the repo (profile § 7);
`tuning.md` records ids, titles, verdicts and reasons only, like the archived `tuning.md`.

**The set (30 items, ids in `ids.txt`):**

- Videos (20): `TWoS5Nmyoc8`, `hYIymEMB9x4`, `r5iPi8RL7A8`, `ZBTegd8DUZM`, `jVBlkOF8sHk`, `9KvI-zg4mfo`, `a90pZ1DSyls`,
  `TDoXk7o3rxs`, `sof3vW4mHTs`, `k87Iqft91j8`, `HQlk9RGx2dk`, `_fEoLWNME_Q`, `B2rFx4Fy1us`, `PuHDu3Kn8sQ`, `ayPHxPGLjVc`,
  `0q0UbO4oqgQ` (published 2026-11-16..23, 7 distinct channel ids — every channel of `sources.yaml`; a mix
  of news/opinion, hands-on and business titles, i.e. the kind of week W47 was), plus the anchors `ANeMTAvDlxs` (watch),
  `RYIV5E2Xq60` (skim), `XzjSx7u9mGw` and `1v7ldJiyH-Y` (skip) from `context/archive/2026-11-10-video-verdict-summary/tuning.md`.
- Posts (10): `post-02f125d9c6cc4401` (llm-gemini release), `post-8eb21a7f8f83d623` (AINews roundup),
  `post-6bdd117d6a37820d` (the one partial text), `post-a457925fbd609abe` (PostgreSQL 19), `post-82a2835c3cd39abe`
  (GTM interview), `post-f27b1f34ce20932c` (a quote), `post-b185934b78bd61e8` (slop essay), `post-d26bd4b314a87a65`
  (datasette-charts release), `post-0b260d07579db847` (LLM inflection points), `post-cbbac7c3e4543d8e` (how Anthropic
  builds software) — the three feeds and the shapes the digest gets (release note, quote, roundup, long interview, essay,
  fragment).

**Procedure for the implement phase (reproducible):**

1. Copy the frozen corpus into two roots, `<scratchpad>/root-before` and `<scratchpad>/root-after` (each `cp -R` of
   `corpus-2026-11-26`), absolute literal paths; never `data/`; `ANTHROPIC_API_KEY` unset (the CLI refuses it).
2. Before (HEAD prompts): for each of the 30 ids, `AI_DIGEST_ROOT=<root-before> pnpm run summarise <id>` (an id with
   no stored summary is summarised; an explicit id never spends a failure attempt; `src/core/run-summarise.ts`
   `runSummarise`). Check the header `prompt=image/e3fad1a8 post_prompt=image/e3536bfd`. Do NOT run `summarise` without
   an id: it would take all 31 videos and 15 posts (`POST_BATCH_CAP`).
3. Edit both prompts; after: the same loop on `root-after`, header shows the new sha8s.
4. Compare with one `sqlite3` query per root over `summaries` (`item_id`, `verdict`, `verdict_reason`, `prompt_sha256`);
   cost from `pnpm run usage` on each root (`data/usage.db` is created there by the first recorded call).
5. If the criterion fails, one re-tune round on `root-after` with `summarise <id> --force` (overwrites); a third round
   means stop and leave the verdict to the `[human]` row.

**If the corpus is gone** (reboot or scratchpad cleanup): rebuild with steps copy → fetch → transcripts on a fresh temp
root, raising `filters.max_age_days` in the *temp* `sources.yaml` to 30 so the 2026-11-16..23 items are still accepted
(the repo `sources.yaml` keeps 10); the ids above are the set — any id not re-collected is dropped and named in
`tuning.md`, the bound shrinks, it never gets replacements chosen after seeing verdicts.

**Cost and window:** 60 calls planned (30 before + 30 after), cap 90 with one re-tune; ~0.08 USD estimated per call at
`tuning.md` rates (inputs here are larger: video transcripts 16–93 k chars; anything over 60 000 chars, e.g. the ~97 k
GTM post, is cut by the shared trim, `input.test.ts` „trims a long text with the transcript limits”). The same subscription serves production's nightly `summarise`
(`ai-digest-daily.timer` 05:00 Europe/Warsaw) and Friday build/send (06:00/07:30): run the batches during the day, and
stop the loop on the first usage/rate-limit `stopped:` line rather than retrying (AGENTS.md § Claude Agent SDK).

**Noise:** the model is not deterministic; one before and one after run cannot separate a prompt effect from sampling
on a single item. The criterion is therefore a distribution shift on 20 items with a wide margin (W47 had 82 % `skim`),
plus anchors whose before verdicts are known from `tuning.md` (a before verdict differing from `tuning.md` is itself a
noise measurement and is recorded).

### 4. Target definition

Grounding: the owner skipped most `skim` items (H-001), so what the owner actually acts on is `watch` plus a small
`skim`; the profile is the PRD's senior TS/Node/React engineer who wants tools usable this week; W47 had 2 `watch`,
14 `skim`, 1 `skip`.

- **`watch`** — unchanged wording (the change narrows `skim`, it must not move the `watch` bar).
- **`skim`** (positive, all three must hold): (a) one bounded part — a timestamped segment for a video, a named
  section/part for a post — (b) shows something the reader could apply in his own work this week (a command, config,
  technique, workflow step, tool feature with how to use it) or that changes a tooling decision he faces, and (c) that
  value is not already delivered by the TL;DR and `whats_new`. `verdict_reason` must name that part (timestamp or
  section) and what to take from it.
- **`skip`** (positive examples, still the residual class): news and commentary on companies, models or releases;
  opinions, drama and reactions; model or benchmark impressions without a hands-on workflow; business, career, market,
  hiring or interview content; beginner courses; promos and sponsor-led content; release notes, changelogs, link posts
  and quotes whose information the TL;DR already carries (a post); anything where knowing that it exists is the whole
  value. **Tie-break:** in doubt between `skim` and `skip`, choose `skip`.
- Posts mirror the video rule with „przeczytać”: `skim` = one part worth reading because it is applicable this week and
  not covered by the TL;DR; short posts (release notes, quotes) whose whole content fits the TL;DR are `skip`.
- Prompt text stays Polish, tool names English (`CLAUDE.md`); the verdict words `watch`/`skim`/`skip` must remain in
  both prompts (`src/core/summarise/input.test.ts` asserts them).

### 5. Acceptance criterion (measured in P2, recorded in `tuning.md`)

On the 20 videos, after the change:

1. `skim` ≤ 8 of 20 (40 %) and `skip` ≥ 8 of 20 (40 %). Rationale: W47 had 14/17 (82 %) `skim` and the owner skipped
   most of them; halving the share is a visible narrowing, and 8 still leaves room for real one-section items.
2. No item moves `watch`→`skip`; `ANeMTAvDlxs` stays `watch`; `XzjSx7u9mGw` and `1v7ldJiyH-Y` stay `skip`. A
   `watch`→`skim` move is allowed but named and justified.
3. Every `skim` verdict after names its part (a `mm:ss` timestamp for a video, a section for a post) in `verdict_reason`.
4. Every item whose verdict moved is listed with title, before/after verdict and both reasons (abridged).
5. All 30 outputs pass the schema (`src/core/summarise/schema.ts` `summarySchema`; a failure is a `summary_failures` row).

On the 10 posts: not all `skim` after; ≥ 3 of 10 `skip`; no post `watch`→`skip`.

What the numbers cannot prove — the owner judges: whether the new `skim` items are ones he would open and the new
`skip` items ones he would skip. That is a `[human]` row: after the deploy, compare candidate vs stored summary on the
/settings preview (`src/core/settings/preview.ts` returns `summary` and `stored`) for 2–3 items of the current week, and
read the first digest built mostly with the new prompt (W49, Friday 2026-12-04; W48 on 2026-11-27 mixes old and new
verdicts because summaries are stored once per item).

### 6. Consumers of the verdict — no code change

Checked set: every non-test file under `src/` containing `skim` (grep): `src/core/run-build-digest.ts`,
`src/core/digest/render.ts`, `src/core/status/verdict.ts`, `src/core/status/dashboard.ts`,
`src/core/status/items.fixture.ts`, `src/core/status/item-query.ts`, `src/core/summarise/schema.ts`,
`src/core/db/migrations/0003_summaries.sql`, `src/app/globals.css`, `src/app/landing/workflow.tsx`,
`src/app/landing/landing.css`, `src/app/dashboard/queue-sentences.tsx`, `src/app/items/filters.tsx`,
`src/components/ui/verdict-badge.tsx`, and the two prompts.

- Renderer `src/core/digest/render.ts` `renderDigest`: sections by value („🎯 Warto obejrzeć”, „👀 Przejrzeć” short
  entries, „⏭ Pomiń” one line per item with `verdict_reason`, posts' `skip` joins „⏭ Pomiń”, posts' `watch`/`skim` in
  „📝 Blogi” with `POST_VERDICT`); the count line `… warto obejrzeć · … przejrzeć · … pomiń`. Value-driven — no change.
  Consequence: a video moved to `skip` loses its TL;DR in the digest (one line with the reason). That is what H-001
  asks for; the `verdict_reason` of a `skip` therefore carries the whole message and the prompt should keep it one
  informative sentence.
- Mail subject `src/core/mail/compose.ts` `SUMMARY_LINE` / subject `— <n> warto obejrzeć` counts `watch` only — unaffected
  unless a `watch` moves (criterion 2 guards it).
- Portal: `VERDICT_LABELS` (`verdict-badge.tsx`), the verdict filter (`src/app/items/filters.tsx`), counts in
  `src/core/status/verdict.ts` / `dashboard.ts`, `queue-sentences.tsx`, landing pill (`workflow.tsx`) — value-driven, no
  change. E2E seeds fixed verdicts (`tests/e2e/support/engine-seed.ts`), not model output — no spec change.
- Enum `VERDICTS` (`schema.ts`) and the `summaries.verdict` CHECK (migration 0003) — unchanged; no migration.

### 7. Tests touching prompt text

- `src/core/summarise/input.test.ts`: „loads the shipped prompt with the verdict words and the fence” and „the shipped
  post prompt is Polish, …” assert `watch`, `skim`, `skip`, the fence and `pusta lista` — the edit must keep them.
- Hash consumers (`defaults.test.ts`, `effective.test.ts`, `operations.test.ts`, `src/app/settings/settings-props.test.ts`)
  compare with `imagePrompt(kind)` at run time; `run-summarise.test.ts` uses fake sha8s — a prompt edit breaks none of them.
- Recommendation: one added assertion per prompt in `input.test.ts` pinning the narrowing's load-bearing clause (the
  tie-break toward `skip` and the „named part” requirement for `skim`), so a later edit or a /settings reset cannot
  silently drop it. It is a guard, not a TDD driver: the behaviour is model output, proven by `tuning.md`.

## Code References

- `src/core/prompts/summarise.md` — the video verdict rule (`verdict` bullets).
- `src/core/prompts/summarise-post.md` — the post verdict rule.
- `src/core/summarise/input.ts` `PROMPT_PATH`, `POST_PROMPT_PATH` — read at call time.
- `src/core/settings/effective.ts` `effectiveSummariseConfig` — stored active prompt overrides the image file.
- `src/core/run-summarise.ts` `runSummarise` — `[--force] [<id>]`, batch takes all waiting videos + `POST_BATCH_CAP` posts.
- `src/core/summarise/agent.ts` `SUMMARY_MODEL` — `claude-sonnet-5-5`, unchanged.
- `src/core/digest/render.ts` `renderDigest`, `verdictOf`, `POST_VERDICT`, `fullEntry` — value-driven rendering.
- `src/core/mail/compose.ts` `SUMMARY_LINE` — subject counts `watch`.
- `src/core/summarise/input.test.ts` — verdict-word assertions on both prompts.
- `src/core/settings/preview.ts` `PreviewEvent` — `done` carries `summary` and `stored` for the owner's comparison.

## Architecture Insights

- Verdict semantics are pure prompt text; the system around them is value-driven, so narrowing is a content change with
  no code ripple. The only operational trap is precedence: a prompt saved on /settings before this deploy keeps winning
  over the new image prompt (`effectiveSummariseConfig`); production reports `portal_settings_db=absent` today, and the
  `summarise:` header `prompt=image/<new sha8>` after the deploy is the proof the new rule runs.
- Summaries are immutable per item unless `--force`d, so a prompt change has a one-week ramp in the digest.

## Historical Context (from prior changes)

- `context/archive/2026-11-10-video-verdict-summary/tuning.md` — supported: 4 videos, prompt `e3fad1a8`, 1 watch / 1 skim /
  2 skip, 0.3265 USD; its method (temp root, copied DB, per-id summarise) is reused here.
- Same change `plan.md` row 5.8 — supported: closed 2026-11-12 „judge on the real W47”, W47 preview 2/14/1 with posts all
  `skim`, decision 2026-11-25 „„Przejrzeć” za szerokie”.
- Same change follow-up #6 (re-run tuning set before/after on a model bump) — its procedure is reused; its trigger has not
  fired. Follow-up #3 (summary history) stays open (`summaries.prompt_sha256` suffices for one comparison).
- `context/archive/2026-11-12-blog-post-summaries/` decision A1 (posts keep three verdicts) — still holds; H-001 narrows,
  it does not remove, a verdict.

## Related Research

- `context/archive/2026-11-10-video-verdict-summary/research.md` — the original verdict design research.

## Open Questions

- None blocking. The real-quality judgement is the owner's `[human]` row (§ 5). Whether to re-grade already stored
  items with `--force` in production stays out of scope (change decision 3, `[human-review]`).

## Proposed phase shape (for `/10x-plan`)

| Phase | Driver | Content | UI / routes | Full e2e in phase gate |
|---|---|---|---|---|
| P1 Baseline evidence | impl | copy the frozen corpus to `root-before` (or rebuild per § 3), run the 30 `summarise <id>` calls on HEAD prompts, write `context/changes/verdict-skim-narrowing/tuning.md` (before table: id, kind, title, verdict, reason abridged, prompt sha8, usage line). No product code; commit = the tuning record | none | no |
| P2 Narrow both prompts | impl | edit `summarise.md` and `summarise-post.md` per § 4; add the guard assertions to `input.test.ts`; run the 30 calls on `root-after`; complete `tuning.md` (after column, moves, criterion verdict, ≤ 1 re-tune round); `[human]` row for the /settings preview + first digest | none | no |

A docs phase is not needed: `AGENTS.md` describes the verdict as `watch/skim/skip` without the rule text, and the
foundation documents are skill-owned. If the plan wants it, the close-out note on H-001 belongs to the human-ledger
session, not to this change.
