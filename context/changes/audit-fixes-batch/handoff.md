# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-implement audit-fixes-batch phase 6` step of run `2026-11-11-audit-fixes-s09`: Phase 6 (last) is
committed (`7678ad3`), rows 6.1–6.7 ticked, `change.md` status `implemented`. Open rows are `[reviewer]` and `[human]`
only. Do not break: the wrapper/units/`ad-ops-root` changes reach the server only on the maintainer's reinstall, after
the deploy (runbook § 15), never Friday 05:00–09:15.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | docs + p1 (`864da68`) … p5 (`f7b70df`) + p6 (`7678ad3`, `docs(audit-fixes-batch): runbook, follow-upy i przegląd spójności (p6)`) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`): 9 `[reviewer]` (1.6, 2.6, 3.7, 3.8, 4.7, 4.8, 5.7, 5.8, 6.8), 4 `[human]` (6.9–6.12) |
| Working tree | clean after the handoff commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` § 15 | daily row gains `check-mail`; check row gains liveness and the Mon–Thu rule; new rules: daily alert policy, stamp `last-daily-ok`, check subject; new block "Reinstall po zmianie w `deploy/`" with exact commands, order (deploy first), window; archive path of the off-server follow-up fixed |
| `AGENTS.md` | `deploy/` entry: alert policy, stamp, check liveness, reinstall rule |
| `context/changes/audit-fixes-batch/follow-ups/review-fixes.md` | new, 12 items, each with `Trigger:` (DG-1, DG-2, SE-5, PL-3, EF-3, EF-4, friday #12, #13d, abandon-week, #13a smoke copy, S-09 classifier, Mon–Thu rule) |
| `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md`, `…-env-failures-and-unsent-week/…` | `Closed by audit-fixes-batch (<phase>)` lines under friday #8, #11, #13, #14–#17 and env #7, #8 |
| `src/core/run-notify-failure.ts` (+ test) | stale `INTRO` for the daily unit now names `check-mail` |
| `deploy/systemd/ai-digest-{daily,check}.service` | `Description=` brought in line (text only; reaches the server on reinstall) |
| `plan.md`, `change.md` | rows 6.1–6.7 ticked `7678ad3`; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| Seam sweep (diff 0eca3c0..HEAD) | no duplicated helpers: one `describeError` (`fatal.ts`) used by send, check-sent, check-mail; one `scrubUserinfo` (`transcripts/types.ts`) used by `fatal.ts` and the notify redactor; stamp parsed in one place (`mode_check`). Stale text fixed: notify `INTRO` (daily), unit `Description=` x2, README § 15 sentences ("Każdy kod różny od 0 …", `missed` for check, old alarm subject, archive path of automatic-friday-run follow-ups). `grep 'systemd < 251)' deploy/systemd/ai-digest-run.sh`: one hit, the new wording. AGENTS.md exit-code text for `send`/`check-sent`/`check-mail`/`notify-failure` already current from phases 2–5 |
| `grep -c '^ *Trigger:' follow-ups/review-fixes.md` | 12 (>= 10) |
| `grep -n 'last-daily-ok\|SuccessExitStatus' deploy/README.md` | hits in the policy, stamp and reinstall block |
| `validate-rule-files.sh` | PASS (138 paths, 0 missing) |
| Break: bogus `src/core/run-nothing.ts` in `AGENTS.md` | FAIL (139 paths, missing 1); restored, PASS again. Meta-check: it proves the validator reads AGENTS.md path assertions, which is what the criterion asks |
| Scope `git diff --name-only 0eca3c0..HEAD` | planned files plus `src/core/run-notify-failure.{ts,test.ts}` and the two unit `Description=` lines (stale-text fixes from the sweep) |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 46 files, 1028 tests (baseline after p5 46 / 1028: +0 / +0; main baseline 45 files) |
| `docker run … install-ops.test.sh` | `ALL PASSED` |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | fired on edits; nothing outstanding |

## 4. Next command

`/10x-impl-review audit-fixes-batch`

## 5. Open

- Manual `[reviewer]` rows: 1.6, 2.6, 3.7, 3.8, 4.7, 4.8 (both install orders), 5.7, 5.8, 6.8 (CI at ship: `Test Files .*46 passed`).
- Human checklist (reinstall commands are in `deploy/README.md` § 15 "Reinstall po zmianie w `deploy/`"): 6.9 reinstall only after `scripts/prod-verify.sh <merge sha>` exit 0, Saturday–Wednesday after 09:00, never Friday 05:00–09:15, no unit running; 6.10 first daily run (`step=check-mail exit=0`, `alert=` line, stamp, mail only on `alert=yes`); 6.11 first Friday check (both timers enabled/active, `daily_ok` under 48 h, week sent, no alarm); 6.12 confirm the Mon–Thu check rule against the owner's 5.15.
- Follow-ups with Triggers: `follow-ups/review-fixes.md` (12 items). `#13d` and the S-09 classifier item (`Trigger: S-09 blog-post-summaries`) are the ones a later slice greps for.
- The old check alarm subject is gone (`AI Digest — alarm kontroli (exit <status>)`); the PRD FR-012 literal is narrowed for the daily run by owner decision #16 (no PRD edit).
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

### Phase 5 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (11 RED assertions). Would change: none.
- **Stamp reader** reads the epoch from the file content (not mtime); a future epoch (> now + 300 s) is `invalid`; exactly 48 h is fine, > 48 h `stale`. Would change: the owner preferring mtime.
- **Mon–Thu `late`/`missed` lines** printed only for step exit 0 / 1; exit >= 2 prints neither (step error, exit 2). The old test "Mon–Thu: missed, no docker call" was rewritten: Mon–Thu now calls `check-sent --previous`. Would change: none.
- **Foreign-owner case** simulated with a `find` stub that hides `-user` matches (dry-run owner = invoking user). Would change: none.
- **Check step name `check-sent-previous`** gives container `ai-digest-run-check-sent-previous`. Would change: none.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit message and dirty-path prompts decided in place; stopped after Phase 5. Both install orders stay loud: old wrapper + new image unchanged (Phase 4); new wrapper + old image: `check-sent --previous` on an old image answers an unknown-command exit 2 on Mon–Thu (exit 2, loud), Fri–Sun unaffected.

### Phase 6 (this step)

- **Driver `impl` as planned**; nothing to test-drive. Would change: none.
- **Stale-text fixes made beyond the listed files**: `INTRO` for the daily unit and the two unit `Description=` lines (text only). Would change: a reviewer preferring them left for a later slice.
- **Check alarm subject documented as actually implemented** (`AI Digest — alarm kontroli (exit <status>)`), not the plan's earlier "błąd: <unit>" form. Would change: none.
- **Closed lines for friday #13**: (a) p4, (c) p3, (b) p5; (d) carried to the new follow-ups #8 and #10.
- **Status `implemented` set despite open `[reviewer]`/`[human]` rows** (last phase, per the step prompt). Commit type `docs`; Progress shas and this handoff in a follow-up commit.
