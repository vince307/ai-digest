# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-plan-review` step: verdict PROCEED, `plan.md` revised in place (1 critical, 3 warnings, 2 observations;
31 Progress rows), nothing implemented. The next agent must not change visitor-facing tester/newsletter copy (H-254) nor
the snapshot file set (H-220), must keep both copies of every ERE (fixture + wrapper) in the same phase, and must derive
`originAllowed` from `originCause` exactly as the phase 1 contract spells it (unparsable `publicUrl` → `false` first).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` (code tree = `2bbc66d`, production) |
| Commits | 4 on the branch: change identity, research, plan, `docs(audit-s09-fixes): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`; 29 + 3.7 and 3.10 added by the review) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-s09-fixes/reviews/plan-review.md` | plan review report (F1–F6, seam/driver/e2e/follow-up checks, verdict) |
| `context/changes/audit-s09-fixes/plan.md` | revised: phase 1 `originAllowed` derivation (F4) and flipping rows (F5); phase 3 `FRIDAY_SENTENCE["edition-orphaned"]` rewrite (F1), runbook recovery + next-edition proof (F2); Known risks (F3, F6); decision 10; Progress rows 3.7, 3.10 added (old 3.7/3.8 now 3.8/3.9) |
| `context/changes/audit-s09-fixes/change.md` | frontmatter `status: plan_reviewed` |
| `context/changes/audit-s09-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-s09-fixes` |
| `grep -rln 'portal_errors=\|PORTAL_ERROR_EREs' src deploy scripts tests` | 8 files; every one is in a phase (p1 wrapper/fixtures/seam/wrapper test, p2 notify-failure, p4 runbook); `journal-emitters-scan.test.ts` reads the ERE object (new key harmless) |
| `deploy/ops/ad-ops-root` `cmd_runs` read | `run: mode=daily` lines printed whole, cut at 330; 14-field line ~225 chars with prefix: no change needed |
| `grep originCause\|origin_mismatch\|CHECK_ORPHANED\|ORPHAN_WEEKDAYS\|check_alerts` in src/deploy/scripts | none: tdd drivers valid for phases 1–3 |
| `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE` read | `edition-orphaned` claims a Tuesday file exists: false for the new `sent_at` path (F1) |
| `src/core/db/digests.ts` `createWeekMirror`, `createDigestStore` read | week row keeps Tuesday `sent_at` (F3); claim queries have no time cutoff, so unclaimed items go to the next edition (F2) |
| `src/core/portal/public-form.ts` `originAllowed` read | unparsable URL returns `false` before the header (F4) |
| `grep -c '^- \[ \]' plan.md` | 31 |
| Gate suites | not run: docs-only step. Baseline on main inherited, unverified (unit 246 files / 4905 tests, e2e 140) |

No deliberate break: no test or code written.

## 4. Next command

`/10x-tdd audit-s09-fixes phase 1`

## 5. Open

- Phases: (1) public doors — `originCause`, `cause=`, widened `doorFailed`, `origin_mismatch=`, door helpers — tdd, full
  e2e yes; (2) mail clauses + `verdict-skew` ending — tdd, no; (3) `orphanedEditions` `sent_at` rule, `check_alerts`,
  `CHECK_ORPHANED_ERE`, real fixtures, `FRIDAY_SENTENCE["edition-orphaned"]` rewrite, runbook § 7 — tdd, no; (4) docs and
  seam sweep + follow-ups file — impl, no.
- Human checklist (`[human]` Progress rows): 1.9 tester/busy in `door_failed=` threshold 1; 1.10 `origin_mismatch=` field
  threshold 1; 1.11 first real fourteen-field daily line (post-ship); 2.4 clauses D/O copy; 2.5 `verdict-skew` ending copy;
  3.10 rewritten `edition-orphaned` Friday sentence.
- DESIGN-GAPs to be added: `src/core/run-notify-failure.ts` clauses D and O of `portal-errors` (p2),
  `ADVISORY_SENTENCE["verdict-skew"]` ending (p2), `FRIDAY_SENTENCE["edition-orphaned"]` (p3).
- Post-ship reviewer row 3.9 (check line) needs `scripts/prod-reinstall-local.sh <sha>` (inside `DEPLOY_CMD`).
- Known risks added by the review: both-editions-sent week reads orphaned after a restore (`orphanedEditions`, F3);
  audit-m3-fixes' `readBoundedBody` trigger deferred (F6).
- Follow-ups: tester-request-form #2 fires (phase 1); summarise-failure-visibility #4 (phase 2); `readBoundedBody` entries
  re-armed in phase 4's `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- Skill triage decided in place (no AskUserQuestion): report saved and every finding triaged by the reviewer — F1, F2, F4,
  F5 fixed in plan.md, F3 and F6 accepted into Known risks. Would change: the owner reading the report and disagreeing.
- F1: rewrite the existing `FRIDAY_SENTENCE["edition-orphaned"]` in phase 3 rather than leaving it `[human-review]`
  (plan decision 10): the sentence replaces owner-accepted text (H-280…H-292), so `[human]` row 3.10. Rejected: a new key
  (would break the sentence-key test and need a new wrapper word). Would change: the owner preferring the old text plus a
  runbook note.
- F2: recovery documented as „check the inbox; the items go into the next edition” instead of adding a rebuild command.
  Rejected: a forced rebuild path (new CLI behaviour, out of an alarm-fix scope). Would change: the owner asking for a
  rebuild of a lost Friday edition.
- F3: false positive accepted, not suppressed via `digest_items.added_at > sent_at` (misses an empty Friday edition, adds a
  query to a pure rule). Would change: a real restore producing a confusing alarm.
- F6: `readBoundedBody` deferral accepted (narrower tester-request-form #1 trigger, owner routes untouched). Would change:
  an edit of one of the four owner routes in this change.
- Verdict PROCEED (not RETHINK): approach unchanged, fixes are local edits. Earlier plan-step decisions (origin field,
  Mon–Thu window, threshold 1 `[human-review]`) reviewed against code and ledger and kept.
