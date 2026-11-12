# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-tdd db-offsite-backup phase 3` step of run 2026-11-12-f01-f02: Phases 1–3 are committed (35d08bb, 9607bbb, c7bf340); Phases 4–5 are untouched. The next agent must not get this wrong: the Phase 3 installer now creates group/user `ad-backup`, `/opt/ai-digest/backups` (`root:ad-backup 750`) and `/var/lib/ad-backup`, so the wrapper's backup-mode exit 3 for a missing store is closed; Phase 4 (the Pi pull script) must call only `list`, `get <name>` and `ack <name>` and treat `ack`'s stdout `acked=<name>` as informational.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | identity, research, plan, plan review, `35d08bb` (p1), `9607bbb` (p2), `c7bf340` (feat, p3), then a docs commit with this handoff and the Progress shas |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`); 3.1–3.5 ticked, 3.6/3.7 are [reviewer] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-backup` | new forced command: verbs `list`, `get <name>`, `ack <name>`, `help`; char allowlist, max-2-words, exact name regex `^ai-digest-[0-9]{8}T[0-9]{6}Z$`, existing non-symlink dir; `logger -t ad-backup` + exit 2 on rejection; exit 3 store missing; `ack` writes `/var/lib/ad-backup/last-pull` via `mktemp` + `mv` (0644); no sudo; test hooks (`AD_BACKUP_STORE`, `AD_BACKUP_STATE`) only under `AD_BACKUP_DRY_RUN=1` |
| `deploy/ops/ad-backup.test.ts` | new, 48 tests: list, get (tar through `tar -t`, 20 rejection shapes), ack, help, refusals, hooks ignored outside dry-run |
| `deploy/ops/install-ops.sh` | group+user `ad-backup`, `~/.ssh` + empty `authorized_keys`, store (750 `root:ad-backup`), state dir, shim, drop-in `63-ai-digest-backup.conf` (same guard as the others; compares ops, root, ad-ops, ad-deploy before and after), note when `authorized_keys` is empty |
| `deploy/ops/install-ops.test.sh` | new ad-backup block (modes, sshd, no sudoers, `sudo -l`, `get` through the forced command piped to `tar -t`, `scp -t` refused, read-only store, `secrets.env` unreadable), `runs` also expects the backup timer line |
| `deploy/ops/ad-ops-root` | `cmd_runs` only: fourth timer `ai-digest-backup.timer`, `backup` in the journal mode grep; `deploy/ops/ad-ops.test.ts` updated for it |
| `scripts/ci-local.sh`, `.github/workflows/image.yml` | `deploy/ops/ad-backup` in both shellcheck file lists (`git grep -c` finds 1 in each) |
| `context/changes/db-offsite-backup/plan.md` | Progress 3.1–3.5 ticked with c7bf340 |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub shim `exit 99`, before implementation) | `vitest run deploy/ops`: 50 red (48 in `ad-backup.test.ts`, 2 in `ad-ops.test.ts` runs), other files green. First assertions: `AssertionError: expected 99 to be +0 // Object.is equality`, `expected 99 to be 2`, `expected 99 to be 3`; runs: `expected [ …(4) ] to deeply equal [ …(5) ]` (no `systemctl show ai-digest-backup.timer` line) |
| GREEN | `deploy/ops/ad-backup.test.ts` 48 pass; full Vitest 57 files / 1314 tests (baseline 56 / 1266: +1 file, +48 tests; the plan's "+3 files" was an estimate, only one new test file exists) |
| Break: name regex removed alone | red, 4 tests (the dir-existence check still refuses the rest: a second layer) |
| Break: name regex and dir/symlink check both removed | red, 17 tests |
| Break: `ack` without the name check | red, 7 tests |
| Break: sudoers rule for `ad-backup` (scratch copy of the installer, container) | red: `FAIL: a sudoers file mentions ad-backup`. Meta-check: only the container test catches it; the Vitest shim test cannot |
| Break: drop-in without `DisableForwarding yes` (container) | red: `FAIL: sshd -T for ad-backup lacks: disableforwarding yes` (the other no-forwarding lines remain, only the explicit assertion catches it) |
| Restored after each break | yes, `cmp` against a saved copy; scratch copies lived only in the scratchpad |
| shellcheck (AGENTS.md command plus `deploy/ops/ad-backup`) | exit 0 |
| `docker run … install-ops.test.sh` | three new `PASS: ad-backup …` lines, `PASS: second run: no changes`, `ALL PASSED` |
| Gate: lint, format:check, typegen+tsc, vitest, build, portal smoke 3100 | all OK; no stray process on 3100 |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd db-offsite-backup phase 4`

## 5. Open

- [reviewer] 3.6 `ad-backup` reads but cannot write or delete snapshots (container test shows `touch`, `rm -rf`, append refused), no sudoers file, no new secret; 3.7 (CI at ship) ops-check log has `PASS: second run: no changes` and `ALL PASSED`.
- The shim validates before looking at the store except `need_store`; for `get`/`ack` a missing store is exit 3, a bad or unknown name is exit 2.
- `ad-ops runs` now prints four timer lines; on a server that is not reinstalled the fourth reads `unknown`/missing, harmless.
- Closing note of the installer points at runbook § 17, which Phase 5 writes.
- `[human]` checklist (plan Progress 5.8–5.15) unchanged. Known risks F7/F8 unchanged. Follow-ups to be written in Phase 5.

## 6. Autonomous decisions

1. Manual gate / how to proceed / commit message prompts: committed the planned set only, stopped after Phase 3, took the proposed message. Would change: none.
2. Phase kept `Driver: tdd`; no driver redirect. Inline scaffolding (installer block, container-test block, CI lists, `cmd_runs`) written alongside the tests. Would change: none.
3. RED made assertion-first with a stub shim (`exit 99`), then replaced by the real one. Would change: none.
4. `ack` prints `acked=<name>` on stdout and writes the stamp 0644 so root's `stamp_line` (owner `ad-backup`) can read it. Would change: the Pi needing no output.
5. `list` and `get` use `find -type d` (symlinks never listed or served) plus an explicit non-symlink check. Would change: snapshots stored as symlinks (they are not).
6. Test hooks sit behind `AD_BACKUP_DRY_RUN=1` like `AD_OPS_DRY_RUN`; a test proves they are ignored without it. Would change: none.
