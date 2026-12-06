# Follow-ups — `audit-165-newsletter-demo-fixes` (written by phase 4)

Closures with evidence first, then what this change did not take. Each open entry carries a `Trigger:` line.

## Closed by this change

- `audit-batch-2026-12` #7 (`send --confirm` during an in-flight send): phase 1, `src/core/run-send.ts` `runConfirm` refuses with exit 1 while the wrapper's `run-active` marker is live (`runActive` seam; test in `run-send.test.ts`).
- `audit-batch-2026-12` #8 part 1 (`newsletter_sends_db=error` word) and part 3 (AGENTS `edition=<label|none>`): phases 2 and 4; the AGENTS check line now names `edition=none`, `partial` and its reasons. Part 2 (`portal_url_line` silence with `systemctl` silent) stays open.
- `audit-batch-2026-12` #2 demo part (lost store): phase 3, stamp `demo-configured` and reason `demo-lost`. The rest of #2 (stamp ages, `prod-verify.sh` word on `absent` for the older stores) stays open.
- `2026-12-04-demo-account` #7 (a server-side sample refusal raises no daily alarm): phase 4, `PORTAL_ERROR_EREs.fault` and the wrapper copy gain `demo_sample=refused reason=(config|file|compose)` (`reason=session` and the caps stay out).
- OB-437 (a lost demo link not counted in `door_failed=`): phase 4, `PORTAL_ERROR_EREs.doorFailed` and the wrapper copy gain `demo_request=failed`; `DOOR_FAILED_CLAUSE` names it. (Corrected by impl-review F3: the line first attributed this to demo-account #7.)
- `2026-11-17-audit-fixes-ob158` and `2026-11-13-portal-login-readiness` „db-offsite-backup #4 still open”: already met, `ad-ops-root` `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`.
- `2026-11-29-audit-m3-fixes` „landing-gates F10” (trigger: the next edit of `portal_state`, fired by phase 3): already met, `portal_state` calls `portal_landing` only when `ready` is `yes|no` (comment `landing-gates F10`).
- `2026-11-13-portal-login-readiness` „Two readiness parsers kept in step by hand”: addressed; the body format is unchanged, but `deploy/readiness-names.test.ts` now binds the readiness store names to the wrapper, `ad-ops-root` and `prod-verify.sh`.
- `2026-11-26-summarise-failure-visibility` #4: already met, `ADVISORY_SENTENCE["verdict-skew"]` ends with „⭐ Wybór automatyczny”.

## Not taken (out of scope of the four named findings)

- OB-435, OB-442, OB-448: `newsletter_check=unknown|busy|unavailable`, `portal_url_line` and `demo-prune` never alarm and have no age stamp; one „since” stamp mechanism.
  Trigger: the next edit of the `newsletter_check=` or `portal_url_line` code in `ai-digest-run.sh`, or a check that stayed `unknown` in production.
- OB-439, OB-449: a demo link burst against the caps and the `pending=` count; the audit wanted them before the door opens, the owner named four findings.
  Trigger: the owner setting `PORTAL_DEMO=1`, or asking (Step 6).
- OB-440: `check_alerts` drops `db=` and the error code from an already alarming word.
  Trigger: the next edit of `check_alerts`.
- OB-446: `demo_db=error op=session` for a busy store in the portal login path (the owner-side lines of this change already log `demo_db=busy`).
  Trigger: the next edit of `src/core/portal/login.ts` demo paths.
- OB-443 journal part: `send --confirm` leaves no `logger` line; its stdout line is the trace.
  Trigger: an owner asking for a journal trace of a confirm.
- OB-438, OB-441, OB-444, OB-445, OB-447, OB-450: other root causes of PR #165.
  Trigger: the owner pulling them in at Step 6.
- `2026-12-04-demo-account` #8 (`dropDemoHandle` in owner ops, `run-demo` tails, dead `demo_db=unavailable` ERE): the dead ERE part is moot (`demo_db=unavailable` now has an emitter, phase 3); the rest stays.
  Trigger: the next edit of `src/core/demo/operations.ts` or `sample.ts`.
- `2026-12-04-demo-account` #2 (backup of `demo.db`, D16): not fired.
  Trigger: the owner asking.

## Added by the implementation review

- Dead exports after phase 2: `src/core/db/newsletter.ts` `confirmedCountAtOrBefore` and `src/core/db/newsletter-sends.ts` `deliveryRowCount` have no production caller left (only their own tests); `runCheck` now uses `confirmedTokensAtOrBefore` and `deliveryStates`.
  Trigger: the next edit of either store module.
- The confirm's list hint (`send: <tag> list: systemctl start ai-digest-newsletter.service (within 36 h)`) is printed for every confirm, also for a legacy week (no edition row, the list run has nothing to mail) and for an older edition behind a newer sent one (plan Known risks, plan-review F5).
  Trigger: an owner confused by the hint, or the next edit of `src/core/run-send.ts` `runConfirm`.
- Production-only proofs (impl-review F7): the wrapper `mode_check` demo line, `demo-db`/`demo-lost`, `newsletter-partial` and `ad-ops-root` `portal_demo_db=` are proved by fake-docker tests and the installer container test only; the first real proof is plan rows 4.12–4.14 after `scripts/prod-reinstall-local.sh <sha>`.
  Trigger: the ship step's reinstall.
