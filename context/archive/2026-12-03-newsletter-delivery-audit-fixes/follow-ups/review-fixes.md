# Follow-ups — `newsletter-delivery-audit-fixes` (written by the plan step)

## 1. OB-424: a recipient rejected across editions gives no signal (deferred)

- Found (audit `context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md`):
  `src/core/newsletter/deliver.ts` `deliverEdition` marks a RCPT 550–554 recipient `rejected` and continues; the exit
  code ignores `rejected`, and nothing counts the same subscriber being rejected edition after edition, so a dead
  address stays on the list forever and only `rejected=<n>` in each run line hints at it.
- Fix options: automatic removal after N consecutive rejections, or a signal (an advisory word / the owner's
  „Subskrybenci” view). Either needs a per-subscriber counter, i.e. a new column or table on a forward-only track
  (`newsletter-migrations` `0002` is the rollback trap; `newsletter-sends-migrations` `0002` is safe but keyed by token
  hash), and an owner decision between removal and a signal.
- Not done here: change.md decision 3 (not cheap, needs the owner).
- Trigger: the first `rejected=` above 0 in a `run: mode=newsletter` line of `ssh ad-ops runs`, or the owner's answer
  to „remove dead addresses automatically or only signal them”.

## 2. Closed by this change (filled by phase 3's seam sweep with the closing sha)

- `2026-12-02-newsletter-delivery` #5 (list mail sections, H-328) — phase 3, `30c0f7b`.
- `2026-12-02-newsletter-delivery` #3 (`action-skew.spec.ts` flaky, #155, H-334) — phase 2, `4957595`.
- `2026-11-30-tester-request-form` #2 (shared door helpers) — already met before this change:
  `src/core/newsletter/door.ts` imports `NO_STORE`, `JSON_TYPE`, `answer`, `accepted` from
  `src/core/portal/public-form.ts`; no code.

## 3. Closed by `audit-batch-2026-12` (phase 6)

- #1 OB-424 (a recipient rejected across editions) — the signal half: `newsletter: send dead=<n> editions=<n>` and the
  `run: mode=newsletter detail dead=<n>` line, phase 3, `9589a2a`. Automatic removal stays an owner decision.
