# Handoff — `db-offsite-backup` (slice F-02)

Written by the archive + ship step of run 2026-11-12-f01-f02 (before the push; the impl-review step wrote the earlier version: full review of Phases 1–5, warnings fixed in `e3ba5ee`, `MERGE: CLEAR`). The change is archived to `context/archive/2026-11-12-db-offsite-backup/`. The next agent must not get this wrong: backups stay INERT after merge until the [human] rows 5.9–5.14 are done (runbook `deploy/README.md` § 17), and the ship step must still observe the four `(CI at ship)` rows on the PR head sha.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | phases `35d08bb` (p1), `9607bbb` (p2), `c7bf340` (p3), `93fdf98` (p4), `3528be0` (p5); review fix `e3ba5ee`; then the `docs(db-offsite-backup): impl review` commit holding this handoff |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-12-f01-f02/run-log.md |
| `change.md` status | `archived` (archive commit `chore(archive): close db-offsite-backup`) |
| `## Progress` rows remaining | 12 (`grep -c '^- \[ \]' plan.md`): (CI at ship) 1.8, 2.8, 3.7, 5.7; [human] 5.8–5.15 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `publish_backup`: post-copy refusal of names outside `[A-Za-z0-9._-]` and of directories other than `data`/`digest` (F1) |
| `deploy/systemd/ai-digest-run.test.ts` | refusal case "a file name with a newline that reads as two fixed names" |
| `deploy/home/ai-digest-pull.sh` | ack only the server's newest listed snapshot when held (`latest`, `target`); `mv` failure in `fetch_one` rejects (F3) |
| `deploy/home/ai-digest-pull.test.ts` | checksum-mismatch case now expects `acked=none` and no ack |
| `deploy/ops/install-ops.sh`, `deploy/ops/install-ops.test.sh` | ad-backup drop-in `PermitUserRC no`, asserted via `sshd -T` (F5) |
| `deploy/README.md` | § 17 „Odtworzenie na serwerze” steps 2–3 name `/opt/ai-digest/root/` (F4) |
| `scripts/image-smoke.sh` | header names the F-02 backup check |
| `context/changes/db-offsite-backup/reviews/impl-review.md` | review report, findings F1–F9, `MERGE: CLEAR` |
| `context/changes/db-offsite-backup/follow-ups/review-fixes.md` | § 6 (path TOCTOU, F2) and § 7 (byte bound, F6), each with `Trigger:` |
| `context/changes/db-offsite-backup/plan.md` | rows 1.7, 2.7, 3.6, 4.6 ticked; row 4.2 text records the gate-container run |
| `context/changes/db-offsite-backup/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm format:check`, `next typegen` + `tsc --noEmit` | OK (before and after the fixes) |
| `vitest run` (sandbox disabled) | before fixes 58 files / 1327 tests = baseline 54 / 1222 + 4 files / +105 (new files 71 tests; `ai-digest-run.test.ts` 63→94, `units.test.ts` 15→18, `ad-ops.test.ts` 72→72; 71+34=105); after fixes 58 / 1328 (+1) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` (server stopped, port free) |
| Break: `snapshotDatabase` opens the source with `openDatabase` | 3 red in `backup.test.ts` incl. the lower-`user_version` read-only test; restored. Meta: proves the read-only open, not just "no error" |
| Break: backup gate in `mode_check` always open | 5 red incl. 4 pre-existing check tests; restored, 100/100. Meta: proves an un-enabled timer keeps today's check lines and exit |
| New red→green | newline-name refusal red (exit 0, published) before F1 fix; pull ack test red (older acked) before F3 fix |
| Live backup/restore (scratchpad `AI_DIGEST_ROOT`, fresh DB via migrations, never `data/`) | `backup: … user_version=8 integrity=ok db_bytes=86016 files=5`; restored copy `shasum -c` 4×OK, `check-sent` `sent at …` exit 0, `build-digest` `already sent; nothing added` exit 0, digest byte-equal; `backup extra` exit 2 |
| Pull + wrapper tests in `node:22-bookworm` (GNU bash 5.2, sha256sum, tar) | 108/108; container removed (`--rm`) |
| `install-ops.test.sh` in `ubuntu:24.04` | ALL PASSED (ad-backup lines, units verified, second run no changes, CoiledSpring fixture identical) |
| shellcheck v0.11.0 (AGENTS.md list incl. `ad-backup`) | exit 0 |
| Address grep over the non-context diff | placeholders only |
| Migrations | none in the slice (0001–0008 unchanged) |
| `HARDEN`, `step`, `lock`, `mode_daily`, `mode_friday` vs main | byte-identical; `daily_ok` text unchanged |
| Hooks | PostToolUse related-tests fired on the red test edits (expected red), green after the fixes; no hook bypass, `settings.json` untouched |
| Image build + `image-smoke.sh` | not re-run here (only a header comment changed); row 1.8 at ship |
| E2E | none in the project (E2E off) |

## 4. Next command

none — shipped

## 5. Open

- (CI at ship) on the PR head sha: 1.8 `scripts/ci-local.sh --log <sha> image` → `PASS: backup in the image: snapshot verified` + `ALL PASSED`; 2.8 `… ops-check` → `PASS: systemd units installed and verified` + `ALL PASSED`; 3.7 `… ops-check` → `PASS: second run: no changes`; 5.7 `… gate` → `Test Files  58 passed (58)`.
- [human] 5.8 confirm Pi target, 7/30 retention, inert-until-5.14, not-enabled never alarms, weekly-only stop detection.
- [human] 5.9 reinstall `deploy/` after the verified deploy (§ 17 steps 1–2); 5.10 Tailscale ACL; 5.11 home device and key; 5.12 first backup and pull; 5.13 enable timers and check proof; 5.14 live restore drill recorded in § 17 step 10; 5.15 `/10x-roadmap`: S-04/S-06 wait for 5.14, check S-01 writes.
- Note for 5.12: the pull now acks only the server's newest snapshot when verified; a persistently rejected newest makes `pull_ok` go stale (alarm), by design.
- Follow-ups `follow-ups/review-fixes.md` §§ 1–7; § 6 (`publish_backup` path TOCTOU) and § 7 (byte bound) are new from this review.

## 6. Autonomous decisions

1. Triage without a human (contract rule 1): F1, F3, F4 fixed (cheap, under test); F5 and the image-smoke header fixed as one-liners; F2 deferred to follow-up § 6 because uid 1000 is root-equivalent today (group `docker`) and the fix needs `setpriv` plus a test shim (phase-sized). Would change: uid 1000 losing `docker` or a separate engine uid — then F2 becomes CRITICAL.
2. F3 changes Phase 4's ack rule (newest held → server's newest when held), a deliberate change of a tested contract, because the old rule let `pull_ok` stay fresh while copies stopped (contradicts D9). Rejected: writing the name into the stamp and comparing in `mode_check` (touches `ad-backup` and the check, larger). Would change: a need to ack partial progress.
3. F7 `backup=not-enabled` accepted as the only output difference on a reinstalled server without the timer. Would change: a consumer parsing the check output strictly.
4. Row 4.2's gate-container claim was run now (node:22-bookworm, native arch, like ci-local) rather than left for CI. Would change: none.
5. Verdict APPROVED / `MERGE: CLEAR`: no CRITICAL, all suites green, the open WARNING is a follow-up with a trigger.
6. Archive with 12 open Progress rows (4 `(CI at ship)` ticked by this step from the ci-local logs, 8 [human] 5.8–5.15): the [human] rows are the maintainer's post-run checklist (runbook `deploy/README.md` § 17), nothing on the server changes until they reinstall `deploy/` and enable the backup timer, so they do not block the archive. Would change: a [human] row that needs code in this slice.
7. Restated trigger (follow-ups § 1, § 6): S-04/S-06 planning waits for row 5.14 (live restore drill); a separate engine uid or uid 1000 leaving `docker` makes F2 (§ 6) critical.
