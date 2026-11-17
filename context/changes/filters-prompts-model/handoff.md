# Handoff — `filters-prompts-model` (slice S-07)

The `/10x-impl-review` step wrote this. The full-plan review is saved: `MERGE: CLEAR`, 0 critical, 4 warnings fixed in `c59d6bb`, 6 observations, and `change.md` is `impl_reviewed`. What the next agent must not get wrong: the visual gate is still owed (row 6.4). `settings.spec.ts` writes `data/sources.yaml` and runs only in the Playwright project `settings` (after `share`), so screenshots need their own server on the visual port 3101, not the E2E root.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` (base `main` at `31add89`) |
| Commits | P1–P6 as before, then `c59d6bb` (impl-review fixes), then this `docs(filters-prompts-model): impl review` commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows left | 6 (`grep -c '^- \[ \]' plan.md`): 2.6 `[reviewer] (CI at ship)`, 6.4 `[visual]`, and `[human]` 2.7, 3.6, 6.5, 6.6 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/filters-prompts-model/reviews/impl-review.md` | the full-plan report: suites, breaks, F1–F10, security checklist, the `MERGE:` line |
| `src/core/run-settings.ts` | `show` prints the model from `effectiveSummariseConfig` (F4) |
| `src/core/run-settings.test.ts` | case "a stored model off the allow-list shows the image model summarise will use" |
| `src/core/settings/preview.test.ts` | cases "an agent that throws … query_failed" and "a client disconnect … disconnected" (F3) |
| `AGENTS.md` | Settings bullet: the `settings_preview=` word shape (F2) |
| `deploy/README.md` | § 13: filters after a rollback (F1). § 15: preview words and the installer's `changed:` list (F2). § 16: a faulty `settings.db` takes chat and share down (F2) |
| `context/changes/filters-prompts-model/follow-ups/review-fixes.md` | #10–#13 with `Trigger:` lines |
| `context/changes/filters-prompts-model/change.md` | status `impl_reviewed`; DESIGN-GAP row S10 names `model-form.tsx` only (F8) |
| `context/changes/filters-prompts-model/plan.md` | rows 1.4, 2.5, 3.5, 4.4, 5.4, 6.3 ticked |

## 3. Verification

Baseline `31add89`: 117 files / 2560 tests (2558 + 2 skipped), e2e 55.

| Command | Result |
|---|---|
| lint + format:check, typegen + tsc | green, before and after the fixes |
| Vitest | before the fixes 132 files / 2697 passed (+15 files, +137; the 2 baseline skips are `skipIf(root)` and run as non-root); after them 2700 passed (+3 new cases) |
| build + smoke 3100 | green twice |
| Full Playwright | 60 passed (55 + 5) twice; ports 3100/3102/3103 free |
| shellcheck list | clean |
| `install-ops.test.sh` container | `PASS: systemd units installed and verified`, `ALL PASSED` |
| image build + `image-smoke.sh` | the settings-track and settings.db backup lines, `ALL PASSED` |
| `validate-rule-files.sh` | PASS (24 files, 281 paths) |

Deliberate breaks, each red and then restored; the full table is in the report:
- store `readHandle` without `existsSync`;
- engine fallback `try` removed;
- `beginPreview` before the availability refusal;
- `setPause` dropped;
- `actions.ts` importing `settings/preview`;
- E2E `restorePromptVersion` taking the newest.

Meta-check: an agent throw mapped to `stopped` survived the whole suite. The Phase 3 tests pinned the planned contract but not the error edges. The new cases go red on that break and on a dropped signal listener.

## 4. Next command

`visual gate (/settings: every state light + dark, 1280 + ~400 px), then /10x-archive filters-prompts-model and ship`

## 5. Open

- [ ] `[visual]` 6.4: default (no store), versions list, unsaved edit, preview running, preview done side by side, preview refused (budget, run active, disabled), filters out of range, model saved, store unavailable (`too_new`), no candidates. Light and dark, 1280 and 400 px.
- [ ] `[reviewer] (CI at ship)` 2.6: `scripts/ci-local.sh --log <merge sha> image` shows `PASS: backup in the image: settings.db snapshotted when present` and `ALL PASSED`; the `ops-check` log shows `PASS: systemd units installed and verified` and `ALL PASSED`.
- [ ] `[human]` 2.7: reinstall `deploy/` and copy `deploy/home/ai-digest-pull.sh` **before the first save in `/settings`**.
- [ ] `[human]` 3.6: preview budget and refusals; after the token, one live `claude-opus-5-5` preview.
- [ ] `[human]` 6.5: DESIGN-GAP layout and copy, the nav label, history depth 20, the bounds, the 32 000 cap.
- [ ] `[human]` 6.6: after the reinstall, the journal, the header `prompt=data`, backup meta and the pull ack.
- Follow-ups #1–#13 in `follow-ups/review-fixes.md`. New: #10 (`preview.ts` `execute` error edges), #11 (`operations.ts` `savePromptVersion` atomicity), #12 (`invalid` duplicate, `chat/agent.ts` exports), #13 (`settings-props.ts` `settings_db=sources` word).
- The preview spec relies on `clearChatPause()` and the daily budget of 30. If chat or share specs are added, count their turns.

## 6. Autonomous decisions

1. **F3 fixed partly, not fully.** I added only the throw and disconnect cases. Deferred: the deadline, timer and fallback-pause cases, which need fake timers around `withDeadline` and `setTimeout`. Why: those two paths are the likely regressions, and the brief asks to fix a WARNING only where it is cheap. What would change it: the next edit of `preview.ts` (follow-up #10 trigger).
2. **F4 fixed in code.** I could have recorded it instead, but the emergency CLI misreporting what the night uses is cheap to fix and has a red-proven case.
3. **The overall verdict is APPROVED after the fixes.** Four warnings stood at review time, so the verdict was NEEDS ATTENTION before them. Every warning is fixed or deferred with a trigger. Per the brief, warnings never block.
4. **The full gate and E2E were re-run after the fixes.** The E2E break had built broken code into `.next`, so the rebuild also leaves a clean build for the next step.
5. No lessons file exists; none was applied. Playwright, Vitest, Docker and git writes ran with the sandbox disabled (profile § 8). No `AskUserQuestion`: the triage followed the brief (CRITICAL fix, WARNING fix if cheap, else a follow-up).
