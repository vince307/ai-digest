# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-plan-review` step: the plan is reviewed (`VERDICT: PROCEED`), five findings fixed in `plan.md`,
`change.md` is `plan_reviewed`. The next agent must not get wrong: every CLI entry (`run-settings.ts`,
`defaultRunSummariseDeps(root)`) passes a fresh `{ AI_DIGEST_ROOT: root }` to the settings store, never `process.env`
(plan Phase 1 § 4 „Root resolution”), and `settings.db` is created only by a write after every refusal.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model`, cut from `main` at `31add89` |
| Commits | 6 on top of `31add89`: change identity; research; plan; two handoff fixes; `docs(filters-prompts-model): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`; no row added or removed) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/filters-prompts-model/reviews/plan-review.md` | review report: 1 critical, 4 warnings, 4 observations, decisions, `VERDICT: PROCEED` |
| `context/changes/filters-prompts-model/plan.md` | fixes: Phase 5 `Full e2e in phase gate: yes` (F1); root resolution paragraph + case (F2); six `agent.ts` follow-ups deferred and re-armed (F3); budget fault fails closed + case (F4); `[e2e:limit]` dropped from S07-E3 (F5); row 2.7 reference and exact reinstall commands (F6); new `## Known risks` (F4, F7, F8, F9) |
| `context/changes/filters-prompts-model/change.md` | `status: plan_reviewed` |
| `context/changes/filters-prompts-model/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/filters-prompts-model` |
| `grep -c '^Driver:'` / `'^Full e2e in phase gate:'` in `plan.md` | 6 / 6 |
| `grep -c '^- \[ \]' plan.md` | 31 (unchanged; Success Criteria bullets ↔ Progress rows still 1:1) |
| Grounding (ls + grep) | 16/16 paths, all named symbols present (see the report's Grounding) |
| Code claims checked | `openDatabase` `DB_TOO_NEW`; `engineRoot` has no repo fallback vs `resolveRoot`; wrapper/pull regexes validate names and SUMS lines, never `meta`; `countGenerationsSince` throws on a faulty store; `fullyParallel: true` + `clearChatPause` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline after audit-fixes-ob158 `31add89` inherited, unverified here) |

No deliberate break: nothing executable was written.

## 4. Next command

`/10x-tdd filters-prompts-model phase 1`

## 5. Open

- **Rollout window**: owner reinstalls `deploy/` and copies the pull script before the first save in `/settings`
  (plan § Critical Implementation Details, row 2.7 with exact commands); else nightly backup refused, no data loss.
- **Follow-ups to write in Phase 5** (`follow-ups/review-fixes.md`): `supportedModels()` check, model/filters history,
  persistent summary history, `runBackup` newer-optional-db re-armed for `settings-migrations/0002`, and the six
  `src/core/summarise/agent.ts` follow-ups (plan Phase 2 § 2) re-armed.
- **Known risks** (plan `## Known risks`): bad-but-valid prompt; settings store fault makes chat/share unavailable with
  `chat_db=error`; bundle trap for `src/core/settings/defaults.ts` (decision 10 fallback); Phase 4 split point if needed.
- **`[human]` rows**: 2.7 reinstall + pull script; 3.6 preview budget/refusals and model list, live `claude-opus-5-5`;
  6.5 DESIGN-GAP layout/copy, nav label, history depth 20, filter bounds, prompt cap 32 000; 6.6 post-reinstall check.
- **`[visual]`**: row 6.4.

## 6. Autonomous decisions

1. **Verdict PROCEED, not RETHINK.** The approach (own store, fallback engine read, chat-sibling preview, S-06 filters)
   is grounded in code; findings were local. Would change: the engine unable to read a portal-created file (it can:
   same uid and mount).
2. **F2 fix: CLI passes `{ AI_DIGEST_ROOT: root }`**, rejected switching the store to a `root` argument (S-06 shape).
   Why: keeps the `share.ts` store shape and the portal call. Would change: the implementer finding the `env` shape
   leaks into many callers — then a `root` parameter.
3. **F3: defer the six `agent.ts` follow-ups.** Why: the edit adds a parameter and an export, no error path. Would
   change: Phase 2 touching classification or result parsing.
4. **F4: fail closed, no new catch in the guard.** Rejected: treating a store fault as budget 0 (could exceed the budget
   the night needs). Would change: owner wanting chat to survive a settings fault.
5. **F5: drop `[e2e:limit]` from E2E** rather than serialise across files. Would change: the E2E suite running with
   one worker.
6. **F8: no phase split.** Would change: a fresh agent returning `NEEDS_CONTINUATION` in Phase 4 — split at the
   preview pane.
7. No lessons file exists (`context/foundation/lessons.md`), none applied. `AskUserQuestion` triage replaced by in-place
   decisions per the run contract.
