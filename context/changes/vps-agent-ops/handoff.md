# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-implement` step wrote this. Phase 2 (root-side installer and Ubuntu container test) is implemented and committed in the Phase 2 commit (`feat(vps-agent-ops): ... (p2)`). Two things the next agent must not get wrong:
- The installer's `ops`/`root` isolation check uses `sshd -T -C user=...` snapshots; `grep -q` on a pipe from `sshd` fails under `pipefail`, so the output is captured into a variable first.
- The gate still runs 225 tests in 15 files: Phase 2 adds shell scripts only, no Vitest tests (baseline 192/13 + Phase 1 33/2 + 0).

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` |
| Commits | plan-review commits, `0287db7` Phase 1, Phase 1 docs commit, Phase 2 commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | Phase 2 rows 2.1-2.4 ticked with sha; 1.9 `[reviewer]` left; Phases 3-4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/install-ops.sh` | idempotent root installer (755): `ad-ops` user, sbin files, sudoers, sshd drop-in with ops/root isolation self-check |
| `deploy/ops/install-ops.test.sh` | Ubuntu 24.04 container test (755), `INSTALL_SH` env lets a break experiment use a scratch copy |
| `context/changes/vps-agent-ops/plan.md` | rows 2.1-2.4 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `bash -n` on both scripts | exit 0 |
| shellcheck (koalaman/shellcheck:stable, Docker), all 6 shell files | prints nothing, exit 0 |
| `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | 9 PASS lines, `ALL PASSED`; first run 8 changes, second `done: no changes`, CoiledSpring fixture byte-identical |
| First container run | FAIL: installer died on its own forcecommand check (`sshd -T | grep -q` SIGPIPE under pipefail); fixed by capturing output, then green |
| env_reset proof | as `ad-ops` through the forced command with `AD_OPS_APP_DIR=/tmp/evil AD_OPS_DRY_RUN=1 AD_OPS_TEST_PATH=/tmp/evil`: status still `app_tag=none`, `image_present=unknown`, no `DRY:`/`AUDIT:`. Positive control: `ad-ops-root` run directly as root with the same hooks does honour them (valid sha printed). So sudo's `env_reset` drops the hooks; the Phase 1 note holds |
| Break a (scratch copy, `ForceCommand` line removed) | red: `FAIL: first run failed ... error: sshd does not force /usr/local/sbin/ad-ops for ad-ops; previous state restored` |
| Break a, installer check bypassed | red: `FAIL: sshd -T for ad-ops lacks: forcecommand /usr/local/sbin/ad-ops` |
| Break b (`Match User ad-ops,ops`) | red: installer `effective sshd config of ops/root changed; previous state restored` |
| Break b, isolation check bypassed | red: `FAIL: effective sshd config of ops changed` |
| Meta-check | breaks ran on scratch copies, `deploy/ops/install-ops.sh` was never edited; restored run `ALL PASSED`. (a) both layers read `sshd -T` effective config, not file text; (b) the isolation check can fail in the installer (real server) and in the test |
| `git diff --stat main -- src` | empty |
| Local gate | lint OK; typegen + tsc OK; Vitest 225 passed in 15 files (baseline + Phase 1 delta + 0); build OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Docker | available; sandbox disabled for Docker, Vitest, git |

## 4. Next command

`/10x-implement vps-agent-ops phase 3`

## 5. Open

- Row 1.9 `[reviewer]`: escalation review of `ad-ops-root` is not mine.
- Container fixture's `sshd_config` is Ubuntu's default, not the VPS's; the installer's isolation self-check is the real-server guard (plan-review F5).
- Phase 3: pinned values (yt-dlp sha256, action shas) must be fetched, never guessed; Docker denial rule applies.
- `change.md` status not touched by this step.

## 6. Autonomous decisions

- **Driver.** Chosen: `impl` as the plan says. No Vitest tests added; the container test is the proof.
- **Commit set.** Chosen: the two new scripts plus plan.md and handoff.md; message taken as proposed.
- **Stop after this phase.** Chosen: no next-phase question; the orchestrator dispatches Phase 3.
- **Break experiments in scratch copies.** Chosen: `INSTALL_SH` override in the test and copies under the scratchpad, so the tracked installer is never modified. Rejected: editing and restoring the real file. Would change it: nothing.
- **Extra test hardening.** Chosen: set `AD_OPS_DRY_RUN` and `AD_OPS_TEST_PATH` along with `AD_OPS_APP_DIR` in the hostile environment, plus a root positive control, to answer the Phase 1 note. Rejected: testing only `AD_OPS_APP_DIR`.
