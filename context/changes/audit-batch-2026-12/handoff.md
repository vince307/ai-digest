# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-tdd` step for phase 3 (OB-424, OB-427, OB-428: `db=`, `dead=`, the wrapper `detail` line) is committed as `9589a2a` and rows 3.1-3.6 are ticked; phase 2 is `7c6b708`, phase 1 `f94858b`. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179), and phase 4 edits `mode_check`, `run-notify-failure.ts` and `ai-digest-run.test.ts` again after phase 1, so the phases run strictly in order.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits + `f94858b` (p1) + `7c6b708` (p2) + `9589a2a` (p3) + docs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (left as the plan-review step wrote it) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`): manual rows 1.10-1.13, 2.6, 2.7, 3.7 and later phases |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/newsletter/deliver.ts` | `storeLine`/`storeFault` print `store=<state> db=<editions|newsletter|sends>[ | CODE]` (editions now with its code); `DEAD_EDITIONS`, `dead=<n> editions=3` printed before the counts line |
| `src/core/db/newsletter-sends.ts` | `DeliveryStore.deadCount(keys, n)` (newest n rows by edition label all `rejected`) |
| `src/core/newsletter/deliver.test.ts` | `describe("list-run words: db= and dead= …")`, 6 rows; 3 old rows adapted to `db=` |
| `deploy/engine-line-fixtures.ts` | `NEWSLETTER_HELD_ERE`, `NEWSLETTER_DEAD_ERE`, `NEWSLETTER_STORE_ERE` |
| `deploy/systemd/ai-digest-run.sh` | copies of the three EREs, `NEWSLETTER_STARTED/DEAD/STORE`, one `run: mode=newsletter detail …` line in `mode_newsletter` |
| `deploy/systemd/ai-digest-run.test.ts` | 4 rows (detail lines, fixture equality) |
| `deploy/ops/ad-ops-root` (+ `ad-ops.test.ts`) | tails `check:60`, `newsletter:18` |
| `deploy/README.md` | tails and the new words |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions) | `expected [] to have a length of 1 but got +0`; `expected 'newsletter: send store=unavailable' to match /^newsletter: send store=(busy\|unavail…/`; `expected -1 to be greater than or equal to 0` (no dead line); wrapper (script change stashed): `expected 'run: mode=newsletter app_tag=01234567…' to contain 'run: mode=newsletter detail started=2…'` |
| Vitest (sandbox off) | 251 files / 5094 tests (phase 2 baseline 251 / 5084, +0 files, +10 tests) |
| lint + format:check, tsc, `pnpm build`, smoke 3100 | clean / OK |
| `install-ops.test.sh`, shellcheck | ALL PASSED / clean |
| E2E | skipped: `Full e2e in phase gate: no` |
| Break 1: dead query `ORDER BY edition ASC` | red only in the "newest three decide" row (`expected true to be false`); the main dead row stays green because its seeded rows are all rejected either way. Meta: that row is the one that proves newest-first |
| Break 2: dead count moved into the counts line | red: `expected 'newsletter: send edition=2026-W49-5 d…' to be …` in 8 rows (counts ERE and held/order rows) |
| Break 3: print `started=0` (`>= 0`) | red: store row and the no-detail row (`not to contain 'mode=newsletter detail'`) |

## 4. Next command

`/10x-tdd audit-batch-2026-12 phase 4`

## 5. Open

**Phases**: 4 Served-URL check (tdd, no) · 5 Doors and counters (e2e yes) · 6 Test, docs, seam sweep (impl). Phases 1, 2, 4 share `mode_check`, `run-notify-failure.ts`, `ai-digest-run.test.ts`: strictly in order.

**`[human]` rows (blocks: none)**: 1.10-1.13, 2.6 (`[human-review]`), 2.7 (DESIGN-GAP), 3.7 (`[human-review]` OB-424 is a signal only); later rows 4.6, 4.7, 5.8-5.10, 6.9-6.11 as in the plan.

**Notes for later phases**: phase 4 adds 15 s to the check budget comment (670 s). Phase 5 still decides `reason=no_one_click_field`. `ad-ops` tails now `check:60`, `newsletter:18` (phase 4 adds check lines).

**Carried risks**: Caddy paths unobserved (phase 4); `send --confirm` during an in-flight send; `newsletter-missing` when every subscriber went `gone` mid-run; the wrapper `detail` and `db=` words reach the server only through `scripts/prod-reinstall-local.sh` after the deploy.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Mixed phase: none.** Docs (README) were inline scaffolding. `Driver: tdd` kept.
2. **Dead semantics**: counted after the loop over all confirmed subscribers, newest 3 rows by `edition DESC` including the current run's row (so a third consecutive rejection in this run counts); a read failure is swallowed (signal only). Rejected: a separate read-only store pass. Would change: wanting the count even when the sends store failed to open (it is skipped then, `deadCount` is 0).
3. **Store line** carries the code on the editions fault via `withEditionsRead`'s `code`; the three `store=unavailable | <describeDbError>` write faults are `db=sends`.
4. **Commit message** taken as proposed; type `feat`. Manual gate skipped.
