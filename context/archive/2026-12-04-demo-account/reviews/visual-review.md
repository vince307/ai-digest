# Visual review — `demo-account` rows 3.9, 4.8, 5.8 (2026-12-04)

Visual gate step of run `2026-12-04-audit-batch`, slice S-10. Subjects: the landing „Wypróbuj demo” block
(`src/app/landing/demo-entry.tsx`, `landing.css`), the demo strip and sample control
(`src/components/reading-desk/demo-strip.tsx` `DemoStrip`, `demo-sample.tsx` `DemoSample`), the read-only owner pages
as a demo, the example chat, and the owner's „Kontakty demo” section and dashboard tile. Capture method, states and
file list: `../screenshots/README.md` (47 frames, Claude-in-Chrome, visual port 3101 only, sink on 3103).

## Discrepancies found and fixed (commit `0de66abb`)

1. **Landing demo form under its intro at 1280 px** (`before-fix-landing-idle-1280-dark`). `.demo-block` shares the
   tester block's `flex-wrap` row, but its lead sentence is long, so the intro column took its one-line max-content
   width (~716 px) and with the 380 px form and the 25 px gap it overflowed the ~1088 px row: the form wrapped under
   the intro at the left, the right half of the card stayed empty, unlike the tester block above it (form on the
   right, kit `landing-desktop.jpg`). Fix: `.signal-landing .demo-entry .demo-block > div { flex: 1 1 320px; }` — the
   intro shrinks and wraps its lead to two lines, the form sits on the right like the tester form's. At 400 px the
   row wraps as before (one column; frames unchanged in layout). No new token, no literal colour.
2. **Strip not as its own contract and kit say** (`before-fix-demo-strip-1280-dark`). `DemoStrip`'s header says „the
   description on the right” (kit `.demo-strip`: label left, description right), but the description followed the
   label inline and the sample form wrapped to a second row; and the button inherited the strip's `font-mono`, so
   „Wyślij mi próbkę” was the only monospace button in the portal. Fix: `ml-auto` on the description span and
   `font-sans` on the `DemoSample` form (the status line and the `Button` get the portal's control font back). Now at
   1280 the strip is one row (dot, label … description, button); with an inline message the button and message drop
   to a second row on the right; below 800 px the description hides (kit rule) and label and button share one row.

Full local gate re-run after both fixes (handoff § 3): lint, format, typecheck, Vitest, build, smoke, full E2E.

## What the frames show

- **Landing block** (dark only, like the whole landing): chip „DEMO”, heading, lead; label „Adres do linku demo”, the
  46 px field, the consent checkbox with the ARIOM notice (DESIGN-GAP 2), the full-width secondary button with the
  arrow, the status line. Same tokens as the tester form (`--landing-tint-input`, `--landing-line-strong`). sent is
  `--success` and resets field and consent; full is `--text` (its own `[data-state="full"]` rule); error is
  `--destructive` and wraps to two lines at 400 inside the 30 px status slot. Door closed: the block is absent and the
  tester card is followed directly by the footer — no empty margin (`demo-entry.tsx` renders `null` until the GET says
  open).
- **Demo link mail** (sink): subject „AI Digest — link do demo”, intro, link, „Link działa 15 minut i otwiera podgląd
  na 7 dni” (DESIGN-GAP 10). The confirm page is the shared „Wróć do czytelni” screen.
- **Strip** on all six pages: on `/`, `/sources`, `/settings`, `/guests` it sits below the page heading (the heading is
  in the static shell, the strip in the guarded component — plan-review F1); on `/items` and the item page it is the
  first element, above the heading, as in the kit. Observation, not fixed: the kit puts it above the heading
  everywhere; moving it would restructure four pages the plan deliberately left static.
- **Read-only**: every write control is disabled and carries the `ReadOnlyNote` callout „W demo tylko podgląd”
  (manual run, sources add form and every „Usuń”, every settings section incl. both previews and the subscribers
  removal, guests invite and row buttons, the chat composer). Settings recipients show `odbiorca@przyklad.pl` and
  `zespol@przyklad.pl` with the „przykład” `TagChip`; guests show `gosc@przyklad.pl` (aktywny) and
  `nowy-gosc@przyklad.pl` (zaproszony). Prompt sections show the description, model, version count, content limit and
  „Treść promptu i jego edycja są dostępne we własnej instancji.” — no text. Example chat: „PRZYKŁAD” chip, the generic
  question and answer, the callout „To podgląd wizualny rozmowy. Nie wysyła wiadomości do modelu.” (DESIGN-GAP 7).
- **Sample states**: inline messages in `--warning` beside the button (none, uncertain, already today, full); the
  success is the page toast „Próbka digestu wysłana na Twój adres.” (FR-018 rule). Sample mails in the sink: subject
  „[Próbka] AI Digest W49 · wtorek — 1 warto obejrzeć”, no `List-Unsubscribe`, no „Bez transkryptu” section, the demo
  footer, one mail per contact to that contact only.
- **Owner**: no strip on any owner page; the dashboard tile „Demo: nowych w 7 dni” in its own row under the metric
  strip (DESIGN-GAP 12), „—” plus „Niedostępne” on a broken store; „Kontakty demo” under the guests grid with address,
  first entry and entry count, the `ConfirmDelete` dialog (eyebrow „USUWANIE KONTAKTU DEMO”, initial focus on
  „Anuluj”, destructive „Usuń bezpowrotnie”), focus on the „Kontakty demo” heading after removal, the empty state
  „Nikt jeszcze nie wszedł do demo.”, and „Stan jest niedostępny” on a non-SQLite `demo.db`.

Observations left for the owner (not defects, no change):

1. The „niedostępne” body of „Kontakty demo” reuses the engine-state copy („Nie udało się odczytać danych silnika.
   Przebiegi z harmonogramu działają bez zmian.”), which speaks of the engine, not the demo store — copy under
   DESIGN-GAP 11 (row 5.9).
2. At 400 px the „Kontakty demo” heading wraps to two lines beside its aside „Osoby, które weszły do demo”.
3. A stopped SMTP relay (`ESOCKET`) is reported to the demo as „uncertain” (slot spent for the day), not „failed”:
   `isCertainlyUndelivered` in `src/core/mail/smtp.ts` treats a socket error as possibly delivered, the same
   conservative rule the digest `send` uses. Not a visual matter; recorded so the owner knows which line a relay
   outage shows.
4. The usage card was captured with no usage rows (the root has none), so its „no USD” property is shown by the
   absence of any `$`/`USD` in the rendered text of every demo page (checked per frame) and by the phase-4 Vitest
   `*.demo-props.test.ts`, not by a frame with figures.

## Private-value check

Planted: the stored recipient `zzdemo-recipient@example.org` and the prompt body `PROMPT-BODY-MARKER-zzdemo`. For each
of `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/e2eVidClaim01` fetched with the demo cookie: status 200,
the strip present, neither marker, no owner address (`owner@e2e.invalid`, `unused@e2e.invalid`) and no
„równowartość ceny API” in the HTML + RSC body; the rendered text of every demo frame had no `$`/`USD`, no `zzdemo`,
no `@e2e.invalid`. The only addresses on demo frames are the `@przyklad.pl` examples; on landing frames the test
address typed into the form; on owner frames the test contacts (owner view).

## Keyboard and focus

Removal dialog opens with focus on „Anuluj” (never on the destructive action) and returns focus to the section
heading after „Usuń bezpowrotnie”. The sample button is a native submit in a form (Enter/Space), disabled while
pending. The landing form keeps the tester form's order (address, consent, submit; the honeypot is `tabIndex=-1` and
off-screen).

## Hand-checked numbers

- Tile „Demo: nowych w 7 dni” = **6**: six contacts, all first entered on 2026-12-04 between 23:36 and 23:47, all
  inside the 7-day window → 6. After one dialog removal and five CLI removals: `demo: counts contacts=0 new7d=0` and
  the tile reads **0**.
- „Demo chwilowo pełne” on the sixth contact: `DEMO_SAMPLE_LIMITS.global24h` = 5 (`src/core/db/demo.ts`); slots taken
  in 24 h = contact 1 (uncertain, counts) + contacts 2, 3, 4, 5 (sent) = 5 → the sixth reserve is refused `global`.
  Contact 2's second press: `perContact24h` = 1, one slot already taken → `contact`.

## Against the kit

`designs/signal/screenshots/overview-dark.jpg` (strip, tiles), `landing-desktop.jpg`/`landing-mobile.jpg` (contact
block), `detail-dark.jpg` (chat pane), `settings-dark.jpg`/`settings-mobile.jpg`, and `dist/app/app.css` `.demo-strip`
(status dot, mono uppercase label, description right, hidden on narrow screens): matched after the two fixes, except
the strip's placement below the heading on four pages (above). Everything demo-specific is ours and listed as
DESIGN-GAP 1–12 in `change.md` (owner row 5.9).

VISUAL: PASS — landing block idle/sent/full/error/door-closed at 1280 and 400 (dark-only landing), demo strip and read-only `/`, `/sources`, `/settings`, `/guests`, `/items`, item page with the example chat (dark and light, 1280 and 400), sample none/uncertain/sent-toast/already-today/full, owner tile 6 and 0 and „Kontakty demo” rows/dialog/empty/niedostępne; 47 frames; two layout defects fixed (demo form wrapped under its intro at 1280; strip description not right-aligned and a monospace sample button); no private value on any demo frame; sample „sending” and certain „failed” code-reviewed only
