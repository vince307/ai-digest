# Handoff — `item-chat` (slice S-04)

Written by the visual-gate step of run `2026-11-15-obsfix4-s04-s06-s05`. It captured 17 chat-pane states (68 shots) for rows 4.5 and 5.5, then found and fixed one defect: the disclosures had lost their marker (fixed in `d3d2cd5`). The result is `VISUAL: PASS`. Next is archive, then ship. Do not get this wrong: no step has run a live turn on the real subscription, and only the [human] rows 5.6 and 3.10 can prove one.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phases 1–6 `102c6e9`…`2481299`; review fix `46c721d`; visual fix `d3d2cd5`; docs commits, including this handoff (`docs(item-chat): bramka wizualna`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-15-obsfix4-s04-s06-s05/run-log.md |
| `change.md` status | `impl_reviewed` → archived by the ship step |
| `## Progress` rows remaining | 8: [reviewer] (CI at ship) 1.7 and 3.7; [human] 1.8, 3.8, 3.9, 3.10, 5.6, 5.7 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/thread-picker.tsx`, `message-list.tsx` | V1 fix `d3d2cd5`: `<summary>` without `flex`, so the disclosure marker shows (same pattern as „Transkrypcja”) |
| `context/changes/item-chat/reviews/visual-review.md` | method, findings, hand checks (pause time, budget), gate, `VISUAL: PASS` line |
| `context/changes/item-chat/screenshots/*.png` + `README.md` | 68 shots (17 states × dark/light × 1280/400) and the index (state · files · how reached) |
| `context/changes/item-chat/plan.md` | [visual] rows 4.5 and 5.5 ticked |
| `context/changes/item-chat/follow-ups/review-fixes.md` | F8: chat copy wrinkles (empty paused answer, double „Generowanie odpowiedzi…”, rename focus), with a `Trigger:` line |

## 3. Verification

All observed in this step. Contract baseline: 81 files / 1811 tests, e2e 26.

| Command | Result |
|---|---|
| `/api/health/ready` on the visual server | `chat=fake` before every fake turn; `chat=disabled` on the server without the fake |
| Capture | 68 PNG files; each run asserted `html` class = theme |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen` + `tsc --noEmit` | OK |
| Vitest (sandbox disabled) | 90 files / 2003 tests = baseline + 9 files / +192 (unchanged from the previous step) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 33 passed = baseline 26 + 7 (a view changed, so the full suite ran) |
| Hand check: pause end | limit at 00:21:09.491Z, plus 3600 s, gives `chat_pause.until` 01:21:09Z, CET 02:21; the pane shows „(do 02:21)” ✓ |
| Hand check: budget | 1 seeded + 29 route turns = 30 ≥ `CHAT_DAILY_TURNS` 30; the 30th POST answered `budget` ✓ |
| Deliberate break | none in this step: the fix is a class change; `ui-literals.test.ts` stays green over it |
| Ports 3100–3103 | free; every server and the sink stopped; no temporary code edit left (the only product change is `d3d2cd5`) |

## 4. Next command

none — shipped

## 5. Open

- **Reviewer rows for the ship step (CI):**
  - [ ] 1.7: `scripts/ci-local.sh --log <ship sha> ops-check` must show `PASS: systemd units installed and verified` and `ALL PASSED`.
  - [ ] 3.7: `--log <ship sha> image` must show `PASS: portal healthy under the server flags`, `PASS: portal starts the bundled Claude CLI under the server flags` and `ALL PASSED`.
- **Human rows, in this order, after the merge:**
  - [ ] 1.8: reinstall `deploy/` (§ 15) and copy the new pull script.
  - [ ] 3.8: owner decision on the token.
  - [ ] 3.9: add the token, then check `portal_ready=yes`.
  - [ ] 3.10: measure memory and set `--memory`.
  - [ ] 5.6: first live turn.
  - [ ] 5.7: owner confirms the product defaults and the DESIGN-GAP copy (see F8).
- **WARNING:** no live turn on the real subscription has run in any step.
- **Not captured:** the quiet-window state, because the accepted fake skips windows (`src/core/chat/guards.ts` `chatAvailability`). It was code-reviewed only.
- **Follow-ups** (`follow-ups/review-fixes.md`):
  - F5: journal line. Trigger: before 5.6.
  - F6: degrade on a bad `chat.db`. Trigger: chat migration 0002.
  - F7: hardening. Trigger: SDK upgrade or S-05.
  - F8 (new): `chat-pane.tsx` `END_LINE` and `message-list.tsx` `statusLine` claim kept text for an empty paused answer; `composer.tsx` repeats „Generowanie odpowiedzi…”; `thread-picker.tsx` rename does not focus the field. Trigger: row 5.7 or S-05.
- **DESIGN-GAP:** none added; rows 5–9 in `change.md` still stand.

## 6. Autonomous decisions

- **Capture method.**
  - Chosen: Playwright with the repo's Chromium.
  - Rejected: Claude-in-Chrome, whose screenshots cannot be saved as committed PNG files. This follows the step prompt and the previous gate.
  - Would change: a Chrome tool that writes files.
- **Desktop shots.**
  - Chosen: the viewport grown to the page height instead of `fullPage`, which draws the sticky sidebar mid-page (`visual-gate.md`).
  - Would change: none.
- **V1 fixed in code.**
  - Why: the missing marker hid an affordance, and the same page already sets the pattern. The change is a class edit with no new token.
  - Rejected: logging it as a follow-up.
- **F8 recorded, not fixed.**
  - Why: it is copy, owned by the owner's row 5.7. „Generowanie odpowiedzi…” appearing twice matches the plan's text.
  - Would change: the owner rejecting the copy.
- **Budget state captured as an extra.**
  - Why: the step prompt names it and the plan rows do not. It used a second seeded root so it could not block the paused state.
- **Quiet window left uncaptured.**
  - Why: reaching it needs a real token or a changed clock, and both are outside the rules.
- No AskUserQuestion. `lessons.md` is absent.
