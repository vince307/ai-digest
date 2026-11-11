# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-tdd audit-fixes-batch phase 3` step of run `2026-11-11-audit-fixes-s09`: Phase 2 is committed
(`7021ed4`), rows 2.1–2.5 ticked, 2.6 is `[reviewer]`. Next is Phase 3 (`Driver: tdd`). Phase 4's classifier reads the
new lines: ` record=failed | <cause>` (transcripts, summarise), `video=<id> count=failed | <cause>`, and from send
`send: week=<w> skipped: cannot compose the mail: …` (exit 1), `sent but not recorded marker=kept | …`,
`marker restore failed | …`, success `sent message_id=<id> response="…"` — keep these texts.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | 4 docs commits + `864da68` (p1) + p1 docs + `7021ed4` (`fix(audit-fixes-batch): … (p2)`) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the implement skill's status move is the orchestrator's) |
| `## Progress` rows remaining | 43 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-send.ts` | `sendOneWeek(…, older)`: an older week's compose failure is `skipped: cannot compose the mail: <cause>` (exit 1, `stop: false`); the `sendMail` result gives `message_id=` and `response="…"` (printable only, `"` to `'`, redacted, ≤200); `markSent` failure has its own line; a failed `restoreSendStarted` prints `marker restore failed \| <cause>` after the `marker=kept` failure line |
| `src/core/db/digests.ts` | `unsentOlder` returns `{ week }[]` only (env #7) |
| `src/core/run-send.test.ts`, `src/core/db/digests.test.ts` | 4 new cases + 1 reshaped SE-7 case + 1 new explicit-stays-2 case; success-line assertions loosened to the prefix; the fake server got `mode.dataReply`; `unsentOlder` test narrowed |
| `AGENTS.md` | `send` entry: new success line, exit-1 `skipped:` line, no exit-2 text for an older week |
| `context/changes/audit-fixes-batch/plan.md` | Progress 2.1–2.5 ticked with `7021ed4` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| RED (before the runner edits), 5 failing cases, all assertions | `AssertionError: expected 2 to be 1` (SE-7); `expected 'send: week=2026-W46 sent' to match /^send: week=2026-W46 sent message_id=…/` (SE-2); `expected [ …(2) ] to include 'send: week=2026-W45 sent but not reco…'` (SE-3); `expected [ Array(1) ] to include 'send: week=2026-W46 marker restore fa…'` (SE-4); `expected [ { week: '2026-W43', …(1) }, …(2) ] to deeply equal [ { week: '2026-W43' }, …(2) ]` (env #7) |
| GREEN: `vitest run src/core/run-send.test.ts src/core/db` | 137 passed (after loosening two existing assertions that matched the bare `sent` line) |
| Break 1: older compose failure back to `code: 2` | red: the SE-7 case only; restored |
| Break 2: older compose failure `stop: true` | red: the SE-7 case only (current week not sent); restored. Meta-check: the same case covers 1 and 2 through the exit code and the message count |
| Break 3: `markSent` failure through the lost-connection `failureLine` | red: the SE-3 case; restored |
| Break 4: `response=` without `redact` | red: the SE-2 case (the server reply echoes the recipient and password); restored. Meta-check: the id is redacted too but has no secret in it, so only the reply is proved |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 45 files, 977 tests (after p1 45 / 973: +4 tests, +0 files) |
| `pnpm build` | OK |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | fired on edits; nothing outstanding |

## 4. Next command

`/10x-tdd audit-fixes-batch phase 3`

## 5. Open

- Manual rows `[reviewer]`: 1.6, 2.6 (explicit `send <week>` unchanged; marker semantics `cleared|kept|none` unchanged; no migration).
- Phase 3 note: the SE-7 and SE-3/SE-4 lines above are what the alert mail carries; `check-sent`/`check-mail` work is next.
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
