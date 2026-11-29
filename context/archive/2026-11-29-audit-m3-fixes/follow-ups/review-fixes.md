# Follow-ups — audit-m3-fixes

## Closed by this change

- two-weekly-editions #6 (the wrapper had no word for a lost `editions.db`): closed by phase 2 (`<store>_db=error` read-pass heads) and phase 6 (`by=week orphaned=<n>`, `edition-orphaned`).
- two-weekly-editions #9 (`unsentBefore` re-lists a by-the-week sent edition): closed by phase 6, `src/core/run-send.ts` `sentByTheWeekRow` filter in the `older` loop.
- two-weekly-editions #10 (`previousBuiltAt` the later of the two): closed by phase 6, `src/core/run-build-digest.ts` `since`.

## Re-armed (no change took them)

- guest-access #6 (seam leftovers: dead `readSessionCookie`, `findGuestByAddress`, two `LOGIN_TOKEN_TTL_MIN`) — Trigger: the next slice that edits `src/core/portal/login.ts`.
- wrapper-alarm-gaps (`BUSY_RETRIES` invisible on `send: recipients=`; `mv -fT` for stamps) — Trigger: the next slice that edits the `send: recipients=` line or `write_stamp`.
- landing-gates F10 (`portal_landing` runs on `ready=unknown`) — Trigger: the next edit of `portal_state` in `deploy/ops/ad-ops-root`.
- plan-usage-meter #11 (two-line „Dziś” tile) — Trigger: the next change to `src/app/dashboard/usage-card.tsx` tiles.
- chat-share-obs-fixes (cgroup `oom_kill`; stable SDK usage API) — Trigger: a stable SDK usage API or a change to `portal: stopped`.
- `readBoundedBody` follow-up (public-form) — untouched by design — Trigger: the next change to `src/core/portal/public-form.ts`.
- The engine's `send` prints the raw SMTP command as `stage=` (`failureLine` in `src/core/run-send.ts`), the newsletter sign-up classifies it into six words (`stageOf` in `src/core/newsletter/operations.ts`); they share no code, no duplicate classifier exists, and no merge was done — Trigger: a third place that needs a stage word.

## From the implementation review (2026-11-29)

- F5: `AUTH_ERRORS` exists twice (`src/core/summarise/agent.ts` and `src/core/chat/agent.ts`, equal today; `preview-agent.ts` imports the chat one). Export one set and import it in the summarise adapter. Trigger: the next edit of the error classification in `src/core/summarise/agent.ts` or `src/core/chat/agent.ts`.
