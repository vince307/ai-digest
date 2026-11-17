# Follow-ups — item-browse-and-page

Deferred from the slice; each carries a `Trigger:` line.

1. Transcript and post-text full-text search (FR-003 „tekst” covers the title and the summary only today).
   Trigger: the owner asks for it, or accepted items exceed 5 000.
2. Thumbnails and a YouTube embed on the list and the item page (DESIGN-GAP 8; third-party requests from the owner's browser, `Referrer-Policy no-referrer` in the Caddy site breaks embeds).
   Trigger: the owner asks for previews.
3. Fold the text filter in SQL instead of JS over parsed summary fields.
   Trigger: accepted items exceed 20 000.
4. Add the risks `items-browse-matches-engine` and `items-only-after-login` to `context/foundation/test-plan.md`.
   Trigger: `/10x-test-plan --refresh`.
5. The item page does not show the stored transcript `detail` text for a non-ok transcript status (DESIGN-GAP 4: only the status sentence); `ItemDetail` carries no `detail`.
   Trigger: the owner asks for the failure cause on the item page.

From impl-review (2026-11-14):

6. Verdict labels („Warto obejrzeć / Przejrzeć / Pomiń”) are written in `src/app/items/filters.tsx` and in `src/components/ui/verdict-badge.tsx` `verdicts`; „Jeszcze nie w digeście” in `src/app/items/page.tsx` `weekHeading`, `filters.tsx` and `tests/e2e/support/items-expected.ts`. Export each once when the copy changes.
   Trigger: the owner replaces DESIGN-GAP 1 copy (row 5.9), or a later slice adds another verdict or week label.
7. `src/app/items/[id]/item-detail.tsx` `transcriptSentence`: the `blocked`/`error` under-the-limit sentence „Pobieranie zostanie ponowione.” is unreachable (those items are `waiting` and show „W kolejce”). Drop the branch or show it under „W kolejce”.
   Trigger: the owner reviews the transcript-state copy (row 5.9), or the next change to `item-detail.tsx`.
8. `src/core/status/items.ts` `yamlSources` returns `[]` for an unreadable `sources.yaml` without a `portalLog` line (the source select falls back to item-derived sources silently).
   Trigger: the next change to `src/core/status/items.ts`, or the owner reports a missing source in the select.

## Added by the owner session (2026-11-14)

9. „Wyloguj” always visible on a narrow screen: at 400 px it sits off-screen in the scrolling nav row (visual V3; S-02
   V3 clips the focus outline in the same row). Keep the sign-out outside the scrolling part (an icon or a second line);
   the nav will grow with S-04–S-07.
   Trigger: the next slice that adds a nav link (S-04), or the audit fix slice if it touches the portal UI.
10. Double rules where two bordered blocks meet (S-02 V4: run list above the counts; S-03 V4: summary failure above the
    transcript, last row above the pager): drop one rule at each junction.
    Trigger: the same slice as item 9.
11. Run line shows the English mode word after the Polish kind („Dzienny daily”, S-02 V5): show the Polish word only.
    Trigger: the same slice as item 9.
12. A removed source shows its raw channel id („UCe2egone…”) in the list and the source select: show „Usunięte źródło”
    (the id at most in a `title`).
    Trigger: the same slice as item 9.
