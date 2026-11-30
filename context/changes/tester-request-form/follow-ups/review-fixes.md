# Follow-ups — tester-request-form

## 1. Four private copies of `readBoundedBody` (re-armed from `2026-11-29-newsletter-signup` #1)

- Found: `src/app/api/client-error/route.ts`, `src/app/api/settings/preview/route.ts`, `src/app/api/items/[id]/chat/route.ts` and `src/app/api/items/[id]/share/route.ts` each carry their own `readBoundedBody(request)`; `src/core/portal/public-form.ts` `readBoundedBody(request, capBytes)` is the shared one (used by the newsletter and tester doors).
- Fix: move the four owner routes to the shared helper.
- Trigger: S-08 or an edit of api/client-error, api/settings/preview, api/items/[id]/chat or api/items/[id]/share route
