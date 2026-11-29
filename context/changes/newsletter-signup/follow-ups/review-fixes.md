# Follow-ups — `newsletter-signup` (written by phase 5, seam sweep)

## 1. Four private copies of `readBoundedBody`

- Found: `src/app/api/client-error/route.ts`, `src/app/api/settings/preview/route.ts`, `src/app/api/items/[id]/chat/route.ts` and `src/app/api/items/[id]/share/route.ts` each carry their own `readBoundedBody(request)` with a fixed cap; the new `src/core/portal/public-form.ts` `readBoundedBody(request, capBytes)` is the shared one (used by the newsletter door).
- Fix: have the four routes call the shared helper with their own cap (a mechanical change; the behaviour is the same: a body over the cap answers `null`).
- Not done here: it touches four unrelated owner routes, outside this slice's files.
- Trigger: any slice that edits one of those four routes, or S-08 (which adds another public form).

## 2. `newsletter_confirm=failed` and `newsletter_admin=remove result=failed` are not in the daily fault ERE

- Found: the plan names only `newsletter_db=error` and `newsletter_signup=failed` in `PORTAL_ERROR_EREs.fault`; a store fault on confirm or removal also logs `newsletter_db=error` through `onFault`, so it is counted once. A failure that logs only the `failed` word (no `newsletter_db=error`) would not be.
- Trigger: the first nightly `faults=` count after real sign-ups, or S-08.

## 3. Plan wording: "journal reason `pending`"

- The plan names a reason `pending`; the operation answers one `capped`, logged `reason=global` (handoff §6, decision 12). No code change; the runbook words follow the code.
- Trigger: none (informational).
