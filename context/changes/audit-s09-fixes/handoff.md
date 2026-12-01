# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-research` step: every direction of change.md is proven in code (and the Origin one in the Fetch
Standard), the seam map and a 4-phase shape are in `research.md`. Nothing is implemented. The next agent must not change
the visitor-facing tester/newsletter copy (owner H-254) nor the backup snapshot file set (Pi pull script, H-220).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` (code tree = `2bbc66d`, production) |
| Commits | 2 on the branch: change identity, `docs(audit-s09-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-s09-fixes/research.md` | research: OB-389 mirror proof + false-positive cases, OB-408 Fetch-spec proof, OB-396 busy verdict, notify-failure input path, OB-391/OB-404 confirmation, seam map, fired follow-ups, proposed phases |
| `context/changes/audit-s09-fixes/change.md` | frontmatter only: `status: preparing`, `updated` |
| `context/changes/audit-s09-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-s09-fixes` |
| Code reading (symbols in research.md § Code References) | all in-scope claims of change.md confirmed on `dd20cdd` |
| Fetch Standard § 3.2 „append a request Origin header” (WebFetch 2026-12-01) | referrer-policy nulling applies only „if request's mode is not "cors"” — `fetch()` same-origin POST sends the real origin |
| `ssh ad-ops runs` (read-only) | prod on `3afb32d`; `newsletter_db=absent`, `editions_db=absent`, Tuesday timer disabled, no `tester_request=` line; daily line has 13 fields |
| Gate suites (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step. Baseline on main inherited, unverified (unit 246 files / 4905 tests, e2e 140) |

No deliberate break: no test or code written.

## 4. Next command

`/10x-plan audit-s09-fixes`

## 5. Open

- Proposed phases (research.md § Proposed phase shape): (1) public doors — `originCause` in
  `src/core/portal/public-form.ts`, `cause=` on both required doors, widened `PORTAL_ERROR_EREs.doorFailed`
  (tester failed/uncertain, unsubscribe busy), optional `origin_mismatch=` field — tdd, routes yes, full e2e yes;
  (2) `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE` `portal-errors` clauses + `verdict-skew` pointer — tdd;
  (3) `src/core/digest/edition.ts` `orphanedEditions` `sent_at` rule + three callers, OB-404 fixture
  (`deploy/engine-line-fixtures.ts` `FRIDAY_OUTCOME_LINES`), `check_alerts`/`edition-orphaned` in
  `deploy/systemd/ai-digest-run.sh` `mode_check`/`check_previous` — tdd; (4) docs sweep (AGENTS.md, `deploy/README.md`
  §§ 7, 15, 16) — impl.
- DESIGN-GAPs expected (plan gives each a `[human]` row): `ADVISORY_SENTENCE["portal-errors"]` (clauses for
  `door_failed=` and origin mismatch), `ADVISORY_SENTENCE["verdict-skew"]` (pointer to „⭐ Wybór automatyczny”).
- Follow-up `2026-11-30-tester-request-form` · 2 (door helpers) fires: move `NO_STORE`, `JSON_TYPE`, `answer`,
  202 builder to `public-form.ts` byte-identical. `readBoundedBody` follow-up does not fire.
- Known false negative to document: an explicit Tuesday resend moves the week row `sent_at` (`createWeekMirror.sent`
  with `ownPrevious` equal), so a later restore stays silent.
- `deploy/` changes need `scripts/prod-reinstall-local.sh <sha>` after the deploy.
- QUESTION: Origin-mismatch count — its own 14th field `origin_mismatch=` at threshold 1 (recommended) or folded into `door_failed=`? — `deploy/systemd/ai-digest-run.sh` `portal_errors_line` — blocks: none
- QUESTION: weekday window of the restore-surviving orphan rule — Mon–Thu (recommended) or Tue–Thu (change.md)? — `src/core/digest/edition.ts` `orphanedEditions` — blocks: none

## 6. Autonomous decisions

- Research scope taken from change.md and handoff § 5 without asking (contract rule 1); no sub-agents spawned — the
  questions were narrow and sequential, local reads were cheaper. Would change: a broader scope.
- OB-408 evidence from the Fetch Standard text, not a browser experiment (no production sample; a local browser test
  would not reproduce Caddy). Would change: a real `reason=origin` line from production with a browser user agent.
- OB-396 included (no routine 5 s writer hold found). Would change: a `newsletter_unsubscribe=busy` seen in production
  without a fault, or a long writer added to the newsletter store.
- Recommended Mon–Thu instead of change.md's Tue–Thu for the `sent_at` rule (manual Monday `send --tuesday` is
  possible; no false positive added on the current image). Plan decides. Would change: owner preferring the timer's window.
- Recommended a separate `origin_mismatch=` field over folding into `door_failed=` (different cause, different mail
  clause) `[human-review]`. Would change: owner wanting no new daily field.
- Read-only `ssh ad-ops runs` used for production state (allowed; no write). 
