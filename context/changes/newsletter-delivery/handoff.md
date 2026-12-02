# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-tdd newsletter-delivery phase 2` (committed `99e7c9e`): `newsletter send` (list mail, `deliverEdition`, CLI) is built and green; phases 3-5 are open. The next agent must not get wrong: phase 3 touches the public door (one-click branch + GET redirect, full E2E in the gate), and `deliverEdition` prints only fixed words (no address, no token, no error text).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery` |
| Commits | phase 1 `bed5984`, phase 2 `99e7c9e` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress | 1.1-1.4, 2.1-2.5 ticked; 2.6 `[human]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/list-mail.ts` | `composeListMail` (owner subject/body + footer + one-click headers; DESIGN-GAP 1 comment) |
| `src/core/mail/compose.ts`, `smtp.ts` | optional `footer` of `composeDigestMail` (byte-identical without); `MailTransport.sendMail` `headers?` |
| `src/core/newsletter/deliver.ts` | `deliverEdition`, `LIST_PAUSE_MS` 5000, `LIST_DEADLINE_MS`, `LIST_STALE_MS` |
| `src/core/run-newsletter.ts` | `send` command, exported `USAGE` (now `... | prune | send`), seams `sleep/createTransport/readFile` |
| `deploy/engine-line-fixtures.ts` | `NEWSLETTER_USAGE_PREDATES` (for phase 4's wrapper) |
| tests | `list-mail.test.ts`, `compose.test.ts` (`footer option`), `deliver.test.ts`, `deliver-smtp.test.ts` (real smtp-server), `run-newsletter.test.ts` (`send`) |

## 3. Verification

- Driver `tdd` kept, no redirect. Inline: none beyond `cli.ts` usage text, `NEWSLETTER_USAGE_PREDATES`.
- RED (stubs returning wrong values): `AssertionError: expected 99 to be +0` (deliver), `expected '' to be 'AI Digest W49 · piątek — 2 warto obej…'` (list-mail), `expected {} to deeply equal { …(2) }` (headers), `expected false to be true` (footer appended). The byte-identical compose row is a characterisation (hash taken before the change) and was green from the start by design.
- GREEN: all new rows pass (deliver 14, list-mail 2, compose +2, smtp 1, CLI +3).
- Deliberate breaks, all restored: (a) whole list in one `to` -> 6 red (`expected [...] to have a length of 1 but got 2` on the smtp row); (b) uncertain treated as certain -> first red only on the summary word, so the test was reordered to assert the rerun mail list first; re-break then red on `expected [ 'zzsub-b…', … ] to deeply equal [ 'zzsub-c…' ]` (the mail count); (c) `isConfirmed` re-check dropped -> `gone` row red (`expected [a, …(2)] to deeply equal [a, …(1)]`).
- Gate: lint OK, format OK, typecheck OK, Vitest 250 files / 4984 tests (baseline after p1 247 / 4962, delta +3 files / +22 tests), build OK, smoke 3100 OK (no server left). E2E skipped (`Full e2e in phase gate: no`).
- Note: a rerun after an uncertain row exits 0 (uncertain counts this run only, as the plan's summary word says); the row is silently `held`.

## 4. Next command

`/10x-tdd newsletter-delivery phase 3`

## 5. Open

- Manual-only rows: 1.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]`; 3.6, 4.10, 4.11, 4.12, 5.4, 5.5 `[reviewer]`.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro.
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. Mixed phase: all of it TDD'd; phase keeps `Driver: tdd`. Would change: none.
2. Commit `feat(...) (p2)` (production code dominates). Would change: none.
3. Unrecognised certain failures without a reply code (ECONFIG/EDNS/ETLS/EENVELOPE) map to `stopped=conn`; 5xx to `refused`; 4xx to `throttle`. Would change: owner wanting other words.
4. A config-read failure of `isConfirmed` or a delivery-store fault stops the run with `stopped=store`, exit 2. Would change: none.
5. `refused reason=no_file|compose` (digest file unreadable) exit 2, not in the plan; fixed words only. [human-review] Would change: a plan owner wanting a skip.
