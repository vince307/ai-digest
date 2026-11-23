# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-tdd` Phase 4 step of run `2026-11-23-audit-fixes`: `runStream` and the `takeFrames` bad count are committed (`63f77d2`); the three stream hooks use it.
The next agent must not get wrong: `runStream` reports `kind=stream` once per stream (fault `http_<n>`, `bad_frame`, `client`), never on 401 or abort; every `useActionState` still starts with `guardAction(` (Phase 3 scan).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity, research, plan, plan review, `e7f10df` (p1), `db5598a` (p2), `06fe02f` (p3), `63f77d2` feat (p4), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`; rows 4.1-4.4 ticked; 4.5 `[reviewer]` open) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/run-stream.ts` (+ test) | `runStream({url, body, signal, onFrame, fetchImpl?, report?})` -> `{end, reason, until, expired, fault}`; the one fetch/read loop |
| `src/app/items/[id]/chat/sse-frames.ts` (+ test) | `takeFrames` now returns `bad` (malformed JSON or unknown event name); `KNOWN_EVENTS` |
| `use-chat-stream.ts`, `share/use-share-stream.ts`, `settings/use-preview-stream.ts` | call `runStream`, keep only their own frame handling; `stop` unchanged |
| `plan.md` | rows 4.1-4.4 ticked with ` — 63f77d2` |
| Phase 1-3 artifacts | unchanged (commits `e7f10df`, `db5598a`, `06fe02f`) |

## 3. Verification

| Command | Result |
|---|---|
| First RED (stub `runStream`, `takeFrames` without `bad`) | 12 failed / 1 passed; e.g. `expected undefined to be +0` on `t.bad`; unknown event `+ "surprise"` still in frames |
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK |
| `vitest run` | 182 files / 3322 tests (phase 3: 180 / 3309; +2 files, +13 tests; baseline 172 / 3226) |
| `pnpm build`; `smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 101 passed (baseline 101), no flake; ports 3100/3102/3103 free after |
| Break (a) bad count ignored | red: malformed-frame and unknown-event rows; restored |
| Break (b) report on 401 | red: `maps a 401 to expired without a report`; restored |
| Break (c) report per bad frame | red: `counts a malformed frame: fault bad_frame, end unchanged, one report`; restored |
| Meta-check | the fake stream feeds real bytes through the real `takeFrames`, so (a) proves the parser count; the report is an injected spy, so rows prove the call, not the network send (Phase 1 covers `reportClientError`) |
| Full E2E in the phase gate | yes, run |

## 4. Next command

`/10x-tdd portal-client-errors phase 5`

## 5. Open

- Manual rows: 1.5, 1.6 (`[reviewer]`, 1.6 at ship); 2.5 `[reviewer]`; 2.6 `[visual]`; 2.7 `[human]`; 3.5 `[visual]`; 3.6 `[human]`; 3.7 `[reviewer]`; 4.5 `[reviewer]` (three hooks share `runStream`, no loop copy, no frame content or HTTP body in a report); 5.6 `[human]`; 6.5 reinstall `deploy/` after deploy; 6.6 production report.
- Skew inside `ConfirmDelete`/forms has no rendered-DOM unit test (no jsdom); Phase 6 E2E must cover one form and the dialog.
- Earlier opens still hold (anon bad-JSON caller class, in-memory caps, share clipboard flake, tell `fix:engine-store-faults` OB-216 is done in Phase 5).

## 6. Autonomous decisions

- Driver `tdd` kept; skill prompts (manual gate, how to proceed, commit message) decided in place: Polish message, planned set only, stop after the phase.
- `runStream` takes `fetchImpl` and `report` seams so Vitest needs no jsdom; abort detection is `signal.aborted` (replaces the hooks' `stopRequested` ref). Chat still drops the reason of a `stopped` frame. Would change: a hook needing that reason.
- A frame with no `event:` line (comment, keepalive) is skipped, not counted bad. Would change: the routes start sending comments that matter.
- Earlier phases' decisions (skew state in each form's own state type, `onFail(kind, prev)`, `runConfirm` in `src/lib`) stand.
