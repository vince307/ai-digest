# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-tdd newsletter-delivery phase 3` (committed `edd8b70`): the public unsubscribe door takes the RFC 8058 one-click POST and `GET /api/newsletter/unsubscribe` redirects to the confirm page; phases 4-5 are open. The next agent must not get wrong: phase 4 is `Driver: impl` (wrapper, unit, unit lists, failure-mail intro, runbook, AGENTS.md incl. the six open pairs and the one-click door), and the list mail's `List-Unsubscribe` header already points at `POST /api/newsletter/unsubscribe?token=`.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery` |
| Commits | phase 1 `bed5984`, phase 2 `99e7c9e`, phase 3 `edd8b70` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress | 1.1-1.4, 2.1-2.5, 3.1-3.5 ticked; 2.6 `[human]`, 3.6 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/newsletter/door.ts` | `handleDoor` one-click branch (`oneClickField`, query token, 200 empty); `unsubscribeGet` (303, no store, no journal) |
| `src/app/api/newsletter/unsubscribe/route.ts` | `POST` + new `GET` (HEAD by Next) |
| `src/core/portal/gate.ts` | `newsletterOpen`: six pairs (unsubscribe route gains `GET`, `HEAD`) |
| tests | `door.test.ts` (`one-click unsubscribe (RFC 8058) and the GET redirect`, 9 rows), `gate.test.ts`, `proxy.test.ts`, `routes.test.ts` (unsubscribe exports POST+GET), `tests/e2e/newsletter-door.anon.spec.ts` (GET row replaced by `PUT`, new GET 303 test) |

## 3. Verification

- Driver `tdd` kept, no redirect. Inline: route `GET` shell and `unsubscribeGet` helper (written with the tests, so its row was green on the first run; the other rows were the RED).
- RED: `AssertionError: expected 303 to be 200` (one-click urlencoded), `expected 415 to be 200` (multipart), gate `expected false to be true` for `GET|HEAD /api/newsletter/unsubscribe`.
- GREEN after `handleDoor` branch, `newsletterOpen`, route `GET`. Existing tests updated to the new contract: `routes.test.ts` (unsubscribe exports POST and GET), `proxy.test.ts` (GET unsubscribe was a 401 row, now open; added `PUT` and `GET confirm` 401 rows). `role-guard-scan.test.ts` needed no change (open routes are listed per file; `unsubscribe/route.ts` was already open). `journal-emitters-scan.test.ts` green, no new failure word.
- Deliberate breaks, restored: (a) one-click token read from the body -> red on `expected 1 to be +0` (row still present) and `expected +0 to be 1` (the query-vs-body row), so not only the status; (b) `GET` pair dropped from `newsletterOpen` -> E2E `GET /api/newsletter/unsubscribe is open…` red with `Expected: 303 Received: 401` (the proxy, not only the unit row).
- Gate: lint OK, format OK, typecheck OK, Vitest 250 files / 4996 tests (after p2 250 / 4984, delta +0 files / +12 tests), build OK, smoke 3100 OK. E2E full suite 3 runs (CI=true): 140 passed + 1 flaky each (baseline 140, +1 new test = 141 total). Flaky: runs 2 and 3 `team-summary-share.spec.ts:39` = known, open issue #143; run 1 `action-skew.spec.ts:27` once, not reproduced in runs 2-3, unrelated to the door. No server left.
- Note: the one-click path's 429 counts junk tokens in the same `newsletter_door` window as the form path.

## 4. Next command

`/10x-implement newsletter-delivery phase 4`

## 5. Open

- Manual-only rows: 1.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]`; 3.6, 4.10, 4.11, 4.12, 5.4, 5.5 `[reviewer]`.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro.
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. Mixed phase: all TDD'd; phase keeps `Driver: tdd`. Would change: none.
2. Commit `feat(...) (p3)` (production code dominates). Would change: none.
3. Multipart without the one-click field, or multipart one-click without a query token, is 415 `reason=bad_type`; a urlencoded body token with the field but no query token stays the form branch (303). Would change: owner wanting multipart to fall to a 303.
4. Row 3.5 ticked with a flaky in each of 3 E2E runs: #143 (known, open) twice, `action-skew.spec.ts:27` once and not reproduced. [human-review] Would change: owner wanting an issue for the action-skew one-off.
5. Earlier phases: kept from p2 (`stopped=conn` mapping, `stopped=store` exit 2, `refused reason=no_file|compose` exit 2 [human-review]).
