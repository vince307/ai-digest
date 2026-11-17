# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-e2e phase 6` step: the Phase 6 E2E rows are committed (`207c746`) and `change.md` is `implemented`. The `[visual]` row 6.4 and the `[human]` rows are open. The next agent must not get wrong: `settings.spec.ts` runs only in the new Playwright project `settings` (after `share`), because it writes `data/sources.yaml` (portal-sources asserts it absent) and previews through the chat's slot.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | P1-P5 as before, `207c746` P6 E2E, then this epilogue/handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows left | 12 (`grep -c '^- \[ \]' plan.md`): all `[reviewer]`, `[visual]`, `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/settings.spec.ts` | serial, project `settings`: `settings-filters` (S07-E1), `settings-prompt-versions` (S07-E2), `settings-preview` (S07-E3) |
| `tests/e2e/settings.anon.spec.ts` | `settings-gate`: anonymous `/settings` redirects to `/login?next=%2Fsettings`; anonymous `POST /api/settings/preview` is 401 (S07-E4) |
| `playwright.config.ts` | new project `settings` (`testMatch` `settings.spec.ts`, depends on `share`); `chromium` ignores that file. The `webServer` entries are untouched |
| `context/changes/filters-prompts-model/plan.md` | rows 6.1, 6.2 ticked with `207c746` |
| `context/changes/filters-prompts-model/change.md` | status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`, `format:check`, `next typegen` + `tsc --noEmit` | green |
| Full `pnpm exec playwright test` (sandbox off) | 60 passed (baseline 55, +5 new tests); ports 3102/3103 free afterwards |
| Break 1: `setFilters` writes `<root>/sources.yaml` instead of the store | `settings-filters` red (`Expected "240" Received "180"` after reload); restored. Meta: the first try (write the root file only when no data file exists) stayed green because `portal-sources` had already created `data/sources.yaml`; the break had to be unconditional |
| Break 2: preview saves the candidate through a writable summaries store | `settings-preview` red: the item page showed the fake `Testowy podgląd E2E` instead of `Zażółć gęślą jaźń w agentach`; restored |
| Break 3: `restorePromptVersion` takes the newest version, not the given id | `settings-prompt-versions` red at `toHaveValue(first)` after the restore; restored |
| Break 4: `/settings` and `/api/settings/preview` added to the proxy `OPEN_PATHS` | `settings-gate` page case red (`/login` without `next`, the page's own `requireSession`); the 401 POST case stayed green because the route checks the session itself. That is defence in depth, not a gap |
| Unit / build / smoke | not re-run: this step changed only `tests/e2e`, `playwright.config.ts` and docs (the full E2E builds the app) |

## 4. Next command

`/10x-impl-review filters-prompts-model`

## 5. Open

- `[visual]` 6.4 (orchestrator's visual gate); `[human]` 6.5, 6.6; `[reviewer]` 2.5, 2.6, 2.7, 3.5, 3.6, 4.4, 5.4, 6.3 as in `plan.md`.
- Follow-ups stay in `follow-ups/review-fixes.md`.
- No `[e2e:limit]` case, per plan-review F5; the pause is covered by the Phase 3 operation and route tests.
- The preview spec relies on `clearChatPause()` and the daily budget (30): `settings` runs after `share`; if more chat/share specs are added, count their turns.

## 6. Autonomous decisions

1. Merged S07-E3 into `settings.spec.ts` and gave it its own Playwright project after `share`. Rejected: running it in `chromium` (item-chat's `[e2e:limit]` pauses the chat, and the filters save breaks `portal-sources`' "data/sources.yaml absent" assertion), and running in `share` (parallel with the share spec on the single-flight slot). Would change: `portal-sources` stops asserting the file's absence, or the chat slot becomes per-feature.
2. Out-of-range filter check disables the form's native validation (`noValidate`) so the server's refusal is what is tested.
3. The filters test restores 180/10 through the UI at its end, so later readers of the file see the seed values.
4. No lessons file exists; none applied. Playwright and the gate ran with the sandbox disabled.
