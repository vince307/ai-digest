# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-plan` step: `plan.md` (3 phases, 21 Progress rows) and `plan-brief.md` are written, nothing is
implemented. The next agent must not reopen the owner's substance (threshold 3, Origin after the honeypot, clause O and
the orphan sentence accepted) and must keep configuration first in both sign-up doors (type, size, body, config,
honeypot, Origin, …).

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` (code tree = `eb619b5` = production) |
| Commits | 3 on the branch: change identity (`332d96f`), research (`b17277e`), `docs(origin-mismatch-threshold): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| Progress rows remaining | 21 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/origin-mismatch-threshold/plan.md` | full plan: 3 phases (p1 doors tdd, full E2E yes; p2 ERE/threshold/clause O/check-mail tdd, no; p3 docs + seam sweep impl, no), `## Autonomous decisions`, `## Progress` |
| `context/changes/origin-mismatch-threshold/plan-brief.md` | two-page brief |
| `context/changes/origin-mismatch-threshold/change.md` | frontmatter only: `status: preparing → planned`, `updated` |
| `context/changes/origin-mismatch-threshold/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/origin-mismatch-threshold` |
| greps of `handleTesterRequest`, `handleSubscribe`, `handleDoor`/`doorLog`, `PORTAL_ORIGIN_MISMATCH_MAX`, `portal_errors_line`, `ORIGIN_MISMATCH_RE`/`ORIGIN_MISMATCH_CLAUSE`, the check branch of `runNotifyFailure`, the named test titles | all anchors of research.md present as stated |
| `.ci-local/2a012130c06bb3b5295aa27101d4192391887318/` logs | gate `Test Files  246 passed (246)`, ops-check `ALL PASSED`, e2e `140 passed (3.1m)` (cited in `(CI at ship)` rows) |
| `grep -c '^- \[ \]' plan.md` | 21; every phase body carries `Driver:`, `Driver why:`, `Full e2e in phase gate:` |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| roadmap | no item with Change ID `origin-mismatch-threshold` (non-roadmap change); untouched |
| Gate suites | not run: docs-only step, no code changed (baseline from the contract, unverified here) |

## 4. Next command

`/10x-plan-review origin-mismatch-threshold`

## 5. Open

- `[human]` rows (owner checklist): 2.7 accept the DESIGN-GAP clause O text in `src/core/run-notify-failure.ts`
  `ORIGIN_MISMATCH_CLAUSE` and counting confirm/unsubscribe mismatches with no honeypot damping; 2.8 post-ship, the first
  daily line in `ssh ad-ops runs` after `scripts/prod-reinstall-local.sh <sha>`.
- `[human-review]` decision 2 in `plan.md` `## Autonomous decisions` (carried from change.md decision 2).
- `deploy/systemd/ai-digest-run.sh` changes (phase 2) → reinstall after the deploy; no `deploy/ops/ad-ops-root` change.
- Phase 2 needs Docker (installer container test, shellcheck) with the sandbox disabled.
- Follow-up re-arm: none expected (`src/core/portal/public-form.ts` not edited).

## 6. Autonomous decisions

- Skill interview decided in place: LOW complexity, zero questions (owner ledger, change.md and research settle every
  choice); phase structure approved by the step prompt's 3-phase shape. Would change: a plan-review finding.
- Three phases, not change.md's four: the check-mail sentence shares `run-notify-failure.ts` and its test file with
  clause O (rejected: a separate phase paying the fixed cost twice). Would change: phase 2 failing to stay green alone.
- `[human-review]` Confirm/unsubscribe in the same counter; clause O names the mailed link and „w ciągu doby” (new copy
  beyond the owner-accepted adaptation). Would change: the owner preferring clause O about the two forms only.
- Reviewer CI rows cite the ci-local logs of `2a01213…` (latest on disk, lines seen), not `9cf14d8…` of the precedent.
- No plan-step subagents: the research covered every anchor; a few targeted greps sufficed. No `AskUserQuestion`.
