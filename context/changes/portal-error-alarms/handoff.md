# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-tdd` Phase 5 step of run `2026-11-23-audit-fixes-2`. Phases 1 (`d77d3ca`), 2 (`b186896`), 3 (`46507c4`), 4 (`8be908a`) and 5 (`49d4dde`) are committed. Phase 6 (e2e: share skew notice, stream cut, poll http_502 once) must not get wrong: keep every existing selector, import only from `tests/e2e/support/test.ts`, reach no internet; `deploy/` changed in Phase 5 (reinstall after deploy, never Friday 05:00-09:15 Warsaw).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phase 1 `d77d3ca`, Phase 2 `b186896`, Phase 3 `46507c4`, Phase 4 `8be908a`, Phase 5 `49d4dde`, plus docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | Phase 1: 1.7 `[reviewer]`; Phase 2: 2.7 `[reviewer]`; Phase 3: 3.6 `[reviewer]`; Phase 4: 4.5 `[human]`, 4.6-4.8 `[visual]`; Phase 5: 5.9, 5.10, 5.13-5.15 `[human]`, 5.11, 5.12 `[reviewer]`; Phase 6 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `portal_errors_line` (24 h journal read, `timeout 20`, rc captured; `unknown` on failure), constants `PORTAL_*_MAX`, `portal-errors` in `only_advisory_reasons`, called before the `alert=` line in `mode_daily` |
| `deploy/engine-line-fixtures.ts` | `PORTAL_ERROR_EREs` (four EREs, spelled as the script) |
| `src/core/run-notify-failure.ts` | `ADVISORY_REASONS` + `ADVISORY_SENTENCE["portal-errors"]` (DESIGN-GAP) |
| `deploy/ops/ad-ops-root` `cmd_runs` | `-o short-iso`, one `NORM` sed, `$TS` on every anchor, `chat_fake=` allow-listed, `cut -c1-330` |
| `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `src/core/run-notify-failure.test.ts`, `src/core/portal/journal-seam.test.ts` | new/updated rows (the `journalctl` stub in ad-ops tests prefixes output via the `isoJournal` flag) |
| `deploy/README.md` (§§ 13, 15, 16, runs line), `AGENTS.md`, `change.md`, `follow-ups/review-fixes.md` | runbook, guide, DESIGN-GAP note, closed/re-deferred follow-ups (5 `Trigger:` lines) |

## 3. Verification

| Command / check | Result |
|---|---|
| RED observed | wrapper: `expected '' to be 'run: mode=daily portal_errors=0 clien…'` (10 rows red) ; `ad-ops runs`: `expected 'timer=ai-digest-daily.timer enabled=e…' to contain '2026-11-13T05:00:00+0100 run: mode=da…'` (19 rows red). Seam rows and the mail row went green on first run (they pin existing portal code against new EREs / a new array entry; no red was possible) |
| Deliberate breaks | (a) owner ERE widened to `caller=[a-z]+`: anon row red (`expected 'run: mode=daily portal_errors=0 clien…' to be …`) and the verbatim-ERE row red; (b) `^run: mode=` unprefixed: 8 `runs` rows red; (c) `portal-errors` removed from `ADVISORY_REASONS` only: 4 sync/mail rows red. All restored. Meta-check: (b) runs the real `ad-ops-root` over a stubbed `short-iso` journal, so it proves the anchors, not the fixture; (a) proves the grep of the real script via a stubbed journal; (c) proves the case list vs the TS set |
| Full Vitest (sandbox disabled) | 191 files / 3557 tests = Phase 4 190 / 3534 + 1 file / +23 tests (baseline 183 / 3451) |
| lint, format:check, typegen, tsc | clean (one unused-variable lint warning fixed) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| shellcheck (AGENTS.md file set, Docker) | clean (SC=0, rerun on `deploy/*.sh` + `ad-ops-root` after the last comment edit) |
| `install-ops.test.sh` (Docker) | `ALL PASSED` |
| `validate-rule-files.sh` | PASS (28 files, 0 missing) |
| Seam-sweep greps | every new word hits README and its printing file; 5 `Trigger:` lines |
| Playwright | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-e2e portal-error-alarms phase 6`

## 5. Open

- Manual: 1.7, 2.7, 3.6, 5.11, 5.12, 6.4 `[reviewer]`; 4.6-4.8 `[visual]`; 4.5, 5.9, 5.10, 5.13-5.15 `[human]`.
- Image smoke build-id/reporter PASS lines still need an image build (impl-review, `scripts/image-smoke.sh`).
- After deploy: reinstall `deploy/` (runbook § 15), outside Friday 05:00-09:15 Warsaw; between deploy and reinstall no counter and no times.
- Known risks F6 (network reasons count toward 5), F7, F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Exec mode and gates | TDD the testable part, runbook/AGENTS.md inline; manual gate, commit message and next-phase prompts decided in place, stop after Phase 5 | AskUserQuestion | contract rule 1 | - |
| 2 | ad-ops test prefixing | a `isoJournal` flag makes the `journalctl` stub prefix every line (`+0100` with `[42]`; `ad-backup` `+01:00` without pid); rows compare the stripped output, prefix rows read the raw one | hand-prefixing ~25 stubs | same coverage, smaller diff | - |
| 3 | `cmd_runs` cut | 330 over the whole line, so the message keeps up to 305-306 (test pins max 330) | cut after stripping the prefix | plan says `cut -c1-330` | owner wanting exactly 300 |
| 4 | Runbook placement | counter and fields in § 16 (the mail sentence points there), reinstall note in § 15, build arg in § 13 | everything in § 15 | plan Contract; `ADVISORY_SENTENCE` cites § 16 | - |
