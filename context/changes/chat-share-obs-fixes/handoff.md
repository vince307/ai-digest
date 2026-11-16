# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-e2e` step (Phase 6, the last plan phase) of run `2026-11-16-chat-share-fixes`; committed `504b329`, `change.md` is `implemented`. The next agent must not tick `[reviewer]`, `[visual]` or `[human]` rows it did not verify.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + P1 `4217ecf` + P2 `d08fb9c` + P3 `17e88de` + P4 `633c976` + P5 `8d6f694` + P6 `504b329` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` ([reviewer]/[visual]/[human] rows still open) |
| `## Progress` rows remaining | 18, all [reviewer]/[visual]/[human] or earlier open reviewer rows |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/item-chat.spec.ts` | 3 new cases before the limit case: OB-111 warning continues (complete answer, next question answered), G2 token-rejected sentence, G4 a 401 on send makes the navigation request `/login?next=/items/<id>` |
| `tests/e2e/team-summary-share.spec.ts` | OB-135: owner address plus `SINK_REJECT_ADDRESS` gives the partial block „do 1 z 2”, one mail stored, after reload „Serwer odrzucił część adresów.” |
| `context/changes/chat-share-obs-fixes/plan.md`, `change.md` | rows 6.1-6.3 ticked with sha; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| Vitest | 113 files / 2416 tests (unchanged by this phase) |
| Playwright (full) | 51 passed = baseline 47 + 4 |
| Break A: `allowed_warning` returns `limit(...)` in `src/core/chat/agent.ts` | warning case red (status never „Odpowiedź gotowa.”), restored; proves the rejected-only rule |
| Break B: `if (res.status === 401)` made `if (false)` in `use-chat-stream.ts` | G4 case red (no `/login` navigation request), restored |
| Break C: `info.rejected` ignored (`rejected = []`) in `src/core/share/operations.ts` | partial case red (block not partial), restored |
| Ports 3100-3103 | free |
| Not run | build, smoke 3100: this phase changes only `tests/e2e/` and docs |

Meta-checks: G4 first version cleared cookies and stayed green with the 401 branch dropped, because `router.refresh()` in `chat-pane.tsx` `onEnd` is redirected by `src/proxy.ts` anyway; it was rewritten to answer 401 from a `page.route` stub while the session is valid, which only the hook's branch can turn into a login navigation. The G2 case is not break-tested separately (its mapping is the `errorText("auth")` Vitest break of Phase 5).

## 4. Next command

`/10x-impl-review chat-share-obs-fixes`

## 5. Open

- [reviewer] 6.4 and earlier 1.4-1.6, 2.4, 2.5, 3.4, 3.5, 4.5-4.9, 5.4-5.6 ([visual] 5.6), 5.7, 5.8 [human] are not mine.
- The partial case asserts one stored mail but not the absence of the refused address: the To header lists both; the refusal is proven by the block and `share_send=partial accepted=1 rejected=1`.
- G4 stubs the chat route's 401 in the browser (the route's real 401 and the proxy redirect are in the anon specs); the G2 case is not break-tested in the browser.
- Maintainer steps unchanged: reinstall of `deploy/` before the token (row 4.8).

## 6. Autonomous decisions

- Manual gate, commit message and next-phase question decided in place: committed the planned set, stopped after the last phase.
- G4 uses a `page.route` 401 stub instead of clearing cookies. Rejected: clearing cookies (green under the break, see §3). Would change: the hook stops refreshing on end.
- Dropped the "mail not addressed to the refused recipient" assertion (the To header lists both). Would change: the sink records the envelope.
- Share partial case opens a new thread and a fresh note, since the earlier cases left a sent one.
