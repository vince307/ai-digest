# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-tdd` Phase 1 step: Phase 1 is committed (`8b08a98`), `change.md` is `implementing`. The next agent must not miss: Phase 2's `is-enabled` stub answer for the portal gets its own variable defaulting to `disabled`, and row 1.5 (amd64 image smoke) is still open because of the environment.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | 5 on the branch: identity, research, plan, plan review, `feat(portal-backup-watch): portal nadzoruje sam siebie (p1)` (`8b08a98`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-portal.service` | `PartOf=docker.service`, `RestartForceExitStatus=143`, `StartLimitIntervalSec=3600` |
| `deploy/systemd/ai-digest-run.sh` | `--init` in `PORTAL_FLAGS`; new self-killing `health_js` in `mode_portal` |
| `scripts/image-smoke.sh` | same `portal_flags` / `health_js`; new step `portal health kills a hung server (exit 137)` |
| `deploy/systemd/units.test.ts` | test "portal service supervises itself ..." |
| `deploy/systemd/ai-digest-run.test.ts` | test "runs the portal under --init ... health command kills a hung server itself" |
| `plan.md`, `change.md` | rows 1.1-1.4, 1.6-1.8 ticked with `8b08a98`; status `implementing` |

## 3. Verification

| Command | Result |
|---|---|
| RED (before code) | `AssertionError: expected 'DOCKER run --rm --name ai-digest-port…' to contain '--init'` and `AssertionError: expected [] to deeply equal [ '143' ]` (2 failed, 113 passed in deploy/systemd) |
| `vitest run deploy/systemd` after | 115 passed |
| Break 1: drop `RestartForceExitStatus=143` | units test red (`expected [] to deeply equal [ '143' ]`), restored. Meta: proves the unit file, not systemd behaviour (that is research § 2) |
| Break 2: drop `--init` from smoke `portal_flags` only | 3 red incl. the equality test (`expected [ '--pull', 'never', …(26) ] to deeply equal [ …(25) ]`), restored. Meta: proves the pair stays one set, not the kill behaviour |
| Break 3: native proof with threshold 99 | container still running after 184 s (red), restored |
| Native-arch proof (arm64 `node:22-bookworm`, `--init`, exact wrapper health flags and `health_js` extracted from the wrapper, stand-in server that SIGSTOPs itself) | hung: exit 137 after 107 s; `docker stop`: exit 143; containers removed |
| amd64 image build/smoke (row 1.5) | NOT run: `docker run --platform linux/amd64 --entrypoint node ai-digest:local -e 1` -> `exec format error` (infrastructure); left to CI/row 1.10. Smoke step unproven locally; the `docker exec` SIGSTOP and `docker inspect` exit-code loop are only shellchecked |
| `docker run ubuntu:24.04 bash install-ops.test.sh` | ALL PASSED |
| shellcheck (all `deploy/*.sh`, `scripts/*.sh`) | exit 0 |
| Local gate | lint OK, format OK, typecheck OK, vitest 58 files passed (baseline 58, +0 files; 1330 tests, +2), build OK, smoke 3100 OK. E2E skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd portal-backup-watch phase 2`

## 5. Open

- Row 1.5 un-ticked (amd64 emulation absent); `[reviewer]` rows 1.9, 1.10, 1.11 (CI at ship).
- Smoke step uses a `docker inspect` poll (no `timeout` on macOS) instead of `docker wait`; max 240 s.
- Phase 2 note: portal `is-enabled` stub variable default `disabled`; health abort 4 s already done.
- Phase 4 `[human]` rows and follow-ups as in the plan (OB-33, rejected `ad-backup` lines, OB-20, FU-1 note).
- Unchanged: db-offsite-backup FU-1/FU-2/FU-4; portal-walking-skeleton § 4, § 6; audit-fixes-batch #8, #10.

## 6. Autonomous decisions

- Manual gate / commit message / next-phase prompts: committed the planned set only, took the proposed message, stopped after Phase 1. Would change: dirty unrelated paths (none existed).
- Driver stays `tdd`; no implementation pre-existed. The kill-behaviour proof is a native container script in the scratchpad (not in the repo), per the plan.
- Health command written so the kill matches `/proc/*/cmdline` arg 1 `server.js` (never PID 1, never the probe, whose arg 1 is `-e`). Would change: a different server entry name.
- Row 1.5 left un-ticked rather than ticked on shellcheck alone. Would change: emulation restored.
