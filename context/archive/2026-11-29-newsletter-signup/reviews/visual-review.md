# Visual review — `newsletter-signup` rows 2.7, 3.4, 4.5 (2026-11-29)

Visual gate step of run `2026-11-28-m3`, slice S-07. Subjects: the landing newsletter section, the public pages
`/newsletter/confirm` and `/newsletter/unsubscribe`, and `/settings` section 07 „Subskrybenci”. Capture method, root and
file list: `../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101 only, SMTP sink on 3103,
standalone build of the branch at `2c9b06c`, one temporary engine root (never `data/`).

## Captured (48 frames)

| subject | states | widths × themes |
|---|---|---|
| landing section (dark only, no theme switch) | idle, no-JS/before hydration, sending, sent, invalid, limit, error | each at 1280 and 400 (14) |
| confirm page | ready (+ focus zoom), ok, already, invalid, full, error | 1280 dark/light, 400 dark/light, spread over the states (12) |
| unsubscribe page | ready, done (+ same link again), error | 1280 dark/light, 400 dark/light (6) |
| `/settings` „Subskrybenci” | empty, counts, dialog, after removal, refusal, unavailable, 7-entry index | 1280 dark/light, 1000 dark, 400 dark/light (16) |

## What the frames show

- **Landing.** Layout as the kit (`landing-desktop.jpg` / `landing-mobile.jpg`): two columns at 1280 (heading left, form
  right), the email row with the button beside the field, the consent checkbox under it; at 400 one column with a
  full-width button. Where the kit has its preview line („Podgląd projektu — zapisy nie są jeszcze uruchomione.”) the
  live form shows the status line (kit idle text „Potwierdzenie zapisu otrzymasz e-mailem.”) and, under it, the privacy
  note as a `form-note` with the landing quote rule (DESIGN-GAP 1). Status colours: sent `--success` (green), invalid,
  limit and error `--destructive` (pink), sending muted, the button dimmed while sending. With scripts off the button is
  disabled and „Zapis wymaga włączonego JavaScriptu.” appears as a second note. After a 202 the field and the checkbox
  are reset. `scrollWidth` = frame width on every frame; nothing overflows at 400.
- **Confirm / unsubscribe.** The `/login/verify` card on the portal tokens: brand mark, title, „AI Digest ·
  newsletter”, one sentence, one full-width primary button; centred at both widths, both themes. Result states replace
  the form with a `role="status"` sentence. The same used confirm link answers ok again; a used unsubscribe link answers
  done again (no oracle, decision 3); an unknown confirm token answers invalid.
- **„Subskrybenci”.** The same `Card` pattern as sections 01–06 (mono kicker `07`, title, aside `limit 50`), the intro,
  two `StatTile`s side by side above 540 px and stacked at 400, the field „Adres do usunięcia” with a quiet „Usuń”
  (beside the field at 1280, under it at 400). The index has seven entries; below 800 px it is the horizontal scroller
  and reaches „Subskrybenci”. Unavailable shows the shared settings copy „Niedostępne: nie można odczytać zapisanych
  ustawień.” and one `portal: newsletter_db=unavailable` journal line.

## Keyboard and focus

- Landing form: Tab order field → „Zapisz mnie” → consent (the honeypot has `tabIndex=-1` and is never reached); the
  focused checkbox carries the landing `:focus-visible` ring (`--ring`, observed `rgb(192, 169, 255)` solid); Shift+Tab
  back to the button and Enter submits (sent).
- Confirm page: Tab from the body lands on the button, which shows the portal focus ring (`confirm-ready-focus-1280-dark-zoom`);
  Enter posts and lands on `?state=ok`.
- Removal dialog: opened with Enter on „Usuń”; **initial focus is „Anuluj”**, never the destructive button; Escape
  closes it and focus returns to „Usuń”; Tab → „Usuń bezpowrotnie” + Enter removes, the dialog closes and focus moves to
  the heading „Subskrybenci” (visible ring, `settings-removed-1280-dark`). A refusal keeps the dialog open with
  `role="alert"` „Nie ma takiego subskrybenta.” and focus back on „Anuluj”.

## Hand-checked number

The counts after a confirm, an unsubscribe and a removal, from the journal and the store:

- Accepted sign-ups: `vg-a`, `vg-b` through the form, `vg-c` … `vg-j` by POST = 10 (journal: 10 ×
  `newsletter_signup=accepted`; the 11th and 12th are `capped reason=window`, the two `vg@localhost` tries
  `refused reason=invalid`).
- Confirmed: `a`, `b`, `c`, `d` = 4 (journal 5 × `newsletter_confirm=ok`: the 5th is the repeat on `a`'s used link).
  Pending = 10 − 4 = **6**.
- `d` unsubscribed (`newsletter_unsubscribe=ok`) → confirmed 4 − 1 = **3**. Tiles showed **3 / 6**. Match.
- Owner removed `b` (`newsletter_admin=remove result=ok`) → confirmed 3 − 1 = **2**, pending 6. Tiles showed
  **2 / 6**; `sqlite3 -readonly …/newsletter.db "select state, count(*) from subscribers group by state"` →
  `confirmed|2`, `pending|6`. Match.
- No address in any journal line: `grep -c 'e2e.invalid'` over both server logs = 0.

## Against the kit and the accepted frames

Landing: `designs/signal/screenshots/landing-desktop.jpg`, `landing-mobile.jpg` and the accepted
`2026-11-22-signal-landing` frames — same card, gradient, heading, field, button and checkbox geometry; the only change
is the live status line and notes (kit text kept for idle/sending/sent/error, the rest DESIGN-GAP 1, `[human]` 6.7).
Confirm/unsubscribe: no kit screen (DESIGN-GAP 2/3, `[human]` 6.8/6.9); the card follows `/login/verify`. Settings:
`settings-dark.jpg` and the accepted `2026-11-22-signal-portal-settings` frames — section 07 uses the same kicker/title/aside
card as the shipped sections 01–06 (the kit's chip-beside-title header was already replaced there); copy DESIGN-GAP 4
(`[human]` 6.10).

## Discrepancies

None fixed; no code changed in this step. Observations (not defects):

1. No success toast after a removal (the plan's row 4.5 names one): `ConfirmDelete` settles no sentence, like
   `RemoveSource`; the counts revalidate and focus goes to the heading. Already `[human]` row 6.14 (impl-review F3).
2. The unavailable sentence says „zapisanych ustawień” for the subscriber store: it is the shared `UNAVAILABLE_TEXT` of
   `src/app/settings/copy.ts` used by every settings section; the owner may want a subscriber-specific word with the
   DESIGN-GAP 4 copy (`[human]` 6.10).
3. Result states keep the action title („Potwierdź zapis”, „Wypisz się”) above the result sentence; DESIGN-GAP 2/3 copy
   for the owner (`[human]` 6.8/6.9).
4. Plan rows 2.7/3.4 ask for both themes on the landing: the landing is dark-only by design (no theme switch), so every
   landing frame is dark.

VISUAL: PASS — landing form idle/no-JS/sending/sent/invalid/limit/error at 1280/400 (dark-only landing), confirm ready/ok/already/invalid/full/error and unsubscribe ready/done/error, „Subskrybenci” empty/counts/dialog/removed/refusal/unavailable and the 7-entry index in both themes at 1280/400 (+1000): 48 frames, counts hand-checked 3/6 → 2/6 against the journal and the store, keyboard path and dialog focus correct, no overflow, tokens only
