# Follow-ups — `newsletter-delivery` (written by phase 4, seam sweep)

## 1. Four private copies of `readBoundedBody` (re-armed from `2026-11-29-newsletter-signup` #1)

- Found: `src/app/api/client-error/route.ts`, `src/app/api/settings/preview/route.ts`, `src/app/api/items/[id]/chat/route.ts` and `src/app/api/items/[id]/share/route.ts` each carry their own `readBoundedBody(request)` with a fixed cap; the shared one is `src/core/portal/public-form.ts` `readBoundedBody(request, capBytes)` (used by the newsletter door, including its one-click branch).
- Fix: have the four routes call the shared helper with their own cap (mechanical; a body over the cap answers `null`). Same item as `tester-request-form` #1 and `audit-s09-fixes` #1.
- Not done here: the one-click branch extends the door that already uses the shared helper; no owner route is touched by this slice, so the old trigger's premise („S-08 adds another public form”) did not hold.
- Trigger: any slice that edits one of those four routes.

## 2. „To nie ja — usuń” re-arms the per-address quiet window (re-armed from `2026-11-29-newsletter-signup` #4)

- Found: `src/core/db/newsletter.ts` `unsubscribe` deletes a pending row and the per-address quiet window lives on that row (`subscribers.last_mail_at`), so a third party can re-send a confirmation to a victim after the victim pressed „To nie ja — usuń”. Bounded by `SIGNUP_LIMITS.global24h` (20 per 24 h for all addresses).
- Fix options: a hashed address with a 24 h expiry in `signup_mails` (a new column, forward-only `newsletter-migrations` `0002`, which is the rollback trap: the previous image would not know it) or accept the bound.
- Not done here: S-08 adds the list mail and the one-click door but touches neither the sign-up window nor the schema of `newsletter.db`.
- Trigger: the first `newsletter_signup=accepted` burst for one week seen in `ssh ad-ops runs`, or any slice that adds a `newsletter-migrations` file.
