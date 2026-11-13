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
