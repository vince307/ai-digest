# Zawężenie werdyktu „Przejrzeć” (skim) — Plan Brief

> Full plan: `context/changes/verdict-skim-narrowing/plan.md`
> Research: `context/changes/verdict-skim-narrowing/research.md`

## What & Why

In W47 the owner skipped most „👀 Przejrzeć” (`skim`) items: „Pomijałem — kategoria za szeroka” (H-001, 2026-11-25).
The video and post summary prompts define `skim` as „one section is useful” and `skip` as „everything else”, so almost
anything lands in `skim` (W47: 2 watch / 14 skim / 1 skip; all posts `skim`). This change narrows `skim` so items the
owner would skip land in „⏭ Pomiń”.

## Starting Point

The rule is prompt text only (`src/core/prompts/summarise.md`, `summarise-post.md`); enum, schema, renderer, mail and
portal are value-driven and stay. Production runs the image prompts (no prompt stored on /settings). A frozen corpus of
20 videos + 10 posts (W47 week's channels + 4 anchors with known verdicts) sits in the session scratchpad.

## Desired End State

Both prompts require, for `skim`, a named part applicable in the reader's own work this week and not already in the
TL;DR, give `skip` positive examples and break ties toward `skip`. A committed `tuning.md` shows the before/after
verdict of every corpus item with the shift measured; the owner confirms on /settings preview and the W49 digest.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Test set | Frozen 30-item corpus, per-id runs on two temp roots | W47 itself is unreachable; same channels, anchors measure noise | Research |
| Target | `skim` = named, applicable-this-week part beyond TL;DR; `skip` examples; tie → `skip` | `skip` was a residual with no content | Research `[human-review]` |
| Acceptance | Videos `skim` ≤ 8/20, `skip` ≥ 8/20, no watch→skip, anchors kept; posts ≥ 3/10 `skip` | Halving a 82 % share is visible yet leaves room | Research |
| Unmet after one re-tune | Keep only if hard guards hold and `skim` halved; else revert and block | Bounded cost, never a watch→skip | Plan |
| Guard test | Pin tie-break sentence and `skim` → `verdict_reason` clause | Survives wording tweaks, catches a dropped rule | Plan |
| Backfill | None | Production-only command, spends quota | Change `[human-review]` |
| PRD / original plan text | Not edited; `[human]` row | Skill-owned / owner's original | Plan |

## Scope

**In scope:** the `verdict` bullets of both prompts; two guard tests in `input.test.ts`; `tuning.md`; follow-ups.

**Out of scope:** schema, migration, renderer, UI, model; re-grading stored verdicts; the `verdictOf` fallback
(follow-up); PRD edit.

## Architecture / Approach

Measure, change, measure: run HEAD prompts on `root-before`, commit the table; edit prompts, run the same ids on
`root-after`, compare by id; at most one `--force` re-tune round. Hard cap 90 model calls; any `stopped:` line ends the
loop (resume is idempotent: stored ids cost no call). Never `data/`, never production.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Baseline verdicts on the HEAD prompts (impl) | `tuning.md` before table, 30 calls | Usage limit mid-loop (stop, resume) |
| 2. Narrow `skim`, prove the shift, sweep (impl) | New prompts, +2 guard tests, after table, follow-ups | Noise or over-narrowing; criteria unmet |

**Prerequisites:** the corpus in the scratchpad (rebuild recipe in research § 3), local Claude login, daytime window.
**Estimated effort:** 2 agent sessions, ≤ 90 Claude calls (~5–7 USD API-price estimate, subscription quota).

## Open Risks & Assumptions

- Sampling noise on single items; criteria are a distribution shift plus anchors.
- Corpus ≠ W47; the owner's W49 read is the real check.
- A prompt saved on /settings before the deploy would hide the new image prompt.

## Success Criteria (Summary)

- `tuning.md` shows the `skim` share at most 40 % on videos and ≥ 3 posts `skip`, with no `watch` lost to `skip`.
- The owner finds „Przejrzeć” in W49 holds only items worth opening.
