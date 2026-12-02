# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-plan-review` step: verdict PROCEED (SOUND, 0 critical, 1 warning fixed, 3 observations); nothing is
implemented. The next agent must keep configuration first in both sign-up doors (type, size, body, config, honeypot,
Origin, …) and rewrite — never delete — the two existing clause-O rows of `run-notify-failure.test.ts` in phase 2.

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` (code tree = `eb619b5` = production) |
| Commits | 4 on the branch: change identity (`332d96f`), research (`b17277e`), plan (`79efdde`), `docs(origin-mismatch-threshold): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 21 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/origin-mismatch-threshold/reviews/plan-review.md` | plan review report, ends `VERDICT: PROCEED — …` |
| `context/changes/origin-mismatch-threshold/plan.md` | F1 note in Phase 2 §3 (rewrite the two clause-O rows to 3, add „2 → no O”); O1 note under Phase 1's deliberate breaks (also break `handleSubscribe`) |
| `context/changes/origin-mismatch-threshold/change.md` | `status: plan_reviewed` |
| `context/changes/origin-mismatch-threshold/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/origin-mismatch-threshold` |
| `ls -l` of the 14 named files | all present |
| greps of door order (`originAllowed`, `honeypotFilled`, `readSessionConfig`), `doorLog`, `originCause`, `originMismatch`, `PORTAL_ORIGIN_MISMATCH_MAX`, `ORIGIN_MISMATCH_*`, `FRIDAY_SENTENCE`, `CHECK_REASONS_LINE_RE`, named test titles | every plan claim holds |
| blast-radius grep `originMismatch\|origin_mismatch\|ORIGIN_MISMATCH` over `src deploy scripts tests AGENTS.md` | only the plan's files; `ad-ops-root` `cmd_runs` keeps `newsletter_confirm=`/`newsletter_unsubscribe=` |
| `grep -c '^- \[ \]' plan.md` | 21 |
| Gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd origin-mismatch-threshold phase 1`

## 5. Open

- `[human]` rows (owner checklist): 2.7 accept the DESIGN-GAP clause O text in `src/core/run-notify-failure.ts`
  `ORIGIN_MISMATCH_CLAUSE` and counting confirm/unsubscribe mismatches with no honeypot damping; 2.8 post-ship, the first
  daily line in `ssh ad-ops runs` after `scripts/prod-reinstall-local.sh <sha>`.
- `[human-review]` decision 2 in `plan.md` `## Autonomous decisions` (confirm/unsubscribe in the same counter, clause O copy).
- `deploy/systemd/ai-digest-run.sh` changes (phase 2) → reinstall after the deploy; no `deploy/ops/ad-ops-root` change.
- Phase 2 needs Docker (installer container test, shellcheck) with the sandbox disabled.
- Follow-up re-arm: none expected (`src/core/portal/public-form.ts` not edited).

## 6. Autonomous decisions

- Deep mode without the skill's verification subagent: the blast radius (two doors, one fixture, the wrapper, one mail
  module and their tests) was read directly, cheaper and no less certain. Would change: a plan touching more modules.
- Triage decided in place (no `AskUserQuestion`): F1 fixed in plan.md (obvious, LOW); O1 fixed by a note (row text kept);
  O2, O3 accepted. Would change: nothing in this run.
- No product decision overturned: H-301, H-303, H-306/H-318 implemented as decided; the new clause O wording stays a
  `[human-review]` with `[human]` row 2.7.
