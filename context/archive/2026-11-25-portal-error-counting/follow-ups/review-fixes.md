# Follow-ups — portal-error-counting

## Closed by this change (evidence in the commits p1–p6)

- `portal-error-alarms` F4 and F5 — dedup/limiter state on `globalThis`, exit flush of `repeats=`/`dropped=` (p1–p2). Trigger: fired, closed.
- `daily-guardian` „OB-258 counting half” and „OOM read” — `faults=`, `restarts=`, `oom=`, `starts=` in the daily line (p3). Trigger: fired, closed.
- `portal-login-readiness` F3 — met by `SEEN_MAX` plus the eviction flush; „two readiness parsers” — met by the shared `deploy/readiness-fixtures.ts` rows (p5). Trigger: fired, closed.
- Audit 2026-11-24 OB-257, OB-259, OB-260, OB-261, OB-262; audit 2026-11-18 OB-177, OB-178, OB-187 — see the plan.

## New

- Next's `handleUnrecognizedAction` writes a `console.warn` with the raw action id. Trigger: a Next upgrade or a journal filter change.
- Unproven: several `OnFailure=` triggers merged into one running `ai-digest-alert@` instance. Trigger: two portal failures within one alert run.
- `usage_db=write_fault` stays until one successful write (plan Known risks F3). Trigger: the owner decides with row 5.7.

## Not fired (plan-review F7)

- `daily-guardian` impl-review F4 (`timer_line` empty `is-active`): this change does not edit `timer_line`.
- `portal-error-alarms` „owner `kind=stream|poll reason=network` in the owner count”: no month of data yet.
- `engine-store-faults` OB-221 escalation: Phase 5 adds `mode_check` reasons, no stamp.
- `portal-error-alarms` F9: `Dockerfile`/`.dockerignore` not edited.
- `portal-client-errors` #5: `withUsageRead` unchanged.

## From impl-review (2026-11-25)

- impl-review F5: a forged session-named cookie classes an anonymous caller as `owner` (`src/core/portal/caller.ts` `callerFromCookieHeader`, used by `src/app/api/client-error/route.ts` `POST` and `src/instrumentation.ts` `onRequestError`), so anyone can fill the owner's 60-report window and raise the advisory `portal-errors` (owner `capped` threshold 1, `refused` 3, `client_owner` 5). Option: cookie presence first, then `hasSession`; a store fault keeps `owner`, a clean „no session” gives `anon`. Trigger: the owner rejects `[human]` row 1.7, or a `portal-errors` mail whose owner counts match no owner activity.
- impl-review F7: `src/core/portal/readiness.ts` `optionalStoreLines` prints `ok version=<v>/<track>` also when `<v>` is above the track (a store newer than the image is not `DB_TOO_NEW`, so the check does not alarm); this predates the change (`<v>/<v>` before). Trigger: the next change touching a store track or `optionalStoreLines`.
- impl-review F9: `src/core/portal/log.ts` `describeOne` — a thrown value whose `name`/`cause` getter throws makes `portalLog` print no line at all (caught by its outer try), so a `route=process` error of that shape is uncounted; `flushClientErrorDrops` relies on `portalLog` never throwing (no own try). Trigger: the next change in `src/core/portal/log.ts`.
