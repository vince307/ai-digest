# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-new` step: the change identity exists, nothing is researched or planned yet. The next agent must
not reopen the owner's substance (threshold 3, Origin after the honeypot, clause O and the edition-orphaned sentence
accepted) and must remember that clause O has to fire only at ≥ 3 (change.md, Autonomous decision 1).

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` (code tree = `eb619b5` = production) |
| Commits | 1 on the branch: `docs(origin-mismatch-threshold): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/origin-mismatch-threshold/change.md` | identity, scope in/out, copy keys bound, claim-vs-repo table, triggered follow-ups, autonomous decisions |
| `context/changes/origin-mismatch-threshold/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/origin-mismatch-threshold` |
| `git diff eb619b5..2a01213 -- src deploy scripts` | empty (no code drift since the follow-ups were written) |
| greps of `handleTesterRequest`, `handleSubscribe`, `handleDoor`, `PORTAL_ORIGIN_MISMATCH_MAX`, `PORTAL_ERROR_EREs.originMismatch`, `ORIGIN_MISMATCH_CLAUSE`, the check branch of `notify-failure`, runbook § 7/§ 16 | read; results in change.md „Claims checked against the repo” |
| Gate suites | not run: docs-only step, no code changed (baseline on main at 2a01213: lint OK; typecheck OK; unit OK 246 files / 4936 tests; build OK; smoke OK; e2e OK 140 passed — inherited from the contract, unverified here) |

## 4. Next command

`/10x-research origin-mismatch-threshold`

## 5. Open

- Migration: none expected (profile § 4).
- `deploy/` changes expected (`deploy/systemd/ai-digest-run.sh` constant + ERE, `deploy/README.md`): the ship step's
  `DEPLOY_CMD` reinstall covers them (`scripts/prod-reinstall-local.sh`).
- No rendered UI, no visual gate; no E2E spec change expected (existing foreign-Origin cases send an empty honeypot).
- Research questions: (a) honeypot placement relative to the config check in both doors (`handleSubscribe` comment
  „Configuration before the origin check and any store access”); (b) `doorLog` in `src/core/newsletter/door.ts` takes
  one `reason` word — how the `cause=` tail is added; (c) confirm that `readSessionConfig` `parsePublicUrl` makes
  `originCause` = `mismatch` the only refusal of `handleDoor`; (d) how the threshold 3 stays equal between
  `PORTAL_ORIGIN_MISMATCH_MAX` and the clause-O gate in `run-notify-failure.ts` (a seam test); (e) whether
  `deploy/ops/ad-ops-root` `cmd_runs` needs anything for the widened words (expected: no).
- `[human-review]` decision 2 in change.md (clause O names the confirm/unsubscribe link).
- Follow-up re-arm: if the plan edits `src/core/portal/public-form.ts`, the audit-m3-fixes `readBoundedBody` follow-up
  fires and is re-armed (owner routes out of scope).

## 6. Autonomous decisions

- `/10x-new` would suggest `/10x-plan`; chosen `/10x-research` (fixed by the step prompt; door order and threshold
  copies need code reading). Would change: nothing in this run.
- No `AskUserQuestion`; the skill's clipboard copy skipped (unattended). Would change: n/a.
- Scope, clause-O gate at ≥ 3, and OB-412 joining the same counter/clause: see change.md `## Autonomous decisions` 1–4
  (decision 2 is `[human-review]`).
