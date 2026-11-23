# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-impl-review` step of run `2026-11-23-audit-fixes-2`. The full plan (phases 1–5) is reviewed and the verdict is APPROVED with `MERGE: CLEAR`. Two warnings were fixed in `0942c1a`. The next step is archive. Ship must still reinstall `deploy/` after the verified deploy (runbook § 15), never in the Friday 05:00–09:15 Warsaw window.

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | identity … P5 `fdb9917`, handoff `ca86cf5`, review fix `0942c1a`, review docs commit (this handoff) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-23-audit-fixes-2/run-log.md |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 8: `[reviewer] (CI at ship)` 5.4 and `[human]` 2.8, 3.6, 4.6, 4.7, 5.5, 5.6, 5.7 |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/wrapper-alarm-gaps/reviews/impl-review.md` | full-plan review report (F1–F6, ending with the `MERGE: CLEAR` line) |
| `deploy/systemd/ai-digest-run.sh` | F2: `friday_alerts` writes `recipients-configured` through `write_stamp` |
| `AGENTS.md` | F1: the CLI `test-mail` store fallback, `store=no_root`, the `sent` field order |
| `context/changes/wrapper-alarm-gaps/follow-ups/review-fixes.md` | F4 (`write_stamp` `mv -fT`) and F5 (`runTestMail` tail), each with a `Trigger:` |
| `context/changes/wrapper-alarm-gaps/plan.md` | rows 1.6, 2.9, 3.7, 5.3 ticked |
| `context/changes/wrapper-alarm-gaps/change.md` | status `impl_reviewed` |

## 3. Verification

All of these ran in this step with the sandbox disabled.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| Vitest full | 183 files / 3451 tests (baseline 183 / 3391: +0 files, +60 tests) |
| After the F2 fix, `vitest run deploy/` | 8 files / 743 tests green |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | green, `portal-local: ok` |
| `pnpm exec playwright test` (full) | 109 passed (baseline 109, +0) |
| `docker build --platform linux/amd64 -t ai-digest:local .`; `scripts/image-smoke.sh ai-digest:local` | exit 0, ends `ALL PASSED`; the PASS lines include `PASS: usage track in the image` and `PASS: backup in the image: settings.db snapshotted when present` |
| shellcheck (AGENTS.md file set), before and after the fix | exit 0 |
| `install-ops.test.sh` in ubuntu:24.04 | `ALL PASSED` |
| `validate-rule-files.sh` after the AGENTS.md edit | PASS (28 files, 0 missing) |
| Import guard | only `src/core/manual/status.ts`; no `Dockerfile`/`.dockerignore` diff |

Two deliberate breaks were re-executed, and each was restored afterwards:

- **P2 tdd RED:** removing the `mode_friday` `WORST` raise turned the „pre-S-09 sent line with settings.db present …” row red (`expected 0 to be greater than or equal to 1`). The row runs the real script on captured `send` output, so it proves the wrapper, not a fixture string.
- **F2:** replacing the marker write with `:` turned the „recipients=data writes the marker …” row red.

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)` 5.4: ci-local job `image` (`scripts/image-smoke.sh` PASS lines incl. `PASS: usage track in the image`) and job `ops-check` (shellcheck clean, `ALL PASSED`), read with `scripts/ci-local.sh --log <40-hex sha> image|ops-check`.
- `[human]` rows:
  - DESIGN-GAP sentences: 2.8 `FRIDAY_SENTENCE["recipients-ignored"]`, 3.6 `ADVISORY_SENTENCE["settings-lost"]`, 4.6 `["systemctl-unknown"]`, 4.7 `["backup-stamp"]` in `src/core/run-notify-failure.ts`.
  - 5.5: reinstall `deploy/` after the deploy.
  - 5.6: the first daily run shows `backup_ok=`, and Friday 2026-11-27 has no `recipients-ignored`.
  - 5.7: the owner accepts the alarm policy.
- Follow-ups in `follow-ups/review-fixes.md`: OB-230 (deferred), the `send: recipients=` retry count, F4 `write_stamp` `mv -fT`, F5 `runTestMail` single tail.
- Carried risk from the review (F3): `backup-stamp` and `systemctl-unknown` are check alarms but daily advisories, so read `reasons=` together with the mode.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Review done inline, without the skill's two subagents | spawning the drift and quality agents | the code diff is about 1 k lines across 12 files and fits in one read; the step prompt names the seams to check | a larger diff |
| 2 | Fixed F1 and F2 (warnings, cheap) in `0942c1a` | follow-ups only | a wrong AGENTS.md sentence misleads later agents; the duplicated helper had already appeared | none |
| 3 | F4 and F5 recorded as observations with `Trigger:` | fixing them now | F4 follows the existing stamp-writer precedent in a root-owned dir; changing every writer is out of scope; F5 is a diagnostic nicety | a non-root-writable stamp dir, or a store diagnosis needing the code |
| 4 | Triage continuation „Done” (no AskUserQuestion) | interactive triage | unattended run | none |
| 5 | Ticked [reviewer] 2.9 despite F4 | leaving it open | the row's criteria (no symlink read, epoch-only content) hold; F4 is a write-side edge shared with existing stamps | a planted link in `/opt/ai-digest` being a realistic threat |
