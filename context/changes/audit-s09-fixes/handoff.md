# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-new` step: the change identity exists, with every audit claim re-checked against the repo, the
scope cut, and seven autonomous decisions. Nothing is implemented. The next agent must not change the visitor-facing
tester copy (owner H-254) and must not change the backup snapshot file set (the Pi pull script is an owner step).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` (code tree = `2bbc66d`, production) |
| Commits | 1 on the branch: `docs(audit-s09-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-s09-fixes/change.md` | change identity: sources, scope in/out, finding claim / repo now / correction table, other open findings with takes, migration (none), `deploy/` (yes, reinstall), design/copy (DESIGN-GAP mail sentences), follow-up sweep, owner constraints, autonomous decisions |
| `context/changes/audit-s09-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-s09-fixes` |
| `git diff 2bbc66d..350d342 -- src deploy scripts` (via `git log main` / report commits) | no code change since the audits; every in-scope claim re-read in code (symbols cited in change.md) |
| Gate suites (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step, no code changed. Baseline on main (contract, inherited, unverified): unit 246 files / 4905 tests, e2e 140 passed |

No deliberate break: no test or code was written in this step.

## 4. Next command

`/10x-research audit-s09-fixes`

## 5. Open

- Research must prove three directions before the plan (change.md decisions 2–5): `createWeekMirror.sent` keeps the
  Tuesday `sent_at` on the Friday send (`src/core/db/digests.ts`, `src/core/run-send.ts` `mirror.sent(week, at, ed.sentAt)`)
  and the false positives of a „sent Tue–Thu of its own week, no edition rows” rule; whether browsers always send
  `Origin` on the two forms' same-origin `fetch` POSTs (`src/core/portal/public-form.ts` `originAllowed`); whether
  `newsletter_unsubscribe=busy` can occur routinely (`src/core/newsletter/door.ts` `onStoreFault`, nightly
  `newsletter-prune`).
- Whether the `run: mode=daily portal_errors=` line reaches `notify-failure` input (for a conditional door clause in
  `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`).
- DESIGN-GAPs expected (owner-facing mail copy, no kit view): `ADVISORY_SENTENCE["portal-errors"]`,
  `ADVISORY_SENTENCE["verdict-skew"]`; each needs a `[human]` row in the plan.
- Follow-up `2026-11-30-tester-request-form` · 2 (door helpers) fires if the origin phase edits both doors.
- `[human-review]` decisions 2 and 3 in change.md (threshold 1 via `door_failed=` for the tester; count only a
  mismatched Origin).

## 6. Autonomous decisions

- `/10x-new` would suggest `/10x-plan`; chosen `/10x-research` (step prompt fixes it; three directions need code proof).
  Would change: scope cut to OB-407 + follow-up 4.
- The skill's clipboard copy and „STOP and wait” were skipped (unattended run; contract rule 1).
- Scope, finding takes and the seven decisions are recorded in `change.md` § Autonomous decisions (decisions 2 and 3
  `[human-review]`). Key ones: OB-407 alarm side only through `door_failed=` (H-254 keeps the visitor copy); OB-408
  counts a present mismatched Origin only; OB-389 via a `digests.sent_at` rule, no snapshot change; OB-409 out (H-253);
  no migration.
