# Follow-ups — `audit-batch-2026-12` (written by phase 6)

Deferred findings of the 2026-12-03 audits; each carries a `Trigger:` line. Source table: `change.md`.

## 1. OB-414: a restore after both editions went out alarms the check up to 6 times

`orphanedEditions` (`src/core/digest/edition.ts`, `ORPHAN_WEEKDAYS`) names a week with no edition rows when its week row was sent Monday to Thursday. The owner accepted it as a known false alarm (runbook § 7 „Znane fałszywe alarmy (a)”); a code fix needs the surviving signal of `2026-12-01-audit-s09-fixes` follow-up 4.
Trigger: a restore of `data/` seen in production, or the owner asking.

## 2. OB-401: stores created and lost between checks do not alarm

`portal_lost_store` covers guests and newsletter only; the editions part is deliberate (a bare `absent` is normal). Stamp ages in `ssh ad-ops status` and a `prod-verify.sh` word on `absent` are agent visibility only.
Trigger: the next edit of `deploy/ops/ad-ops-root` `status`, or a lost store seen in production.

## 3. OB-409: `tester_request=capped` is not counted

The owner asked for no new alarm (H-253); an informational field widens the fourteen-field daily line read by the wrapper, `deploy/engine-line-fixtures.ts`, the seam rows and `run-notify-failure.ts`.
Trigger: a real `capped` burst in `ssh ad-ops runs`, or the owner asking.

## 4. OB-410: no daily `accepted` count for the tester form

Deferred with OB-409 (same daily-line widening).
Trigger: as OB-409.

## 5. Retry count on `send: recipients=` (`2026-11-23-wrapper-alarm-gaps`, fired, deferred)

Its trigger „the next change touching `run-send.ts`” fired (phase 2 edits it). Deferred: `2026-11-29-audit-m3-fixes` restated it with the narrower trigger „a change that edits the `send: recipients=` line”, which this change did not touch.
Trigger: the next edit of the `send: recipients=` line.

## 6. Digest-oriented check intro (`2026-11-13-portal-backup-watch` #1, fired, deferred)

Its trigger „the next edit of notify-failure” fired (phases 1, 2, 4, 5). The owner answered on 2026-11-25: the intro stays, „Powody:” plus the per-reason sentence (`CHECK_SENTENCE`) is the answer.
Trigger: the owner asking for a different check intro.

## 7. `send --confirm` during an in-flight send (impl review W2)

`src/core/run-send.ts` `runConfirm`: „uncertain” is `send_started_at` set and `sent_at` null, which is also the state of a send that is running now (`sendOne` holds no lock across SMTP). A confirm in that window, followed by a certain failure (`restoreSendStarted`), leaves `sent_at` on an undelivered edition. Today only the runbook sentence (§ 7: „only when no Friday/Tuesday unit runs”) guards it. Fix: refuse while `data/run-active` is present (`src/core/status/run-active.ts`) or while the marker is younger than the send's worst case.
Trigger: the next change touching `runConfirm`, or any report of a confirm run beside a send.

## 8. Small words left by the batch (impl review observations)

- `src/core/db/newsletter-sends.ts` `withNewsletterSendsRead`: `head: "newsletter_sends_db=error"` is a failure word that neither `PORTAL_ERROR_EREs.fault` nor the `STATE_WORDS` of `journal-emitters-scan.test.ts` names (the scan does not read `head:`); only the CLI `newsletter check` reaches it today.
- `deploy/systemd/ai-digest-run.sh` `portal_url_line`: with `systemctl` silent (`en=unknown`) no `portal_url=` line is printed (the run says `systemctl-unknown` once); undocumented. A drop-in with several assignments on one `Environment=` line, or a comma list in `AI_DIGEST_PORTAL_DOMAIN`, reads `unknown` (never an alarm).
- `AGENTS.md`: `newsletter: check edition=<label>` where the engine prints `<label|none>`.
Trigger: the next change touching `newsletter-sends.ts`, `portal_url_line` or the AGENTS bullet „Audit batch 2026-12”.
