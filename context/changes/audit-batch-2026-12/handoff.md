# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-research` step wrote this handoff. `research.md` settles every open fact the `/10x-new` handoff listed and proposes six coarse phases.

The next agent must not get wrong the deadline: the slice ships as one deploy plus `scripts/prod-reinstall-local.sh` between Friday 2026-12-04 09:15 and Monday 2026-12-07 (H-179), so OB-426 stays in phase 1. The second trap is OB-416 option (a): as change.md wrote it, it rests on a false premise. Production uses Caddy Variant A, which has no drop-in. Use (a') from research § 5.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 2 on this branch: `docs(audit-batch-2026-12): change identity (autonomous run)` and this step's `docs(audit-batch-2026-12): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-batch-2026-12/research.md` | research: facts per finding group with file + symbol anchors, recommended designs, phase table, two `[human-review]` points |
| `context/changes/audit-batch-2026-12/change.md` | frontmatter only: `status: new → preparing`, `updated` (metadata guard) |
| `context/changes/audit-batch-2026-12/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-batch-2026-12` |
| Source reads | 4 read-only research subagents plus direct reads. Covered: wrapper `step`/`mode_check`/`mode_friday`/`mode_newsletter`/`portal_errors_line`; `deliver.ts`; `newsletter-sends.ts`; `newsletter.ts` `withNewsletterRead` and the unsubscribe `DELETE`; `editions.ts`; `digests.ts`; `run-send.ts`; `door.ts`; `public-form.ts`; `newsletter-page.tsx`; `list-mail.ts`; `render.ts`; `run-notify-failure.ts`; `engine-line-fixtures.ts`; `units.test.ts` (`TimeoutStartSec` pin); `ad-ops-root` `cmd_runs`; runbook §§ 7/13/15/16; ledger H-339/H-179/H-337 |
| `metadata-guard.mjs inspect` + `mark-researched` | `changed: true`, status `preparing` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main at `0c33ee0` per the contract, inherited, not re-measured) |
| Live DB / server | not touched. The server's Caddy Variant A file path is taken from the runbook, not observed (production-only) |

## 4. Next command

`/10x-plan audit-batch-2026-12`

## 5. Open

- Phases proposed in research § „Proposed phase grouping”:
  1. OB-426 + OB-417 + OB-431, tdd;
  2. OB-392 + OB-403, tdd;
  3. OB-427 + OB-428 + OB-424, tdd;
  4. OB-416, tdd;
  5. OB-429 + OB-418 + OB-430, tdd, the only one touching a route (`Full e2e in phase gate: yes`);
  6. OB-432 + runbook `Deploy` wording + follow-up closures, impl.

  No phase changes rendered UI.
- Check-unit budget:
  - The new step (30 s) plus the OB-416 exec (~15 s) break the 595/660 s sum in the `mode_check` comment.
  - The plan must raise `ai-digest-check.service` `TimeoutStartSec` (recommended 13 min) and update `deploy/systemd/units.test.ts` and the comment in the same phase.
- DESIGN-GAP copy (owner `[human]` rows in the plan), all in `src/core/run-notify-failure.ts`:
  - `FRIDAY_SENTENCE["send-error"|"send-not-built"|"edition-uncertain"]`;
  - new `CHECK_SENTENCE["newsletter-missing"|"edition-orphaned"|"portal-url"]`;
  - `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`.
- Unverified detail:
  - A new `reason=no_one_click_field` may need a row in `src/core/portal/journal-emitters-scan.test.ts` `TEMPLATES`/`STATE_WORDS`.
  - The plan checks it in phase 5.
- Follow-ups to close with evidence:
  - `2026-11-29-two-weekly-editions` #9: `run-send.ts` `sentByTheWeekRow` filter.
  - `2026-11-30-tester-request-form` #2: already closed.
- Follow-up `2026-11-29-audit-m3-fixes` `mv -fT`: fires only if OB-416 falls back to option (b).
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. **OB-426 engine question = new read-only `newsletter check` subcommand plus `withNewsletterSendsRead`, step `secrets=no`, 30 s.**
   - Rejected:
     - passing `portal.env` to the check: unnecessary, since the store reads need no env;
     - sentence only: the check can read the stores within its budget, so change.md decision 2's fallback does not trigger.
   - Would change: the plan finding the budget unfixable without a unit bump the owner refuses. Then sentence only, `[human-review]`.
2. **OB-416 = (a'): the portal's own `PORTAL_PUBLIC_URL` host via `docker exec` against the Caddy site file's first line, or the Variant B drop-in.** Words `portal_url=ok|mismatch|unknown`; only `mismatch` alarms.
   - Rejected:
     - (a) as written: the drop-in does not exist in Variant A;
     - (b) streak stamp: blind to list-mail links nobody clicked; kept as the fallback;
     - (c) external fetch: network-dependent false alarms.
   - Would change: the owner reporting a different site-file path or layout on the server, then (b). `[human-review]`: new check reason, reads a server file the run has not observed.
3. **OB-424 confirmed in, signal only.** K = 3 consecutive `rejected` editions per `subscriber_key`, on its own engine line, exit unchanged.
   - Why: rows suffice (about 10 editions retained), and the key resets on re-signup.
   - Would change: the owner wanting a mail on dead addresses (raise exit) or automatic removal. `[human-review]`.
4. **OB-392 `send --confirm` writes `sent_at = send_started_at` and also accepts a legacy `YYYY-Www` with no editions.**
   - Rejected: `now`. It could push an old edition to the list on a later list start.
   - Would change: the owner wanting a confirmed edition never to reach the list. Then the list skips editions confirmed by hand, which needs a marker. `[human-review]`.
5. **OB-427/OB-428/OB-424 share one extra `run: mode=newsletter …` copy line shape; the counts line and `NEWSLETTER_SEND_ERE` stay byte-equal.** Raise the `ad-ops-root` `newsletter:` tail to 18.
   - Would change: the plan preferring separate lines per word. That is fine if the tail is raised accordingly.
6. **OB-418 kept in.** Research shows only script noise is removed: browsers' `Origin: null` is already uncounted. `[human-review]` stays from change.md decision 6, because H-339 names OB-418 only within a range.
7. **No scope move.** Twelve in, OB-424 now in, four deferred as in change.md. Would change: the plan sizing the slice beyond one run. Then drop OB-424, OB-418, OB-417 first.
