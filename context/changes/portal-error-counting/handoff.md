# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-tdd portal-error-counting phase 3` (run `2026-11-24-audit-fixes-3`). Phase 3 is implemented test-first and
committed (`2ab3488`). The next agent must not get wrong: the daily line now has twelve fields (five unchanged, then `faults= anon_errors= refused= restarts= oom= starts= dropped=`); counts go through `portal_count` in the wrapper (suppressed/repeats sums). `deploy/` changed, so it reaches the server only through DEPLOY_CMD's reinstall.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phase 1 `d8c01d9`, phase 2 `fd4bd8f`, phase 3 `2ab3488`; this handoff in a follow-up docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | untouched (orchestrator owns it) |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`); rows 3.1–3.4 ticked, 3.5–3.10 `[human]` open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/engine-line-fixtures.ts` | `PORTAL_ERROR_EREs` + `requestAnon`, `fault`, `refusedOwner`, `restart`, `oom`, `start`, `droppedOwner` |
| `deploy/systemd/ai-digest-run.sh` | `portal_count`, `PORTAL_*_MAX` globals, extended `portal_errors_line` |
| `deploy/systemd/ai-digest-run.test.ts` | `describe("portal-error-counting p3 …")` harness rows; old rows read the five leading fields |
| `src/core/portal/journal-seam.test.ts` | `describe("portal lines against the new counter EREs …")`: fault allow-list, state words, class EREs |
| `plan.md` | rows 3.1–3.4 ticked with `2ab3488`; Phase 3 driver stays `tdd` |

## 3. Verification

| Command | Result |
|---|---|
| First RED | `AssertionError: expected 'run: mode=daily portal_errors=0 clien…' to be 'faults=4 anon_errors=0 refused=0 rest…'`; seam: `AssertionError: portal: chat_turn=error reason=error | TypeError: expected false to be true`; 9 failed / 12 passed |
| GREEN | 451 passed (seam + wrapper files) |
| Break (a) drop `repeats` from the sum | red: `a repeats=3 request_error line alone counts 3`; restored |
| Break (b) restarts count exit 143 | red: `stopped exit=137 oom=true counts a restart …`; restored |
| Break (c) `fault` ERE without `( |$)` | STAYED GREEN at first (no exclusion row distinguished it; the plan's `share_generate=failed reason=model` row cannot). Strengthened with state rows `chat_turn=errors` and `result=iox`; then red: `portal: chat_turn=errors: expected true to be false`; restored |
| Meta-check | (a), (b) run the real wrapper on a stub journal, so they prove the bash arithmetic, not the TS fixture; the wrapper-spelling test is a substring check, so a fixture ERE that is a prefix of the script's ERE passes it (that is why (c) needed the seam row) |
| shellcheck v0.11.0 on the wrapper | clean; `bash -n` ok |
| lint, format:check, typegen + tsc | ok |
| Vitest (sandbox off) | baseline 205 files / 3771 tests → 205 files / 3780 tests (+9, no new file; main baseline 202 / 3751) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Image | `engine-line-fixtures.ts` already copied; no import added; Dockerfile/.dockerignore untouched |
| Lessons | `lessons.md` absent; contract image lesson applied |
| Background processes | none left |

## 4. Next command

`/10x-tdd portal-error-counting phase 4`

## 5. Open

- `[human]` rows: 1.7, 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7. `[reviewer]`: 4.5, 5.5, 6.4–6.7.
- The `fault` seam rows use literal lines per call site (not each real logger), so a future format change at a site is not
  caught by them; the allow-list is a snapshot (plan Open Risks).
- Docs (runbook/AGENTS.md mention of the new fields) belong to Phase 6.
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, message `feat(portal-error-counting): dzienne liczenie w
  wrapperze (p3)`, stop after Phase 3, manual gate not waited for (rows 3.5–3.10 left open).
- **Gate: implementation absent** (no `faults=`/`portal_count`): no `tdd → impl` redirect.
- **Deviation**: `restarts`/`oom`/`starts`/`dropped` use plain line counts (no suppressed/repeats sums; those lines are never
  deduplicated); the plan's sums apply to request_error, client_error classes, `faults` and `refused`.
- **Break (c)** needed an extra pinned row (see §3); old counter rows keep byte-identical leading fields through a `counterLine`
  helper that strips the new tail.
