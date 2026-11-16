# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-tdd` step (Phase 2) of run `2026-11-16-chat-share-fixes`. Phase 2 is implemented test-first and committed (`d08fb9c`). Journal heads stay `chat_turn=`/`share_generate=`/`chat_db=`/`share_db=` (plan-review F3); do not add a new head.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + `4217ecf` (P1) + P1 handoff + `d08fb9c` (P2) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 28 (rows 2.1-2.3 ticked with sha; 2.4 [reviewer], 2.5 [reviewer] left) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/agent.ts` | `ChatCause`, `ChatOutcome.cause`, `thrownCause` (child exit `exited_<n>`, `signal_SIG…`, else `query_failed`), `assistantCause`, `statusCause` |
| `src/core/chat/turn.ts`, `share.ts` | lines `… reason=<r>[ limit words] cause=<word>`; `chat_db=error \| Name CODE` (`share_db=` for `settleStaleShares`) before the `unavailable` refusal; `setPause` before `finish`/`fail` on the limit path; `deadline` and `query_failed` causes |
| `src/core/portal/log.ts` | `portalLog(..., { dedup: false })` stores no key; every `randomUUID`/counter `dedupKey` caller switched (turn, share, `share/operations.ts` `logSend`, `sources/actions.ts`, both routes) |
| both `src/app/api/items/[id]/{chat,share}/route.ts` | `refused()`: 413/415/400 log `<head>=refused reason=bad_request cause=too_large\|bad_type\|bad_body`; 401 logs nothing |
| Tests | `agent.test.ts` (cause table), `turn.test.ts`, `share.test.ts` (causes, store error, pause ordering via a dropped table), `log.test.ts` (dedup false), both `route.test.ts` (request lines) |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions) | `agent.test.ts`: `expected undefined to be 'none'` / `'api_key_source'` / `'rejected'` (18 failed); `log.test.ts`: `expected [ Array(1) ] to have a length of 3 but got 1`; turn/share: line mismatches (no `cause=`), `expected undefined to be '2026-11-17T12:00:00.000Z'` (pause not stored). Route request-line tests were written together with the route change (RED not observed separately; the break below proves them) |
| Break 1: `words.cause = outcome.reason` (turn.ts) | red (3 failed in `turn.test.ts`), restored; meta-check: fake reasons contain `SECRET` text and an e-mail, so the lines would leak it |
| Break 2: `fail` before `setPause` (share.ts) | red (1 failed), restored; run on the share path only, `turn.ts` has the identical reorder and its own test passes green, not broken separately |
| Break 3: `dedup: false` branch disabled (log.ts) | red (`length 3 but got 1`), restored |
| Break 4 (extra): chat route refused line removed | red (`expected [] to deeply equal [ …(3) ]`), restored |
| lint, format:check (one prettier --write on `chat/route.test.ts`), typegen+tsc | OK |
| Vitest | 110 files / 2352 tests = baseline 110 / 2320 + 32 (this phase +26 on P1's 2326; 0 new files) |
| build, smoke 3100 | OK |
| Playwright (full) | 47 passed = baseline 47 + 0 |
| Ports 3100-3103 | free |
| `git grep dedupKey` outside tests and `log.ts` | empty |

## 4. Next command

`/10x-tdd chat-share-obs-fixes phase 3`

## 5. Open

- Rows 2.4, 2.5 [reviewer] are not mine. Earlier manual rows 1.4-1.6 also still open.
- Refusal lines (`refused reason=…`) carry no `cause=`, only finished lines do (plan names `cause=` for finished outcomes and bad requests).
- A thrown error in the route (`chat_turn=error reason=error | Name`) was not given a cause word.
- `readThread` store errors in turn/share also log `chat_db=error`.
- No migration; `ad-ops-root` untouched.

## 6. Autonomous decisions

- Manual gate, commit-message approval and next-phase question decided in place: committed the planned set only (subject `feat(...)`, production code dominates), stopped after Phase 2. Driver stays `tdd`; no implementation existed.
- `ChatCause` typed as `string` with the vocabulary enforced by construction (not a union), and `cause` is optional on `ChatOutcome` so test doubles stay valid; missing means `none`. Would change: a reviewer wants a closed union type.
- Cause carried to the line through the existing `words` out-parameter (as in Phase 1) rather than widening `TurnResult`/`ShareResult`.
- Pause-ordering tests sabotage the store by dropping a table inside the fake agent (no mocking of `db/*`); the run promise then rejects, which the route already turns into `chat_turn=error`.
