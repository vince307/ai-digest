# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-tdd` Phase 2 step: Phases 1 (`8b08a98`) and 2 (`5319410`) are committed, `change.md` is `implementing`. The next agent must not miss: Phase 3 touches `deploy/ops/ad-backup` and `ad-ops` runs; row 1.5 (amd64 image smoke) is still open because of the environment.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | p1 `8b08a98`, handoff p1 `d171fc1`, `test(portal-backup-watch): kontrola Friday czyta to, co ustawiono (p2)` (`5319410`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 25 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | new `portal_line` (portal=not-enabled / enabled active= health= image=, 12 x 5 s re-reads), `mode_check` calls it after the backup block; backup `else` branch prints `backup=not-enabled after-setup` (live=1) when `last-backup-ok` or the pull stamp exists; budget comment 510 s |
| `deploy/systemd/ai-digest-run.test.ts` | stubs: docker `inspect` (STUB_HEALTH sequence, STUB_PORTAL_IMAGE, STUB_NO_CONTAINER), `sleep`, portal `is-enabled`/`is-active` (STUB_PORTAL_ENABLED default `disabled`); describes "check: portal ..." and "check: backup disabled after setup" |
| `plan.md` | rows 2.1-2.5 ticked with `5319410` |

## 3. Verification

| Command | Result |
|---|---|
| RED (before code) | 12 failed, 97 passed in ai-digest-run.test.ts; first assertion: `AssertionError: expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check backup=not-enabled af…'`, also `expected +0 to be 1` for unhealthy/starting cases |
| `vitest run deploy/systemd` after | 128 passed (2 files) |
| Break 1: drop `live=1` in after-setup branch | 2 red (backup stamp, pull stamp cases), restored. Meta: the never-set-up case stays green, so it proves the gate; the new cases prove the alarm |
| Break 2: healthy test loosened to `!= unhealthy` (starting accepted) | `starting throughout` red, restored. Note: the break also left the re-read loop alone, the loop count is proven by the 12 SLEEP assertion |
| Break 3: image compared by prefix instead of the deployed tag | `other image` case red, restored |
| shellcheck (all `deploy/*.sh`, `scripts/*.sh`, ad-*) | exit 0 |
| Local gate | lint OK, format OK, typecheck OK, vitest 58 files passed (baseline 58, +0 files; 1343 tests, +13 vs p1), build OK, smoke 3100 OK. E2E skipped: phase says `Full e2e in phase gate: no` |

One pre-existing assertion adjusted: the "timer enabled, both stamps fresh" case had `not.toContain("not-enabled")`; it now says `backup=not-enabled`, since `portal=not-enabled` is the new, intended line.

## 4. Next command

`/10x-tdd portal-backup-watch phase 3`

## 5. Open

- Row 1.5 un-ticked (amd64 emulation absent); `[reviewer]` rows 1.9-1.11, 2.6 (CI/review at ship).
- Phase 4 `[human]` rows and follow-ups as in the plan (OB-33, rejected `ad-backup` lines, OB-20, FU-1 note).
- Unchanged: db-offsite-backup FU-1/FU-2/FU-4; portal-walking-skeleton § 4, § 6; audit-fixes-batch #8, #10.

## 6. Autonomous decisions

- Manual gate / commit message / next-phase prompts: committed the planned set only, took the proposed message (Polish), stopped after Phase 2. Would change: dirty unrelated paths (none existed).
- Driver stays `tdd`; no implementation pre-existed.
- The portal health sequence stub uses a counter file reset per `wrap()`; the existing `not.toContain("not-enabled")` assertion narrowed to `backup=not-enabled` (the new portal line is the planned change). Would change: a plan wanting the old assertion untouched.
- Portal image is compared with `$IMAGE:$TAG` (the tag the check resolved), `none` when the container is missing. Would change: a different resolution of "current".
