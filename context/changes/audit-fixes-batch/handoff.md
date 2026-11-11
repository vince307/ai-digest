# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-tdd audit-fixes-batch phase 5` step of run `2026-11-11-audit-fixes-s09`: Phase 4 is committed
(`f35d9e9`), rows 4.1–4.6 ticked, 4.7–4.8 are `[reviewer]`. Next is Phase 5 (check liveness and lock). Do not break:
the stamp `last-daily-ok` and the reason tokens are what Phase 5 reads; the old wrapper must stay safe against the new image. The Phase 4 classifier reads
these engine lines and exit codes: `check-mail: ok host=***` (stdout, exit 0), `check-mail: failed | <cause>` (stderr,
exit 1), `check-mail: mail configuration missing or invalid: <NAMES>` and `usage: check-mail` (stderr, exit 2);
`^0/N channels ok` (fetch summary, stdout); `^stopped: ` (stdout, transcripts and summarise); `record=failed` /
`count=failed` (stdout lines of transcripts / summarise); from send `skipped: cannot compose the mail: …`, `sent but
not recorded marker=kept | …`, `marker restore failed | …`. Do not rename them.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | docs commits + p1 (`864da68`) + p2 (`7021ed4`) + p3 (`93eec53`) + p4 (`f35d9e9`, `feat(audit-fixes-batch): wrapper dzienny z check-mail, polityką alarmu i stemplem (p4)`) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `step` captures output to `$APP_DIR/.run-out.*` (rc from `PIPESTATUS[0]`, tee failure = exit 3); `daily_alerts` classifier; `mode_daily` runs `check-mail` first, prints `run: mode=daily alert=yes reasons=<list>` / `alert=no`, writes the stamp `$APP_DIR/last-daily-ok` (one epoch line, 600, via `.stamp.*` + `mv -f`) only on `alert=no`; `HARDEN` array shared by `step` and `alert_container`; `FINISHED` flag + `cleanup` maps any unplanned non-zero exit to 3; `lock` sweeps `.run-out.*` and `.stamp.*`; alert journal `tail -n 5000`, no-invocation line says `not started by OnFailure= or systemd < 251` |
| `deploy/systemd/ai-digest-daily.service` | `SuccessExitStatus=1` |
| `deploy/systemd/ai-digest-run.test.ts` | new describe "daily alert policy, stamp and capture" (15 cases) + updated daily/alert cases; stubs `mktemp`, `tee`, `find`, `date +%s` (`STUB_EPOCH`), `STUB_OUT_<step>` |
| `deploy/systemd/units.test.ts` | `SuccessExitStatus` case (daily `1`, others none) |
| `context/changes/audit-fixes-batch/plan.md` | Progress 4.1–4.6 ticked with `f35d9e9` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| RED (wrapper/unit before edits) | `AssertionError: expected [ 'fetch', 'transcripts', 'summarise' ] to deeply equal [ 'check-mail', 'fetch', …(2) ]`; `expected '' to be 'run: mode=daily alert=no'` (and `alert=yes reasons=…` cases); `expected +0 to be 3` (failing mktemp); journal `to have a length of 5000 but got 500`; units test `SuccessExitStatus` missing: 25 failures, other files passed |
| GREEN `vitest run deploy/systemd` | 58 passed |
| Break 1: classifier grep for `stopped:` broken | red: both stopped cases; restored |
| Break 2: stamp written regardless of alert | red: 6 cases (stopped, check-mail, fetch-all-failed...); restored |
| Break 3: `SuccessExitStatus=1` removed, then set to `1 2` | both red in `units.test.ts`; restored. Meta-check: `systemd-analyze verify` would stay green for `1 2`; only `units.test.ts` guards the value |
| Break 4: check-mail rc 1 no longer a reason | red: check-mail and "joined by commas" cases (rc 1 then falls to no alert); restored |
| Break 5: `alert_container` flags inlined without `--pids-limit 512` | red: shared-flag-set case; restored |
| Break 6: `EXIT` trap mapping disabled | first attempt (failing `mktemp`) stayed GREEN: `die` already exits 3 (meta-check: that case proves `die "..."` guards, not the trap). Added a case with an unguarded failing `find -delete` (exit 1, no `die`), then break red: that case only; restored |
| Break 7: `record=failed`/`count=failed` grep broken | red: both db-write cases; restored |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 46 files, 1017 tests (after p3 46 / 998: +0 files, +19 tests; the plan's "+1 file" did not happen, the cases live in existing files) |
| shellcheck v0.11.0 on the CI file set | exit 0 (first run flagged SC2054 on the tmpfs commas in `HARDEN`, quoted the two values) |
| `docker run ... install-ops.test.sh` | `PASS: systemd units installed and verified`, `ALL PASSED` |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | fired on edits; nothing outstanding |

## 4. Next command

`/10x-tdd audit-fixes-batch phase 5`

## 5. Open

- Manual rows `[reviewer]`: 1.6, 2.6, 4.7, 4.8 (both install orders: old image -> `check-mail` exit 2 -> `check-mail-exit2` alert, no stamp), 3.7 (image log `^PASS: check-mail fails closed` at ship), 3.8 (check-mail never sends; lazy import; no secret in lines; `check-sent` without argument unchanged).
- Phase 5 note: stamp is `$APP_DIR/last-daily-ok` (`mode_check` must accept only a regular, non-symlink, root-owned one-line `^[0-9]{1,12}$`; stale > 172800 s). `check-sent --previous` is for the Monday–Thursday rule. `mode_check` has no lock yet; `step` now needs `mktemp` in `$APP_DIR` for every mode (check too). Wrapper/units change only reaches the server on the maintainer's reinstall (Phase 6 row).
- The old check alarm subject (`alarm: digest tygodnia nie wyszedł`) is gone; the check unit status text now lands in `(exit <status>)`.
- Human checklist (plan Phase 6): 6.9 reinstall `deploy/` only after `scripts/prod-verify.sh <merge sha>` exit 0,
  Saturday–Wednesday, never Friday 05:00–09:15, no unit running; 6.10 first daily run with the new wrapper; 6.11 first
  Friday check; 6.12 the Mon–Thu check rule (`check-sent --previous`) against the owner's 5.15.
- Known risks and deferred follow-ups: as in the plan; Phase 6 writes `follow-ups/review-fixes.md` with `Trigger:` lines.
- No `lessons.md` in the foundation folder.

## 6. Autonomous decisions

- **TDD gate: implementation absent, driver stays `tdd`.** The catches, the EF-1 branch and the DG-3/DG-4 lines did not
  exist (15 RED assertions). Would change: none.
- **Test seam: `faultyDb` Proxy helper** (`src/core/test-fault-db.ts`) instead of adding store injection to the
  runner deps, so runner signatures and the CLI stay unchanged. Rejected: faking `now()` call counts (cannot reach
  `countAttempt`/`save`). Would change: a reviewer preferring store injection.
- **Summarise database failure is held (rule R) like an environment failure**, with the reason `database write
  failed: <cause>`; it counts toward `failed` and the 3-in-a-row streak, so a broken database stops the batch with the
  existing `stopped:` line. Rejected: counting it as an item failure (would spend an attempt on a video whose summary
  was fine). Would change: the owner wanting DB write errors never to touch attempts.
- **Transcripts: a failure whose row `attempt()` already stored before the throw is not added to `pending` or settled**
  (plan: "the caught video is not added to `pending`"). Side effect: such a blocked row is not counted later in that
  batch; the next run decides. Would change: counting it at once for aged videos.
- **Aged summarise `recordFailure` failure prints `count=failed | <cause>`** after the already printed `failed … counted=age`
  line (not a second `record=failed`), and keeps the attempts from the outcome. Would change: none.
- **Commit type `fix`**: production code dominates the diff. Docs (Progress shas, this handoff) in a follow-up
  commit, since a row cannot cite the sha of its own commit and amending is forbidden.
- **Skill prompts decided in place** (manual gate, how to proceed, commit message, dirty paths): committed only the
  planned set, stopped after Phase 1.

### Phase 2 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (5 RED assertions). Would change: none.
- **Success line format** `sent message_id=<id> response="<text>"` with both fields omitted when the transport returns
  none; the line prefix `send: week=<w> sent` is unchanged. Two existing tests that matched the bare line were
  loosened to the prefix. Would change: the Phase 4 classifier needing a fixed field order.
- **SE-4 second line goes to stderr** right after the `marker=kept` failure line. Would change: none.
- **Commit type `fix`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit
  message and dirty-path prompts decided in place; stopped after Phase 2.

### Phase 3 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (7 + 3 + 4 RED assertions). Would change: none.
- **`check-mail` ok line** `check-mail: ok host=***` (host is a configured value, so `redact` masks it, matching the
  plan's "style line without any secret"). Would change: the wrapper wanting the host visible.
- **Journal head**: only leading lines starting with `run: ` (max 3) are kept, and only when the journal exceeds 500
  lines; the `pominięto` count excludes them. Would change: keeping the head even for short journals (no need, nothing is cut).
- **Old check-subject test removed** (the plan replaces that subject); the new case asserts the new one.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit
  message and dirty-path prompts decided in place; stopped after Phase 3.

### Phase 4 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (25 RED assertions). Would change: none.
- **`check-mail` exit 2 gives reason `check-mail-exit2`** (not `check-mail`): token `check-mail` is exit 1 only; any rc >= 2 is `<step>-exit<rc>`. Would change: the owner wanting one token.
- **Alert exit** is `max(worst, 2)`; the invalid-proxy path keeps 3 and adds `transcripts-skipped`. All steps still run after an earlier alert reason.
- **`HARDEN` includes the two `-e` flags** (CLAUDE_CONFIG_DIR, DISABLE_NONESSENTIAL_TRAFFIC), so the docker argv order changed (env-file args now after them); the tests assert content, not order.
- **Journal feed 5000 lines** (engine keeps its last 500 plus head, Phase 3); the fallback `-n 300` journal read is unchanged.
- **`daily_alerts` also runs for `friday`?** No: only `MODE=daily`; friday/check capture the output but classify nothing and keep exit = worst.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit message and dirty-path prompts decided in place; stopped after Phase 4. No `lessons.md`.
