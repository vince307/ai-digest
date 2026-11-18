# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the visual-gate step of run `2026-11-18-silent-fallbacks-s09`; §1 and §4 updated by the ship step (archive + push + PR). `VISUAL: PASS`: the „Adresy digestu” card was
captured in all 11 planned states (+3 extra) at 1280/400 px, light and dark (56 shots), no discrepancy, no code change.
The next agent must not get wrong: row 3.7 is ticked, but the `[human]` rows (3.5, 3.6, 4.9–4.11) and the
`[reviewer] (CI at ship)` row 4.8 stay open for the owner and the ship step.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `ff14951` (after `eb72da0`) |
| Commits | `eb72da0..HEAD`: docs + P1 `a59a22f` + P2 `f259e8e` + P3 `0104a25` + P4 `db8d11a` + P5 `406f664` + handoffs + fix `e4b885b` + review `976b5ec` + this visual-gate commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-18-silent-fallbacks-s09/run-log.md |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 6 open: `[reviewer] (CI at ship)` 4.8; `[human]` 3.5, 3.6, 4.9, 4.10, 4.11 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/reviews/visual-review.md` | the visual review, ends `VISUAL: PASS — …` |
| `context/changes/digest-recipients-test-mail/screenshots/*.png` | 56 shots: 14 states × {light,dark} × {desktop 1280, mobile 400} |
| `context/changes/digest-recipients-test-mail/screenshots/README.md` | index: state, files, how reached |
| `context/changes/digest-recipients-test-mail/plan.md` | row 3.7 `[visual]` ticked |
| `context/changes/digest-recipients-test-mail/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm build` | green (build of HEAD `976b5ec` for the visual server) |
| Visual portal `scripts/portal-local.sh serve 3101` ×5 (normal, dead SMTP port, no `SMTP_HOST`, normal, broken store) + sink on 3102, scratch root under the scratchpad | every state reached; journal `test_mail=refused/sent/partial/failed/uncertain/sent/cap`, `settings_db=unreadable \| SqliteError SQLITE_NOTADB`; no `@` in any journal line |
| Playwright capture (56 shots) | each asserted theme class, `scrollWidth` ≤ viewport, page HTML without the `MAIL_TO` value: all passed |
| Claude-in-Chrome live look (own tab, closed) | server default at 1512 px dark matches; no `MAIL_TO` value in DOM; no horizontal scroll |
| lint / tsc / Vitest / smoke / E2E | not run: no code changed in this step (last green observed by impl-review after `e4b885b`; inherited, unverified here) |
| Deliberate break | none: no code or test changed in this step |
| Ports | 3101, 3102, 3103 free after; sink and portal processes stopped |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 4.8: `scripts/ci-local.sh --log <ship sha> ops-check` shows `::: shellcheck (<n> files)` and `ALL PASSED`.
- `[human]` checklist: 3.5 product defaults (cap 5, all in `To`, store fault → `MAIL_TO` + alert, partial alerts, copy G1–G3); 3.6 PRD reading (portal test mail through `portal.env`, needs a saved list); 4.9 reinstall `deploy/`; 4.10 first Friday on a stored list; 4.11 live test mail.
- Visual observations (no slice defect, `reviews/visual-review.md` „not fixed”): `src/components/ui/button.tsx` `buttonVariants` loses `text-small` on default/secondary variants through `tailwind-merge` (outline buttons render smaller beside them, portal-wide); hint adds „Najwyżej 10.”; „Niedostępne” repeated in the unavailable card.
- Impl-review observations F3–F6 unchanged (`recipients-form.tsx` `normalise`, CLI `claimTestMailSlot` creates `settings.db`, Friday reasons not in the journal, E2E serial group leaves a list on failure).
- No follow-ups file written.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Capture tool | Playwright for the committed PNGs + one Claude-in-Chrome live look | Chrome only | Chrome screenshots are not files, a desktop window does not reach 400 px, states needed 5 server restarts; same choice as the accepted `filters-prompts-model` gate | a Chrome tool that saves files at 400 px |
| 2 | Cap budget (5 test mails per Warsaw day) | one action per state, then viewport + theme switched in place (`applyTheme` equivalent) | one action per variant | 4 variants × 4 sending states would exceed the cap before the cap shot | a per-variant scratch root |
| 3 | Sending state | hold the action's POST in `page.route` while shooting, then release (the same click is the sent state) | a slow SMTP sink | no product or sink change; the UI's pending state is what the owner sees on a slow network | none |
| 4 | Button text-size mix | record as observation | fix `buttonVariants` | shared component, changes every button in the portal (not this card's scope, profile § 6 "no redesign of neighbouring views") | owner asks for a uniform button text size |
| 5 | Verdict word | `VISUAL: PASS` | GAPS | every planned state captured and matched the plan copy; observations are pre-existing or shared | a planned state missing or copy differing |
| 6 | Seed root | a never-used scratch dir `s09vg` | reuse `vis*` dirs | the shared scratchpad held older roots whose re-seed failed (`UNIQUE constraint failed: digest_items.item_id`) | none |
