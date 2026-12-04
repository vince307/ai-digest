# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-tdd` step for phase 5 (OB-429/418/430: `via=` on every unsubscribe POST line, narrowed `origin_mismatch=`, new clauses) is committed (`a8a30b5`); phase 4 is `f973779`, 3 `9589a2a`, 2 `7c6b708`, 1 `f94858b`. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179); phase 6 is the last phase and edits docs/AGENTS.md and adds the list-mail test.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits + p1 `f94858b`, p2 `7c6b708`, p3 `9589a2a`, p4 `f973779`, p5 `a8a30b5` + docs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (left as the plan-review step wrote it) |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md`: manual rows 1.10-1.13, 2.6, 2.7, 3.7, 4.6, 4.7, 5.8-5.10 and phase 6 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/newsletter/door.ts` | `handleDoor`: `via` decided right after `kind` from the query `token`, passed to every unsubscribe `doorLog` (refusals included); `reason=no_one_click_field` (after any store reason) when a query token has no `List-Unsubscribe=One-Click` field; answers unchanged |
| `src/core/newsletter/door.test.ts` | `describe("one-click answers and the via= word (OB-420)")`: refusals row, window row, no-field row |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `originMismatch` ERE = signup + tester only (wrapper copy equal) |
| `src/core/run-notify-failure.ts` (+ test) | `DOOR_FAILED_CLAUSE` (retry sentence), `ORIGIN_MISMATCH_CLAUSE` (two forms) |
| `src/core/portal/journal-seam.test.ts`, `deploy/systemd/ai-digest-run.test.ts` | confirm/unsubscribe mismatch rows moved to the negative list |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions) | `expected [ …(4) ] to deeply equal [ …(4) ]` (refusal lines had no `via=`); `expected [ Array(1) ] to include 'portal: newsletter_unsubscribe=ok reason=no_one_click_field via=one_click'`; `portal: newsletter_confirm=refused reason=origin cause=mismatch: expected true to be false`; `expected 'Codzienny run…' to contain '`newsletter_unsubscribe=busy via=one_…'` |
| Vitest (sandbox off) | 251 files / 5119 tests (phase 4 baseline 251 / 5117, +0 files, +2 tests: one old row replaced by three) |
| lint + format:check, tsc, `pnpm build`, smoke 3100 | clean / OK |
| `install-ops.test.sh`, shellcheck | ALL PASSED / clean |
| E2E full suite (3102/3103) | 142 passed (baseline 142), no retry, no stray servers |
| Break 1: `via` always `page` (not from the query) | red: no-field row, refusal rows, one-click rows (13 rows). Meta: proves via comes from the query |
| Break 2: `confirm` back in the ERE | red: seam negative row and wrapper "spells the EREs of the fixtures verbatim" |
| Break 3: `via=` before `reason=` in `doorLog` | red in `door.test.ts` (7 rows). The seam tail rows stay green (EREs end `( |$)`), so the plan's claim for them is NOT made (row 5.6 notes it) |

## 4. Next command

`/10x-implement audit-batch-2026-12 phase 6`

## 5. Open

**Phases**: 6 Mail composition test, docs, follow-ups and seam sweep (impl).

**`[human]` rows (blocks: none)**: 1.10-1.13, 2.6, 2.7, 3.7, 4.6 (`[human-review]`: Caddy server paths unobserved), 4.7 (DESIGN-GAP), 5.8, 5.9 (`[human-review]`), 5.10 (DESIGN-GAP); later rows 6.9-6.11 as in the plan.

**Notes for later phases**: `ad-ops` tails `check:60`, `newsletter:18`; the `portal_url=` line adds one `run: mode=check` line (phase 6 seam sweep). Phase 6 `AGENTS.md` must state `via=` on refusals, `no_one_click_field` and the narrowed `origin_mismatch=` (signup and tester only) exactly.

**Carried risks**: Caddy paths unobserved; `send --confirm` during an in-flight send; `newsletter-missing` when every subscriber went `gone` mid-run; wrapper words reach the server only through `scripts/prod-reinstall-local.sh`; `AGENTS.md` still says `origin_mismatch=` counts four doors until phase 6.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Mixed phase: none.** `Driver: tdd` kept.
2. **`reason=no_one_click_field`**: appended after a store `reason=` (`reason=no_root reason=no_one_click_field`-style is avoided: joined as `<reason> reason=no_one_click_field`? no: the code joins with ` reason=`, so two `reason=` words can appear; accepted, rare). Would change: wanting a single reason word.
3. **Existing tests** that asserted no `via=` on refusals / the four-door mismatch were rewritten, not deleted (product reversal tagged `[human-review]` in rows 5.8, 5.9).
4. **Commit message** taken as proposed; type `feat`. Manual gate skipped.
