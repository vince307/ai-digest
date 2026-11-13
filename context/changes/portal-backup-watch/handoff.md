# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-tdd` Phase 3 step: Phases 1 (`8b08a98`), 2 (`5319410`) and 3 (`498d222`) are committed, `change.md` is `implementing`. The next agent must not miss: Phase 4 is docs, follow-ups and the seam sweep (no production code), and row 1.5 (amd64 image smoke) is still open because of the environment.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | p1 `8b08a98`, handoff p1 `d171fc1`, p2 `5319410`, handoff p2 `36f4081`, p3 `feat(portal-backup-watch): ad-backup zostawia wynik na serwerze (p3)` (`498d222`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 19 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-backup` | `note()` helper (`logger -t ad-backup -- "pull: …" 2>/dev/null \|\| true`); `list` logs `pull: list n=<n>`; `get` without `exec` (`rc=$?`, logs `pull: get name=<name> rc=<rc>`, exits rc); `ack` steps guarded by `step_failed` (`pull: ack failed step=<mktemp\|chmod\|write\|mv>`, exit 3), success logs `pull: ack name=<name>`; `need_store` logs `pull: store missing verb=<verb>` |
| `deploy/ops/ad-ops-root` | `cmd_runs` adds `journalctl -t ad-backup --since -14d -o cat --no-pager`, filter `^pull: (list\|get\|ack\|store) `, last 10, printable, 300 chars; help text for `runs` updated |
| `deploy/ops/ad-backup.test.ts` | new describe "ad-backup result lines (journal tag ad-backup)" (8 tests incl. failing tar/mktemp/logger stubs) |
| `deploy/ops/ad-ops.test.ts` | argv list gains the ad-backup journalctl; new `runs` case for pull lines and rejected lines |
| `plan.md` | rows 3.1-3.6 ticked with `498d222` |

## 3. Verification

| Command | Result |
|---|---|
| RED (before code) | 10 failed, 172 passed in deploy/ops; first assertion: `AssertionError: expected [] to deeply equal [ Array(1) ]` (the `pull: list n=2` logger line absent); also `expected 1 to be 3` (ack mktemp step) and the `runs` argv list missing the ad-backup journalctl |
| `vitest run deploy/ops` after | 182 passed (3 files) |
| Break 1: `exec tar` restored | 2 red (get result line, failing tar rc), restored |
| Break 2: `2>/dev/null \|\| true` removed from the logger call | `a failing logger changes no verb's output or exit code` red, restored. Meta: proves logging cannot break a pull, not that the line is written (the line cases prove that) |
| Break 3: `runs` grep widened to `^(pull\|rejected)` | the pull-lines/rejected case red, restored. Meta: the stub's rejected line carries client-looking text, so it proves the filter, not the logger |
| install-ops container test (native arm64 ubuntu:24.04) | ends `ALL PASSED`, incl. the ad-backup and ad-ops runs PASS lines; no container of mine left |
| shellcheck (command from AGENTS.md) | exit 0 |
| Local gate | lint OK, format OK, typecheck OK, vitest 58 files passed (baseline 58, +0 files; 1353 tests, +10 vs p2), build OK, smoke 3100 OK. E2E skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-implement portal-backup-watch phase 4`

## 5. Open

- Row 1.5 un-ticked (amd64 emulation absent); `[reviewer]` rows 1.9-1.11, 2.6, 3.7, 3.8 (CI/review at ship).
- Phase 4: docs, follow-ups, seam sweep, then `[human]` rows 4.8-4.12.
- Unchanged: db-offsite-backup FU-1/FU-2/FU-4; portal-walking-skeleton § 4, § 6; audit-fixes-batch #8, #10.

## 6. Autonomous decisions

- Manual gate / commit message / next-phase prompts: committed the planned set only, took the proposed message (Polish), stopped after Phase 3. Would change: dirty unrelated paths (none existed).
- Driver stays `tdd`; no implementation pre-existed. The "failing logger" test was green before the code (the old shim only logged rejects with `|| true`); it is a guard, and Break 2 proves it goes red.
- `ack` step failure exits 3 and removes the temp file; `list` logs `n` computed from the validated names only. Would change: a plan wanting the temp file left.
- Help text of `ad-ops-root` for `runs` reworded to mention the pull lines.
