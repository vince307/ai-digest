# Visual review — `portal-client-errors` (2026-11-23)

Gate step of run `2026-11-23-audit-fixes`, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`. Capture:
Playwright (repo `@playwright/test` Chromium, headless) against the standalone build on the visual port 3101, SMTP
sink on 3102, login through the UI; files and how each state was reached: `../screenshots/README.md`. Claude-in-Chrome
was not used: the crash states need a request header (`x-ai-digest-e2e-crash`) on the document request and the skew
states need the Server Action POST intercepted (409 + `x-nextjs-action-not-found`), neither of which the extension
can do; for one consistent build and data set every state was shot with Playwright (handoff § 6). Engine root:
throw-away copy of the E2E seed with one invalid stored summary; never `data/`. The crash env lived only on that
server's command line; no tracked file was touched for it.

## Against the design source

No frame in `designs/signal/` for any of these states (DESIGN-GAP, recorded in `change.md`; wording is owner rows 2.7,
3.6, 5.6). Judged against the Signal tokens and the neighbouring accepted views.

| State | What matches | Notes |
|---|---|---|
| Error page (server, client, logged out) | One `Card` centred in the reading column on the page background; display-font title „Coś poszło nie tak”, muted body text, „Kod błędu: <digest>” in mono small muted (server only), „Zgłoszenie trafiło do dziennika serwera.” small muted after the report resolved, primary gradient „Spróbuj ponownie” + underlined „Przegląd” link; same in both themes, wraps cleanly at 400 | No shell (sidebar/top bar) around it: the root boundary replaces the page, as designed in the plan. Logged out on `/login` it still offers „Przegląd”, which leads to the landing — kept on purpose (plan: „keeps the Przegląd link as is”, OB-212 deferred) |
| Skew on the prompt editor | The sentence in `text-warning` with an outline „Odśwież” (`min-h-11`) in the form's status slot under the footer; the draft stays in the editor (`draft_kept=true` in all four shots), counter still „66 / 32 000 znaków · niezapisane zmiany”; at 400 the button wraps below the sentence | Same placement as the editor's other status lines (`signal-portal-settings` gate) |
| Skew in the „Usuń” dialog | Notice between the description and the action row, dialog stays open, „Anuluj” / red „Usuń bezpowrotnie” unchanged; fits at 400 with no overflow | Fixed: focus (below) |
| Przegląd „Kolejka” | „1 streszczenie nie da się odczytać” is one more „ · ” term of the muted waiting sentence, count in bold like its neighbours; wraps naturally at 400 | — |
| 400 px top bar | „Wyloguj” visible at the right of the top bar beside the theme switch (box x 309, 75×44 px), reachable by Tab with the focus ring (`overview-logout-focus-400-*`) | closes follow-up item-browse 9 (`follow-ups/review-fixes.md` item 2) |

## Keyboard and focus

- Dialog opens with focus on „Anuluj” (`skew-sources-dialog-before-*`), never the destructive button.
- **Defect found and fixed (`72d6760`)**: after the skewed (or any failed) deletion the focus was on `<body>` — both
  buttons are `disabled` while the call runs — and the first Tab landed on „Usuń bezpowrotnie” (scratch probe: `after
  skew: BODY inDialog=false`, `tab 1: Usuń bezpowrotnie`). `ConfirmDelete` now returns the focus to „Anuluj” once the
  buttons are enabled again (`refocus` effect). After the fix: `after skew: BUTTON:Anuluj inDialog=true`, Tab cycles
  Usuń bezpowrotnie → Odśwież → Anuluj inside the dialog. `tests/e2e/action-skew.spec.ts` asserts it; with the
  component change stashed the assertion went red (`toBeFocused` on „Anuluj” timed out), green with it.
- Observation (not fixed, follow-up 11): the `/settings` forms disable their submit button while pending, so after
  the skew prompt the focus is on `<body>` there too; not a modal, the notice is `role="alert"`.

## Numbers (hand-checked)

Seed: unclaimed stored summaries `e2eVidWatch1` (watch), `e2eVidSkim01` (skim), a post (skim), `e2eVidGone001`
(skim). With `e2eVidSkim01` made invalid: watch 1, przejrzeć 3 − 1 = 2, invalid 1 → „1 warto obejrzeć / 2 przejrzeć”
and „1 streszczenie nie da się odczytać” (singular form of `plPlural` for 1) ✓. Total „8 nowych” = 1 + 2 + 0 pomiń + 5
bez werdyktu ✓. Error page: shown „Kod błędu: 3646756236” equals the `digest` of the 204 report ✓; client crash
reports `digest:none` and shows no code line ✓.

## Not captured

Nothing in the three rows was left out. The transient „Usuwanie…” / saving labels are code-reviewed (a fulfilled 409
answers in milliseconds).

VISUAL: PASS — error page (server with code, client, logged out on /login), skew prompt on the prompt editor (draft kept) and in the „Usuń” dialog, and Przegląd with the unreadable-summaries sentence captured at 1280/400 in light and dark (42 shots, no horizontal scroll); „Wyloguj” reachable at 400; one focus defect in the dialog fixed (72d6760), settings focus after pending noted as follow-up 11
