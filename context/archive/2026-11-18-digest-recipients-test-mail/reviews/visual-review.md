# Visual review — `digest-recipients-test-mail` `/settings` card „Adresy digestu”, 2026-11-18

Scope: plan row 3.7 (server default, saved list, validation refusal keeping the typed text, sending, sent, partial,
failed, uncertain, cap, SMTP not configured, store unavailable; light + dark, 1280 and 400 px), plus the no-list test
refusal, the keyboard focus on the test button and the whole page. Screenshots: `../screenshots/` (14 states, 56 files,
index and method per state in `../screenshots/README.md`).

## Method

- **Capture: Playwright, with a Claude-in-Chrome live look.** Chrome (the preselected browser, own tab, closed after)
  logged in through the sink and showed the server-default card at its window width (1512 px, dark): layout as in the
  Playwright shots, no `MAIL_TO` value in the DOM, `scrollWidth` = viewport. The committed PNGs are Playwright's, as in
  the accepted `filters-prompts-model` gate: Chrome screenshots are not files, a desktop Chrome window does not reach
  400 px, and the states needed four portal restarts.
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only) with the E2E `webServer` env
  (`SMTP_*` → test-only sink on 3102, `MAIL_TO=unused@e2e.invalid`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`), engine
  root seeded by `tests/e2e/support/engine-seed.ts` in the scratchpad; never `data/`, never a real SMTP host.
- **States** per the plan's Phase 3 Implementation Note: saves and test mails through the UI; partial and failed
  through the sink's `SINK_REJECT_ADDRESS`; uncertain with `SMTP_PORT` on a dead port; SMTP not configured without
  `SMTP_HOST`; store unavailable by replacing the scratch root's `settings.db` with a non-database file; sending by
  holding the action's POST in `page.route` while shooting. One action per state, then the viewport and theme switched
  in place, so the 5-per-day cap was spent exactly by sent, partial, failed, uncertain and the cap's own fifth send.
- **Comparison:** no kit or board frame exists for this card (change.md DESIGN-GAP G1–G3); checked against the plan's
  G1/G2 copy (Phase 3 § 3), the neighbouring `/settings` cards (Filtry, Model, Pula czatu, prompts) and the accepted
  `/settings` gate of `context/archive/2026-11-17-filters-prompts-model/`.

## Findings — verified

- **No server address anywhere.** Every one of the 14 states was checked in the page HTML for the portal's `MAIL_TO`
  value (`unused@…`): absent. The server state is only the sentence „Obowiązuje adres z serwera (MAIL_TO).”. The portal
  journal lines carry counts and fixed words only: `test_mail=refused recipients=0 reason=no_list`,
  `test_mail=sent recipients=2`, `test_mail=partial recipients=2 accepted=1 rejected=1`,
  `test_mail=failed recipients=1 smtp=550`, `test_mail=uncertain recipients=1`, `test_mail=sent recipients=1`,
  `test_mail=cap recipients=1`, `settings_db=unreadable | SqliteError SQLITE_NOTADB`; no `@` in any of them.
- **Copy = plan G1/G2.** Intro, label „Odbiorcy”, the kit hint, „Obowiązuje adres z serwera (MAIL_TO).”, „Zapisz adresy”,
  „Przywróć adres z serwera”, „Zapisano. Piątkowy digest pójdzie na te adresy.”, refusal „Podaj co najmniej jeden poprawny
  adres. Niepoprawne: nope, also-bad@.”, „Wysyłanie…”, „Przekazano do wysyłki. Serwer SMTP przyjął wiadomość. Nie jest to
  potwierdzenie dostarczenia.” (never „dostarczono”), partial, failed, uncertain, cap „(5)”, no_list, smtp_config and the
  transport note are the plan's strings; the store-unavailable card is the shared „Niedostępne” `EmptyState`.
  `DESIGN-GAP G1/G2` comment present in `recipients-form.tsx` `RecipientsForm`.
- **Card matches its neighbours.** Same `Card` (computed: x 464, width 784, padding 20 px, radius 16 px, 1 px border,
  surface token) as Filtry, Model, Pula czatu and both prompt cards; label above the control, muted hint, `Input`,
  `Button` default/outline/secondary, `FormMessage` live regions; all buttons 44 px high (`min-h-11`), like the other
  cards. Section index lists „Adresy digestu” first.
- **Behaviour seen in the shots.** The refusal keeps the typed text (not follow-up 14's reset) and disables the test
  button while the field differs from the saved list; reset is disabled in the server state; sending disables the test
  button and changes its label; the status line sits beside the buttons at 1280 and wraps under them at 400.
- **Keyboard.** Tab from the field: „Zapisz adresy” → „Przywróć adres z serwera” (skipped while disabled) → „Wyślij mail
  testowy” → next card. Computed focus ring on both buttons: `outline: solid 2px` in the ring token, 3 px offset
  (`05-focus-test-button-*`). No destructive action; nothing receives initial focus.
- **Layout.** No horizontal scroll in any of the 56 shots (`scrollWidth` = 1280 / 400). At 400 px the buttons stack, the
  index becomes the wrapping anchor row, the single-line field scrolls a long list horizontally inside the input.
- **Contrast (WCAG, status text on the card surface, computed from the tokens in `globals.css`).** Light on `#ffffff`:
  success `#1b7a48` 5.35, warning `#8f5a00` 5.78, destructive `#c23b3b` 5.27. Dark on `#161824`: success 9.63, warning
  10.77, destructive 7.93. All ≥ 4.5.

## Hand check of one computed value

Destructive, light: L(`#c23b3b`) = 0.2126·0.5395 + 0.7152·0.0437 + 0.0722·0.0437 ≈ 0.1491; L(white) = 1 →
(1 + 0.05) / (0.1491 + 0.05) = **5.27** ✓. Count: the saved list `owner-a@vis.invalid; OWNER-B@vis.invalid` is two
addresses after lower-case and dedupe → „Zapisane adresy: 2.” and `recipients=2` on the sent line ✓.

## Findings — not fixed (observations for the owner, no slice defect)

1. **Button text sizes differ inside the button row.** „Przywróć adres z serwera” (outline) renders at `text-small`,
   „Zapisz adresy” and „Wyślij mail testowy” at body size. Cause is shared, not this card: in
   `src/components/ui/button.tsx` `buttonVariants`, `tailwind-merge` drops the base `text-small` when a variant adds a
   `text-<colour>` class (default, secondary), so only outline/ghost keep it. The prompt cards show the same mix
   („Zapisz prompt” vs „Przywróć domyślny”). Fixing it changes every button in the portal — a theme decision, not this
   slice's.
2. The hint adds „Najwyżej 10.” to the kit's hint; the plan's copy has „Najwyżej 10 adresów.” only as the refusal.
   Consistent with the cap, kept.
3. Store unavailable: „Niedostępne” as the heading and as the first word of the sentence (as recorded by the S-07 gate).

No real discrepancy against the plan, the copy or the neighbouring cards: no fix commit in this step.

## Gate

No code changed in this step, so the local gate was not re-run (last observed green by the impl-review step after
fix `e4b885b`: inherited, unverified here; the visual server ran the build of HEAD `976b5ec`). `pnpm build` was run for the visual server. Ports 3101 and
3102 free after; the sink, the four portal runs and the Chrome tab were stopped/closed.

VISUAL: PASS — „Adresy digestu” in all 11 planned states (+ no-list, focus, whole page) at 1280/400 px, light and dark (56 shots); copy matches G1/G2, card matches its neighbours, focus visible, contrast ≥ 5.27, no horizontal scroll, the server address never shown.
