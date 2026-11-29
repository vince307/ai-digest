<!-- PLAN-REVIEW-REPORT -->
# Plan Review: audit-m3-fixes Implementation Plan

- **Plan**: context/changes/audit-m3-fixes/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent: every risky claim was a grep away)
- **Date**: 2026-11-29
- **Verdict**: REVISE → SOUND after the fixes below (applied to plan.md in this step)
- **Findings**: 0 critical, 6 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F5) |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F1) |
| Blind Spots | WARNING (F2, F3, F4, F6) |
| Plan Completeness | WARNING (F6) |

## Grounding

Grounding: 27/27 paths ✓ (all `src/`, `deploy/`, `scripts/` files and the nine E2E specs exist); symbols ✓
(`withReadPass` in `src/core/db/read-only.ts` with a `deps.log` slot and the `engine_db=error` line; `with{Plan,Guests,
Newsletter,Editions}Read` all call it; `assistantError`/`assistantCause`/`AUTH_ERRORS` in `src/core/chat/agent.ts`,
imported by `preview-agent.ts`; `PLACEHOLDER` in `usage-card.tsx` already has `busy`/`unavailable`; `startSink` in
`src/core/guests/test-support.ts`; `FRIDAY_SENTENCE` 4 keys, `FRIDAY_REASONS_LINE_RE`, `CHECK_REASONS_LINE_RE`;
`friday_alerts`, `mode_friday`, `portal_errors_line`, `portal_ready`, `mode_check`, `write_stamp`/`stamp_failed`;
`ad-ops-root` `portal_ready`/`portal_state`/`cmd_runs`; `prod-verify.sh` `skeys`; `editionSendState`, `legacyState`,
`previousBuiltAt` on both stores, `unsentBefore`; every `send:`/`build-digest:` line word the phase-6 reasons grep);
brief↔plan ✓ after the brief was synced to six phases.

Verified claims: (1) old readiness parsers ignore unknown lines — both `portal_ready` loops are `case` over known
prefixes, no default arm, so phase 2 can ship before phase 3; (2) step output captures stderr (`2>&1 | tee
"$OUT_FILE"`), so the stderr `not built`/`error:`/`cannot start the send` lines are greppable by `friday_alerts`;
(3) `cmd_runs` already keeps `plan_db=` and `newsletter_db=`, lacks `guests_db=`/`editions_db=` (plan right);
(4) the `fault` ERE already has `newsletter_db=error` and `(login_link|login_confirm|session_check|logout) db error`,
so the guest rename must add `guests` in the same phase (plan right); (5) owner constraints hold: no rollback alarm
(H-145), no Tuesday window change (H-177), login replies unchanged (H-090), page copy unchanged (H-208/H-209, H-065).
Every phase's `Driver: tdd` is right (none of the words, counters, stamps or the scan exist yet) and every
`Full e2e in phase gate:` line is right (yes for door/routes, readiness+login, dashboard tile; no for parsers, ERE+scan,
CLI+wrapper). Progress↔Phase checked mechanically: 6 phases, every criterion bullet has its row (49 rows).

## Findings

### F1 — Store-words phase too large for one fresh agent

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: old Phase 2
- **Detail**: one phase edited readiness, the read pass and four stores, `login.ts`, `ad-ops-root` (three functions),
  the wrapper (`portal_ready`, `mode_check`, stamps), `prod-verify.sh`, `readiness-fixtures.ts`, both ERE copies and the
  seam, in TypeScript and bash, plus full E2E and the installer test. The 93 KB wrapper and its test alone eat much of a
  context. A mid-phase hand-off would leave uncommitted work.
- **Fix**: split into Phase 2 (portal: readiness, read-pass heads, guest identity, ERE heads + seam; e2e yes) and
  Phase 3 (parsers: `ad-ops-root`, wrapper check, stamps, `prod-verify.sh`, fixtures; e2e no). Each is green alone
  because the old parsers ignore unknown readiness lines (verified). Later phases renumbered 4–6, Progress, brief,
  Testing Strategy and decisions updated.
- **Decision**: FIXED

### F2 — `door_failed=unknown` contradicts the failed-read line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 3, Critical Implementation Details „Daily line shape”
- **Detail**: the plan said the `unknown` branch prints the field „as `unknown` like the others”; in
  `portal_errors_line` that branch prints exactly `run: mode=daily portal_errors=unknown` with no other field, and
  `ai-digest-run.test.ts` asserts the whole line twice.
- **Fix**: the failed-read line stays byte-identical; criterion and detail text rewritten.
- **Decision**: FIXED

### F3 — Where the four check words print was unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: old Phase 2 § 4 (now Phase 3)
- **Detail**: the check line `run: mode=check engine_db=… usage_db=…` is asserted whole (with `\n`) in
  `ai-digest-run.test.ts`; appending four fields breaks those rows and lengthens a line `cmd_runs` cuts at 330 chars.
- **Fix**: a new line `run: mode=check plan_db= guests_db= newsletter_db= editions_db=` after the existing one, which
  stays byte-identical; also named the `ad-ops-root` `portal_ready` arm's `*)` default (`usage_db`) as a trap, with a
  deliberate break for it.
- **Decision**: FIXED

### F4 — Friday equality test would trip on `stamp-failed`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 3
- **Detail**: „every `check_fail <word>` reachable from `friday_alerts`/`mode_friday`” includes `stamp-failed`
  (`friday_alerts` → `write_stamp` → `stamp_failed` → `check_fail stamp-failed` outside daily mode), which has no
  Friday sentence; the test would either fail or force an invented sentence.
- **Fix**: the test reads literal `check_fail` tokens in the two function bodies (textual), with `stamp-failed` in a
  named exclusion list and its reason.
- **Decision**: FIXED

### F5 — End state overclaimed „every Friday exit names its reason”

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Desired End State, last bullet
- **Detail**: the five new reasons cover the editions exits of OB-377 and build ≥ 2. `run-send.ts` still exits 1 or 2
  on SMTP `failed … marker=`, `skipped: cannot compose`, `cannot compose the mail`, `sent but not recorded`,
  `not tried`, mail configuration, and the wrapper on `missed`/lock-busy, all without a reason (that is OB-337, out of
  scope). The criteria could all pass while the stated goal did not hold.
- **Fix**: end state narrowed to the editions-era exits; OB-337 named under „What We're NOT Doing”; brief synced.
- **Decision**: FIXED

### F6 — Fired follow-ups not enumerated; chat success rule could mislabel a good answer

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness / Blind Spots
- **Location**: Overview, Phase 5 § 3
- **Detail**: (a) Triggers that fire on files this plan edits were not checked: `summarise-failure-visibility` #1
  (`AUTH_ERRORS` lacks `verification_required`/`cloud_credential_error`, trigger „next edit of `chat/agent.ts` error
  classification” — phase 5 is that edit), `newsletter-signup` „failure that logs only the `failed` word” (closed by
  phase 1), `guest-access` #6, `wrapper-alarm-gaps` (`BUSY_RETRIES`, `mv -fT`), `landing-gates` F10,
  `plan-usage-meter` #11, `chat-share-obs-fixes` (oom, stable usage API), `portal-login-readiness` (two parsers).
  (b) „a set `assistantError` → `error`” on the success branch would turn a recovered retry with a full answer into an
  error, and a success after an assistant `rate_limit` into `error` instead of `limit`.
- **Fix**: (a) new section „Triggered follow-ups (plan review)” with in/out and reasons; `AUTH_ERRORS` words added to
  phase 5 with a test row; (b) only the last assistant message's `error` counts, routed through the `is_error`
  classification (auth / limit / error), with recovered-retry and rate-limit rows; residual risk in „Known risks”.
- **Decision**: FIXED

### F7 — „Previous image” means two different shas

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: deploy/rollback table, Key Discoveries
- **Detail**: the rollback target of this change is `a6743ad` (has editions, writes `-2.md` and rows); `3d0a8d8`
  (pre-editions) is only the argument that no image writes a `-2.md` without rows. The table was right in substance.
- **Fix**: the table row names `a6743ad`; phase 3's fixtures say „previous image (`a6743ad`)”.
- **Decision**: FIXED

### F8 — `confirmLoginLink` has one `try` for both stores

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 3
- **Detail**: the owner consume and the guest consume share one `catch` that logs `login_confirm db error` and calls
  `failed(e)`; `db/guests.ts` has only `closeGuestsDbs` (all handles), no per-path drop.
- **Fix**: contract now says split the `try` and add a per-path drop beside `closeGuestsDbs`; criterion covers an
  owner-store fault inside `confirmLoginLink`.
- **Decision**: FIXED

### F9 — Residual uncounted states accepted by design

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: decisions 2 and 7
- **Detail**: a relay refusing every recipient at `RCPT TO` with 553/554 stays `rejected` (owner `[human]` row 1.8);
  `usage.db` read faults keep `engine_db=error` (OB-352 narrowed). Both recorded, neither against the PRD.
- **Fix**: none beyond „Known risks”.
- **Decision**: ACCEPTED

## Triage (autonomous)

Fixed: F1, F2, F3, F4, F5, F6, F7, F8 (8) · Accepted: F9 (1). No CRITICAL: drivers, e2e lines and Progress were right.
Verdict after fixes: SOUND.

VERDICT: PROCEED — approach is right and owner constraints hold; six warnings fixed in plan.md (store-words phase split into portal + parsers, failed-read and check-line shapes kept byte-identical, Friday equality test made textual, end state narrowed to editions exits, fired follow-ups listed and the chat success rule made retry-safe).
