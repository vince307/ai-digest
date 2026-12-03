# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-tdd` step for phase 2 (engine/portal half: OB-420, OB-421, OB-422, OB-425, #155), committed as `4957595`. Phase 1 is `6ee6507`; phase 3 remains.
The next agent must not change the field sequence of the `newsletter: send edition=…` counts line (the wrapper's anchored
`NEWSLETTER_SEND_ERE` keeps matching); the `held` split goes on its own line, and must match neither wrapper ERE.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, from `main` at `efd5874` |
| Commits | docs x4, `6ee6507` fix p1, handoff p1, `4957595` fix p2, then this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 14 (`grep -c '^- \[ \]' plan.md`); phase 2: 2.1–2.8 ticked, 2.9 and 2.10 [reviewer] left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/newsletter-sends.ts` | `DeliveryStore.begin` answers `begun|sent|rejected|started` (any other state is `started`) |
| `src/core/db/newsletter.ts` | `NewsletterRead` failure carries optional `code` (handle and pass failures) |
| `src/core/newsletter/deliver.ts` | forget fault: `uncertain++` and a `store=unavailable | Name CODE` line; mid-run read failure: `stopped=store`, `store=busy|unavailable[ | CODE]`; `newsletter: send held edition=<l> sent= rejected= started=` line before the counts line (only when held > 0); counts line field sequence unchanged |
| `src/core/newsletter/door.ts` | one-click `busy|failed` answers 503 (no-store); unsubscribe result line ends ` via=one_click|page` after `reason=` |
| tests | `newsletter-sends.test.ts` (`begin`), `newsletter.test.ts` (code rows), `deliver.test.ts` (describe „delivery state words”, `vi.mock` seam over `withNewsletterRead`), `door.test.ts` (describe „one-click answers and the via= word”, existing unsubscribe line assertions now carry `via=`), `journal-seam.test.ts`, `journal-emitters-scan.test.ts` (template row) |
| `tests/e2e/action-skew.spec.ts` | hydration wait before the draft fill (only edit) |
| `plan.md` | rows 2.1–2.8 ticked with `4957595` |

## 3. Verification

| Check | Result |
|---|---|
| RED (first run, symbols existed) | `AssertionError: expected 'exists' to be 'started'` (newsletter-sends); `expected 200 to be 503` (door one-click busy/failed); `expected 'newsletter: send edition=2026-W49-5 s…' to be 'newsletter: send held edition=…'` (deliver held split); `expected [ Array(1) ] to include 'newsletter: send store=busy | SQLITE_BUSY'`; `expected { ok: false, state: 'busy' } to deeply equal { …, code }` (newsletter.ts); 23 failures in all |
| GREEN | targeted 435 passed; full Vitest 250 files / 5035 tests (phase-1 head 5020, +15 tests, files +0; baseline 5013), sandbox disabled |
| Lint, format:check, typecheck | OK |
| build, smoke 3100 | OK (`portal-local: ok`) |
| 2.6 `CI=true playwright test tests/e2e/action-skew.spec.ts --repeat-each=16 --retries=0` | `52 passed (32.9s)`, 0 failed (includes the setup projects) |
| Breaks (each red, restored) | B1 one-click busy/failed answers 200: both 503 rows red (`expected 200 to be 503`); B2 drop `uncertain++` in the forget catch: the forget row red on the counts line assertion (`uncertain=1`), the store-line assertion comes after it; B3 `begin` answers `started` always: sends row and the held-split row red; B4 hydration wait removed, `--repeat-each=8 --retries=0`: 1 failed / 27 passed (`expect(locator).toHaveValue(expected) failed`, repeat 7), red as expected |
| Meta-check | B1 proves the status branch (the `via=` rows stay green, as they should); B2 is red on the count, not only on the line (the count assertion fails first); B3 turns two independent rows red (store and loop), so the word comes from the store; B4 is a sample (1/8, research saw 2/8), not a forced red, and the fix is proven by 16/16 green |
| Full E2E (`CI=true pnpm exec playwright test`) | `141 passed (3.3m)` + `1 flaky`: `team-summary-share.spec.ts:39` (project `share`), passed on retry — the known flaky with open issue #143 (lesson: named, accepted); baseline 142, delta 0 |
| Servers | none left listening on 3100/3102/3103 |

## 4. Next command

`/10x-tdd newsletter-delivery-audit-fixes phase 3`

## 5. Open

- `[human]` rows: 1.8 (accept `FRIDAY_SENTENCE["newsletter-start"]`, decision 1 `[human-review]`); 3.9, 3.10 post-ship — all `blocks: none`. `[reviewer]` 1.9, 2.9, 2.10 (CI at ship: expect no `flaky` line; #143 may recur locally).
- `[human-review]`: a failed list start raises the Friday/Tuesday exit and mails (reverses the S-08 rule).
- DESIGN-GAP: `FRIDAY_SENTENCE["newsletter-start"]` text.
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 deferred; #2 closed list filled by phase 3.
- Timing: Friday 2026-12-04 05:00–09:15 refuses deploy and reinstall.
- The engine half reaches production only with the image; the daily ERE copies are unchanged (a `via=` suffix keeps `( |$)` anchors matching, proven by the seam rows).

## 6. Autonomous decisions

1. **Skill gates decided in place**: manual confirmation, how to proceed, commit message → proposed message, one commit, stop after phase 2. Phase stays `Driver: tdd`; the #155 spec wait is the test-only inline part (edited after the unit rows, proven by the repeat runs), no `tdd → impl`.
2. **Existing door assertions adapted**: every exact `newsletter_unsubscribe=<word>` line in `door.test.ts` now carries `via=page|one_click` (the new rule); one `=== …failed` negative became `startsWith`. Would change: nothing.
3. **Mid-run busy proven through a `vi.mock` seam** over `withNewsletterRead` (call counter), because a real busy read of a WAL file cannot be forced in-process; the too-new path is covered for real by `newsletter.test.ts`. Would change: a real lock seam in the store.
4. **The `team-summary-share` flaky accepted** under the lesson: known, issue #143 open, named in 2.8 and §3. Would change: the same spec failing in impl-review's `CI=true` run on a branch without the issue open.
5. **Held counters inside `summary()`**: the held line is printed by the same function as the counts line, so every exit path (verify fail, store fault, deadline) prints both consistently. Would change: nothing.
