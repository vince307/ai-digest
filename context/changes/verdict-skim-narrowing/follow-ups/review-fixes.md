# Follow-ups — verdict-skim-narrowing

1. `src/core/digest/render.ts` `verdictOf` files an unreadable stored summary under `skim` („Przejrzeć”). With a narrower `skim` this is a wrong shelf for a broken item.
   Trigger: an invalid summary in a built digest, or the next edit of `render.ts`.
2. Re-grade the week's stored verdicts with the new prompt (production `summarise --force` is a production-only command and spends subscription).
   Trigger: the owner asks for it after row 2.8.
3. Archived follow-up #6 of `2026-11-10-video-verdict-summary` (re-run the tuning set on a model bump) now has a procedure: the frozen corpus recipe in `research.md` § 3 and the loop in `tuning.md`.
   Trigger: next `SUMMARY_MODEL` or SDK bump.
4. Carried: `2026-11-10-video-verdict-summary` #8 (prompt-input hardening, `input.ts`/`summaries.ts`) is not verdict wording and stays open.
   Trigger: the next edit of `src/core/summarise/` that touches `input.ts` or `summaries.ts` logic.
5. The after run left „Przejrzeć” empty on the corpus (videos skim 0, posts skim 0). If the W49 digest looks too thin, soften the `skim` bar (drop the "this week" part of condition (b) for posts, or the tie-break) and re-run the corpus procedure.
   Trigger: owner feedback in row 2.8 that useful one-part items land in „Pomiń”.
