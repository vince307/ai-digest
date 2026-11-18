<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: silent-fallback-alarms Implementation Plan

- **Plan**: context/changes/silent-fallback-alarms/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-18
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings (both fixed), 3 observations

Range reviewed: `git diff 4f65d5b...HEAD` (this change's commits after the merge of main at `787cc43`), code commits
`e776019`, `74868a6`, `83ed3b4`, `4c7f54d`, `1bb0ec4`. No `context/foundation/lessons.md` exists; no lesson applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after F1) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (after F2) |

## Suites (re-run in this step, observed)

| Suite | Result | Against the contract baseline (`4eebd99`) |
|---|---|---|
| `pnpm lint && pnpm format:check` | green | = |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | green | = |
| Vitest (sandbox disabled) | 158 files, 3084 tests passed | 158 files = 158 + 0 (new rows live in existing files) |
| `pnpm build` | green | = |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` | = |
| `pnpm exec playwright test` (3102/3103 free first) | 75 passed | 74 + 1 = 75 (Phase 5 way-out test) |
| shellcheck v0.11.0 (21 files, Docker) | clean | = |
| `install-ops.test.sh` in ubuntu:24.04 | `ALL PASSED` | = |

After the review fixes (docs and one comment): `pnpm build` green again (rebuilt after the E2E break), smoke 3100 ok,
`deploy/ops/ad-ops.test.ts` 171 passed, shellcheck of `deploy/ops/ad-ops-root` clean.

Deliberate breaks re-executed (each red, restored, `git diff` empty after):
- Phase 1 (tdd) (a): the cause walk in `describeDbError` (`src/core/portal/log.ts`) removed → red at
  `describeDbError cause identity > a StoreFault logs its cause's name and code` (1 failed / 11).
- Phase 2 (tdd) (a): the `settings=` grep in `daily_alerts` (`deploy/systemd/ai-digest-run.sh`) moved after
  `((rc == 1)) || return 0` → red at `settings=too_new with exit 0 alerts settings-store, exit 2, stamp still written …`.
- Phase 5 (e2e) (a): `not_picked_up` put back in `actionsDisabled` (`src/app/dashboard/manual-copy.ts`) → red at
  `expect(fetchButton(page)).toBeEnabled()` (Received: disabled) in the orphan test; the serial manual project stopped
  there (52 passed, 1 failed). Meta-check: the real wrapper and the real built portal are exercised, so each break proves
  the product rule, not a helper.

## Server format comparison (read-only, `ssh ad-ops status`, `ssh ad-ops runs`)

- `ssh ad-ops runs` prints `run: mode=check pull_ok=0h`, `backup_ok=0h`, `daily_ok=4h` and
  `timer=ai-digest-backup.timer enabled=enabled active=active`: the same `stamp_line` the daily run now calls with
  `MODE=daily`, so the daily `run: mode=daily pull_ok=<N>h` uses a proven format, and the backup timer word `enabled`
  matches the gate in `mode_daily`. Pull lines (`pull: list n=5` twice on 11-18, then `get`/`ack`) confirm the
  incident the slice answers.
- `ssh ad-ops status` on production (old `ad-ops-root`) ends at `portal_share_db=ok`: none of the seven new keys yet,
  as expected before the `[human]` reinstall (4.10–4.11). `prod-verify.sh` reads keys by name (`keys=(portal_chat …)`),
  so the new keys are ignored there; an old `ad-ops-root` with the new image prints nothing new (rollback quiet).
- The production `summarise` step output is not in the journal (`run:` lines only), so the `settings=` header format is
  proved by `run-summarise.ts` (`settings=${deps.settings.store}` last word) and the dry-run rows, not by the server.
- Production shows `portal: start … manual=mounted` and a served manual run, so the path unit exists; its words will
  first appear after the reinstall.

## Findings

### F1 — `manual_path_orphan=unknown` documented but never printed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `deploy/ops/ad-ops-root` `manual_path_state`; `AGENTS.md` (Commands, `ssh ad-ops status`); `deploy/README.md` § 18
- **Detail**: The plan contract and the docs said `manual_path_orphan=<yes|no|unknown>`; `manual_path_state` prints only
  `yes|no` (no spool or an unreadable spool is `no`), and `MANUAL_PATH_FIXTURES` pins `orphan: "no"` for the
  unit-not-found row. Readers following the docs would wait for a word that never comes.
- **Fix**: Docs and the `manual_path_state` comment now say `<yes|no>` (code is the tested truth).
- **Decision**: FIXED (`fix(silent-fallback-alarms): poprawki z przeglądu implementacji`)

### F2 — Stale „po 48 godzinach” pull sentence survived the seam sweep

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `deploy/README.md` § 17, paragraph „Kopia `usage.db`”
- **Detail**: Progress 4.6 says the sweep grep shows no stale „po 48 godzinach”, but the § 17 `usage.db` paragraph (named
  by the Phase 4 contract) still said the Friday check alarms on the pull stamp after 48 h; the Friday threshold is 72 h
  and the daily run now alarms `pull-stamp` at 30 h.
- **Fix**: Sentence now reads that the daily run alarms `pull-stamp` after 30 h (the Friday check after 72).
- **Decision**: FIXED (same commit)

### F3 — Two copies of the path-unit reader

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `deploy/systemd/ai-digest-run.sh` `manual_path_line`; `deploy/ops/ad-ops-root` `manual_path_state`, `unit_word`
- **Detail**: Same word rule and orphan scan written twice with different loop shapes (the root script runs under
  `set -euf -o pipefail`). Both are bound by `MANUAL_PATH_FIXTURES` in `deploy/manual-fixtures.ts`, and the repo already
  keeps such pairs (`read_proxy_file`, readiness parsers). Acceptable.
- **Fix**: None now.
- **Decision**: ACCEPTED

### F4 — Newest-first pick inverts S-08 follow-up 7 (documented)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: `deploy/systemd/ai-digest-run.sh` `mode_manual`; `tests/e2e/support/manual-pickup.ts` `pickup`, `pickupRunning`
- **Detail**: With two tabs the OLDER tab's request is now the dropped one. The archived follow-up 7 carries the added
  line; wrapper and fake pickup agree (`pickup-parity.test.ts`). Rollback (new image, old wrapper) costs one extra click,
  as the plan accepted.
- **Fix**: None; follow-up 7 stays open on its owner-report trigger.
- **Decision**: ACCEPTED

### F5 — Advisory stamp rule vs the Friday check

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: `deploy/systemd/ai-digest-run.sh` `only_advisory_reasons`, `mode_daily`
- **Detail**: Only `settings-store` and `pull-stamp` are advisory; any other reason (tested: `summarise-stopped,settings-store`)
  still withholds `last-daily-ok`, so the Friday `daily_ok` line keeps its meaning „the engine steps ran”. A stale pull
  marks the daily run alarmed in `runs.db` (plan Known risk F7). Consistent with the plan.
- **Fix**: None.
- **Decision**: ACCEPTED

## Reviewer rows

- 1.5 ticked: `describeDbError` emits only `NAME`/`CODE` of one cause level (URL-in-message row green); `settingsProps`
  passes `state.fault` only to `portalLog`; the retry loop exists only in `effectiveSummariseConfig` (`BUSY_RETRIES`).
- 2.6 ticked: `only_advisory_reasons` lists exactly `settings-store | pull-stamp`; the daily pull check is `systemctl
  is-enabled` + `stamp_line` (no image, no secret); the diff carries only the `<host>.<tailnet>` placeholder.
- 3.7 ticked: `requestManualRun` writes one empty file with `flag: "wx"` and never deletes or writes state;
  `manual-imports.test.ts` green in the full Vitest run.
- 4.8 ticked after F1/F2: wrapper header, `ad-ops-root` comments, runbook §§ 15, 17, 18 and AGENTS.md match the code.
- 5.5 ticked: role locators (`getByRole` button/status), no `waitForTimeout`, state through the product and the spool only.
- 4.9 left open for the ship step: `scripts/ci-local.sh --log <ship sha> ops-check` must show `::: shellcheck (21 files)`
  with no finding and end `ALL PASSED`.

No migration on any track in this slice (no file under any `*migrations/` changed). No hook bypass (`.claude/settings.json`
and `.claude/hooks/*` untouched since before the run; no `--no-verify`).

MERGE: CLEAR — all suites green (unit 158+0 files, e2e 74+1), breaks re-executed red, no critical, both warnings fixed in 2b6a5a2.
