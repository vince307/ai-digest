# Follow-ups — `portal-error-alarms` (Phase 5 seam sweep)

## Closed by this change

- OB-48 (audit 2026-11-13): shipped earlier (`portal_line` gives `portal-after-setup`); closed here.
- F4 and F3 of `2026-11-23-portal-client-errors`: closed by the stream/poll reports and the 2xx-only marking (Phases 3-4).
- F6 of `2026-11-15-portal-audit-fixes`: closed by runbook § 16 (the counter counts distinct lines, at most one identical line per 60 s per process).

## Re-deferred

- OB-46 (audit 2026-11-13): a portal hang before its first healthy check is not alarmed.
  Trigger: a portal hang before its first healthy check seen in the journal.
- F7 of `2026-11-23-portal-client-errors` (landing boundary in a browser): no product path crashes the static landing.
  Trigger: a change that lets a landing module read state or run client code beyond `product-preview.tsx`.

## Checked and not fired

- `2026-11-23-engine-store-faults` OB-221 escalation. Trigger: a change to the `mode_daily`/`mode_check` stamps. Phase 5 adds a counter line and an advisory reason, no stamp.
- `2026-11-23-portal-client-errors` #8 F5. Trigger: a new settings or test-mail result word. `settings_db=dangling_active` is a state word of the props reader, not a result word.

## Open policy question

- Whether owner `kind=stream|poll reason=network` leaves the owner `client_error` count (plan Known risks F6).
  Trigger: a month of `portal_errors=` lines in `ssh ad-ops runs` after the reinstall.

## From the implementation review (2026-11-24, `reviews/impl-review.md`)

- F4/F5: refusal lines never reach the daily counter. The 413/415 refusals in `src/app/api/client-error/route.ts` `POST` log `caller=anon`, because they come before the session read and open no store. `client_error=refused … caller=owner` (`bad_body`) is never counted by `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, and `bad_body` refusals are bounded only by the `portalLog` 60 s dedup, not by the window bucket. Options:
  - a cookie-presence word `caller=unknown` for the cheap refusals (no store);
  - an owner `refused` count in `PORTAL_ERROR_EREs`;
  - charging `bad_body` to the window bucket.

  Trigger: a `client_error=refused` line in `ssh ad-ops runs` while only the owner uses the portal, or the next edit of `refuseClientError`/`portal_errors_line`.
- F9: `.dockerignore` excludes only the root `node_modules`. Since `COPY src ./src`, a working-tree `docker build .` would also copy a nested `src/**/node_modules` into the build stage. `git archive` builds are not affected. Fix: `**/node_modules`.

  Trigger: the next edit of `Dockerfile` or `.dockerignore`, or a nested `node_modules` appearing under `src/`.
