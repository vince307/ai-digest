# Follow-ups — tester-request-form

## 1. Four private copies of `readBoundedBody` (re-armed from `2026-11-29-newsletter-signup` #1)

- Found: `src/app/api/client-error/route.ts`, `src/app/api/settings/preview/route.ts`, `src/app/api/items/[id]/chat/route.ts` and `src/app/api/items/[id]/share/route.ts` each carry their own `readBoundedBody(request)`; `src/core/portal/public-form.ts` `readBoundedBody(request, capBytes)` is the shared one (used by the newsletter and tester doors).
- Fix: move the four owner routes to the shared helper.
- Trigger: S-08 or an edit of api/client-error, api/settings/preview, api/items/[id]/chat or api/items/[id]/share route

## 2. Small door helpers duplicated between the two public doors (impl-review F3)

- Found: `src/core/tester/door.ts` and `src/core/newsletter/door.ts` each define `NO_STORE`, `JSON_TYPE`, `answer` and the `202 {}` builder with identical bodies.
- Fix: move them into `src/core/portal/public-form.ts` (the shared guard of the logged-out forms) and import them in both doors; behaviour byte-identical (door tests unchanged).
- Trigger: the next change that edits `src/core/newsletter/door.ts` or `src/core/tester/door.ts`, or adds a third logged-out form
