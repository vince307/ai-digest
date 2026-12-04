# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-tdd` step for phase 1 wrote this handoff: phase 1 (OB-426, OB-417, OB-431) is committed as `f94858b` and its Automated rows are ticked. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179), and phases 2 and 4 edit `mode_check`, `run-notify-failure.ts` and `ai-digest-run.test.ts` again, so they run strictly in order; the new `newsletter-check` step's exit must stay outside `WORST` (save/restore in `mode_check`).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits earlier + `f94858b` (phase 1) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not yet set by this step (left as the plan-review step wrote it) |
| `## Progress` rows remaining | 46 (`grep -c '^- \[ \]' plan.md`): phase 1 keeps the four manual rows 1.10-1.13 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/newsletter-sends.ts` (+ test) | `withNewsletterSendsRead`, `deliveryRowCount` (read-only opener, never creates) |
| `src/core/db/newsletter.ts` | `confirmedCountAtOrBefore` |
| `src/core/db/editions.ts` (+ test) | `withEditionsRead` keeps the fault `code` |
| `src/core/newsletter/check.ts` (+ `check.test.ts`) | `runCheck`: the `newsletter check` question |
| `src/core/run-newsletter.ts` (+ test) | `check` subcommand, `USAGE` ends `| send | check` |
| `deploy/engine-line-fixtures.ts` | `NEWSLETTER_CHECK_ERE`, `NEWSLETTER_CHECK_PREDATES_ERE` |
| `deploy/systemd/ai-digest-run.sh` (+ test) | wrapper copies, `check_alerts <step>`, step `newsletter-check` in `mode_check` with WORST save/restore, budget comment |
| `deploy/systemd/ai-digest-check.service`, `units.test.ts` | `TimeoutStartSec=13min` |
| `src/core/run-notify-failure.ts` (+ test) | `CHECK_SENTENCE`, list hint in `FRIDAY_SENTENCE["send-error"|"send-not-built"]`, the check mail uses `CHECK_SENTENCE` |
| `deploy/README.md` § 15 | runbook: `newsletter-start` behaviour, `newsletter_check=`, `newsletter-missing`, 655 s / 13min |
| `context/changes/audit-batch-2026-12/plan.md` | rows 1.1-1.9 ticked with `f94858b` |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions, not imports) | `newsletter-sends.test.ts`: `expected { ok: false, state: 'unavailable' } to deeply equal { ok: false, state: 'busy', … }`; `check.test.ts`: `AssertionError: expected [] to deeply equal [ Array(1) ]` (stub `runCheck` printed nothing); `ai-digest-run.test.ts`: `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check newsletter_check=missing…'`; `units.test.ts`: `expected [ '11min' ] to deeply equal [ '13min' ]`; `run-notify-failure.test.ts`: `expected 'Piątkowy run … to contain 'Po ręcznym `send` uruchom listę…'` |
| Vitest (sandbox off) | 251 files / 5071 tests (baseline 250 / 5041, +1 file, +30 tests); three existing check-step lists and one `editions.test.ts` row adapted |
| lint + format:check, tsc | clean |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK |
| `install-ops.test.sh` (docker) | ALL PASSED |
| shellcheck (AGENTS.md command) | clean |
| E2E | skipped: phase 1 says `Full e2e in phase gate: no` |
| Break 1: `withNewsletterSendsRead` opens the writer | red: `expected { ok: true, value: 1 } to deeply equal { ok: false, state: 'none' }`; restored. Meta: the red is the `none` answer; creation of the file would also fail the `existsSync` line of the same test, but that line was not reached, so the break proves the answer, not the file creation on its own |
| Break 2: `predates` calls `check_fail newsletter-missing` | red (predates row, previous-image row); restored |
| Break 3: `newsletter-missing` key renamed in `CHECK_SENTENCE` (the `check_fail` stays) | red: mail row and key-subset test (the renamed key has no `check_fail`; one rename covers both halves); restored |
| Break 4: `TimeoutStartSec=11min` | red: `expected [ '11min' ] to deeply equal [ '13min' ]`; restored |

## 4. Next command

`/10x-tdd audit-batch-2026-12 phase 2`

## 5. Open

**Phases**: 2 Uncertain editions (tdd, no) · 3 List-run words · 4 Served-URL check · 5 Doors and counters (e2e yes) · 6 Test, docs, seam sweep (impl). Phases 1, 2, 4 share `mode_check`, `run-notify-failure.ts`, `ai-digest-run.test.ts`: strictly in order.

**`[human]` rows (blocks: none)**: 1.10 (`[human-review]` new reason `newsletter-missing`), 1.11 (list hint in the two Friday sentences), 1.12 (`CHECK_SENTENCE["newsletter-missing"|"edition-orphaned"]`), 1.13 `[reviewer]` (runbook § 15 and the budget comment); later rows 1.x/2.6, 2.7, 3.7, 4.6, 4.7, 5.8-5.10, 6.9-6.11 as in the plan.

**Notes for later phases**: the docker stub names a step by its first engine argument, so `newsletter-check` is `STUB_OUT_newsletter` / `STUB_EXIT_newsletter` and shares them with the list unit; phase 4 adds its 15 s to the budget comment (670 s). `withReadPass` for the sends store logs the head `newsletter_sends_db=error` (not a `portalLog` word; the full suite incl. the emitter scan is green). Phase 5 still decides `reason=no_one_click_field`.

**Carried risks**: Caddy paths unobserved (phase 4); `send --confirm` during an in-flight send (phase 2); `newsletter-missing` when every subscriber went `gone` mid-run. Phase 1 reaches the server only through `scripts/prod-reinstall-local.sh` after the deploy.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Mixed phase, `Driver: tdd` kept.** TDD'd: sends opener, `runCheck`, wrapper step and parsing, sentences, units pin. Done inline as scaffolding (no red of its own): the `mode_check` budget comment, runbook § 15 wording, the unit file value (its test went red first). Would change: none.
2. **`check_alerts` now takes the step name** (`check_alerts "$name"`); the `newsletter-check` branch returns before touching `CHECK_ORPHANED`. Rejected: a second hook in `step`. Would change: none.
3. **`runCheck` is synchronous and lives in `src/core/newsletter/check.ts`**, importing `LIST_STALE_MS` from `deliver.ts` (the one window constant). Rejected: a copy of 36 h. Would change: a lighter import graph if `deliver.ts` ever drags a heavy module into the check.
4. **Existing check-mode tests adapted** (the step list gains `newsletter` / `newsletter-check`, `withEditionsRead` now carries `code`): a consequence of the plan, not a behaviour change of the old rows.
5. **Commit message** taken as proposed; type `feat` because production code dominates. Manual-confirmation gate skipped: the manual rows are listed in §5.
