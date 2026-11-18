# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-tdd` Phase 4 step of run `2026-11-18-silent-fallbacks-s09`. Phase 4 is committed (`db8d11a`) and green; rows 4.1–4.6 ticked;
4.7 `[reviewer]`, 4.8 `[reviewer]`, 4.9–4.11 `[human]` are not mine. The next agent must not get wrong: Phase 5 is browser-only, and the Friday
reasons live in `step` (`friday_alerts`), not in `mode_friday`, because `step` deletes the capture file.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail` |
| Commits | 4 docs + P1 `a59a22f` + P2 `f259e8e` + P3 `0104a25` + P4 `db8d11a` + handoffs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 16 (open `[reviewer]`: 1.5, 2.5, 3.8, 4.7, 4.8; `[human]`: 3.5, 3.6, 4.9–4.11; `[visual]`: 3.7; Phase 5 untouched) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `friday_alerts` (called inside `step` when `MODE=friday`): `recipients-store`, `recipients-rejected` into `RUN_REASONS` via `check_fail`; header comment |
| `deploy/ops/ad-ops-root` | `runs` portal filter gains `test_mail=`, `prompt_image=` (`sources=` was already there) |
| `deploy/systemd/ai-digest-run.test.ts` | new describe "ai-digest-run friday: recipients reasons" (6 rows) |
| `deploy/ops/ad-ops.test.ts` | the chat/share/settings words row extended (test_mail sent/failed with smtp, prompt_image, sources, kind=recipients_default) |
| `deploy/README.md` | § 7 `MAIL_TO` = fallback + alert address, § 15 reasons and words, § 16 card and the `test-mail` engine-path proof, rollback note |
| `AGENTS.md`, `.env.example`, `src/core/cli.ts` | recipients/test-mail text, `settings set-recipients\|default-recipients`, `test-mail`, `send: recipients=` line; CLI usage string |
| `src/core/db/share.ts` | private `parseRecipients` renamed `parseStoredRecipients` (seam sweep: one `parseRecipients`) |
| two archived `follow-ups/review-fixes.md` | recent-recipients re-deferred; proc-lookup § 1 closed in substance |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | `friday: recipients reasons > a store fallback on exit 1 records recipients-store`: `AssertionError: expected '' to be 'recipients-store'`; 5 friday rows plus the ad-ops row (`expected [ …(15) ] to deeply equal [ …(18) ]`) red |
| GREEN | `deploy/` 8 files / 671 tests green |
| lint + format, typecheck | green |
| unit (sandbox disabled) | 164 files / 3168 tests = after phase 3 (164 / 3162) + 0 files / 6 tests |
| build, smoke 3100 | green; port free after |
| E2E | skipped: `Full e2e in phase gate: no` |
| shellcheck v0.11.0 (ops-check file set) | exit 0, no finding |
| install-ops.test.sh in ubuntu:24.04 | ALL PASSED |
| Deliberate breaks | (a) `friday_alerts` only when `rc == 0`: 3 friday rows red (store on exit 1, rejected, both); (b) `test_mail=` dropped from the filter: the ad-ops words row red; both restored, green |
| Meta-check | (a) the exit-0 store rows stayed green, so the red rows prove exactly the exit-1 path (the step's own code is not what adds the word); rollback rows (old image output with and without a failing exit) are quiet, proving the new wrapper over an old image makes no false reason; the old wrapper never greps these lines (exit code still alerts) |
| Seam sweep | one `parseRecipients` (`src/core/mail/recipients.ts`), one `warsawDayStart` (`mail/day.ts`), one `smtpWord` (`mail/smtp.ts`); no MAIL_TO-only text left in README/AGENTS/`run-send.ts`/`.env.example` |

## 4. Next command

`/10x-e2e digest-recipients-test-mail phase 5`

## 5. Open

- 4.7/4.8 `[reviewer]`; 4.9–4.11 `[human]` (reinstall `deploy/`, first Friday send, live test mail) as in the plan; 1.5, 2.5, 3.8 `[reviewer]`, 3.5/3.6 `[human]`, 3.7 `[visual]` still pending.
- The Friday reasons reach the record only (`ssh ad-ops runs` keeps `run: mode=` lines); no new alarm path, the exit code decides.
- Known risks unchanged.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill prompts (mixed phase, commit, next phase) | TDD the wrapper and filter; docs and sweep inline; `Driver: tdd (mixed …)`; proposed message; stop after P4 | AskUserQuestion | contract rule 1 | none |
| 2 | Duplicate `parseRecipients` in `db/share.ts` (a different private JSON reader) | renamed `parseStoredRecipients` | leave | the sweep says one definition | none |
| 3 | `check_fail` reused for Friday reasons | reuse (same `RUN_REASONS` record path) | new helper | identical semantics | a Friday-only vocabulary check |
| 4 | `src/core/cli.ts` usage string | added set-recipients/default-recipients | leave stale | stale text in sweep scope | none |
