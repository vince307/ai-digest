# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-implement` step (Phase 5) of run `2026-11-16-chat-share-fixes`. Phase 5 is implemented and committed (`8d6f694`); it is the last impl phase. The next agent must not tick `[reviewer]`, `[visual]` or `[human]` rows it did not verify.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + P1 `4217ecf` + P2 `d08fb9c` + P3 `17e88de` + P4 `633c976` + P5 `8d6f694` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (5.1-5.3 ticked with sha; 5.4-5.6 [reviewer]/[visual], 5.7, 5.8 [human] left; phase 6 and earlier open rows) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/status-copy.ts` (+ test) | `pausedText`, `errorText`, `endAnnouncement`, `TOKEN_REJECTED` (G2), `BUSY_TEXT`; sentences reuse `stateBlock` |
| `src/app/items/[id]/chat/availability-copy.ts` | `DISABLED_TEXT` per reason `no_token`/`api_key`/`no_binary` (G3, chat pane and share page) |
| `src/app/items/[id]/chat/use-chat-stream.ts`, `chat-pane.tsx` | hook reads `reason`/`until` into `LiveTurn` and `onEnd(end, EndInfo)`; 401 goes to `/login?next=`; pane `liveLine` and the status region use the copy |
| `src/app/items/[id]/share/status-copy.ts` (+ test) | `REFUSAL_TEXT` (with `auth`, `limit`), `partialSentence`/`PARTIAL_AFTER_REFRESH` (G5), `DRAFT_NOT_SAVED` (G7), `lostSendText` (G6), `sendProblem` (moved out of the composer) |
| `src/app/items/[id]/share/share-composer.tsx`, `use-share-stream.ts` | partial block (`data-share-state="partial"`), send_lost line, autosave error/rejection, preview `.catch`, derived `uncertain`; 401 redirect |
| `src/lib/login-redirect.ts` (+ test), `src/lib/warsaw-clock.ts` | client-safe helpers; `src/core/status/format.ts` `formatWarsawTime` now delegates to `warsawClock` (one clock formatter) |
| `src/core/chat/e2e-query.ts`, `query-source.test.ts` | `[e2e:warning]`, `[e2e:auth]`; still only under `fakeAccepted` |
| `tests/e2e/support/smtp-sink.ts`, `seed-constants.ts` | `onRcptTo` refuses `SINK_REJECT_ADDRESS` (550) |
| `tests/e2e/item-chat.spec.ts` | the existing limit case asserts the new G1 status `Rozmowa wstrzymana: limit subskrypcji (do HH:MM).` |
| `src/core/portal/log.ts` | dead `dedupKey` option removed (no caller left) |
| `AGENTS.md`, `change.md` (G1-G7 table, closed finding ids), `follow-ups/review-fixes.md` | seam sweep docs; follow-ups with `Trigger:` lines incl. the stale archived „Revisit the usage API” premise |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| Vitest | 113 files / 2416 tests = Phase 4 111 / 2400 + 2 files / + 16 tests (main baseline 110 / 2320) |
| Break A: literal colour `text-[#ff0000]` in `share-composer.tsx` | `scripts/ui-literals.test.ts` red, restored; meta-check: the test scans the real view files, so it proves the rule on this file |
| Break B: `errorText("auth")` returns the generic sentence | 2 cases red (`errorText` map and `endAnnouncement("error","auth")`), restored; meta-check: `endAnnouncement` is the function the pane's `onEnd` uses, so it proves the reason-to-copy mapping used by the pane, not the string constant alone |
| build, smoke 3100 | OK |
| Playwright (full) | 47 passed = baseline 47 + 0 (one existing assertion updated for G1, see Open) |
| Ports 3100-3103 | free, no containers |
| Not run | image build / installer test: no `deploy/` change in this phase |

## 4. Next command

`/10x-e2e chat-share-obs-fixes phase 6`

## 5. Open

- Rows 5.4 [reviewer], 5.5 [reviewer], 5.6 [visual], 5.7 and 5.8 [human] are not mine; earlier open rows 1.4-1.6, 2.4, 2.5, 3.4, 3.5, 4.5-4.9 also remain.
- DESIGN-GAPs G2, G3, G5, G7 (and G1 `until` form) use research's wording verbatim; list in `change.md` § Phase 5; the share page reuses the chat's G2 sentence for an `auth` ending (no separate „Notatka” variant, to avoid new wording).
- Visual states not reachable through the product (G3 `api_key`/`no_binary`, G6, G7, busy) are copy-proven by Vitest; record that in `reviews/visual-review.md` at the visual gate, never fake them.
- Phase 6 specs: the `item-chat.spec.ts` limit case already asserts the G1 status; the warning, auth and session cases must run before it (serial, chat-wide pause); the partial case uses `SINK_REJECT_ADDRESS`.
- After a partial send the sent block shows the typed recipients only when not partial; after a reload `recipientsText` is the accepted list. The refused list is not persisted (follow-up in `follow-ups/review-fixes.md`).
- `share-props.ts` unchanged: `ShareView.reason` already carries `partial`.
- Maintainer steps unchanged: reinstall of `deploy/` before the token (row 4.8).

## 6. Autonomous decisions

- Manual gate, commit-message approval and next-phase question decided in place: committed the planned set, stopped after Phase 5.
- Reason-to-copy lives in `status-copy.ts` modules, not in the hooks or panes, so Vitest proves what the pane renders. Rejected: copy inside components. Would change: reviewer wants copy beside the markup.
- Share `auth` ending uses the chat's G2 sentence verbatim. Rejected: a „Notatka niedostępna: …” variant (new wording beyond research). Would change: the owner wants a share-specific sentence.
- G6: after a thrown or `unavailable` send action the composer refreshes and lets the stored row decide (`uncertain` block, failed sentence for `draft`, „Wysyłka tej notatki już trwa.” for `sending`). Rejected: always showing the failed sentence (false when the mail may have left). Would change: the owner prefers one fixed sentence.
- `formatWarsawTime` now delegates to the new `src/lib/warsaw-clock.ts` instead of duplicating the Intl formatter for the client. Rejected: importing `src/core` into a client file.
- The existing limit E2E assertion was edited (G1 changes its status text); a plan row for Phase 6 extends the same case.
- Removed the unused `dedupKey` option of `portalLog` (dead after phase 3).
