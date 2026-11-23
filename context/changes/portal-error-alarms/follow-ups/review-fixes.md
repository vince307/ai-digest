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
