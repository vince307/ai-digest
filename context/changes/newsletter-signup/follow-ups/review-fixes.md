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

## 4. „To nie ja — usuń” re-arms the per-address quiet window (impl-review F5)

- Found: `src/core/db/newsletter.ts` `unsubscribe` deletes a pending row, and the per-address quiet window lives on that row (`subscribers.last_mail_at`), so a third party who signs up a victim, waits for the victim to press „To nie ja — usuń” and signs up again sends another confirmation mail at once. Bounded by `SIGNUP_LIMITS.global24h` (20 per 24 h for all addresses); no address is ever stored for longer than the row.
- Fix options: keep a hashed address with a 24 h expiry in `signup_mails` (a new column, forward-only migration) and read the quiet window from it; or accept the bound.
- Trigger: S-08 (`newsletter-delivery`, adds `List-Unsubscribe` and touches the same table), or the first `newsletter_signup=accepted` burst for one week seen in `ssh ad-ops runs`.

## 5. Backup skip alarm reaches the server only with the reinstall (impl-review F2)

- `deploy/systemd/ai-digest-run.sh` `mode_backup` now ends `run: mode=backup skipped=<names> reason=too_new alert=yes` with exit 2 when `backup` printed `backup: skipped=`; until `scripts/prod-reinstall-local.sh <sha>` runs after the deploy, the old wrapper publishes such a snapshot silently (exit 0). The engine side alone is harmless (one extra stdout line).
- Trigger: the ship of S-07 (reinstall in the same sitting as the deploy).
