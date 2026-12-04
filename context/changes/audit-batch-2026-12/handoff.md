# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-tdd` step for phase 2 (OB-392, OB-403: `send --confirm`) is committed as `7c6b708` and its Automated rows 2.1-2.5 are ticked; phase 1 stays `f94858b`. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179), and phase 4 edits `mode_check`, `run-notify-failure.ts` and `ai-digest-run.test.ts` again after phase 1, so the phases run strictly in order.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits + `f94858b` (p1) + docs + `7c6b708` (p2) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (left as the plan-review step wrote it) |
| `## Progress` rows remaining | 41 (`grep -c '^- \[ \]' plan.md`): manual rows 1.10-1.13, 2.6, 2.7 and later phases |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-send.ts` | `runConfirm` (called first by `runSend` on `--confirm`, before `readMailConfig`), `USAGE` lists `--confirm`, the `uncertain:` line names both ways |
| `src/core/run-send.test.ts` | `describe("send --confirm (audit-batch-2026-12 p2)")`, 12 rows |
| `src/core/run-check-sent.test.ts` | `describe("check-sent after send --confirm …")` |
| `src/core/run-notify-failure.ts` (+ test) | `FRIDAY_SENTENCE["edition-uncertain"]` new sentence |
| `deploy/README.md` § 7, § 15 | the confirm paragraph after „Wydania (two-weekly-editions)”, the `edition-uncertain` hint |
| `context/changes/audit-batch-2026-12/plan.md` | rows 2.1-2.5 ticked with `7c6b708` |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions, not imports) | `expected [] to include 'send: week=2026-W46 edition=2026-W46-…'` (the `--confirm` path was absent: usage, no confirm line); `expected 2 to be 1`; `expected 'usage: send [--tuesday|<YYYY-Www-d>|<…' to contain '--confirm'` |
| Vitest (sandbox off) | 251 files / 5084 tests (phase 1 baseline 251 / 5071, +0 files, +13 tests); three old rows adapted to the new usage and refusal text |
| lint + format:check, tsc, `pnpm build`, `scripts/portal-local.sh smoke 3100` | clean / OK |
| E2E, docker `install-ops.test.sh` | skipped: `Full e2e in phase gate: no`; no `deploy/*.sh` or `deploy/ops` change in this phase (docs only) |
| Break 1: `markSent(label, deps.now())` | red: `expected { …(2) } to deeply equal { …(2) }` in the confirm row and the week-row row; restored. Meta: proves `sent_at` equals `send_started_at`, not the message text |
| Break 2: skip `mirror.sent` | red: `expected { sent_at: null, …(1) } to deeply equal …`, `expected null to be '2026-11-13T07:00:00.000Z'`; restored |
| Break 3: drop the `state !== "uncertain"` guard | red only for the `sent` row (`expected [ Array(1) ] to include 'send: week=…'`); the `unsent` row stays GREEN because the null `send_started_at` guard refuses it as well. Row 2.4 reworded to say so; the unsent half is covered by the null guard, not the state guard |

## 4. Next command

`/10x-tdd audit-batch-2026-12 phase 3`

## 5. Open

**Phases**: 3 List-run words (tdd, no) · 4 Served-URL check · 5 Doors and counters (e2e yes) · 6 Test, docs, seam sweep (impl). Phases 1, 2, 4 share `mode_check`, `run-notify-failure.ts`, `ai-digest-run.test.ts`: strictly in order.

**`[human]` rows (blocks: none)**: 1.10-1.13 (phase 1), 2.6 (`[human-review]` `--confirm` writes `sent_at = send_started_at`, so the list may still start by hand within 36 h; a legacy week is confirmable too), 2.7 (DESIGN-GAP `FRIDAY_SENTENCE["edition-uncertain"]`); later rows 3.7, 4.6, 4.7, 5.8-5.10, 6.9-6.11 as in the plan.

**Notes for later phases**: the docker stub names a step by its first engine argument (`STUB_OUT_newsletter`); phase 4 adds 15 s to the check budget comment (670 s). Phase 5 still decides `reason=no_one_click_field`.

**Carried risks**: Caddy paths unobserved (phase 4); `send --confirm` during an in-flight send (documented: run it only while no Friday/Tuesday unit is active; not enforced); `newsletter-missing` when every subscriber went `gone` mid-run. Phases 1 and 2 reach the server only through `scripts/prod-reinstall-local.sh` after the deploy.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Mixed phase: none.** The whole of phase 2 was TDD'd; docs (runbook) were inline scaffolding with no red of their own. `Driver: tdd` kept. Would change: none.
2. **`--confirm` is handled first in `runSend`** (own function `runConfirm`), so no mail variable is read; it reuses `editionSendState`/`legacyState`, one `.immediate()` transaction on `ai-digest.db` with the `editions.db` write first, then the week mirror (the order of the normal sent branch). Rejected: a new store method (`markSent` plus the mirror suffice). Would change: a need for a guard inside the store itself.
3. **Break 3 meta** recorded in §3: the unsent refusal is doubly guarded; row 2.4 reworded rather than ticked as claimed.
4. **Commit message** taken as proposed; type `feat`. Manual-confirmation gate skipped: manual rows are listed in §5.
