# portal-audit-fixes — Plan Brief

> Full plan: `context/changes/portal-audit-fixes/plan.md`
> Research: `context/changes/portal-audit-fixes/research.md`

## What & Why

Close 17 in-scope rows (19 ids) from the portal observability audits #65, #67 and #73, plus the owner's follow-up: "Friday alarm while production runs an older image". A responder who has only `ssh ad-ops` and the alarm mail should be able to see six things:
- a rollback that left production behind;
- a portal that was switched off after setup;
- failing engine reads, with their cause;
- code bugs reported as bugs;
- a run history that stopped being written;
- the cause after ` |`.

Every new word is a fixed word, a code or a name, never a value (test-plan risk #7).

## Starting Point

Several problems are invisible or misreported today:
- The Friday check accepts `ready=unsupported` and a disabled portal, and nothing tells it that it runs an older image.
- `withReadPass` turns code bugs into "unavailable", and the portal has no error boundary or `onRequestError`.
- Readiness ignores the engine databases.
- A lock-busy run leaves no record.
- `ad-ops runs` uses one tail for all modes and drops the cause.
- A Deploy with an unhealthy portal still shows green.

## Desired End State

Each problem now raises a signal:
- **Friday check alarms:** an older image (it names the running sha and the newest one), `unsupported`, a portal disabled after setup, engine or runs readiness other than `ok`, and a recent failure to write the run record.
- **Code bugs:** a bug reaches a Polish error page and leaves one `portal: request_error` line.
- **Dashboard:** a run line is marked as stale once its record has stopped.
- **`ad-ops runs`:** shows the new lines.
- **Deploy:** an unhealthy portal fails a separate `portal` job, while `prod-deploy.sh` still verifies the deploy.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| How "older image" is detected | `/opt/ai-digest/deploy-history` holds the shas this server ran, each listed once at its first deploy; the installer seeds it | The server has no GitHub access, and rollback images carry no new label | Research / Plan |
| Engine readiness | `engine_db=`/`runs_db=` lines that inform only; only the Friday check alarms on them | Parsers already on the server and older `prod-verify` checkouts would otherwise roll back | Research |
| OB-82 | A separate `portal` job, and `wait`/rollback treat a `failure` run whose `deploy` job succeeded as deployed | Failing inside the `deploy` job would hide a live deploy | Research / Plan |
| Quiet path for a retired portal | Remove `portal.env` | `portal-state/` is disposable, and the restore procedure recreates it | Plan |
| Lock-busy run records | Shown as the latest run | The lock holder is still running, and the daily lock-busy run already sends an alarm mail | Plan |
| Error page E2E | None. Proof comes from a unit test, a deliberate break and screenshots taken with a temporary throw | Once OB-104 is fixed, no product path throws during render | Plan |
| Phases | 5 tdd phases and 1 e2e phase; research phases 1 and 2 are merged | The rethrow is safe only once the error boundary exists | Plan |
| Thresholds | Daily runs 26 h, weekly runs 8 days, a record failure 7 days | Mirror the existing stamps and the check cadence | change.md P3 |

## Scope

**In scope:**
- FU-older-image, OB-85, OB-48/88, OB-33, OB-95, OB-96, OB-100, OB-97 and item-browse #8, OB-83, OB-23, OB-104, OB-93, OB-94, OB-68, OB-69/20, OB-50, OB-82.
- Runbook and AGENTS.md updates.

**Out of scope:**
- OB-39 rest and OB-45 rest: readiness stays weekly by owner decision.
- OB-81, OB-67, OB-46.
- About 35 deferred medium/low findings.
- Any migration.
- Any readiness word in `prod-verify` or in the Deploy workflow.
- Any `cmd_status` key.
- A GitHub read on the server.

## Architecture / Approach

The image ships facts: log lines through `portalLog` and two readiness lines that inform only. Policy lives in the server scripts (the wrapper, `ad-deploy-root`, `ad-ops-root`), which a rollback does not change. A missing fact means `unknown`, never an alarm. That keeps an old wrapper working with a new image, and a new wrapper with an old one.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Engine reads honest + error boundary (tdd, e2e yes) | Rethrow of uncoded errors, `portalLog` dedup, `sources_<CODE>`, `runs_db=missing`, dates that never throw, `onRequestError`, `error.tsx`/`global-error.tsx` | A rethrow inside the proxy; `itemExists` keeps its catch-all |
| 2. Readiness engine lines (tdd, e2e yes) | `engine_db=`/`runs_db=`, fixtures, image smoke, readiness E2E | Flipping `ready=` would cause rollbacks |
| 3. Friday check alarms (tdd, e2e no) | Deploy history, `deploy=older`, `unsupported` alarm, portal after setup, engine-db alarm, mail intro | Seeding the history so that a rollback becomes "newest" |
| 4. Run record + stale mark (tdd, e2e yes) | Lock-busy and wrapper-error records, `record-failed` stamp and alarm, `isStale` on the run line | Double records from `cleanup` |
| 5. `ad-ops runs` + Deploy gate + seam sweep (tdd, e2e no) | Per-mode tails, safe tail, new pass-throughs, `portal` job, `prod-deploy.sh` change, docs | Free text leaking into `runs` |
| 6. E2E stale mark (e2e) | A Piątkowy run seeded 9 days ago is marked stale | The seed change affecting other specs |

**Prerequisites:** the branch `feat/portal-audit-fixes` from `main` `682c8ce`; Docker for shellcheck, actionlint, the installer test and image smoke.
**Estimated effort:** 6 phase sessions plus review. Server proof waits for the maintainer's reinstall (`[human]` rows).

## Open Risks & Assumptions

- It is undocumented whether `onRequestError` sees `NEXT_` control-flow throws; a guard is in place.
- A render error streamed inside Suspense keeps HTTP 200. The fix makes it visible but does not turn it into a 5xx.
- A maintainer dispatch of an ancestor sha that this server never ran would quietly become the "newest" sha. This is rare.
- Deviation: "head of `main`" is approximated by the newest sha deployed on this server (`[human]` row 3.9).

## Success Criteria (Summary)

- Every finding in scope has a red-first test, and a deliberate break that goes red and is restored.
- The local gate is green in every phase, and the full E2E suite (25 tests plus 1) is green.
- After the reinstall, the live check prints `deploy=current` and `engine_db=ok runs_db=ok`, and `ad-ops runs` shows the new lines.
