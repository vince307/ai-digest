# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Final pre-merge state written by the ship step (archive + ship, run `2026-11-13-obsfix-s01`). Earlier: the `/10x-impl-review` step: full-plan review of phases 1-4, one CRITICAL found and fixed (`e84e865`), `change.md` is `impl_reviewed`, MERGE: CLEAR. The next agent must not miss: the portal kill path now finds the server by its LAST cmdline argument (under amd64 emulation the cmdline is `node --no-opt -r /proc/.reset server.js`); the CI `image` job at ship must show `PASS: portal health kills a hung server (exit 137)`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | p1 `8b08a98`, p2 `5319410`, p3 `498d222`, p4 `c6f4668`, review fix `e84e865`, plus docs/handoff commits |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-13-obsfix-s01/run-log.md |
| `change.md` status | `archived` (folder moved to `context/archive/2026-11-13-portal-backup-watch/` in the ship step) |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): [reviewer] (CI at ship) 1.10, 1.11, 3.8, 4.7; [human] 4.8-4.12 |
| Working tree | clean after the archive commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-backup-watch/reviews/impl-review.md` | review report (F1 CRITICAL fixed, F2-F3 WARNING fixed, F4-F6 OBSERVATION accepted), ends `MERGE: CLEAR` |
| `deploy/systemd/ai-digest-run.sh` | `mode_portal` `health_js`: last-argument lookup, skips PID 1 |
| `scripts/image-smoke.sh` | `health_js` (byte-identical to the wrapper's), `stop_js` same lookup and exit 1 when it stopped nothing |
| `deploy/systemd/ai-digest-run.test.ts` | new test "finds the server by its last argument, never PID 1, in the health command and in the smoke's SIGSTOP (impl-review)" |
| `deploy/ops/ad-backup` | `note`: logger stdout also to `/dev/null` (plan review F4 contract) |
| `deploy/ops/ad-backup.test.ts` | "a failing logger changes no verb's output or exit code": the stub now also prints to stdout |
| `deploy/ops/ad-ops-root` | `usage` `runs` line: separator |
| `plan.md`, `change.md` | rows 1.5, 1.9, 2.6, 3.7 ticked; impl-review addendum under Autonomous decisions; status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | 58 files passed (baseline 58, +0), 1354 tests (1353 before, +1 the F1 test). In the sandbox 13 untouched files fail on `$HOME/.cache` locks and stubs: environment |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok`, port free afterwards |
| `pnpm exec playwright test` (full suite, port 3102) | 1 passed (baseline 1, +0), port free afterwards |
| install-ops container test (`ubuntu:24.04`) | `ALL PASSED` incl. `PASS: systemd units installed and verified`, ad-backup and `ad-ops runs` PASS lines (re-run after the fixes) |
| shellcheck (AGENTS.md command) | exit 0 (re-run after the fixes) |
| actionlint | exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:local .` | OK (amd64 image) |
| `scripts/image-smoke.sh ai-digest:local` | first run RED: `FAIL: the hung portal container exited 0, expected 137`; repro read `/proc`: server cmdline `node --no-opt -r /proc/.reset server.js`, health log all `rc=0`. After `e84e865`: `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`, `ALL PASSED` (28 PASS) |
| Deliberate breaks (each red, restored) | `RestartForceExitStatus=143` dropped -> units test red; image compare `elif true` -> "other image" case red; `note` stdout redirect removed -> failing-logger case red; new F1 test red against the old `split("\0")[1]` lookup; the image smoke itself red on the old lookup. Meta: the F1 unit test pins the shape of the lookup; only the amd64 smoke proves it finds the process |
| Migration / endpoints / protected paths | none added; no `src/`, `tests/`, `.claude/`, `.env`, `data/` in the diff; no host, IP or domain added (only public doc URLs, `127.0.0.1`, `0.0.0.0`) |
| Production | not touched (no `ssh ad-ops`); units, wrapper and shims proven in the container test only |

## 4. Next command

`none — shipped`

## 5. Open

- Ship rows: 1.10 (`image` log: `PASS: portal healthy under the server flags`, `^PASS: portal health kills a hung server`, `ALL PASSED`), 1.11 and 3.8 (`ops-check` log PASS lines + `ALL PASSED`), 4.7 (`gate` log `Test Files  58 passed (58)`).
- `[human]` checklist: 4.8 confirm alarm paths against PRD v1 Non-Goal and PRD v2 Open Question 1; 4.9 reinstall `deploy/` after the verified deploy; 4.10 record Docker version, live-restore, docker-ce upgrade behaviour in `deploy/README.md` § 16; 4.11 drills after § 16; 4.12 pull lines and the backup-timer disable drill after § 17.
- Follow-ups: `follow-ups/review-fixes.md` (4 entries, unchanged); risk: probes end near the 5 s health timeout under emulation (`health_js` `AbortSignal.timeout(4000)`), plan Open Risks F6.

## 6. Autonomous decisions

- Review done in the main context without the skill's two subagents: the code diff is about 400 lines in seven files. Would change: a larger diff.
- F1 classed CRITICAL (not infrastructure): the smoke is the ship gate's `image` job on this Mac, and the lookup broke on any node flag. Fixed by last-argument + not-PID-1 lookup rather than `includes("server.js")` (docker-init's cmdline contains it too). Would change: a server started with arguments after `server.js`.
- F2, F3 fixed (cheap) instead of follow-ups; F4-F6 accepted as observations. Triage "Done" path chosen in place of AskUserQuestion.
- `ssh ad-ops status` not run: nothing in this slice is live on the server before the maintainer's reinstall (row 4.9), so a read would prove nothing about this diff.
- Ship step: `/10x-archive` warnings (9 Progress rows pending: [reviewer] (CI at ship) 1.10, 1.11, 3.8, 4.7 and [human] 4.8-4.12) answered "Continue archiving": the CI rows are proved from the `ci-local` logs after the push (`docs(portal-backup-watch): dowody z CI`), the [human] rows are the maintainer's post-run checklist (reinstall after deploy, drills after § 16/§ 17), not a blocker. No SHA repoint: every Progress SHA is on the branch and the PR merges with `--merge`. Roadmap: non-roadmap change, no row, no Backlog Handoff edit. Would change: a squash merge, or a CI log disproving a row.
- Triggers restated (follow-ups/review-fixes.md): OB-33 intro — first portal/backup alarm mail or next edit of `notify-failure`; rejected `ad-backup` lines — a pull failing on a rejection; Docker version/live-restore — a dockerd incident or docker-ce upgrade; OB-20 `run: mode=portal` — next edit of `cmd_runs` in `deploy/ops/ad-ops-root`.
