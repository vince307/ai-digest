# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-plan-review usage-metering` step wrote this. The plan is reviewed with verdict PROCEED, the fixes are applied
in `plan.md`, and `change.md` is `plan_reviewed`. Nothing is implemented yet.

The next agent must not get these wrong:
- A recorder fault never changes an outcome or an exit code.
- A zeroed SDK error result (both usage fields present, all 0) is `measured: "none"`, never a measured 0.
- Phase 3 now carries the pool view states and copy, and its gate runs the full E2E suite.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | 4 on top of `77468c8`: change identity, research, plan, `docs(usage-metering): plan review` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/usage-metering/reviews/plan-review.md` | Plan review: 1 critical, 7 warnings, 2 observations, every decision recorded. Ends `VERDICT: PROCEED` |
| `context/changes/usage-metering/plan.md` | Fixes for F1–F8 and F10, a new `## Known risks` section, decision 3 annotated, Progress rows 1.1, 3.1, 3.3, 4.1 and 6.3 retitled |
| `context/changes/usage-metering/plan-brief.md` | Phase 3 row: `tdd / yes`, plus the pool copy |
| `context/changes/usage-metering/change.md` | `status: plan_reviewed` |
| `context/changes/usage-metering/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/usage-metering` |
| `grep -c '^Driver: '` / `'^Full e2e in phase gate: '` in `plan.md` | 6 / 6. The E2E flags are no/yes/**yes**/yes/no/yes (Phase 3 was `no`, fixed by F1) |
| awk check: Success Criteria bullets per phase against Progress rows per phase | 4/5/4/4/6/7, equal on both sides. One `## Progress` heading, no checkbox outside it |
| Code and type reads behind the findings | listed below this table |
| lint / typecheck / unit / build / smoke / e2e | not run. This was a docs-only step, so the baseline is unchanged from the contract line |

Code and type reads behind the findings:
- `chat-props.ts` `availabilityView` and `chatProps`, `share-props.ts`, `chat/types.ts` `AvailabilityView`,
  `availability-copy.ts` `stateBlock` (F1).
- The catch words in `turn.ts`, `share.ts` and `preview.ts` (F2).
- `sdk.d.ts` `SDKResultError`/`SDKResultSuccess` (F3).
- `@anthropic-ai/sdk` `BetaMessageDeltaUsage` (F4).
- `guards.ts` `warsawMidnight`, with no next-midnight helper (F5).
- `open.ts` `migrate` (F6).
- `playwright.config.ts` and `support/chat-state.ts` (F7).
- The wrapper's `step`/`mode_backup`, the Dockerfile `USER node`, and the `ad-ops-root` readiness and runs parsers
  (these hold).

No deliberate break: nothing executable changed.

## 4. Next command

`/10x-tdd usage-metering phase 1`

## 5. Open

- `plan.md` `## Known risks`:
  - thread id reuse if `chat.db` is recreated (`sumThreadTokens`);
  - busy waits in the nightly batch;
  - E2E budget headroom (`budget` comes before `pool_day`);
  - the `model` key order.
- Still open from research: whether real SDK error results carry real or zeroed `modelUsage`. Rows keep
  `is_error`/`subtype`, and the first metered week answers it.
- Human checklist (plan Progress):
  - 6.5: retune the pool (200 000 / 1 000 000) and the DESIGN-GAP copy after a week of data.
  - 6.6: reinstall `deploy/` and copy the Pi pull script in one sitting (runbook §§ 15, 17).
  - 6.7: decide whether the digest mail gets a cost line.
- `[visual]` row 6.4. `[reviewer] (CI at ship)` row 5.6.
- DESIGN-GAP: the pool refusal and usage copy (change.md decision 10). It is now written in Phase 3 (copy) and Phase 4
  (meter, cards).
- Follow-ups for Phase 5 to write into `follow-ups/review-fixes.md`:
  - re-defer filters-prompts-model #1–#5, together with video-verdict-summary #8's rest;
  - the team-summary-share shared runner;
  - "a newer optional db fails the whole snapshot";
  - the `utilization` candidate;
  - note that portal-backup-watch #4 is already met.

## 6. Autonomous decisions

The skill's triage questions were decided in place, with no question asked: each CRITICAL and WARNING was fixed in the
plan, and each OBSERVATION was recorded.

1. **F1: move the view states and copy into Phase 3, not merge Phases 3 and 4.**
   - Rejected: merging the phases (too large for one agent), and keeping the copy in Phase 4 (Phase 3 would fail
     typecheck).
   - Would change: `availabilityView` getting a default branch, though the item page would still render the new state.
2. **F2: `StoreFault` and `faultWord`, not separate try blocks per store.**
   - Why: one helper covers the five catch sites.
   - Would change: a store-specific refusal word.
3. **F3: an `is_error` result with all counts 0 is `none`.**
   - Rejected: storing a measured 0.
   - Would change: the first metered week showing error results with real non-zero usage (still `full`, unaffected).
4. **F6: `IF NOT EXISTS` in 0001, not a `BEGIN IMMEDIATE` change to the shared `migrate`.**
   - Why: it does not touch every track's opener.
   - Would change: a second multi-writer track.
5. **F9 and the busy waits stay as Known risks.** No phase was added for them.
   - Would change: a product path that deletes threads, or ` usage=record_failed` showing up in production.
6. **The verdict is PROCEED, not RETHINK.** The approach (a separate track, an optional recorder, a guard-level pool,
   the (ii′) backup) held against the code. Every defect was narrow.
