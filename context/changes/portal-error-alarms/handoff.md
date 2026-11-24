# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-e2e` Phase 6 step of run `2026-11-23-audit-fixes-2`. All six phases are committed (Phase 6 `773d9f7`) and `change.md` is `implemented`. The next step is `/10x-impl-review`, which must build the image and run `scripts/image-smoke.sh`; `deploy/` changed in Phase 5 (reinstall after deploy, never Friday 05:00-09:15 Warsaw).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phases 1-5 `d77d3ca`, `b186896`, `46507c4`, `8be908a`, `49d4dde`; Phase 6 `773d9f7`, plus docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `[reviewer]` 1.7, 2.7, 3.6, 5.11, 5.12, 6.4; `[visual]` 4.6-4.8; `[human]` 4.5, 5.9, 5.10, 5.13-5.15 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/stream-reports.spec.ts` | new: chat stream with `meta`+`delta` and no end frame -> interrupted sentence, one report `kind=stream reason=cut`, no `error` field |
| `tests/e2e/manual-run.spec.ts` | new last test: poll 502 twice then connection dropped -> exactly one report `poll http_502` per load |
| `tests/e2e/team-summary-share.spec.ts` | new test before the send cases: skewed action keeps the draft, shows the refresh notice, reports `action_skew` with `build` |
| `context/changes/portal-error-alarms/plan.md`, `change.md` | rows 6.1-6.3 ticked with sha, status `implemented` |

## 3. Verification

| Command / check | Result |
|---|---|
| Deliberate breaks | (a) `StalePageNotice` render disabled in `share-composer.tsx`: share test red on `getByText("Portal został zaktualizowany...")` not visible; (b) `fault = "cut"` removed in `run-stream.ts`: cut test red (no report arrives, `waitForRequest` times out); (c) once-per-load flag removed from `poll-report.ts`: first version of the poll test stayed GREEN (`reportClientError` dedupes identical reports per load), so the test was changed to fail the later ticks with a different word (`network`) and then went red: `Expected length: 1 Received length: 2` (`http_502`, `network`). All restored via `git checkout`. Meta-check: each break reverts a Phase 3-4 product line; (c) proves the poll reporter's own flag, not the lib dedupe |
| Playwright full suite | 112 passed = baseline 109 + 3; ports 3100-3103 free after |
| Vitest (sandbox disabled) | 191 files / 3557 tests = unchanged since Phase 5 (no new rows) |
| lint, typegen, tsc | clean; `prettier --check` clean for `team-summary-share.spec.ts` and the new spec (`manual-run.spec.ts` was already unformatted before this phase, left as is; `tests/` is outside `format:check`) |
| `pnpm build` (via the suite's webServer), `scripts/portal-local.sh smoke 3100` | ok |

## 4. Next command

`/10x-impl-review portal-error-alarms`

## 5. Open

- Manual: 1.7, 2.7, 3.6, 5.11, 5.12, 6.4 `[reviewer]`; 4.6-4.8 `[visual]` (share notice and removal sentence screenshots); 4.5, 5.9, 5.10, 5.13-5.15 `[human]`.
- Image smoke build-id/reporter PASS lines still need an image build (impl-review, `scripts/image-smoke.sh`).
- After deploy: reinstall `deploy/` (runbook § 15), outside Friday 05:00-09:15 Warsaw.
- Known risks F6, F7, F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Share skew test location | `team-summary-share.spec.ts` (serial, project `share`), reusing its draft | `action-skew.spec.ts` as the plan says | reaching a draft there needs a chat generation in project `chromium`, which owns the chat-wide slot/pause/budget that item-chat mutates and `share` runs after it for that reason | owner wanting it beside the other skew tests (then a chat-state guard) |
| 2 | Poll test shape | 502 twice, then `abort` | 502 on every tick | identical words are deduped by `reportClientError`, so the once-flag break stayed green | - |
| 3 | Exec mode | manual gate, commit message and next-phase prompts decided in place, stopped after Phase 6 | AskUserQuestion | contract rule 1 | - |
