# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-tdd phase 4` step: Phase 4 (OB-149, `prod-verify.sh` chat rule and runbook) is committed 95cbe74, rows 4.1-4.5 ticked; all four phases are implemented and `change.md` status is `implemented`. Do not tick 4.6/4.7 (`[reviewer]`) or 4.8/4.9 (`[human]`).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | Phase 1 `031472d`, Phase 2 `ae05e4d`, Phase 3 `bff8573`, Phase 4 `95cbe74`, plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): reviewer 1.5, 2.5, 3.6, 3.7, 4.6, 4.7; human 4.8, 4.9 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/prod-verify.sh` | `chat_class` (per key: quiet/notice/external/image); readiness branch now collects `image_fault`/`external` instead of exiting; chat keys read only when `portal_ready` is `yes` or `no`; one merged decision (image 1, external 3 with one `EXTERNAL:` line, else 0); no bash-4 features (macOS /bin/bash 3.2) |
| `scripts/prod-verify.test.ts` | `chat` helper, `QUIET`, `MISSING_NOTICE`; describe `prod-verify.sh chat rule (OB-149 exit table)` (43 new rows); the „portal_ready=yes” row gains the quiet keys |
| `deploy/README.md` | § 13 verify paragraph mentions the chat keys; § 16 post-token check names `portal_chat=enabled`, `portal_chat_bin=found`; § 16 verify bullet lists the chat exits |
| `AGENTS.md` | the `prod-verify.sh` sentence names the chat rule |
| `context/changes/audit-fixes-ob158/follow-ups/review-fixes.md` | two follow-ups with `Trigger:` lines (db-offsite-backup #4, turn.ts/share.ts execute shape) |
| `context/changes/audit-fixes-ob158/plan.md`, `change.md` | rows 4.1-4.5 ticked with sha; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| RED (before the fix) | 31 rows red, e.g. `a status without the keys`: `AssertionError: expected '' to be 'prod-verify: portal_chat keys missing…'`; `image fault bin=missing`: `AssertionError: expected +0 to be 1` |
| GREEN | `prod-verify.test.ts` 115 passed |
| Break a (missing keys exit 1) | red: the readiness external rows (bodies without keys) and the missing-keys rows; restored |
| Break b (`DB_TOO_NEW` as image) | 2 red (chat_db and share_db DB_TOO_NEW notice rows); restored |
| Break c (chat external exits 3 immediately, before the merge) | red: all chat external rows (the break also drops the `EXTERNAL` merge, so it proves the merge point rather than only the image-over-external order; that order has its own rows: readiness image + chat external, chat image + external); restored |
| Break d (`no_token` as image) | 5 red (quiet production rows, dark chat row, readiness yes row); restored |
| Meta-check | tests run the real script against the stub `ssh` (existing harness), so each break proves the shell rule |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| Vitest | 117 files / 2560 tests (baseline 117 / 2517, +0 files, +43 tests), all pass |
| shellcheck v0.11.0 (git ls-files list) | exit 0 |
| `pnpm build` / `smoke 3100` | OK; port 3100 free after |
| E2E | skipped (`Full e2e in phase gate: no`) |

Not run: `install-ops.test.sh` (no installer change in this phase). prod-verify never run against production, no ssh.

## 4. Next command

`/10x-impl-review audit-fixes-ob158`

## 5. Open

- `[reviewer]` rows 1.5, 2.5, 3.6, 4.6; `[reviewer] (CI at ship)` rows 3.7, 4.7.
- `[human]` rows 4.8, 4.9 (reinstall of `deploy/` on the server after the verified deploy, then `ssh ad-ops status` shows the five keys).
- `plan.md` `## Known risks` unchanged.
- Rollout order pinned by tests: deploy -> verify (old `ad-ops-root`: missing-keys notice, exit unchanged) -> reinstall.

## 6. Autonomous decisions

1. **Phase kept `Driver: tdd`**: implementation absent, RED observed first. Would change: none.
2. **Chat keys read when `portal_ready` is `yes` or `no`** (plan contract); unlisted word in `portal_chat`/`reason`/`bin` is a notice, in a store key an image fault (plan table). Would change: owner wants stores `other` as notice.
3. **EXTERNAL line format**: one line, readiness part first (byte-identical to before when alone), then `key=word` per chat key, space separated. Would change: a consumer parsing the line.
4. **Commit set**: the six paths above; ticks and change.md status in the handoff docs commit (sha needed first). `ad-ops-root` comment already matched (Phase 3), not edited.
