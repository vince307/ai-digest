# Follow-ups — signal-landing

## Favicon in Signal colours
Trigger: signal-portal
`src/app/icon.svg` still carries the Reading Desk colours.

## Signal radius scale and dialog shadow
Trigger: signal-portal
Radius scale 6/10/16 and the dialog `--shadow` were not taken in this change (every Tailwind radius stayed).

## Drop the `max-w-[68ch]` exceptions
Trigger: signal-portal
Remove the `EXCEPTIONS` entries of `scripts/ui-literals.test.ts` through a `--container-reading` token.

## Autonomous-run profile still names the 2026-11-14 board
Trigger: [human] next `/10x-autonomous-run --setup`
`context/foundation/autonomous-run.md` § 6 names the board as the design source; it is a foundation document, so the setup interview must change it, not this change.

## „Otwórz aplikację” design label
Trigger: owner decides the word
The landing says „Zaloguj”; changing the CTA means changing it and the three smoke scripts together.

## Newsletter backend
Trigger: later slice (`designs/signal/BACKEND-HANDOFF.md`)
The form is disabled with a „wkrótce” note; no endpoint, nothing sent or stored.
