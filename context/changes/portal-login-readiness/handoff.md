# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-new` step of run `2026-11-13-obsfix2`. The change folder exists with `change.md` (status `new`):
scope, audit-claim corrections, triggered follow-ups, deferred findings and decisions. The one thing the next agent
must not get wrong: the audit report is NOT on this branch (read it with `git show
origin/docs/observability-audit-2026-11-13-obsfix-s01:context/audits/observability/2026-11-13_1603-portal-supervision-owner-login-link.md`
after `git fetch origin`, sandbox disabled), and never commit it here (it belongs to PR #65).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | 1 on top of `72a0e4b`: `docs(portal-login-readiness): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |
| Roadmap | none: non-roadmap fix change, no roadmap row |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-login-readiness/change.md` | Change identity: verbatim source, outcome, "no design kit", "no migration", audit-claim vs repo-now table (corrections for OB-25, OB-39 proxy/prod-verify, OB-42, OB-45), follow-ups table, deferred findings with their ride-on triggers, hard constraints, `## Autonomous decisions` |
| `context/changes/portal-login-readiness/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| `git log --oneline 72a0e4b..HEAD` before the commit | empty: HEAD = audited commit, so every audit claim was re-read against unchanged code |
| Re-reads of `src/app/api/health/route.ts`, `src/core/portal/login.ts`, `config.ts`, `src/core/db/open.ts`, `src/proxy.ts`, `src/core/mail/smtp.ts` `readTransportConfig`/`readMailConfig`, `src/core/run-check-mail.ts`, `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `portal_line`, `mode_check`, `mode_alert`), `ai-digest-portal.service`, `ai-digest-alert@.service`, `deploy/ops/ad-ops-root` `cmd_runs`, `scripts/prod-verify.sh`, `deploy/caddy/sites/ai-digest-portal.caddy`, `deploy/README.md` § 16 step 5 | every in-scope claim true; corrections listed in `change.md` |
| `.next/server/app/api/health.body` + `prerender-manifest.json` entry | present in the local build: `/api/health` is prerendered (OB-39 premise) |
| Gates (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline on main at `72a0e4b` (contract, inherited, unverified): unit 62 files / 1442 tests, e2e 5 passed |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-research portal-login-readiness`

## 5. Open

- Research questions (from `change.md` decisions): (1) how a Next 16 route handler opts out of prerendering under
  `cacheComponents` (`node_modules/next/dist/docs/01-app/`); (2) what replaces `docker run --rm` in
  `deploy/systemd/ai-digest-run.sh` `mode_portal` so `ExecStopPost` in `ai-digest-portal.service` can read
  `OOMKilled`/`ExitCode` (OB-25/OB-40); (3) whether `OnFailure=` starts merge into a running oneshot
  `ai-digest-alert@.service` (OB-49); (4) whether a `health_js` line written to `/proc/1/fd/2` reaches the journal
  under `--init` (OB-40); (5) a transport-only SMTP verify for `portal.env` (no `MAIL_TO`) — `check-mail` uses
  `readMailConfig` (OB-45); (6) how `migrate` error codes surface in the engine CLI (`src/core/fatal.ts`) (OB-44).
- `src/proxy.ts` `OPEN_PATHS` is exact-match: a readiness path under `/api/health/` is 401 without adding it there.
- Follow-ups to close or re-defer in this slice: `context/archive/2026-11-13-portal-backup-watch/follow-ups/review-fixes.md`
  #4 (and #1 conditionally), `context/archive/2026-11-13-owner-login-link/follow-ups/review-fixes.md` #7,
  `context/archive/2026-11-13-portal-proc-lookup/follow-ups/review-fixes.md` #1,
  `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` #4 (conditional).
- Deferred findings (OB-46, OB-47, OB-48, OB-50, OB-52, OB-54–57, lows OB-58–62) must be copied into
  `context/changes/portal-login-readiness/follow-ups/review-fixes.md` with the `Trigger:` lines from `change.md`
  § "Deferred findings" by impl-review/archive.
- Expected `[human]` rows in the plan: reinstall `deploy/` after the verified deploy (runbook § 15/§ 16), then check
  `ssh ad-ops status`/`runs` and the Friday check output; the portal stays not enabled until § 16.
- No DESIGN-GAPs added.

## 6. Autonomous decisions

- **Next step `/10x-research`** (rejected `/10x-plan`, the skill default, and `/10x-frame`). Why: the step prompt
  fixes it, and items 1–4 in §5 need sources before a plan. Would change: an orchestrator prompt naming another step.
- **Scope = OB-39, OB-43, OB-45, OB-41, OB-42, OB-44, OB-51, OB-53, OB-40, OB-25, OB-49 plus the follow-ups whose
  triggers fire on files this fix edits.** Rejected: findings only. Why: those triggers wait for exactly these
  edits. Would change: research showing `proxy.ts`/`cmd_status`/`notify-failure` need no edit (those follow-ups then
  stay open).
- **Points 4–7 deferred as the source says, OB-46/OB-47 included** although `health_js` and § 16 are touched.
  Would change: the OB-40 edit forcing a change to `health_js` arming, or the plan rewriting the § 16 "Nadzór
  portalu" paragraph anyway.
- **OB-45 needs a transport-only verify**, not `check-mail --env-file portal.env` (exit 2 on missing `MAIL_TO`).
  Would change: `MAIL_TO` added to `portal.env` by the maintainer.
- **No migration; no design kit.** Would change: readiness state stored in `portal.db`; a login copy change.
- **Follow-ups recorded in `change.md`, no `follow-ups/review-fixes.md` yet.** Why: `/10x-new` writes only
  `change.md`; follow-up files belong to review/archive. Would change: an orchestrator rule requiring the file now.
