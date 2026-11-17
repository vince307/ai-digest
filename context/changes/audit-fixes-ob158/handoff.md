# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-plan` step. `plan.md` (4 phases, all `tdd`, no full E2E) and `plan-brief.md` are written;
`change.md` is `planned`. The next agent must not get wrong: the `fetch` collector's `request failed (<tags>)` lines,
`reason=` and every stored chat/share `status`/`reason` stay byte-identical (each pinned by an automated row), and
`prod-verify.sh` must treat missing `portal_chat*` keys as a notice (exit unchanged), because the deploy precedes the
`[human]` reinstall.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | 3 on the branch after this step: change identity, research, `docs(audit-fixes-ob158): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`): 18 automated, 6 `[reviewer]` (2 of them `(CI at ship)`), 2 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-ob158/plan.md` | full plan: 4 phases with Driver / Full e2e lines, deliberate breaks, the `prod-verify.sh` exit table, `## Autonomous decisions`, `## Progress` |
| `context/changes/audit-fixes-ob158/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/audit-fixes-ob158/change.md` | frontmatter `status: planned` only |
| `context/changes/audit-fixes-ob158/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-ob158` |
| Research claims re-read in code (`transportTags`, `turn.ts` `execute` `turn.end` branch, `ad-ops-root` `portal_state`/`portal_ready`, wrapper `portal_ready`, `prod-verify.sh`, `readiness.ts` `chatLine`/`optionalStoreLines`, `guards.ts` `chatMode`, test harnesses) | match `research.md`; extra facts recorded in the plan: `prod-verify.test.ts` „portal_ready=yes: exit 0, no notice” and the `ad-ops.test.ts` six-line `portalLines` `toEqual` will need the five keys; the chat fake agent resolves `stopped` without a cause |
| Plan structure: `grep '^Driver:\|^Full e2e'` | 4 + 4 lines, all `tdd` / `no` |
| Success criteria ↔ Progress | 1:1 per phase (5, 5, 7, 9 rows) |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

No deliberate break: nothing implemented. Lessons: `context/foundation/lessons.md` absent, none applied.

## 4. Next command

`/10x-plan-review audit-fixes-ob158`

## 5. Open

- `[human]` row 4.8: after the verified deploy, reinstall `deploy/` (runbook `deploy/README.md` § 15 „Reinstalacja po
  zmianie w `deploy/`”: from a fresh `main` checkout `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`,
  then on the server `bash /root/ai-digest-deploy/ops/install-ops.sh`). Order: merge → deploy → verify (notice) → reinstall.
- `[human]` row 4.9: after the reinstall `ssh ad-ops status` shows `portal_chat=`, `portal_chat_reason=`, `portal_chat_bin=`,
  `portal_chat_db=`, `portal_share_db=` and `scripts/prod-verify.sh <deployed sha>` exits 0 without the
  „portal_chat keys missing” notice (`scripts/prod-verify.sh` chat rule).
- `[reviewer] (CI at ship)` rows 3.7 and 4.7: `scripts/ci-local.sh --log <ship sha> ops-check` (`ALL PASSED` from
  `deploy/ops/install-ops.test.sh`, `::: shellcheck` clean) and `--log <ship sha> gate`.
- Follow-ups: Phase 4 writes `context/changes/audit-fixes-ob158/follow-ups/review-fixes.md` with db-offsite-backup #4
  (`ad-ops-root` `cmd_status`) and the `turn.ts`/`share.ts` `execute` duplication, each with a new `Trigger:`.
- Out of scope, stay for the periodic batch: OB-148, OB-129/OB-130, OB-119, OB-150, OB-152, OB-159, OB-163.

## 6. Autonomous decisions

1. **Skill checkpoints skipped** (complexity confirmation, questions, phase approval, clipboard): unattended run;
   answers from `research.md`, `change.md`, the previous handoff and the step prompt. Would change: a human in the loop.
2. **`DB_TOO_NEW` of `chat_db`/`share_db` = notice, exit unchanged** (research open question 1). Rejected: exit 1 like
   `db=DB_TOO_NEW`. Why: it appears after a rollback below the store's track; exit 1 would ask for a second rollback,
   which cannot fix it. Would change: a store migration only a newer image can apply in place.
3. **`portal_chat_reason=error` = notice** (research open question 2). Rejected: exit 1. Why: `chatLine` catches any
   throw of `chatMode`, so the image is not known at fault; the Friday check is silent on it. Would change: evidence the
   throw is a code defect.
4. **Chat rule only when `portal_ready` is `yes` or `no`, merged with the readiness token loop by precedence
   (1 > 3 > notice/0).** Rejected: exiting on chat before the readiness tokens are weighed. Would change: none expected.
5. **Unknown/`other` mode, reason or bin words = notice; `bin=missing`/`no_binary` = exit 1 whatever the token.** Why:
   never request a rollback for a word the rule does not know; the binary ships in the image. Would change: a deployment
   that strips the binary on purpose, or a readiness vocabulary change.
6. **Four `tdd` phases, no full E2E, docs ride with the phase that changes behaviour; follow-ups file written in
   Phase 4** (research (d), step prompt). Rejected: merging Phases 3 and 4; leaving follow-ups to archive only. Would
   change: plan review judging Phase 3 too small, or the archive step owning the follow-ups file.
7. Research decisions 1–3 carried unchanged (level-0 `transportTags`; end words in the `turn.end` branch with `deadline`
   kept; five single-word keys) — reasons and reversal conditions in `plan.md` `## Autonomous decisions`.
