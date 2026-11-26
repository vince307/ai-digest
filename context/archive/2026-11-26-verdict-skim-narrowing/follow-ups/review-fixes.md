# Follow-ups — verdict-skim-narrowing

1. `src/core/digest/render.ts` `verdictOf` files an unreadable stored summary under `skim` („Przejrzeć”). With a narrower `skim` this is a wrong shelf for a broken item.
   Trigger: an invalid summary in a built digest, or the next edit of `render.ts`.
2. Re-grade the week's stored verdicts with the new prompt (production `summarise --force` is a production-only command and spends subscription).
   Trigger: the owner asks for it after row 2.8.
3. Archived follow-up #6 of `2026-11-10-video-verdict-summary` (re-run the tuning set on a model bump) now has a procedure: the frozen corpus recipe in `research.md` § 3 and the loop in `tuning.md`.
   Trigger: next `SUMMARY_MODEL` or SDK bump.
4. Carried: `2026-11-10-video-verdict-summary` #8 (prompt-input hardening, `input.ts`/`summaries.ts`) is not verdict wording and stays open.
   Trigger: the next edit of `src/core/summarise/` that touches `input.ts` or `summaries.ts` logic.
5. [human] After the impl-review re-tune (version 2, `tuning.md` § Re-tune round) videos have „Przejrzeć” back (skim 3, watch 1) but posts still have none (skim 0 of 10). If the W49 digest's „📝 Blogi” looks too thin, soften the post `skim` bar (drop the „jeszcze w tym tygodniu” part of the post `skim` bullet) and re-run the corpus procedure as a new change (this change spent its 90-call cap).
   Trigger: owner feedback in row 2.8 that useful one-part posts land in „Pomiń”, or a W49 digest with no blog post outside „Pomiń”.
6. [human] PRD § Business Logic sentence „„skim”, gdy przydatna jest jedna sekcja” (and `ai-digest-2-PLAN.md` § 4) to say „one section applicable this week beyond the TL;DR” — owner decision 2026-11-26 (H-053): the prompt is the source of truth, the PRD follows. Through `/10x-prd`, never hand-edited.
   Trigger: human — the owner runs `/10x-prd` (or the next PRD update for another reason).
   Done 2026-11-26: precise edit of the two sentences on the owner's word (/10x-prd writes whole PRDs only), PR docs/verdict-definition-2026-11-26.
