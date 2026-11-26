---
change_id: verdict-skim-narrowing
title: Zawężenie werdyktu „Przejrzeć” (skim) w promptach streszczeń
status: archived
created: 2026-11-26
updated: 2026-11-26
archived_at: 2026-11-26T00:40:42Z
---

## Notes

narrow the „👀 Przejrzeć” (`skim`) verdict of the video summary prompt (and check the blog post prompt) so items the owner skips land in „⏭ Pomiń” (`skip`); source: owner decision H-001, 2026-11-25

Non-roadmap change (`fix:verdict-skim-narrowing`), run `2026-11-26-verdict-skim`. Expected scope: prompt text only
(`src/core/prompts/summarise.md`, `src/core/prompts/summarise-post.md`), proven by a before/after verdict comparison on
a temporary root; no schema, no migration, no UI view.

## Source

- Ledger `context/foundation/human-ledger.md` § H-001 (status REVERSED, 2026-11-25, `--session`).
  - Asked: „in W47, what did you do with most „Przejrzeć” items?”
  - Answer (verbatim): „Pomijałem — kategoria za szeroka”
  - Outcome (verbatim): „REVERSED — follow-up for the next run: `fix:verdict-skim-narrowing` — narrow „Przejrzeć” in
    `summarise.md` (and check `summarise-post.md`, all posts were skim) so items the owner skips land in „Pomiń”; tune on
    /settings preview before saving. Trigger: next run”
- Row it reverses: `context/archive/2026-11-10-video-verdict-summary/plan.md` row 5.8 `[human] Verdict quality on the
  tuning.md set; prompt kept or edited`. It was closed on 2026-11-12 as „prompt kept, judge on the real W47”; the row's
  own note already carries the W47 preview: „17 filmów → 2 watch / 14 skim / 1 skip, wpisy wszystkie skim”, then the
  2026-11-25 decision „„Przejrzeć” za szerokie (pozycje z niej były pomijane)”.
- Verdict design being narrowed: `ai-digest-2-PLAN.md` § 4 („"skim" if one section is useful”), PRD
  `context/foundation/prd.md` § Business Logic („„skim”, gdy przydatna jest jedna sekcja”) and FR-005/FR-009, the
  tuning set `context/archive/2026-11-10-video-verdict-summary/tuning.md` (4 videos, prompt sha8 `e3fad1a8`: 1 watch,
  1 skim, 2 skip). The post prompt came from `context/archive/2026-11-12-blog-post-summaries/` (decision A1: posts keep
  the same three verdicts).

## Claims checked against the repo (2026-11-26, `main` at 000ded3)

| Claim (source) | Repo now | Correction |
|---|---|---|
| The verdict is defined by the prompt `summarise.md` | The **rule** is prompt text only: `src/core/prompts/summarise.md` „`skim`, gdy przydatna jest jedna sekcja”. The **enum** `watch\|skim\|skip` lives in `src/core/summarise/schema.ts` `VERDICTS` and the `summaries.verdict` CHECK of `src/core/db/migrations/0003_summaries.sql`; the **rendering** in `src/core/digest/render.ts` (`renderDigest`: section „👀 Przejrzeć”, `POST_VERDICT` „przejrzeć”, count line); portal labels in `src/components/ui/verdict-badge.tsx` `VERDICT_LABELS`, filter `src/app/items/filters.tsx`, counts `src/core/status/verdict.ts`/`dashboard.ts`, `src/app/dashboard/queue-sentences.tsx` | None for scope: narrowing changes which value the model picks, not the set of values. Enum, CHECK, renderer, badge, filters and counts stay. |
| `skim` currently means „one section is useful” (videos) | Exactly: `watch` = workflow/tool usable this week; `skim` = „przydatna jest jedna sekcja”; `skip` = „w pozostałych przypadkach”. `skip` is the residual class, so any item with one plausibly useful section qualifies as `skim` — the breadth the owner reports | Confirmed. The fix must give `skip` positive criteria (and/or raise the bar for `skim`), not only reword `skim`. |
| „All blog posts came out skim” (`summarise-post.md`) | Post prompt mirrors the video rule: `skim`, „gdy przydatna jest jedna część wpisu”; `watch` needs „warto przeczytać w całości w tym tygodniu”; `skip` residual. Same structural breadth | Confirmed; same narrowing applies. A post `skip` renders under „⏭ Pomiń” with the videos (render.ts), a post `skim` under „📝 Blogi” with „przejrzeć” — no renderer change needed. |
| Production runs the image prompt (no stored prompt) | `src/core/settings/effective.ts` `effectiveSummariseConfig` → `promptOf`: a stored active version in `settings.db` overrides the image file; `absent`/`too_new`/`unreadable`/active `default` fall back to `imagePrompt(kind)` (`src/core/settings/defaults.ts`). Production reports `portal_settings_db=absent` (contract; ledger maintainer task H-019 „`settings_db` is still `absent`”) | Confirmed for today, with one risk: if the owner saves a prompt on /settings before this ships, that stored version stays active after the deploy and hides the new image prompt. The `summarise:` header word `prompt=<data\|image>/<sha8>` shows which one ran — the ship/verify step and the first Friday check read it. |
| „Tune on /settings preview before saving” (H-001 outcome) | The preview (`src/core/settings/preview.ts`, route `/api/settings/preview`) runs in the production portal on one item and never writes `summaries`. The run may not use the production portal (profile § 5) | Corrected for the run: tuning is the archived method — `pnpm run summarise <id> --force` on a temporary `AI_DIGEST_ROOT` under the scratchpad with a COPIED database (profile § 8), before/after table in a `tuning.md`. The /settings preview stays the owner's check after the deploy (a `[human]` row). |
| Tests assert prompt text or prompt hashes | `src/core/summarise/input.test.ts` asserts only that each prompt contains the words `watch`, `skim`, `skip` (+ `<transcript>` / `pusta lista`, `<post>`). Hashes are computed, never literal: `defaults.test.ts`, `effective.test.ts`, `operations.test.ts`, `src/app/settings/settings-props.test.ts` compare with `imagePrompt(kind)` at run time; `run-summarise.test.ts` uses fake sha8 values. No E2E spec reads prompt text | No test pins the current wording; a prompt edit breaks nothing unless it drops a verdict word. A new guard test on the narrowed wording is a plan decision. |
| Evidence of the verdict distribution exists | Local `data/ai-digest.db` (copied read-only to the scratchpad, never written): `user_version` 3, `summaries` empty, 4 `ok` transcripts (the tuning set), no `post_texts` table; no repo `digest/`. Production digests/summaries are not reachable from the run (`ssh ad-ops` has no read of them). The only W47 numbers are those in row 5.8 (17 videos: 2/14/1; posts all `skim`) | ARTIFACT GAP (soft): no stored W47 summaries or post texts locally, so the before/after comparison must build its own corpus (the 4 tuning videos + freshly fetched videos/posts on the temporary root, which needs `YOUTUBE_API_KEY` and network) — for research to settle. |
| Migration expected? (profile § 4) | Verdict enum, `summaries` CHECK and every table unchanged; prompts are files read at call time | **No migration.** |
| UI view changes? | Labels „Przejrzeć”/„Pomiń”, filters, badge, dashboard sentence and landing `workflow.tsx` pill are verdict-value driven, not rule driven | **No UI view changes.** No visual gate expected; E2E untouched (seeded verdicts are fixtures, not model output). |
| Existing items move to „Pomiń” | Summaries are stored once per item (`summaries`, `prompt_sha256`); the digest claims stored verdicts. A prompt change affects only items summarised after the deploy | Corrected: no backfill unless re-summarised by id (`--force`). Out of scope (see decisions). |

Side observation (not this change): `src/core/digest/render.ts` `verdictOf` files an entry with an unreadable stored
summary and no `verdict` under `skim` (`e.verdict ?? "skim"`), so invalid summaries also land in „👀 Przejrzeć”. It
inflates the section the owner calls too broad only when a summary is invalid; research may note it, the plan should not
widen scope for it without a reason.

## Open follow-ups whose Trigger names verdict / skim / summarise prompt

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-10-video-verdict-summary` #3 summary history for verdict-shift review | „test-plan § 3 Phase 2 work, or the first request to compare verdicts across prompt versions” | Partly fires (we compare verdicts across prompt versions). Out of scope as a table: the comparison is done once in a `tuning.md`; `summaries.prompt_sha256` already tags each row. Keep open. |
| `2026-11-10-video-verdict-summary` #6 re-run the tuning set before/after | „next SDK or `SUMMARY_MODEL` bump” | Not fired (no bump), but its procedure is this change's verification method — reuse it. |
| `2026-11-10-video-verdict-summary` #8 prompt-input hardening (rest) | „S-05 or the next edit of `src/core/summarise/`” | Not fired unless the plan edits `src/core/summarise/` (prompts live in `src/core/prompts/`). Out of scope. |
| `2026-11-12-blog-post-summaries` #7 posts without a verdict | „the owner answers "no verdict" on row 5.8” | Not fired: H-001 keeps three verdicts and narrows `skim`. Out of scope. |
| `2026-11-13-item-browse-and-page` #6 verdict labels written twice | „owner replaces DESIGN-GAP 1 copy, or a later slice adds another verdict or week label” | Not fired (no new verdict, no label change). Out of scope. |
| `2026-11-17-filters-prompts-model` #12 duplicated prompt-text rules | „the next edit of the prompt text rules or of `src/core/chat/agent.ts` exports” | Not fired: „prompt text rules” are the save/preview validation rules, not prompt content. Out of scope. |

## Autonomous decisions

1. **Next step `/10x-research`, not the skill default `/10x-plan`.** Chosen: research (fixed by the step prompt; also
   the intent is a quality reversal whose tuning corpus is missing locally). Rejected: `/10x-plan` (would plan a
   prompt edit without knowing how to measure it), `/10x-frame` (the framing is the owner's explicit answer, not a
   self-diagnosed fix). Would change it: a stored W47 corpus becoming available locally — then planning could go direct.
2. **Scope = both image prompts, no code, no migration, no UI.** Chosen: edit `summarise.md` and `summarise-post.md`
   only, plus a tuning record. Rejected: a `[human]`-only path via /settings preview (the run cannot reach production,
   and an image-default fix also covers a reset to defaults); a stricter schema or a 4th verdict (not asked).
   Would change it: research finding that the breadth comes from input (e.g. `verdictOf` fallback or prompt input)
   rather than the rule text.
3. **No backfill of already stored verdicts.** Chosen: new summaries only. Rejected: `--force` re-summarise of the
   current week in production (production-only command, costs subscription, not asked). Would change it: the owner
   asking for the current week to be regraded. `[human-review]`
4. **Tuning corpus is a research question, not a blocker.** The local DB holds 4 transcripts and no posts; research
   decides whether to fetch a fresh corpus on a temporary root. Would change it: research finding no corpus can be
   built without production data — then the plan carries the verdict check as a `[human]` row on the owner's /settings
   preview.
