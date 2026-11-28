# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-plan` step of run `2026-11-28-m3`. The plan (5 phases: tdd, tdd, tdd, impl, e2e) and its brief
are written; nothing is implemented. The next agent must not let the new plan write feed
`src/core/usage/write-faults.ts` (that breaker closes the owner's chat pool) and must keep every existing
`rate_limit_event` outcome and journal word byte-equal.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | 3 on the branch after this step (identity, research, `docs(plan-usage-meter): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/plan.md` | implementation plan, 5 phases, `## Autonomous decisions`, `## Progress` (34 rows) |
| `context/changes/plan-usage-meter/plan-brief.md` | two-page brief |
| `context/changes/plan-usage-meter/change.md` | frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-01 `Status: ready → planning` (At a glance row and `### S-01` block) |
| `context/changes/plan-usage-meter/handoff.md` | this handoff |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/plan-usage-meter` |
| body ↔ Progress mapping script (per phase: automated/manual counts, manual titles equal) | P1 5/5 + 1/1, P2 6/6, P3 7/7 + 1/1, P4 5/5 + 3/3, P5 3/3 + 3/3; manual titles identical; every phase body opens with `Driver:` |
| `scripts/ci-local.sh` logs read for the `(CI at ship)` rows (`.ci-local/35fc17f…/`) | e2e `112 passed (2.8m)`; image `PASS: usage track in the image`; ops-check `ALL PASSED` |
| `ls context/foundation/lessons.md` | absent (no lesson to apply) |
| gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

No deliberate break: nothing executable changed. No server or background shell was started.

## 4. Next command

`/10x-plan-review plan-usage-meter`

## 5. Open

- `[human]` rows (Step 6): 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03;
  5.6 freshness bounds 30 min / 6 h / unknown after reset — blocks: S-03. `[visual]` 4.7 dashboard card, both themes,
  1280/400/1000.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`: `plan.db` out of the backup; the freshness bounds.
- DESIGN-GAP: plan tiles and note on `src/app/dashboard/usage-card.tsx` `UsageCard` (Phase 4 adds the comment and the
  `change.md` bullet).
- Phase 3 edits `deploy/ops/ad-ops-root` (`runs` word `plan_db=`): the ship's `DEPLOY_CMD` reinstall must run.
- Follow-ups: `usage-metering` #5 and #6 closed by this slice (Phase 4 writes `follow-ups/review-fixes.md`); usage-API
  fallback carried with the trigger „production `plan=0` while calls succeed, or a stable usage API”;
  `summarise-failure-visibility` #1 not fired.
- Plan deviates from research in one place (capture via `onPlan` callback, not an outcome field) — plan-review should
  check it.

## 6. Autonomous decisions

1. **No interview** (skill Steps 1.5–3 ask the user; contract rule 1): complexity MEDIUM, every open choice decided from
   research and change.md and recorded in `plan.md` `## Autonomous decisions`. Would change: a human in the loop.
2. **Capture through `onPlan` callback** instead of research's outcome field: covers every return path, leaves summarise
   result parsing untouched. Would change: plan-review finding a lost path.
3. **Five phases** (store+read side, engine+CLI, portal+fake+ops, card+sweep, e2e). Would change: plan-review judging
   Phase 3 too large for one agent.
4. **`plan_db=` added to the `ad-ops-root runs` whitelist** rather than leaving a portal fault invisible to `ssh ad-ops
   runs`; costs a reinstall the ship already does. Would change: the owner preferring no `deploy/ops` change.
5. **Freshness bounds 30 min / 6 h** `[human-review]` (PRD gives none), `[human]` row 5.6 — blocks: S-03.
6. **`plan.db` out of the backup** `[human-review]`. Would change: the owner wanting the measured week backed up.
7. **(CI at ship) rows cite `35fc17f174a64c9953e3947bd63964492b690c2b`**, the newest run with real job logs (the main
   head `1eecf49` reused it). Would change: a newer full run before ship.
