# Visual review — `portal-error-alarms` (2026-11-24)

Gate step of run `2026-11-23-audit-fixes-2`, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`. Rows 4.6–4.8.
Capture: Playwright (repo `@playwright/test` Chromium, headless) against the standalone build on the visual port 3101,
SMTP sink 3102, login through the UI; files and how each state was reached: `../screenshots/README.md`.

Claude-in-Chrome was not used (decision recorded in `handoff.md` § 6): the share skew needs the Server Action POST
fulfilled with a 409 and `x-nextjs-action-not-found` (the extension cannot intercept a request), the 400 px width is
below the Chrome window minimum and the profile has no mobile trick (§ 9), and the gate shots must land as files in the
change dir. The worked example (`2026-11-23-portal-client-errors`) chose Playwright for the same reasons.

States 4.6 and 4.8 have no product path; they were reached with two local uncommitted edits, reverted right after the
capture (`git checkout --`); `git diff` was empty afterwards and the temporary spec/config were moved out of the repo.

## Against the design source

No frame in `designs/signal/` for any of these states (DESIGN-GAP; the landing sentence is owner row 4.5). Judged
against the Signal landing (`designs/signal/screenshots/landing-*.jpg`, `src/app/landing/landing.css`) and the
accepted gate shots of `2026-11-23-portal-client-errors`.

| State | What matches | Notes |
|---|---|---|
| 4.6 Landing error boundary | The landing's own dark root (`dark signal-landing`) and `wrap`: display-font title „Coś poszło nie tak”, muted lead sentence, the landing's primary gradient button „Zaloguj” (`<a href="/login">`, a full navigation) and secondary „Spróbuj ponownie” — the same button pair as the hero „Zapisz się do newslettera” / „Zobacz przykład”. At 400 the actions stack full width (the `.boundary .actions` rule under 540 px), the sentence wraps cleanly. First Tab lands on „Zaloguj” with the landing focus ring. Report `kind=boundary route=/ digest=none` answered 204, no „Zgłoszenie trafiło…” line | The landing is always dark by design (`page.tsx` comment), so the `-light` shots are identical to the `-dark` ones with `<html class="light">` — intended. No landing header or brand mark: the boundary replaces `page.tsx`, which carries the header itself; the plan asked only for the plain login link |
| 4.7 Share composer skew notice | `StalePageNotice` (accepted copy) in `text-warning` with the outline „Odśwież” button in the composer's status slot under the editor/preview pair, above the action row; the typed draft stays in „Edytuj Markdown” (`draft_kept=true` in all four), subject and language untouched; at 400 the sentence wraps and the button sits below it, the action row wraps to two lines | Same placement and look as the prompt-editor skew notice accepted on 2026-11-23. Observation (pre-existing, not of this change): the preview pane is emptied when the preview action fails (`setPreviewHtml("")` already in `aa58b2d`); at 1280 dark the emptied iframe paints white, at 400 dark it stays dark — follow-up added, no fix here |
| 4.8 Removal dialog `unavailable` | „Lista źródeł jest niedostępna.” (`messages.ts` `CODE.unavailable`, existing copy) in `text-destructive` between the note and the action row, the dialog stays open, eyebrow „Usuwanie źródła”, „Anuluj” / red „Usuń bezpowrotnie” unchanged; fits at 400 with no overflow | Same layout as the skew line in the dialog accepted on 2026-11-23 |

## Keyboard and focus

- 4.6: first Tab → „Zaloguj” (visible ring, `landing-error-focus-*`); then „Spróbuj ponownie”. Nothing destructive.
- 4.7: focus stays in the editor after typing; the notice does not steal it.
- 4.8: after the failed removal the focus is back on „Anuluj” (`active=BUTTON:Anuluj` in all four shots), never on
  „Usuń bezpowrotnie” — the 2026-11-23 `refocus` fix holds for the `unavailable` path too.

## Numbers (hand-checked)

No numeric view in these rows. The only counts on screen are the share draft's text and the dialog's single line;
the boundary report body was checked instead: `{"kind":"boundary","route":"/","name":"Error","digest":"none","build":"none"}`
four times, status 204 each (five fixed fields, no message or query string).

## Discrepancies

None fixed: nothing in the three states departs from the tokens, components or accepted copy. One pre-existing
observation (empty preview iframe colour after a failed preview) went to `follow-ups/review-fixes.md`.

VISUAL: PASS — landing error boundary (with first-Tab focus), share composer skew notice with the draft kept, and the removal dialog `unavailable` line captured at 1280/400 in light and dark (20 shots, no horizontal scroll, focus never on a destructive action); no discrepancy of this change, one pre-existing preview-pane observation recorded as a follow-up
