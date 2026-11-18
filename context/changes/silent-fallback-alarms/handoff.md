# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Phases 1 to 4 are done and committed (`e776019`, `74868a6`, `83ed3b4`, `4c7f54d`). Phase 4 made the Friday check and `ssh ad-ops status` report `ai-digest-manual.path` and an orphaned request (one fixture table for both parsers), added the three backup status keys, and swept the docs. Phase 5 (E2E of the manual way out) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms` |
| Commits | new, research, plan, merge, plan-review, Phase 1 (`e776019`), Phase 2 (`74868a6`), Phase 3 (`83ed3b4`), Phase 4 (`4c7f54d`), this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 15 (Phase 4: 4.1–4.7 ticked with sha; 4.8 `[reviewer]`, 4.9 `[reviewer]`, 4.10–4.12 `[human]` left; Phase 5 all) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/manual-fixtures.ts` | `MANUAL_PATH_FIXTURES` (11 rows) shared by both parsers |
| `deploy/systemd/ai-digest-run.sh` | `manual_path_line`, `NOT_PICKED_UP_SECONDS`, reason `manual-path`, header |
| `deploy/ops/ad-ops-root` | `manual_path_state`, `stamp_age`, `unit_word`; status keys `manual_path*`, `backup_timer`, `backup_ok_age`, `pull_ok_age`; dry-run only `AD_OPS_PULL_STAMP` |
| `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh` | new rows (systemctl stubs know the path unit; ad-ops stub is now `installSystemctl()`, restored after the `runs` test instead of deleted) |
| `deploy/README.md` §§ 15, 17 step 8, 18; `AGENTS.md`; the two archived follow-ups files | seam sweep; db-offsite-backup item 4 closed, S-08 item 7 amended |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| RED | wrapper: 13 assertion failures, e.g. `expected 'run: mode=check app_tag=0123456789abc…' to contain 'orphan=no\n'` (no manual_path line); ad-ops: 15 failures, e.g. `expected [ undefined, undefined, …(2) ] to deeply equal [ 'enabled', 'inactive', …(2) ]` |
| Deliberate breaks | (a) orphan-less non-enabled branch returns false: 55 wrapper rows red (quiet pre-setup rows); (b) age bound dropped (`> -1`): fresh-request and at-the-bound rows red; (c) word regex `.+`: planted row red; (d) `manual_path_state` skipped in `cmd_status`: ad-ops rows red (the wrapper run of (d) printed no result; the wrapper never calls `ad-ops-root`); each restored, `vitest run deploy` 741 passed |
| Meta-check | (a)–(c) run the real wrapper in dry-run with stubbed systemctl, so they prove the shell logic, not a test helper; (d) only proves the ad-ops fixtures bind that parser |
| lint / format / typecheck | green |
| unit (sandbox off) | baseline 158 files; now 158 files, 3084 tests (+27 vs 3057 after phase 3, 0 files); `prod-verify.test.ts` green unchanged |
| shellcheck v0.11.0 | clean (exit 0) |
| install-ops.test.sh (ubuntu:24.04) | ALL PASSED |
| build / smoke 3100 | green / `portal-local: ok`; port free |
| e2e | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-e2e silent-fallback-alarms phase 5`

## 5. Open

- `[reviewer]` 4.8, 4.9, 2.6, 3.7; `[visual]` 3.6; `[human]` 2.7, 4.10–4.12 as in the plan.
- Wrapper and `ad-ops-root` changes reach production only with the `[human]` reinstall of `deploy/` (runbook § 15); also copy `deploy/home/ai-digest-pull.sh` to the home device if it differs.
- No lessons file exists.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Commit set | planned files plus `install-ops.test.sh` and the two archived follow-ups | stage all | contract | unrelated dirty paths (none) |
| 2 | Manual gate / next-phase prompts | skipped, stopped after phase | wait | unattended run | none |
| 3 | Empty systemctl answer | `unknown` in both parsers (planted/invalid is `other`) | `other` for both | plan asks `unknown` when nothing is answered; install test accepts `[a-z0-9-]+` | none |
| 4 | Orphan in status when `manual/requests` is absent | `no` | `unknown` | pre-setup server must stay quiet | an owner wanting a distinct word |
| 5 | Orphan logic in bash twice (wrapper, ad-ops-root) | duplicated, bound in `NOT_PICKED_UP_SECONDS` | shared sourced file | root scripts source nothing from `$APP_DIR`; both are bound by one fixture table | a third consumer |
| 6 | Pull stamp owner in status | `ad-backup` (like the wrapper), `$EUID` in dry-run | skip owner | same validity rules as `stamp_line` | none |
| 7 | Commit message | `fix(...)` Polish | `test(...)` | production shell changed | none |
