# Follow-ups — audit-s09-fixes

## 1. Four private copies of `readBoundedBody` in the owner routes (re-armed, tester-request-form #1 / newsletter-signup #1)

- Found: `src/app/api/client-error/route.ts`, `src/app/api/settings/preview/route.ts`, `src/app/api/items/[id]/chat/route.ts` and `src/app/api/items/[id]/share/route.ts` each carry their own `readBoundedBody(request)`; `src/core/portal/public-form.ts` `readBoundedBody(request, capBytes)` is the shared one.
- Fix: move the four owner routes to the shared helper.
- Trigger: S-08 or an edit of api/client-error, api/settings/preview, api/items/[id]/chat or api/items/[id]/share route (this change edits `public-form.ts` but no owner route, so it did not fire)

## 2. Door helpers duplicated between the two public doors (CLOSED by phase 1, tester-request-form #2)

- Closed: `NO_STORE`, `JSON_TYPE`, `answer` and `accepted` live in `src/core/portal/public-form.ts`; both doors import them (commit a98a33c).

## 3. Orphan check: summarise-failure-visibility #4 (CLOSED)

- Closed: the verdict-skew sentence no longer says „planowana” (phase 2, 3b8a475); the digest shows one pick in „⭐ Wybór automatyczny”.

## 4. Tuesday-resend false negative of the `sent_at` orphan rule

- Found: `orphanedEditions` in `src/core/digest/edition.ts` reads the week row's `sent_at`; a Tuesday edition resent by hand before a restore overwrites it with a later day, so a later restore without `editions.db` is not named; a legacy week resent on a Tuesday is a false positive (runbook § 7).
- Fix: a signal that survives a resend (a stored edition label on the week row, or a snapshot of `editions.db`).
- Trigger: an owner report of a resend before a restore
