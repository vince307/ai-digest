# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Phases 1, 2 and 3 are done and committed (`e776019`, `74868a6`, `83ed3b4`). Phase 3 made an orphaned manual request (over 60 s, no state) stop blocking the portal and the buttons, and made the wrapper and the fake pickup run the newest request. Phase 4 (manual path unit visibility, seam sweep) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms` |
| Commits | new, research, plan, merge, plan-review, Phase 1 (`e776019`), Phase 2 (`74868a6`), Phase 3 (`83ed3b4`), this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 22 (Phase 3: 3.1–3.5 ticked with sha, 3.6 `[visual]` and 3.7 `[reviewer]` left) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/manual/status.ts`, `request.ts` | `notPickedUp(entry, now)` shared by `view` and the `busy` predicate |
| `src/app/dashboard/manual-copy.ts` | `actionsDisabled` no longer true for `not_picked_up` |
| `deploy/systemd/ai-digest-run.sh`, `tests/e2e/support/manual-pickup.ts` | newest-id pick (both pick sites), `deploy/README.md` § 18 |
| `deploy/manual-fixtures.ts` | `NOT_PICKED_UP_SECONDS = 60` |
| `src/core/manual/manual.test.ts`, `pickup-parity.test.ts`, `manual-copy.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `tests/e2e/manual-run.spec.ts` | new boundary row, fixture row, flipped rows, E2E title „… does not block a second one” |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| RED | 4 assertion failures: `expected true to be false` (actionsDisabled not_picked_up), `expected false to be true` (61 s request), `expected 60000 to be NaN` (fixture), `expected [ 'fetch' ] to deeply equal [ 'build-digest' ]` (wrapper pick) |
| Deliberate breaks | (a) busy predicate unbounded: 61 s core row red; (b) `not_picked_up` back in `actionsDisabled`: copy row red AND the updated E2E test red (`toBeEnabled` failed); (c) oldest-first in `mode_manual`: wrapper pick row red; each restored, green again |
| Meta-check | (b) in E2E shows the rendered buttons follow `actionsDisabled`; (c) runs the real wrapper in dry-run; the fake pickup is test support (its parity row `pickup-parity.test.ts` was flipped to newest too) |
| lint / format / typecheck | green (a Prettier reflow and an unused-arg lint warning fixed) |
| unit (sandbox off) | baseline 158 files; now 158 files, 3057 tests passing (+2 vs the 3055 after phase 2; baseline-relative delta +2 tests, 0 files) |
| shellcheck v0.11.0 | clean (exit 0) |
| build / smoke 3100 | green / `portal-local: ok` |
| e2e (sandbox off) | 74 passed (baseline 74), no flaky retry; ports 3100/3102/3103 free after |

## 4. Next command

`/10x-tdd silent-fallback-alarms phase 4`

## 5. Open

- `[visual]` 3.6, `[reviewer]` 3.7, `[reviewer]` 2.6, `[human]` 2.7, post-ship 4.10–4.12 as in the plan.
- Phase 4 reuses `NOT_PICKED_UP_SECONDS` in the wrapper; seam sweep: mark archived backup follow-up item 4 closed, amend S-08 follow-up 7 (the wrapper now runs the newest).
- Wrapper changes reach production only with the `[human]` reinstall of `deploy/`.
- No lessons file exists.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Commit set | planned files only (plus `pickup-parity.test.ts`, which pinned oldest-first) | stage all | contract | unrelated dirty paths (none existed) |
| 2 | Manual gate / next-phase prompts | skipped, stopped after phase | wait | unattended run | none |
| 3 | Extra file | flipped `src/core/manual/pickup-parity.test.ts` (not in the plan's list) | leave red | it pins the fake pickup's pick order, which the plan changes | none |
| 4 | Commit message | `fix(...)` Polish | `test(...)` | production code is the point | none |
