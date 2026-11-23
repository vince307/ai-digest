<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: wrapper-alarm-gaps Implementation Plan

- **Plan**: context/changes/wrapper-alarm-gaps/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-23
- **Verdict**: APPROVED (after the two warning fixes in `0942c1a`)
- **Findings**: 0 critical, 2 warnings (both fixed), 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (F1 fixed) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS (F2 fixed) |
| Success Criteria | PASS |

Range reviewed: `a3d0cd7..ca86cf5` (P1 `83dbebe`, P2 `9b081eb`, P3 `eec15cc`, P4 `829337c`, P5 `fdb9917`), plus the
review fix `0942c1a`. Every planned file is in the diff and no unplanned code file is (only `deploy/manual-fixtures.ts`
gained the optional `systemctlUnknown` field, needed by the P4 fixture row). `Dockerfile` and `.dockerignore` are unchanged; the
only non-test `src/core`/`src/lib` import of `deploy/` stays `src/core/manual/status.ts`.

## Seam checks (step prompt)

- **Reason sets and mail sentences**: the bash `only_advisory_reasons` case is `settings-store | pull-stamp | settings-lost |
  systemctl-unknown | backup-stamp`, and `ADVISORY_REASONS` lists the same five; each has an `ADVISORY_SENTENCE`. The test
  that reads the real script enforces this. `FRIDAY_SENTENCE` covers `recipients-store|-rejected|-ignored`. The check reasons
  (`settings-store-repeat`, `systemctl-unknown`) fall under the check `INTRO`, which already points at the `run: mode=check` lines.
- **Advisory vs alarm**: in the daily run, `settings-lost`, `systemctl-unknown` and `backup-stamp` are advisory (exit 2,
  stamp written). In the check, `settings-store-repeat` and `systemctl-unknown` are alarms (see F3 for the shared names). On
  Friday, `mode_friday` now raises `WORST` to 1 whenever `RUN_REASONS` is set.
- **Stamp lifecycles**:
  - On a fresh install no stamp exists. The check prints nothing for a missing `settings-store-since`, and Friday is quiet
    without the marker and without `settings.db`.
  - `settings-store-since` is cleared by an `ok|absent` night that has no reason.
  - `recipients-configured` is cleared by a clean `recipients=env` run.
  - `settings-configured` is cleared only by hand, as runbook § 15 says (owner row 5.7).
- **Fixture EREs** (`deploy/engine-line-fixtures.ts`): the `*_PREVIOUS` EREs still match the new image's lines, the rows
  cover `settings_retry=` and the `store=… | tail` forms, `SENT_REJECTED_ERE` matches `sent` lines that carry
  `list_missed=` and `rejected_idx=`, and the new EREs match the old lines.
- **Privacy**: the `settings_fault=`/`store_fault=` word passes `^[A-Za-z][A-Za-z0-9_]{0,40}( [A-Z][A-Z0-9_]{0,40})?$`
  before only its last token is printed. `rejected_idx` holds positions only. The diff has no address except the
  `.invalid` test fixtures.

## Findings

### F1 — AGENTS.md said the CLI test-mail never falls back (contradicts OB-244)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md (Settings line; Commands `pnpm run send`, `pnpm run test-mail`)
- **Detail**: Phase 5 wrote „The CLI `test-mail` never falls back to `MAIL_TO` on a store fault”, but
  `src/core/settings/test-mail.ts` `sendTestMail` (`cliFallback`) does exactly that, and `run-test-mail.ts` prints
  `store=<w>`. The `send` command line also omitted `no_root` and the new `sent` fields.
- **Fix**: rewrite the sentence and add `no_root` and the `list_missed=`/`rejected_idx=` order to the Commands lines.
- **Decision**: FIXED in `0942c1a` (`validate-rule-files.sh` PASS, 28 files, 0 missing)

### F2 — Duplicated stamp writer in friday_alerts

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `friday_alerts` (marker write) vs `write_stamp`
- **Detail**: P2 inlined a mktemp + printf + mv copy, and P3 then added `write_stamp` with the same body. Two copies
  would drift apart.
- **Fix**: `write_stamp "$marker"`.
- **Decision**: FIXED in `0942c1a`. Re-verified: deploy Vitest 8 files / 743 tests green and shellcheck clean. A deliberate
  break (the marker write replaced by `:`) turned „recipients=data writes the marker …” red; the script was restored.

### F3 — Same token, two classifications by mode

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `mode_daily` / `mode_check`; src/core/run-notify-failure.ts `ADVISORY_REASONS`
- **Detail**: `backup-stamp` (check 48 h alarm, daily 30 h advisory) and `systemctl-unknown` (check alarm, daily advisory)
  use one name in two modes. This is correct, because `ADVISORY_REASONS` is consulted only for `ai-digest-daily.service`
  exit 2 and `runs.db` keeps the mode. A future reader of `reasons=` must read it together with the mode.
- **Fix**: none needed; the runbook § 15 sentence already states both roles.
- **Decision**: RECORDED

### F4 — `mv -f` onto a symlinked directory

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `write_stamp`
- **Detail**: `mv -f tmp target` replaces a symlinked file, but GNU `mv` moves the file into the directory when `target`
  links to one. The existing `last-daily-ok` writer has the same behaviour. `$APP_DIR` is root-owned, so only root can
  plant such a link. Row 2.9 passes: the markers are never read through a link (`-L` guards, and `stamp_line` refuses
  links) and they hold only an epoch.
- **Fix**: `mv -fT` for every stamp writer (follow-up with a `Trigger:`).
- **Decision**: RECORDED → follow-ups/review-fixes.md

### F5 — CLI test-mail tail after a fallback then a transport failure

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-test-mail.ts `runTestMail`
- **Detail**: In this case the line has one tail and it names the transport fault. `store=<word>` stays on the line, but
  the store's code is lost.
- **Fix**: follow-up with a `Trigger:`.
- **Decision**: RECORDED → follow-ups/review-fixes.md

### F6 — First morning after the backup timer is enabled

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: deploy/systemd/ai-digest-run.sh `mode_daily` (`backup_ok` probe)
- **Detail**: If the timer is enabled after 03:30 and before the 05:00 daily run, that morning prints `backup_ok=missing`
  and sends an advisory „ostrzeżenie”. The `pull_ok` probe has always behaved this way, and the backup timer is already
  enabled in production.
- **Fix**: none.
- **Decision**: RECORDED

## Success criteria re-run (this step, sandbox disabled)

| Check | Result |
|---|---|
| lint + format:check | clean |
| typegen + tsc | clean |
| Vitest full | 183 files / 3451 tests = baseline 183 / 3391 + 0 files / +60 tests |
| build, smoke 3100 | green (`portal-local: ok`) |
| E2E full | 109 passed = baseline 109 + 0 (no phase ran it) |
| Engine image build + `scripts/image-smoke.sh ai-digest:local` | exit 0; all PASS lines, among them `PASS: usage track in the image` and `PASS: backup in the image: settings.db snapshotted when present`; ends `ALL PASSED` |
| shellcheck (AGENTS.md file set) | exit 0, no finding |
| install-ops.test.sh (ubuntu:24.04) | `ALL PASSED` |
| Import guard | only `src/core/manual/status.ts`; no Dockerfile/.dockerignore diff |
| Deliberate break 1 (P2 tdd RED) | `mode_friday` WORST raise removed → „a pre-S-09 sent line with settings.db present records recipients-ignored, exit 1, alert=yes” red (`expected 0 to be greater than or equal to 1`); restored |
| Deliberate break 2 (F2 fix) | marker write → `:` → marker row red; restored |

## Manual rows

- 1.6 [reviewer] ticked: `run-test-mail.ts` builds its tail with `describeDbError` only. The portal path
  (`source: "portal"`) returns the same `refused/store` with no `store`/`storeFault` fields.
- 2.9 [reviewer] ticked: see F4. The markers hold an epoch, `-L` guards apply, and `rejected_idx` holds positions only.
- 3.7 [reviewer] ticked: `settings_fault=` prints one validated token, and the header word goes through
  `BASH_REMATCH[1]` `[a-z_]{1,20}`.
- 5.3 [reviewer] ticked after F1: each new token, line word and stamp is in README § 15 and AGENTS.md. No
  `alert=no reasons=recipients-store` remains, and no address, host or tailnet name appears.
- 5.4 [reviewer] (CI at ship) left open: it names jobs `image` (`scripts/image-smoke.sh` PASS lines incl.
  `PASS: usage track in the image`) and `ops-check` (shellcheck clean, `ALL PASSED`).
- `[human]` 2.8, 3.6, 4.6, 4.7, 5.5, 5.6, 5.7 left open.

MERGE: CLEAR — no open critical, all automated criteria met, every suite green (unit 3451, e2e 109, image smoke ALL PASSED); two warnings fixed in 0942c1a
