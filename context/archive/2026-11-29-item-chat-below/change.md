---
change_id: item-chat-below
title: Rozmowa pod materiałem na całą szerokość, ze śledzeniem odpowiedzi
status: archived
created: 2026-11-29
updated: 2026-11-29
archived_at: 2026-11-29T04:41:21Z
---

## Notes

Roadmap slice S-05 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-05`),
PRD v4 FR-019 (`context/foundation/prd-v4.md`; `context/foundation/prd.md` is v1 and not the current PRD).
Outcome: on the item page the user talks about the material in a pane **under** the material at the full content
width; while an answer streams the page follows it as long as the user is at the bottom; the transcript is collapsed
by default; a jump „Rozmowa” at the top of the page leads to the chat.

Run `2026-11-28-m3`, branch `feat/item-chat-below` cut from `main` at `b5cb325` (merge of #137, S-04
`portal-feedback-overview`). HOW FAR: full ship (profile § 5). Not an M-1/M-2 slice: archived M-1/M-2 follow-ups also
say „S-05” (M-1 S-05 was the digest build, M-2 S-05 was `team-summary-share`); those triggers are not this slice
(table below). No `lessons.md` exists in the foundation folder (nothing to apply).

## Source

- PRD v4 FR-019 (must-have, modified): „Użytkownik portalu rozmawia o materiale w oknie pod materiałem na całą
  szerokość; strona podąża za rosnącą odpowiedzią, dopóki użytkownik jest przy dole; transkrypt jest domyślnie
  zwinięty, a na górze strony jest skok „Rozmowa”.” Was: on a wide screen the chat in a side column, no following.
- Socrates note (PRD v4 / shape notes): „długi materiał odsuwa rozmowę” → transcript collapsed by default plus a jump to
  the chat at the top.
- **The owner's layout decision** (the departure from Signal): `context/ideas/m3-scope.md` `### M3-04` — the owner's
  words of 2026-11-26 („Okno rozmowy powinno być pod artykułem, pod całym tym boksem z materiałem, i rozciągnięte na
  całą stronę, a strona powinna się przewijać razem z odpowiedzią … takie śledzenie odpowiedzi”), carried into
  `context/foundation/shape-notes.md` (Delta: „The portal's rough edges found in daily use (M3-01, M3-02, M3-04)”;
  FR-019) and PRD v4 FR-019 („Było: … w bocznej kolumnie”). The roadmap `### S-05` Risk names it „zmiana układu
  względem projektu Signal (decyzja właściciela)”. The same M3-04 note lists the run's proposals the owner was open to:
  follow only at the bottom with a „↓ do najnowszej” button, a sticky composer, the reading measure for answer text,
  no `aria-live` per streamed fragment, `prefers-reduced-motion` for smooth scrolling.

## Claims checked against the repo (2026-11-29, branch at `b5cb325`)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| „Prerequisites: —”, parallel with S-01/S-02/S-04 | S-01, S-02, S-04 shipped. S-02: the item page is `requireReader` (`src/app/items/[id]/page.tsx` `Detail`); a guest gets **no chat pane** (`reader-chat.ts` `chatForRole` returns `null`), and `tests/e2e/guest-access.spec.ts` asserts `heading "Rozmowa"` count 0 for a guest. S-04: every Server Action result goes through `src/components/reading-desk/action-message.tsx` `useActionMessage` (toast „Wynik akcji”, fixed bottom-right from 800 px, full width at the bottom below, `data-top` when it would cover its control); the chat's `ThreadPicker` already uses it | Sharpened: the jump „Rozmowa” exists only when the chat pane exists (owner); a guest's page keeps no „Rozmowa” name at all (GA spec). A sticky composer at the viewport bottom would sit under the bottom toast: the plan must place both (toast `data-top` rule, or no sticky composer). |
| „rozmawia pod materiałem” (today a side column) | `src/app/items/[id]/item-body.tsx` `ItemBody`: `flex-col`, from `wide` (1150 px) `wide:flex-row`, chat column `wide:max-w-chat wide:shrink-0` (`--container-chat: 26rem` in `src/app/globals.css`); below 1150 px the chat is already under the material | Confirmed; the change is the `wide` branch only. `--container-chat` loses its one user (remove the token or keep it — plan; `scripts/ui-literals.test.ts` unaffected). `item-body.test.ts` asserts `wide:max-w-chat` absent for a guest — rewrite with the layout. |
| „na całą szerokość” | `AppShell` `<main id="main" className="mx-auto w-full max-w-page …">`: the content column is `max-w-page`; the summary body is `max-w-reading` (68ch); chat messages have no measure | Reading: „cała szerokość” = the content column (`max-w-page`), the pane's frame full width, message text bounded by `max-w-reading` (M3-04 proposal). Decision 3. |
| „strona podąża za rosnącą odpowiedzią, dopóki użytkownik jest przy dole” | No auto-scroll anywhere (`scrollIntoView`/`scrollTo` absent in `src/`). The page scrolls the **window** (sidebar `nav:sticky nav:h-dvh`, `main` not a scroll box). The stream text grows in `chat-pane.tsx` `LiveAnswer` from `use-chat-stream.ts` `live.text` | Confirmed: new client logic (window scroll position, „at the bottom” threshold, stop when the user scrolls up). The streamed text is not in a live region (only the end announcement in the pane's `role="status"`): keep it so. The share page (`share-composer.tsx`) and the settings preview stream too; FR-019 names the item chat only → out of scope (decision 4). |
| „transkrypt jest domyślnie zwinięty” | **Already true**: `item-detail.tsx` `ItemDetailView` renders the transcript / post text in a `<details>` without `open`; `tests/e2e/item-page.spec.ts` asserts it closed and opening (`DETAIL_DISCLOSURE = "details:not(#chat details)"`) | No work, keep it; the spec's `#chat` scoping must survive the move (the pane keeps `id="chat"`). |
| „na górze strony jest skok „Rozmowa”” | The pane is `Card title="Rozmowa" id="chat"` (region „Rozmowa”, read by `item-chat`, `usage`, `team-summary-share`, `plan-reading`, `stream-reports`, `action-skew` specs as `getByRole("region", { name: "Rozmowa" })`). No link to `#chat` exists | New link to `#chat` near the title (owner only). A link named exactly „Rozmowa” does not collide with `getByRole("region")`, and every other „Rozmowa…” text read in `tests/e2e` is scoped to that region (`item-chat.spec.ts` `pane(page)`), so a link outside the pane collides with none; GA's `heading "Rozmowa"` count stays 0 when the link is not a heading. Focus moves to the pane (heading focus like `Card` `focusableHeading`). |
| „Unknowns: —” | The kit has no below-layout, no jump link, no follow control, no sticky composer | Four DESIGN-GAPs below. |
| „Risk: goście zobaczą ten widok w S-03” | S-03 (`guest-chat-pool`) is `proposed`, waiting on `[human]` rows | No guest chat in this slice; the layout must not assume owner-only beyond the jump link's presence. |

## Portal, design and copy (profile § 6, `designs/signal/` read-only)

- **Bound kit view — item detail**: `designs/signal/dist/app/app.js` `detailPage()` and
  `designs/signal/screenshots/detail-dark.jpg`; CSS `designs/signal/dist/app/app.css` `.detail-grid`
  (`grid-template-columns: minmax(0, 1.35fr) minmax(300px, 1fr)`, one column below 1150 px): `article.panel.reading`
  (player slot, badge, title, meta, „TL;DR”, sections, `<details><summary>Transkrypt · przykład</summary>` — **closed**)
  beside `section.panel` „Rozmowa o materiale” (`.chat-message.user`, `.chat-message` with eyebrow „CLAUDE”).
  `designs/signal/DESIGN.md` § Szczegół materiału: „jednolita powierzchnia do czytania i osobna rozmowa”; § motion:
  „Reduced motion wyłącza przejścia … statusy zapisu ogłaszane przez role=status”.
- **Deliberate departure** (owner decision, `context/ideas/m3-scope.md` `### M3-04`, PRD v4 FR-019): the kit's
  side-by-side `.detail-grid` at ≥1150 px is replaced by the kit's own one-column order (the kit's < 1150 px layout:
  article, then the chat panel) at every width. Kept from the kit: the separate chat panel, the closed transcript
  disclosure, the panel tokens (no new surface colour).
- **Copy bound (kept word for word):** the pane title „Rozmowa” (repo; the kit says „Rozmowa o materiale” — the repo
  title stays, E2E reads it), „Transkrypcja” / „Treść artykułu” (repo summaries of the disclosure), every chat string
  in `chat/status-copy.ts`, `chat/availability-copy.ts`, `composer.tsx`, `thread-picker.tsx`. The jump's text
  „Rozmowa” is the PRD's own word (FR-019), not invented.
- **DESIGN-GAPs** (proposals for the plan, each with a `[human]` acceptance row; never presented as kit copy):
  1. the jump link's form and place (proposal: a link „Rozmowa ↓” or „Przejdź do rozmowy” in the meta row under the
     title, kit link style like „Otwórz archiwum →”); the PRD fixes only the word „Rozmowa”;
  2. the „back to the newest” control when following stopped (M3-04 proposal „↓ do najnowszej”): copy, placement
     (inside the pane, above the composer), whether it exists at all;
  3. a sticky composer (M3-04 proposal) and how it shares the viewport bottom with the S-04 toast;
  4. the pane width at ≥1150 px: full `max-w-page` frame with message text at `max-w-reading`, or the whole pane at
     the reading measure (the article itself is full width with a 68ch body).
- Reuse: `src/components/reading-desk/primitives.tsx` `Card` (`id`, `focusableHeading`), `icons.tsx`,
  `src/components/ui/button.tsx`; tokens in `src/app/globals.css` (`max-w-reading`, breakpoints `narrow`/`nav`/`wide`).
  No new component dir; no literal colours or bracketed values (`scripts/ui-literals.test.ts`).

## Migration

**None expected** (profile § 4). FR-019 is layout plus client scroll state on the existing item page and chat pane; no
store, no migration track, no SSE frame, no journal word, no wrapper or `ad-ops-root` parser touched; no `deploy/`
reinstall. A plan that adds a stored preference (e.g. „follow on/off”) would change this — not proposed.

## Open follow-ups whose Trigger names this slice

No archived follow-up names M-3 S-05 or `item-chat-below`. The `Trigger: S-05` lines in `context/archive/*/follow-ups/review-fixes.md`
(`2026-11-07-first-video-fetch[-review]`, `2026-11-10-video-transcripts`, `2026-11-10-video-verdict-summary`,
`2026-11-11-automatic-friday-run`, `2026-11-11-observability-fixes`, `2026-11-11-env-failures-and-unsent-week`: M-1 S-05
digest build; `2026-11-15-item-chat` lines „S-05”, „S-05 (chat surface reused for sharing)”, F8 „row 5.7 or S-05”: M-2
S-05 `team-summary-share`, whose own follow-up file says it closed F5–F8) are not this slice. F8's copy wrinkles are
closed in code (`chat/status-copy.ts` drops „Zachowano otrzymany tekst.” without content; one `STREAMING_LABEL`).
Triggers that name the item page / chat UI or a file this slice will likely edit:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-16-team-summary-share` „Chat answers rendered as Markdown with explicit code copy” (also `2026-11-15-item-chat` first entry) | „S-04 row 5.7 or a chat UI slice” | **Fired** (this is a chat UI slice). **Out of scope**: FR-019 is layout and following; Markdown needs a sanitising decision, code-copy buttons and changes the following height logic. Record as deliberately deferred in the plan; new trigger: the owner asks, or S-03 (guests read answers). |
| `2026-11-13-item-browse-and-page` #7 — `item-detail.tsx` `transcriptSentence`: „Pobieranie zostanie ponowione.” unreachable | „the next change to `item-detail.tsx`” | **Fires if** the jump link lands in `ItemDetailView` (likely). Cheap ride-along: drop the unreachable branch (or keep with a reason); no copy change for reachable states. Plan decides. |
| `2026-11-29-portal-feedback-overview` #7 F8 — share clipboard failure hidden behind a later status line (`share-composer.tsx` `{status || copyMsg.inline?.text}`) | the owner's answer to row 4.8, or any edit of the share composer's status line | **Not fired** unless the plan edits `share-composer.tsx` (decision 4 keeps the share page out). Roadmap Backlog note names it for S-05: noted, not in scope. |
| `2026-11-29-portal-feedback-overview` #8 F1 — specs counting shell links after an h1 the Suspense fallback also renders | any other spec doing so (`items/[id]/page.tsx` fallback renders `AppShell role={null}`) | **Applies** to any new item-page spec this slice writes: wait for content the fallback lacks (the `#chat` region or the article), not the h1 alone. |
| `2026-11-28-guest-access` #4 F3 — owner nav empty while `/items` or `/items/[id]` streams | visual gate (if visible), or S-03 | Seen in the S-04 visual gate, waiting for the owner (row 5.5). **Not in scope** (the page's Suspense fallback is not part of FR-019); the visual gate notes it again if seen. |
| `2026-11-16-chat-share-obs-fixes` E2E flake in `team-summary-share.spec.ts` (share auto-start) | the next red of that case, or an edit of `share-composer.tsx` auto-start / `use-share-stream.ts` | Not fired (share page untouched). |
| `2026-11-23-portal-error-alarms` — share preview effect | the next edit of `share-composer.tsx` preview effect | Not fired. |

## Autonomous decisions

1. **Next step `/10x-research item-chat-below`, not the skill default `/10x-plan`.** Chosen: research (fixed by the
   step prompt; open: the follow logic against the window scroll and `prefers-reduced-motion`, the sticky composer vs.
   the S-04 toast, the E2E selectors on „Rozmowa”, how existing specs and `item-body.test.ts` read the layout, whether
   regeneration and thread switching should follow). Rejected: `/10x-plan` (the follow mechanics are unproven),
   `/10x-frame` (the framing is the owner's own, written in M3-04 and FR-019). Would change it: the follow mechanics
   already settled on disk.
2. **The departure from Signal is accepted without a `[human-review]` tag.** Chosen: one column at every width, as
   FR-019 states, citing the owner's words in `context/ideas/m3-scope.md` `### M3-04`. Rejected: keeping the kit's
   two columns with a follow inside the side pane (contradicts the PRD's literal text). Why: the PRD and the owner say
   it; the profile's design rule yields to an owner decision recorded on disk. Would change it: the owner's new Signal
   screen for the detail page.
3. **„Na całą szerokość” = the content column (`max-w-page`), message text at the reading measure.** Chosen: pane
   frame spans the column under the article; question and answer paragraphs keep `max-w-reading` (68ch), as the
   summary does. Rejected: unbounded lines (hard to read at 1280+), the whole pane at 68ch (not „całą szerokość”).
   `[human-review]` (DESIGN-GAP 4, the M3-04 proposal the owner was „open to”). Would change it: the owner wanting
   full-width text lines.
4. **Scope is the item chat only.** Chosen: `src/app/items/[id]/` (`item-body.tsx`, `item-detail.tsx` or `page.tsx`
   for the jump, `chat/chat-pane.tsx` and a client follow hook). Rejected: following in the share page stream
   (`share-composer.tsx`) and the settings preview (`preview-pane.tsx`) — FR-019 names the chat under the material
   only; touching the share composer would also fire follow-up F8 #7. Would change it: the owner asking for the same
   following on the share page.
5. **The jump „Rozmowa” is owner-only (rendered only with the chat pane).** Chosen: no link to a pane that does not
   exist; the guest page keeps zero „Rozmowa” headings (GA spec). Rejected: a disabled jump for a guest. Would change
   it: S-03 giving guests a chat pane (the link then follows the pane automatically).
6. **The streamed text gets no live region; following never moves focus.** Chosen: scroll only (instant under
   `prefers-reduced-motion: reduce`, otherwise the plan picks smooth or instant), the end announcement stays in the
   pane's `role="status"`. Rejected: `aria-live` on the answer (reads every fragment). Why: M3-04 note and
   `DESIGN.md` motion rule. Would change it: an accessibility review asking for periodic announcements.
