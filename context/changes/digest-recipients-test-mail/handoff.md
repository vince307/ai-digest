# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-plan-review` step of run `2026-11-18-silent-fallbacks-s09`. Verdict PROCEED: 0 critical, 6 warnings
and 4 observations, nine fixed in `plan.md`, one accepted into `## Known risks`; `change.md` is `plan_reviewed`. The next
agent must not get wrong: `send` reads the list with `{ AI_DIGEST_ROOT: deps.root, MAIL_TO }`, never `deps.env` (F2), and
a partial older week returns `stop: false` (F3); the portal test mail never falls back to `MAIL_TO`, and no address
appears in any line.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `eb72da0` |
| Commits | 4 on the branch: change identity, research, plan, `docs(digest-recipients-test-mail): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/reviews/plan-review.md` | the review: findings F1–F10, focus checks, `VERDICT: PROCEED` |
| `context/changes/digest-recipients-test-mail/plan.md` | fixes F1–F9 in Key Discoveries, Phases 1–5, rows 3.7 and 4.10; new `## Known risks` |
| `context/changes/digest-recipients-test-mail/change.md` | status `planned` → `plan_reviewed` |
| `context/changes/digest-recipients-test-mail/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-recipients-test-mail` |
| Paths/symbols grounding | 23/23 paths, every named symbol found (`readMailConfig`, `redactor`, `CERTAIN_CODES`, `warsawDayStart`, `smtpWord`, `readPoolRows`, `guardStore`, `readSessionConfig`, `SINK_REJECT_ADDRESS`, …) |
| Code checks behind findings | `ai-digest-run.sh` `step` deletes `$OUT_FILE` before returning (F1); `defaultRunSendDeps` `env: process.env` + `settingsDbPath` root from env only (F2); `runSend` older-week `stop` loop (F3); `ad-ops-root` `cmd_runs` keeps only `^run: mode=` (F5); `readSessionConfig` needs no SMTP name (F6) |
| `grep -c '^- \[ \]' plan.md` | 34 (unchanged; Progress ↔ criteria still one-to-one) |
| `Driver:` / `Full e2e in phase gate:` | checked right for all 5 phases (tdd/no, tdd/no, impl/yes, tdd/no, e2e/yes) |
| gate suites | not run: docs-only step, no code changed (baseline in the contract) |

## 4. Next command

`/10x-tdd digest-recipients-test-mail` (Phase 1, `Driver: tdd`)

## 5. Open

- Human checklist (Progress): 3.5 owner confirms product defaults (cap 5/day, `To`, store-fault alert, partial alert,
  G1–G3 copy); 3.6 owner confirms the PRD reading (portal test via portal SMTP copy, needs a saved list); 3.7 visual gate
  of every card state, method in the Phase 3 Implementation Note (scratch root only, never `data/`); 4.9 reinstall
  `deploy/` after deploy; 4.10 first Friday send (journal + inboxes, not `ssh ad-ops runs` for `send:` lines); 4.11 one
  live test mail; 4.8 `[reviewer] (CI at ship)` ops-check log.
- DESIGN-GAPs G1 (card), G2 (test button states incl. the new `busy` copy, transport note), G3 (test mail): `plan.md`
  Phase 2 § 2 and Phase 3 § 3, noted in `change.md`.
- Follow-up bookkeeping in Phase 4 § 4: team-summary-share „recent-recipients” re-deferred; portal-proc-lookup § 1 closed in
  substance. Filters-prompts-model 11 (P1) and 13 (P3) folded in.
- Known risks (`plan.md` `## Known risks`): Phase 1 size; E2E `CI=1` retries vs the cap of 5; no cross-process in-flight
  guard for the test mail.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's „How to proceed” and per-finding triage prompts | triaged myself: fix in plan, accept F10 | AskUserQuestion | contract rule 1; step prompt: CRITICAL fix, WARNING fix if obvious | none |
| 2 | Deep-mode sub-agent | checked claims inline | one general-purpose sub-agent | each risky claim was one file read; cheaper and seen first-hand | claims spanning many modules |
| 3 | Visual gate for unreachable states (F6) | scratch E2E root on 3101: failed via an all-rejected list, uncertain via a dead `SMTP_PORT`, no SMTP via a restart without `SMTP_HOST`, store via a junk `settings.db` in the scratch root | writing to `data/`; skipping those states | step prompt asks for a method without `data/`; profile § 9 forbids product-DB writes, a throw-away root is not one | the visual-gate reference forbidding any file edit in a test root |
| 4 | Test-mail concurrency (F4) | process-local in-flight flag → `busy` | a stored `beginSend`-like row | a test mail has no week marker to protect; no migration needed | the owner wanting cross-process exclusivity |
| 5 | PRD FR-013 narrowing (portal test needs a saved list) | kept, `[human]` 3.6 names it | overturn | follows from `portal.env` having no `MAIL_TO`; not clearly wrong | owner adds `MAIL_TO` to `portal.env` |
| 6 | Verdict | PROCEED | RETHINK | findings are wiring/wording gaps, not approach | a finding showing the key/effective-read design cannot keep rollback safety |
