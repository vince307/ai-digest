# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-implement manual-run-with-log phase 2` (run 2026-11-17-landing-obs-s07-s08). Phases 1 and 2 are committed; phases 3–5 are untouched. Phase 2 wired the units, installer, portal mounts, `ssh ad-ops runs` and runbook § 18; nothing was installed or enabled anywhere.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | docs commits + merge `5f16481` + phase 1 `0f3ff80` + phase 2 `e303d23` (`feat(manual-run-with-log): … (p2)`) + a docs commit with the sha suffixes and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`); phase 2 rows 2.1–2.5 ticked; 2.6, 2.7 `[reviewer]`, 2.8, 2.9 `[human]` |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-manual.path`, `ai-digest-manual.service` | New pair: `DirectoryNotEmpty=/opt/ai-digest/manual/requests`, `TriggerLimitIntervalSec=60`, `TriggerLimitBurst=5`, `WantedBy=paths.target`; oneshot `ai-digest-run manual`, no `SuccessExitStatus=`, `TimeoutStartSec=25min`, `OnFailure` alert |
| `deploy/ops/install-ops.sh` | `UNITS` has twelve entries; creates `manual/` (root 755), `manual/requests` (1000:1000 700), `manual/state` (root 755); `ensure_dir` now accepts a numeric `uid:gid` as the owner (uid 1000 has a name on some hosts) |
| `deploy/ops/install-ops.test.sh` | Unit list and `systemd-analyze verify` list gain the pair; owner checks (numeric for requests); three `PASS: manual intake: …` cases on real `flock`, `find`, `rm`, stub `docker`/`systemctl` |
| `deploy/systemd/ai-digest-run.sh` | `PORTAL_FLAGS` gains `-e AI_DIGEST_MANUAL_DIR=/srv/manual` (appended last); `mode_portal` mounts `manual:/srv/manual:ro` and `manual/requests:/srv/manual/requests` only for a root-owned real `manual/` with a real `requests/` (symlinked `manual/` is exit 3); start line `portal: start tag=<sha> manual=<mounted\|absent>` |
| `scripts/image-smoke.sh` | `portal_flags` parity, a manual mount tree, `PASS: portal manual requests writable, state read-only` (not run locally, see §3) |
| `deploy/ops/ad-ops-root` | `manual:10` tail; heads `manual_request` and `run_active=`; `docker: Error response from daemon` exact head, any other `docker:` line is `docker: other` |
| `deploy/systemd/units.test.ts`, `ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts` | Twelve units, manual pair keys; four mount-variant cases; manual tail, heads and docker cases |
| `deploy/README.md` | New § 18; § 15 and the file table list the pair; § 16 step 5 stale root-write sentence corrected; installer unit count twelve |
| `context/archive/…/follow-ups/review-fixes.md` (three files) | One closing line each: run-and-source-status #8, portal-audit-fixes F4, portal-backup-watch #4 |

## 3. Verification

| Command | Result |
|---|---|
| install-ops container test (ubuntu:24.04, sandbox off) | `ALL PASSED`; `PASS: systemd units installed and verified`, `PASS: manual intake: real flock refuses while the lock is held`, `…hostile entries removed, nothing followed`, `…schedule unknown without systemd`, `PASS: timers not enabled by the installer` |
| `vitest run deploy scripts` | 25 files, 1093 passed |
| Shellcheck v0.11.0 over the AGENTS.md list | rc 0 |
| Full suite (sandbox off) | 150 files, 2933 passed (P1 2926 + 7: 4 mount, 2 ad-ops, 1 units; main baseline 2852 + 2 skipped before later docker-space tests) |
| lint / format / typecheck / build / smoke 3100 | all OK; port 3100 free afterwards |
| E2E | skipped: the phase says `Full e2e in phase gate: no`; impl-review and CI run the full suite |
| Image smoke | not run locally (needs `docker build` of the image; the `image` CI job at ship proves `PASS: portal manual requests writable, state read-only`); only the portal_flags parity and the static checks ran |
| Break 1 (installer creates `requests/` as root:root) | container red: `FAIL: manual/requests mode/owner`; restored. Meta-check: it fails at the owner check, before the intake cases, as the plan asks |
| Break 2 (`TriggerLimitBurst` removed from the path unit) | `units.test.ts` red: `expected [] to deeply equal [ '5' ]`; restored |
| Break 3 (`flock -n` to `flock` in `lock_nowait`) | container red: `FAIL: manual intake waited 29s for the lock (flock -n expected)`; restored. Meta-check: the case fails by the real `flock` waiting out the holder (the 2 s bound), not by a stub |
| Hooks | no output to fix at the commit |

## 4. Next command

`/10x-tdd manual-run-with-log phase 3`

## 5. Open

- **`[reviewer]` 2.6, 2.7** (not mine). 2.7 needs `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` and `image` at ship; the image smoke edit has never run (see §3).
- **`[human]` 2.8, 2.9**: reinstall `deploy/`, check owners, `systemctl enable --now ai-digest-manual.path`; `systemctl show --timestamp=unix -P NextElapseUSecRealtime ai-digest-daily.timer` must print `@<epoch>` and `systemd-analyze verify` must accept the `TriggerLimit*` keys. Before reinstalling an older `deploy/`, disable the path unit (runbook § 18).
- Rows 1.7 `[reviewer]`, 4.10 `[visual]`, 4.12 `[reviewer]`, 5.x, and the other `[human]` rows (4.10, 5.6, 5.7, 5.9): unchanged. Follow-ups: `follow-ups/review-fixes.md`.
- Phase 3 needs: grammar in `deploy/manual-fixtures.ts`; the portal reads `AI_DIGEST_MANUAL_DIR=/srv/manual` (`requests/` rw, `state/` ro); the wrapper start line carries `manual=mounted|absent`, and a missing mount means „not installed” in the portal.

## 6. Autonomous decisions

1. **Commit / manual gate / next phase:** committed the planned set only and stopped after phase 2; the clipboard and "how to proceed" prompts were decided in place. Would change: a second dirty path.
2. **`ensure_dir` numeric owner.** Why: on Ubuntu 24.04 uid 1000 is the user `ubuntu`, so `stat %U:%G` never equals `1000:1000` and the installer would report a change on every run (the second-run check would fail). It now also compares `%u:%g`. Rejected: a name lookup. Would change: none.
3. **Mount condition** is `manual/` a real directory owned by root (dry-run: the invoking user), `requests/` a real directory; `manual/state` is not checked (it comes with the parent mount read-only). A symlinked `manual/` dies like `portal-state`. Would change: the owner wanting the state dir checked too.
4. **Container intake case 2** counts three invalid entries (FIFO, symlink, newline name) and runs the valid request with the stub docker; case 3 points `AI_DIGEST_RUN_TEST_PATH` at a directory without stubs so the real `systemctl` answers (no PID 1). Would change: a systemd that answers in the test image.
5. **`docker:` head**: matches `^docker: Error response from daemon` and prints exactly that; the existing test's "no colon here" line now prints `docker: other` (still passes its `not.toContain`). Would change: none.
6. **§ 16 step 5 correction** lists `share.db`, `settings.db`, `usage.db`, `sources.yaml` next to `chat.db` as the portal's `root/data` writes, plus `requests/`; the plan only said "stale sentence". Would change: the owner wanting a shorter sentence.
7. **Image smoke not run locally** (no image build in this step); recorded so impl-review and CI cover it.
