# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the ship step of run `2026-11-16-chat-share-fixes` before `/10x-archive`: final pre-merge state. Earlier: the visual-gate step captured row 5.6 (12 states, 48 shots), one fix `21d8c9d`, `VISUAL: PASS`. The CI-at-ship `[reviewer]` rows are ticked only from the `ci-local` logs of the PR head; the `[human]` rows stay open as the post-run checklist.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + P1 `4217ecf` … P6 `504b329` + phase handoffs + review fix `3cc0f3b` + review docs `4b46ce5` + visual fix `21d8c9d` + visual docs `7f007f3` + this docs commit + the archive commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-16-chat-share-fixes/run-log.md |
| `change.md` status | `impl_reviewed` → `archived` by `/10x-archive` in this step |
| `## Progress` rows remaining | 10: [reviewer] (CI at ship) 1.5, 2.5, 3.5, 4.6, 4.7; [human] 1.6, 4.8, 4.9, 5.7, 5.8 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/status-copy.ts` | `statusLine(status, hasContent, reason)`: `error` + `auth` → `TOKEN_REJECTED` (fix V1, `21d8c9d`) |
| `src/app/items/[id]/chat/types.ts`, `chat-props.ts`, `chat/message-list.tsx` | `AnswerView.reason` from the stored message, passed to `statusLine` (`21d8c9d`) |
| `src/app/items/[id]/chat/status-copy.test.ts` | new case „a saved answer the subscription refused keeps the token sentence (G2)…” (`21d8c9d`) |
| `context/changes/chat-share-obs-fixes/screenshots/*.png` + `README.md` | 48 shots (12 states × dark/light × 1280/400) and the index with how each was reached and the copy-proven cases |
| `context/changes/chat-share-obs-fixes/reviews/visual-review.md` | method, findings V1 + owner observations, hand check, gate, `VISUAL: PASS` |
| `context/changes/chat-share-obs-fixes/plan.md` | row 5.6 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (after `21d8c9d`) |
| `next typegen && tsc --noEmit` | OK |
| Vitest | 113 files / 2419 tests (baseline 110 / 2320, +3 / +99; impl-review 2418 + 1 new case); `scripts/ui-literals.test.ts` included |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` | 51 passed (baseline 47 + 4); F4 did not recur |
| Break: `statusLine` `error` branch back to `GENERIC_ERROR` only | new G2 history case red, restored, green |
| Visual capture | `chat=fake bin=missing` before each fake run, `chat=disabled reason=no_token` for the disabled run; roots in the scratchpad only; mail only to the sink |
| Hand check | pause `until 2026-11-16T21:14:39Z` → CET 22:14 = shown „(do 22:14)” |
| Ports 3100–3103 | free; no temporary edits left |

Meta-check: the break removes exactly the branch the fix adds and the visual retake (04, all four variants) shows the token sentence in history, so the case proves the mapping and the shots prove the wiring through `chat-props.ts`.

## 4. Next command

`none — shipped`

## 5. Open

- [ ] (CI at ship) 1.5, 2.5, 3.5, 4.6: `scripts/ci-local.sh --log <ship sha> image` names; 4.7: `--log <ship sha> ops-check` `PASS: systemd units installed and verified`.
- [ ] [human] 1.6 PRD amend via `/10x-prd`; 4.8 reinstall `deploy/` after verify, before token; 4.9 token; 5.7 owner accepts G2/G3/G5/G7 wording (see the observations in `reviews/visual-review.md`: G7 muted line, `share-composer.tsx` autosave status); 5.8 first live turn.
- Copy-proven only: G3 `api_key`/`no_binary` (`chat/status-copy.test.ts` „G3: the disabled sentence per reason”, `src/core/chat/guards.test.ts`), share `auth` ending (`share/status-copy.test.ts`).
- F4 (`tests/e2e/team-summary-share.spec.ts` copy case flake) did not recur this step; F6–F8 stay in `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- V1 fixed in the slice rather than deferred: the history line contradicted the G2 sentence on the same screen and hid the rejected token after a reload, which is OB-116's point. Rejected: a follow-up (the row already stores `reason`). Would change: the owner wanting history lines without causes.
- G6/G7 reached by Playwright aborting the one Server Action request (test-side network loss) and, for uncertain, the store functions `beginSend`/`finishSend` as the S-05 gate did — not copy-proven, since the product path (lost action → refresh → stored row decides) is the thing to see. Would change: a rule that test-side request interception counts as faking.
- The chat pause row was lifted between the four `[e2e:limit]` variants with the same delete as `tests/e2e/support/chat-state.ts`, so each variant shows a live limit turn. Would change: preferring one live shot plus reload shots.
- Capture via Playwright, not Claude-in-Chrome (it cannot write the committed PNGs), as every accepted gate. Would change: a Chrome tool that saves files.
- G7 styling (muted) left as an owner observation, not changed: the plan fixed only its wording. Would change: the owner at row 5.7.
- Ship step: archived with the `[human]` rows 1.6, 4.8, 4.9, 5.7, 5.8 open — they are the post-run checklist (they need the merge, the deploy and the owner), not a blocker; the step prompt fixes this answer. Would change: an orchestrator rule that open `[human]` rows block the archive.
