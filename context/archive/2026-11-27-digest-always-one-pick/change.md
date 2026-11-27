---
change_id: digest-always-one-pick
title: Digest zawsze z jedną pozycją do obejrzenia (automatyczny wybór)
status: archived
created: 2026-11-27
updated: 2026-11-27
archived_at: 2026-11-27T12:52:11Z
---

## Notes

When no item of a digest, videos and posts together, sits outside „Pomiń”, one item, the best by an internal
weighting, is promoted out of „Pomiń” and visibly marked as an automatic pick; one for the whole digest, not per kind.
A digest with at least one watch/skim item is unchanged; an empty digest stays empty.

Non-roadmap change (`fix:digest-always-one-pick`), run `2026-11-27-one-pick`, branch `feat/digest-always-one-pick`
cut from `main` at `74b8780`. HOW FAR: stop at an open PR (owner 2026-11-27: „startuj digest-always-one-pick, zatrzymaj
na PR”); target: on production before the W49 send on Friday 2026-12-04.

## Source

- Owner decision 2026-11-26, follow-up 3 („A digest is never all „Pomiń””) of
  `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` (the run contract calls it
  follow-up 4; the file numbers it 3 — same text, `Trigger: digest-always-one-pick opened`): „Nigdy nie może być tak, że
  wszystko pójdzie do Pomiń… z automatu jeden wybieramy… jakiś sposób ważenia musi być wewnętrzny, tak aby chociaż
  zawsze jedna rzecz była do wysłania.”
- Scope fixed by the owner 2026-11-26 (run contract line 4): ONE pick for the WHOLE digest, only when no item is
  outside „Pomiń”; the research step decides HOW the weighting is obtained, old rows without a score, where the mark
  shows (digest Markdown, mail subject count, portal) and whether the stored verdict changes or only the presentation.
- Context: `verdict-skew` (row 5.9 of the archived plan) stays the advisory alarm for a skewed week of stored video
  verdicts; this change does not replace it.
- PRD: `context/foundation/prd.md` § Business Logic Changes (verdict definition, „przy wątpliwości między „skim” a
  „skip” wygrywa „skip””; „pozycje są pogrupowane według werdyktu”) and the digest grouping line („warto obejrzeć,
  przejrzeć, pomiń, blogi, bez transkryptu”).

## Claims checked against the repo (2026-11-27, branch at `74b8780`)

| Claim | Repo now | Correction |
|---|---|---|
| Summaries carry no score today | `src/core/summarise/schema.ts` `summarySchema` = `tldr, whats_new, for_whom, verdict, verdict_reason, highlights, tags`; table `summaries` (migration 0003) has `verdict` (CHECK watch/skim/skip), `json`, `model`, `prompt_sha256`, `input_chars`, `trimmed`, `usage`, `cost_usd`, `created_at` — no score anywhere | Confirmed. Every row stored before the change has no score, so any score-based weighting needs a deterministic fallback for old rows (the whole W49 week may be old rows if the image lands mid-week). |
| `build-digest` groups by stored verdict | `src/core/digest/render.ts` `verdictOf`: the verdict of the **validated JSON** (`e.summary.summary.verdict`); the `verdict` column only for an unreadable entry, which is never counted (since summarise-failure-visibility). Videos go to „🎯 Warto obejrzeć” / „👀 Przejrzeć” / „⏭ Pomiń”; readable posts `watch`/`skim` go to „📝 Blogi”, readable `skip` posts join „⏭ Pomiń”. `run-build-digest.ts` re-renders the **whole week** from `store.entries(week)` on every build inside one transaction; a sent or sending week is closed (file not rewritten) | Corrected/sharpened: grouping is from the JSON verdict at render time, over the whole week. So a presentation-only pick is recomputed on every rebuild of an unsent week (it may move to a better item appended later in the week) and is frozen once the week is sent — no persistence needed for stability of a sent mail. „Outside Pomiń” for a post means „📝 Blogi”. |
| The summary schema is strict/lenient about extra fields (rollback safety) | `summarySchema` is a plain `z.object` (strip mode): `safeParse` of a row with an extra key succeeds and drops it (checked with the installed zod: `{a,score}` → success, `{a}`). `cliJsonSchema()` (`agent.ts`) emits `additionalProperties: false` for the SDK output format | Lenient on read: the previous image `74b8780`/`eb42cc2` reads a row with an extra field (e.g. `score`) as valid and would just ignore it — rollback-safe for reads. But a field added to `summarySchema` becomes part of the model's required output (`required` + `additionalProperties:false`) for the new image only; it must be optional on read (old rows) and the `summaries.verdict` CHECK must not be widened (a new verdict value would break the previous image's `VERDICTS` enum → invalid row). A row re-summarised by the previous image after a rollback loses the field (fallback again). |
| The mail subject counts watch only | `src/core/mail/compose.ts` `composeDigestMail` reads `SUMMARY_LINE` = `/^\d+ nowych · (\d+) warto obejrzeć · /m` from the stored Markdown; the number is `RenderCounts.watch` = readable **video** `watch` only (posts counted in `postWatch`, not in the subject) | Confirmed, sharpened: video watch only, posts never. With an all-„Pomiń” week the subject says „0 warto obejrzeć”; research decides whether the pick counts there. The summary line's shape is parsed by `compose.ts` (and its text appears in `tests/e2e/run-and-source-status.spec.ts`), so any change keeps the regex matching or updates both in one phase. |
| „An empty digest stays empty” | `renderDigest` prints „Brak nowych pozycji od poprzedniego digestu.” when `listed` is empty; a week may also hold only no-transcript, summary-failed or unreadable entries | Sharpened: candidates for the pick are readable summaries only (a „⏭ Pomiń” entry); a week with no readable summary gets no pick, whatever else it lists. |
| The pick needs a migration | — | **Not expected** if the pick is a render-time choice over the week's entries and the weighting is either deterministic from stored data or an optional field inside `summaries.json` (no column, no CHECK change). Would change it: a decision to store the pick (`digest_items` column) or a score column; then a forward-only migration 0009 that the previous image tolerates. |
| Stored verdict changes | — | Open for research; the preferred direction is **presentation only** (stored verdict stays `skip`), so `verdict-skew`'s `recent_*` counts, the portal's badge and the archive keep the model's honest verdict and a rollback has nothing to undo. |

## Portal and design

- DESIGN-GAP (digest copy, proposed, no source in the design kit or plan § 5): section title „⭐ Wybór automatyczny”, its
  line „W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano automatycznie jako najlepszą z „Pomiń”.”
  and the summary-line suffix „ · wybór automatyczny: 1” (subject copy in phase 2). Awaiting owner acceptance: `[human]` row 2.8.
- The portal shows the **stored** verdict: `src/core/status/verdict.ts` `itemVerdict` / `readyEntryVerdict` /
  `digestCounts` → dashboard (`src/core/status/dashboard.ts`, `src/app/dashboard/queue-sentences.tsx`), item list and
  page (`src/core/status/items.ts`, `src/components/reading-desk/item-row.tsx`, `src/app/items/[id]/item-detail.tsx`,
  `src/components/ui/verdict-badge.tsx`).
- **Portal: out of scope** for this change. With a presentation-only pick the stored verdict is unchanged, so the
  portal stays truthful; a portal mark („automatyczny wybór” badge) has no screen or copy in `designs/signal/` → it
  would be a **DESIGN-GAP**, not invented. Carried as a follow-up (Trigger: the owner asks to see the pick in the
  portal, or the pick gets stored). No UI design-kit view is bound; no visual gate expected; E2E selectors untouched
  expected.
- User-facing copy: the mark in the digest Markdown/mail is Polish owner-facing text not present anywhere yet; the
  plan proposes it and it gets a `[human]` acceptance row (like the three advisory sentences of the previous change).

## Open follow-ups whose Trigger names this change or a verdict rule

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-26-summarise-failure-visibility` #3 (all-„Pomiń” digest, owner wants one automatic pick) | „`digest-always-one-pick` opened” | **Fires; this change closes it.** |
| `2026-11-26-verdict-skim-narrowing` #5 [human] (posts have no `skim`; soften the post bar if „📝 Blogi” is too thin) | „owner feedback in row 2.8…, or a W49 digest with no blog post outside „Pomiń”” | Not fired (W49 not built). Adjacent: the pick may promote a post, but only in an all-„Pomiń” week; it does not soften the post bar. **Carry**, unchanged. |
| `2026-11-11-digest-email-delivery` #1 / `failed-item-retries` #7 (exhausted summary summarised by id loses its „nie udało się streścić” suffix on rebuild, `weekEntries`) | „next edit of `src/core/digest/render.ts` or `createDigestStore` `weekEntries`” | **Fires** (`render.ts` will be edited). Carry unless research finds it a one-condition change; the archived summarise-failure-visibility #2 says the real fix needs a `digest_items` migration. |
| `2026-11-26-summarise-failure-visibility` #2 (stored claim cause in `weekEntries`) | „next edit of `render.ts` or `weekEntries` together with a migration on `digest_items`” | Fires only with a `digest_items` migration; none expected → **not fired**. |
| `2026-11-13-run-and-source-status` #7 (E2E `engine-expected.ts` repeats the dashboard counting loop) | „the next change to the dashboard counts sentence (… or a new verdict)” | Not fired: no new verdict value, dashboard counts unchanged (portal out of scope). |
| `2026-11-13-item-browse-and-page` #6 (verdict labels written in two places) | „… or a later slice adds another verdict or week label” | Not fired: the pick is a mark, not a verdict value. Fires if research chooses a fourth verdict (rejected below). |
| `2026-11-11-audit-fixes-batch` #2 / `2026-11-12-blog-post-summaries` #1 (DG-2) | „a `summarySchema` change, …” | Already closed by summarise-failure-visibility (reclaim); a `summarySchema` change here re-touches it only formally — research confirms the reclaim still treats an old row without the new field as valid. |
| `2026-11-10-video-verdict-summary` #3 (summary history for verdict-shift review) | „… the first request to compare verdicts across prompt versions” | Not fired; carry. |
| `2026-11-12-blog-post-summaries` #7 (posts without verdict) | „the owner answers "no verdict" on row 5.8” | Not fired; note: the pick relies on posts keeping a verdict. |

## Autonomous decisions

1. **Next step `/10x-research`, not the skill default `/10x-plan`.** Chosen: research (fixed by the step prompt; the
   weighting source, old-row fallback, mark placement and subject count are open design questions across schema,
   prompts, render and compose). Rejected: `/10x-plan` (the weighting is undecided), `/10x-frame` (the framing is the
   owner's explicit rule, not a self-diagnosed fix). Would change it: the weighting being already decided.
2. **Direction handed to research: presentation-only pick at render time, stored verdict unchanged.** Rejected as
   first choice: rewriting the stored verdict to `skim`/`watch` (lies in the archive and portal, skews `verdict-skew`,
   a rollback cannot tell it apart) and a fourth verdict value (breaks the previous image's enum and the `summaries`
   CHECK → not rollback-safe). Would change it: research showing the mail or portal must count the pick as a real
   verdict, or the owner asking for it.
3. **Weighting: research decides between an optional model score in `summaries.json` and a deterministic ranking
   from stored data; either way a deterministic fallback for rows without a score is required.** Would change it: none
   — old rows exist whatever is chosen. A model score needs live prompt tuning only on a temporary `AI_DIGEST_ROOT`
   (profile § 8), capped and counted.
4. **Portal out of scope (DESIGN-GAP if ever shown), no migration expected, no `deploy/` change expected.** The
   wrapper parses `build-digest:` words (`BUILD_SKIPPED_ERE`) and `summarise:` words; a new word on the build line
   (e.g. `auto_pick=`) must keep those EREs matching. Would change it: storing the pick, or an alarm on it.
5. **PRD literal departs** („pogrupowane według werdyktu”: the promoted item is shown outside its verdict's group).
   `[human-review]` — the owner's rule decides; the PRD text is updated through `/10x-prd`, not by hand, after the
   change ships.
