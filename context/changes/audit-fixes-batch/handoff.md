# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-tdd audit-fixes-batch phase 3` step of run `2026-11-11-audit-fixes-s09`: Phase 3 is committed
(`93eec53`), rows 3.1–3.6 ticked, 3.7–3.8 are `[reviewer]`. Next is Phase 4 (the daily wrapper). Its classifier reads
these engine lines and exit codes: `check-mail: ok host=***` (stdout, exit 0), `check-mail: failed | <cause>` (stderr,
exit 1), `check-mail: mail configuration missing or invalid: <NAMES>` and `usage: check-mail` (stderr, exit 2);
`^0/N channels ok` (fetch summary, stdout); `^stopped: ` (stdout, transcripts and summarise); `record=failed` /
`count=failed` (stdout lines of transcripts / summarise); from send `skipped: cannot compose the mail: …`, `sent but
not recorded marker=kept | …`, `marker restore failed | …`. Do not rename them.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | docs commits + p1 (`864da68`) + p2 (`7021ed4`) + p3 (`93eec53`, `feat(audit-fixes-batch): komenda check-mail, check-sent --previous i mail alarmowy (p3)`) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-check-mail.ts` | `runCheckMail`: `readMailConfig` -> `createTransport().verify()` -> `close()`; never `sendMail`; redacted lines; `defaultRunCheckMailDeps` (socketTimeout 30 s) |
| `src/core/cli.ts` | `check-mail` in the allow-list and usage, lazy import; usage text shows `check-sent [--previous]` |
| `src/core/run-check-sent.ts`, `src/core/digest/week.ts` | `--previous` (only accepted argument); `previousIsoWeek` = Warsaw date minus 7 days at noon UTC (DST-safe) |
| `src/core/run-notify-failure.ts` | check subject `AI Digest — alarm kontroli (exit <status>)` and new intro; first three `run: ` lines kept when over 500 lines (`HEAD_LINES`), omission count excludes them; `scrubUserinfo` inside `redact` (subject too) |
| `src/core/run-check-mail.test.ts` (new, 7 cases), `run-check-sent.test.ts` (+4), `run-notify-failure.test.ts` (+3, one old subject case replaced), `run-fetch.test.ts` (+2), `run-transcripts.test.ts` (+2), `run-summarise.test.ts` (+4) | tests; `allChannelsFail` flag in the fetch fake |
| `scripts/image-smoke.sh` | `PASS: check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)` |
| `AGENTS.md` | `check-mail`, `check-sent [--previous]`, notify-failure subject/head/userinfo, structure entry |
| `context/changes/audit-fixes-batch/plan.md` | Progress 3.1–3.6 ticked with `93eec53` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| RED (stub `runCheckMail` returning 99) | `AssertionError: expected 99 to be +0` (7 cases); check-sent: `expected [] to deeply equal [ 'check: week=2026-W13 not built' ]` and `expected 'usage: check-sent' to contain 'usage: check-sent [--previous]'`; notify-failure: 3 new cases red (subject/intro, head lines, userinfo). Contract cases in fetch/transcripts/summarise passed at once (they pin today's lines), as the plan allows |
| GREEN: the six test files | 151 passed (after fixing my own W46 -> W47 expectation) |
| Break 1: `check-mail` calls `sendMail` instead of `verify()` | red: the ok case (`commands` / out) and "never calls sendMail"; restored. Meta-check: the in-process server sees MAIL/DATA only when a message is sent, so it proves the no-send claim |
| Break 2: failure line without `redact` | red: the refused-AUTH case (server error echoes user and password); restored |
| Break 3: previous week as `now - 168 h` | red: the DST case only; restored. Meta-check: the other two `--previous` cases stay green, so the DST case is what distinguishes the two |
| Break 4: `HEAD_LINES = 0` | red: the OB-5 case only; restored |
| Break 5: summarise streak line `stopped:` -> `halted:` | red: 5 cases incl. the new contract case; restored. Meta-check: older tests already pinned it; the contract case adds the stdout-only and exactly-one property |
| `pnpm lint` / typecheck | OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 46 files, 998 tests (after p2 45 / 977: +1 file, +21 tests) |
| `pnpm build` | OK |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `PASS: check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `ALL PASSED` |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | fired on edits; nothing outstanding |

## 4. Next command

`/10x-tdd audit-fixes-batch phase 4`

## 5. Open

- Manual rows `[reviewer]`: 1.6, 2.6, 3.7 (image log `^PASS: check-mail fails closed` at ship), 3.8 (check-mail never sends; lazy import; no secret in lines; `check-sent` without argument unchanged).
- Phase 4 note: `check-mail` exit 1 must alarm (daily), exit 2 also; the wrapper reads codes, not the `check-mail:` text. `check-sent --previous` is for Phase 5's Monday–Thursday rule.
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
