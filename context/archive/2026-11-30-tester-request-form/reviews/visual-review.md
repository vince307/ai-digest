# Visual review — `tester-request-form` row 2.5 (2026-11-30)

Visual gate step of run `2026-11-30-s09`, slice S-09. Subject: the landing `.beta-contact` block with the new tester
form (`src/app/landing/tester-form.tsx` `TesterForm`, styles in `src/app/landing/landing.css`). Capture method and file
list: `../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101 only, no SMTP on the visual
server; states needing another door answer were reached by a `fetch` stub inside the page (plan „Known risks”).

## Captured (17 frames)

idle, sending, sent, invalid, limit, error, JavaScript disabled — each at 1280 and 400 (dark only: the landing has no
theme switch); two 2× focus zooms at 1280; one frame of the defect before the fix.

## Discrepancy found and fixed

**Two-column form at 1280 px** (`before-fix-idle-1280-dark`): the older rule `.signal-landing .beta-contact p
{ grid-column: 2 }`, meant for the intro paragraph beside the „EARLY ACCESS” chip, also matched the form's
`.form-status` paragraph inside `.tester-form` (a one-column grid). `grid-column: 2` created an implicit second column
(observed `grid-template-columns: 194.5px 177.5px`), so every label sat left of its field and the button and status
line were squeezed into 177 px. At 400 px the 800 px media rule reset it to `auto`, which is why the narrow layout and
the E2E specs (role/label locators) never showed it. Fix `fa29bab`: both rules scoped to `.beta-contact > div > p`;
the form's own lines get `color: var(--text-muted)` through `.signal-landing .tester-form p` (specificity 0,2,1, below
the `[data-state]` status colours at 0,3,0), which is exactly the colour they had before (the newsletter's lines are
muted the same way by `.newsletter-inner p`). After the fix the form is one column of 380 px (`max-width` of
`.tester-form`) on the right of the block. Full local gate re-run on `fa29bab` (handoff § 3).

## What the frames show

- **1280.** Intro on the left (chip „EARLY ACCESS”, heading, sentence: kit copy, unchanged), the form on the right where
  the kit has its „Napisz w sprawie testów” button: label „Adres do odpowiedzi”, the 46 px field, label „Kilka słów o
  sobie (opcjonalnie)”, the 76 px textarea, the consent checkbox with its sentence, the full-width secondary button
  „Wyślij prośbę ↗” in the kit's button style, then the status line. Field, checkbox and placeholder tokens are the
  newsletter form's (`--landing-tint-input`, `--landing-line-strong`, `--landing-text-faint`, `--accent`). The block is
  taller than the kit's one-row strip (DESIGN-GAP 1: the kit has a mailto there, not a form).
- **400.** One column like `landing-mobile.jpg`: chip, heading, sentence, then the form full width (field, textarea,
  consent, full-width button, status). Nothing overflows (`scrollWidth` 400 on every frame).
- **Status lines.** idle and sending muted (`rgb(171, 169, 189)` = `--text-muted`), the button dimmed and disabled while
  sending; sent `--success` (`rgb(135, 217, 176)`) with the address, note and consent reset; invalid, limit and error
  `--destructive` (`rgb(244, 170, 170)`); limit and error name hello@ariom.cloud as plain text and wrap to two lines
  inside the 30 px `min-height` slot without moving the button. The line keeps its place in every state (no jump).
- **No JS.** Server HTML: the submit is disabled and dimmed, the idle line shows, and the `<noscript>` note „Formularz
  wymaga włączonego JavaScriptu. Napisz na hello@ariom.cloud.” appears under it with the landing quote rule
  (`.form-note`), like the newsletter's own noscript note above it. No `mailto:` anywhere in the block.
- **Honeypot.** `.hp` sits at `x = -10000`, 1×1 px, `aria-hidden`, never visible in any frame; `website` is sent empty
  in the JSON body (observed `"website":""`).

## Keyboard and focus

Click in the address field, Tab → the textarea, Tab → the consent checkbox (the honeypot input with `tabIndex=-1` is
skipped), which shows the landing `:focus-visible` ring (`solid 2px rgb(192, 169, 255)` = `--ring`,
`landing-focus-consent-1280-dark-zoom`); Space ticks it, Tab → „Wyślij prośbę” with the same ring at 5 px offset
(`landing-focus-submit-1280-dark-zoom`); Enter submits (one request, state `sent`, focus stays on the button). No
destructive action in the block.

## Hand-checked number

The only number is the note cap: `maxLength` 500 on the textarea = `NOTE_MAX` of `src/lib/tester-request.ts`, which
mirrors `NOTE_MAX` of `src/core/tester/door.ts` (500). The rate cap (5 per 60 min, `public-form.ts` `TABLE`) is not
visible on the page; its 429 line was reached by the stub, the cap itself is proven by `door.test.ts` and TR-E3.

## Against the kit

`designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg`: the card, the divider above the block, the chip,
the heading and the sentence match (kit text, kit sizes); the secondary button keeps the kit's dark style and arrow. The
form itself, its labels, consent sentence, submit label and every status line are ours (DESIGN-GAP 1 and 2 in
`change.md`, `[human]` row 4.4). Observations, not defects:

1. At 1280 the intro is vertically centred against a much taller form (`align-items: center` of `.beta-contact`, kit
   rule); a top alignment would be a layout choice the kit does not make. Left for the owner with the DESIGN-GAP 1 copy.
2. Before hydration the submit is disabled with `cursor: wait`, the same as the newsletter's button.

VISUAL: PASS — tester form idle/sending/sent/invalid/limit/error/no-JS at 1280 and 400 (dark-only landing), 17 frames; one defect fixed in fa29bab (a leaked `grid-column: 2` made the 1280 form two columns), keyboard path and focus ring correct, honeypot invisible, no overflow, tokens only; sent/invalid/limit/error-1280 reached by a fetch stub, error-400 by the door's real 503
