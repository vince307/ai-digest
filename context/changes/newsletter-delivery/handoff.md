# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-tdd newsletter-delivery phase 1` (committed `bed5984`): the delivery store, the confirmed-subscriber reader and `latestSent` are built and green; phases 2-5 are open. The next agent must not get wrong: the list send order per subscriber (deadline, `isConfirmed`, `begin`, pause only after a mail of this run, send), every transport throw caught with no error text printed, and no step ever mails the real list.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery` |
| Commits | phase 1 `bed5984` on top of the five docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress | 1.1-1.4 ticked with `bed5984`; 1.5 `[reviewer] (CI at ship)` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/newsletter-sends.ts`, `newsletter-sends-migrations/0001_deliveries.sql` | store `newsletter-sends.db`: `subscriberKey` (sha256), `createDeliveryStore` (`begin`/`markSent`/`markRejected`/`forget`/`prune`), writer + path + close |
| `src/core/db/newsletter.ts` | `confirmedSubscribers` (confirmed, `ORDER BY confirmed_at, id`, `LIMIT SUBSCRIBER_CAP`), `isConfirmed` |
| `src/core/db/editions.ts` | `EditionStore.latestSent()` |
| `scripts/image-smoke.sh` | `PASS: newsletter-sends track in the image` block |
| tests | `newsletter-sends.test.ts`, `newsletter.test.ts` (`confirmedSubscribers and isConfirmed`), `editions.test.ts` (`latestSent`) |

## 3. Verification

- Driver `tdd` kept; no redirect. Scaffolding inline: the SQL migration and the smoke block (no test leads them directly).
- RED (stub module returning wrong values, so assertions, not imports): `AssertionError: expected 'begun' to be 'exists'` (begin), `expected 'token-one' to match /^[0-9a-f]{64}$/`, `expected [] to have a length of 50 but got +0`, `expected undefined to be '2026-W49-5'`; 8 failed / 39 passed. GREEN: 47/47.
- Deliberate breaks, both restored: (a) `ON CONFLICT DO NOTHING` removed -> red on `SqliteError: UNIQUE constraint failed` (a thrown error, as the row warned); meta-check: the variant `ON CONFLICT DO UPDATE SET state = state` (answers `begun` for an existing row) goes red on `expected 'begun' to be 'exists'`, so the answer assertion does bite. (b) `LIMIT` removed -> `expected [...] to have a length of 50 but got 51`.
- Gate: lint + format OK; typecheck OK; Vitest 247 files / 4962 tests (baseline 246 / 4951, delta +1 file / +11 tests); build OK; smoke 3100 OK (no server left); `bash -n image-smoke.sh` OK (image line not run: Docker, CI at ship). E2E skipped (`Full e2e in phase gate: no`).
- Note: `next.config.ts` track list not extended: the portal never opens `newsletter-sends.db` (engine CLI only).

## 4. Next command

`/10x-tdd newsletter-delivery phase 2`

## 5. Open

- Manual-only rows as in the plan: 1.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]`; 3.6, 4.10, 4.11, 4.12, 5.4, 5.5 `[reviewer]`.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro.
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. TDD gate / mixed phase: the testable store and readers were TDD'd; migration SQL and smoke block done inline, phase keeps `Driver: tdd`. Would change: none.
2. Commit message: `feat(newsletter-delivery): ... (p1)` (production code dominates); Polish like the log. Would change: none.
3. Break (a) stayed red on a thrown error only; strengthened by the meta-check variant above rather than changing the test. Would change: a reviewer wanting that variant as a permanent test.
