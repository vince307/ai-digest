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

## 5. `origin_mismatch=`: check after the honeypot, threshold 3 per day (owner decision 2026-12-02, H-301; audit OB-413)

- Found: audit 2026-12-01 OB-413 (PR #150): any client sending a foreign `Origin` gives `origin_mismatch=1` and, at threshold 1, a „porównaj `PORTAL_PUBLIC_URL`” mail on a correct configuration. `src/core/tester/door.ts` `handleTesterRequest` and `src/core/newsletter/door.ts` `handleSubscribe` check `Origin` before the honeypot.
- Fix: move the `Origin` check after `honeypotFilled` in both doors (a filled honeypot stays `202 {}` and is not counted as a mismatch); raise `PORTAL_ORIGIN_MISMATCH_MAX` to 3 in the wrapper (and every copy: `deploy/engine-line-fixtures.ts`, seam rows, runbook § 16, AGENTS.md); adapt clause O of `src/core/run-notify-failure.ts` to „co najmniej 3 żądania” (owner accepted the clause, H-303).
- Trigger: fix:origin-mismatch-threshold (next fix slice)

## 6. Origin refusal of confirm/unsubscribe has no cause word (audit OB-412, owner 2026-12-02)

- Found: `src/core/newsletter/door.ts` `handleDoor` refuses a confirm or unsubscribe on `Origin` with no `cause=` word and no count.
- Fix: the same `originCause` word as the two sign-up doors; counted in `origin_mismatch=` only for `cause=mismatch`.
- Trigger: fix:origin-mismatch-threshold (next fix slice)

## 7. Check mail shows the bare `edition-orphaned` token (audit OB-415, owner 2026-12-02)

- Found: the check-mail branch of `src/core/run-notify-failure.ts` prints only the token, no sentence.
- Fix: reuse `FRIDAY_SENTENCE["edition-orphaned"]` (accepted 2026-12-02, H-306) in the check mail.
- Trigger: fix:origin-mismatch-threshold (next fix slice)

## 8. Restore after both editions were sent alarms the check (audit OB-414, owner 2026-12-02)

- Found: `orphanedEditions` in `src/core/digest/edition.ts`: a restore after both editions of a week went out raises up to 6 check alarms and the Friday sentence is then wrong.
- Fix: record it as a known risk in runbook § 7 (owner accepted the Mon–Thu rule as is); a code fix only with follow-up 4's surviving signal.
- Trigger: fix:origin-mismatch-threshold (runbook line only)
