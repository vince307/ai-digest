# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-tdd db-offsite-backup phase 4` step of run 2026-11-12-f01-f02: Phases 1–4 are committed (35d08bb, 9607bbb, c7bf340, 93fdf98); Phase 5 is untouched. The next agent must not get this wrong: Phase 4 added `deploy/home/` (script, service, timer, test) and it is already covered by the `deploy/*.sh` shellcheck globs in `scripts/ci-local.sh` and `image.yml` (git pathspec and bash `case` let `*` cross `/`); the AGENTS.md shellcheck command and Structure text are Phase 5's job.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | identity, research, plan, plan review, `35d08bb` (p1), `9607bbb` (p2), `c7bf340` (p3), `93fdf98` (feat, p4), then a docs commit with this handoff and the Progress shas |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`); 4.1–4.5 ticked, 4.6 is [reviewer] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/home/ai-digest-pull.sh` | bash 3.2 pull script: `ssh ai-digest-backup list/get/ack` only; names filtered by `^ai-digest-[0-9]{8}T[0-9]{6}Z$`; tar listing checked (every path `<name>` or `<name>/…` in a safe charset, no `..`, entry types only `-`/`d`), extract into `<name>.partial`, then SHA256SUMS line shape, file set equals listed set, `sha256sum`/`shasum -a 256 -c`, rename; prune to 30 (only `ai-digest-*Z` dirs); ack newest held; exit 0/1/2/3; `AI_DIGEST_PULL_DIR` default `$HOME/ai-digest-backups` |
| `deploy/home/ai-digest-pull.service`, `.timer` | oneshot (`ExecStart=%h/ai-digest-pull.sh`, no `User=`, After/Wants `network-online.target tailscaled.service`); timer 04:15 daily `Persistent=true` |
| `deploy/home/ai-digest-pull.test.ts` | new, 13 tests: 10 behaviour (fetch+ack, no refetch, checksum mismatch, extra file, symlink, path outside, ssh down exit 3, retention 30, bad list name, usage) and 3 static unit/script checks |
| `context/changes/db-offsite-backup/plan.md` | Progress 4.1–4.5 ticked with 93fdf98 |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub script `exit 0`, empty unit files) | `vitest run deploy/home`: 12 red, 1 passed. First assertions: `AssertionError: expected '' to contain 'pull: name=ai-digest-20261110T023000Z…'`, `expected +0 to be 1`, `expected +0 to be 3`, `expected [ 'ai-digest-20261001T023000Z', …(30) ] to have a length of 30 but got 31` |
| GREEN | 13 pass; full Vitest 58 files / 1327 tests (baseline 57 / 1314: +1 file, +13 tests; the plan's "+4 files" was an estimate) |
| Break: sha `-c` line replaced by `true` | red, 1 test (checksum mismatch). Meta-check: the extra-file and set-comparison layers stay green, so only the mismatch test proves the checksum |
| Break: symlink type check removed | red, 1 test (symlink). Meta-check: the fixture tar lists an `l` entry (asserted in the test) and the SHA256SUMS file-set check ignores symlinks (`find -type f`), so the type check is the only guard |
| Break: `ack` inserted before verification | red, 5 tests (acked lists differ; the unreachable and reject tests catch the stray ack) |
| Restored after each break | yes, `cmp` against a saved copy |
| shellcheck v0.11.0 on `deploy/*.sh` + `deploy/ops/ad-backup` | exit 0 (after fixing SC2318, SC2329) |
| Gate: lint, format:check, typegen+tsc, vitest, build, portal smoke 3100 | all OK |
| Gate container run of the pull test | not run here: it happens in `ci-local` at ship (row 4.2 says so) |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-implement db-offsite-backup phase 5`

## 5. Open

- [reviewer] 4.6 script needs no root (no sudo, unprivileged unit, grep test), holds no address, acks only after a verified copy was renamed into place.
- AGENTS.md shellcheck command (git ls-files patterns) is updated in Phase 5; no new CI list entry was needed for `deploy/home/*.sh`.
- Fixture caveat: the fake ssh in the test serves tars from files; the real forced command (`ad-backup get`) is tested in Phase 3.
- Pull script not run anywhere real; the unit file uses `%h/ai-digest-pull.sh` (install location is a Phase 5 runbook choice: Pi user home).
- `[human]` rows 5.8–5.15 unchanged. Known risks F7/F8 unchanged. Follow-ups to be written in Phase 5.

## 6. Autonomous decisions

1. Manual gate / how to proceed / commit message prompts: committed the planned set only, stopped after Phase 4, took the proposed message. Would change: none.
2. Phase kept `Driver: tdd`, no redirect; units written inline beside the tests. Would change: none.
3. RED via a stub script (`exit 0`) and empty unit files so failures are assertions. Would change: none.
4. Rejected snapshots do not block acking an older verified newest-held snapshot (exit 1 still reports the rejection). Would change: the server wanting `pull_ok` only when the newest server snapshot is held.
5. `ack` failure exits 3 after printing the summary line; `get` exit 255 aborts with exit 3, other `get` failures reject that snapshot. Would change: none.
6. Row 4.2 ticked with the Mac run only; the container run is ci-local at ship. Would change: reviewer wanting it earlier.
