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

## 3. `action-skew.spec.ts:27` flaky (impl-review, issue #155) — owner 2026-12-03: fix in the audit fix slice when the cause is simple

- Found: impl-review's `CI=true` full run: 141 passed + 1 flaky, `tests/e2e/action-skew.spec.ts` „a skewed prompt save keeps the draft…” failed once on `toHaveValue(draft)` (the default prompt was appended to the draft: `fill` landed before `prompt-editor.tsx` set its initial value), passed on retry; also flaked once in phase 3. Not caused by this slice (`/settings` untouched).
- Fix: wait for the editor's initial value (or a hydration mark) before `editor.fill(draft)`.
- Trigger: the next slice that touches `src/app/settings/prompt-editor.tsx` or `tests/e2e/action-skew.spec.ts`, or a second ship whose ci-local e2e shows this flaky.

## 4. Anon specs race on the shared SMTP sink in local parallel mode (impl-review)

- Found: plain `pnpm exec playwright test` (several workers) failed twice in impl-review on „first mail after a count” helpers: `tests/e2e/portal-boundary.anon.spec.ts` „a verify link with an external next…” got the sign-up mail of `newsletter.anon.spec.ts` NS-E1 (`waitForLinkAfter`), and `tests/e2e/tester-request.anon.spec.ts` TR-E1 got the login mail of `portal-boundary` (`waitForRawMailAfter`). Both helpers in `tests/e2e/support/mailbox.ts` take the next mail by count, not by recipient. All three specs exist on `main` unchanged; `CI=true` (one worker, the ci-local gate) never showed it.
- Fix: make `waitForLinkAfter`/`waitForRawMailAfter` filter by recipient (the `mailsTo`/`waitForLinkTo` pattern), or serialise the mail-counting anon specs.
- Trigger: the next slice that adds an anon spec reading the sink, or any local gate that runs the full suite without `CI=true`.

## 5. The list mail carries the owner-facing sections (Step 6, owner 2026-12-03)

- Found: `composeListMail` sends the edition unchanged, so subscribers see „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami” (plan-review F7, row 2.6).
- Decision: the owner reversed it — the list mail leaves out both sections; the owner's own mail stays byte-identical.
- Fix: strip both sections from the Markdown before `composeDigestMail` in the list path only (counts in the subject unchanged), with a test that the owner mail hash is unchanged and the list text holds neither heading.
- Trigger: `fix:newsletter-delivery-audit-fixes` (with OB-419, OB-420, OB-421 of audit PR #157), before the first confirmed subscriber.
