# newsletter-delivery-audit-fixes Implementation Plan

## Overview

Non-roadmap fix of run `2026-12-03-newsletter-audit-fixes`. It closes the findings of the closing audit of the S-08 run
(`context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md`, PR #157) that the
owner put in scope on 2026-12-03 (`context/foundation/human-ledger.md` H-328, H-334, H-335):

- **OB-419** (high): a list unit that fails to start is silent → a Friday/Tuesday reason `newsletter-start` that raises
  the exit and mails; a list run that ends 0 without any result line prints `run: mode=newsletter result=none`, exit 1.
- **OB-423**: the list run's `skipped`/`refused` word reaches the `run: mode=newsletter …` line.
- **OB-421, OB-422, OB-425**: the delivery loop counts a `forget` fault as `uncertain`, splits `held` by row state on a
  separate line, and names the read state (`busy|unavailable`) and code instead of `Error("read")`.
- **OB-420**: a one-click unsubscribe that hit a busy or failed store answers `503` (the provider may retry), and the
  unsubscribe result line says which path it came from (` via=one_click|page`).
- **H-328** (follow-up 5): the list mail leaves out „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”; the owner's mail
  stays byte-identical.
- **H-334 / #155** (follow-up 3): the `action-skew.spec.ts` prompt-draft flaky gets a deterministic hydration wait
  (test-only).

OB-424 is deferred (follow-up with a `Trigger:`). Inputs: `change.md` (claims checked, scope per finding, decisions
1–5), `research.md` (anchors, compatibility rule, rollout matrix, proposed phases), the research handoff. Lesson
(`lessons.md`, the only entry): „accept a retry-only pass only for a known flaky with an open issue” — binds phase 2's
full E2E (the #155 fix must hold with `--retries=0`) and every `(CI at ship)` row.

## Current State Analysis

- `deploy/systemd/ai-digest-run.sh` `mode_friday`: the `if ((send_ran == 1))` block runs `systemctl start --no-block
  ai-digest-newsletter.service` **after** the `alert=yes|no` echo and prints `newsletter=started|start_failed`; the
  comment above it and the file header say the outcome never touches `WORST`, `RUN_REASONS` or the alert. The existing
  test „%s: starts the list unit after the alert line when send ran; exit and alert line as without it”
  (`deploy/systemd/ai-digest-run.test.ts`, stub `STUB_START_FAIL`) freezes that order.
- `mode_newsletter` prints `run: mode=newsletter $NEWSLETTER_COUNTS` only when the step's counts line matched
  `NEWSLETTER_SEND_ERE` (anchored, fixed field sequence, `$`), else just `finish "$WORST"`; the engine's
  `newsletter: send skipped reason=…` / `refused reason=…` lines are not copied. The `step` newsletter branch is the one
  place that reads the step output.
- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`: the test „every literal check_fail word of friday_alerts and
  mode_friday has a FRIDAY_SENTENCE entry, and no other entry exists” forces an entry for every new `check_fail` literal.
  `src/core/run-record-run.ts` `TOKEN` accepts `newsletter-start` by grammar (both images).
- `src/core/newsletter/deliver.ts` `deliverEdition`: `if (!still.ok) throw new Error("read")` (OB-425); `store.begin(...)
  === "exists"` → `held++` (OB-422); the certain-failure branch `try { store.forget(...) } catch { }` leaves the row
  `started` and counts it nowhere (OB-421, it lands in `left`). `src/core/db/newsletter-sends.ts` `createDeliveryStore`
  `begin` returns `"begun" | "exists"`; the `deliveries.state` column (`started|sent|rejected`) already holds the split.
  `src/core/db/newsletter.ts` `withNewsletterRead` returns `{ ok: false, state }` and drops the `code` that
  `readOnlyHandle`/`withReadPass` (`OpenFailure.code`, `src/core/db/read-only.ts`) carry.
- `src/core/newsletter/door.ts` `handleDoor`: `doorLog(kind, result, reason); if (oneClick) return answer(200);` for every
  `TokenResult` (`busy`, `failed` included); `doorLog` builds `detail: reason=<r>` only.
- `src/core/mail/list-mail.ts` `composeListMail` hands `input.markdown` to `composeDigestMail` unchanged;
  `src/core/digest/render.ts` `renderDigest` emits each section as `## <title>` (`section`), the two owner-facing ones
  last; items inside sections are `### ` or `- ` lines. `src/core/run-send.ts` calls `composeDigestMail` directly.
- `tests/e2e/action-skew.spec.ts` „a skewed prompt save keeps the draft…” fills the editor right after `page.goto`;
  research reproduced 2/8 failures with `CI=true --retries=0` and 16/16 green with a probe-fill hydration wait (the
  idiom of `tests/e2e/signal-portal-settings.spec.ts`).

## Desired End State

- A Friday or Tuesday run whose list start fails ends `run: mode=<m> newsletter=start_failed`, then `run: mode=<m>
  alert=yes reasons=…newsletter-start`, exit ≥ 1, the run record carries the token and the owner's alarm mail carries
  the `FRIDAY_SENTENCE["newsletter-start"]` sentence. A successful start leaves the alert line and exit as today.
- `run: mode=newsletter skipped reason=<w>` / `refused reason=<w>` copy the engine word; a list run that exits 0 with
  neither a counts line nor such a word prints `run: mode=newsletter result=none` and exits 1 (`OnFailure=` mails).
- `newsletter send` counts a `forget` fault as `uncertain` with a `store=unavailable | Name CODE` line, prints
  `newsletter: send held edition=<label> sent=<n> rejected=<n> started=<n>` before the counts line when `held > 0`, and
  a mid-run read fault prints `newsletter: send store=<busy|unavailable>[ | <CODE>]`. The counts line is byte-compatible
  (the old wrapper's anchored ERE still matches).
- One-click `busy|failed` → `503` (no-store); `ok|expired|unknown|full` stay `200`; the unsubscribe result line ends
  ` via=one_click` or ` via=page` after any `reason=`.
- The list mail holds neither owner-facing heading; the owner mail and the subject are unchanged.
- `tests/e2e/action-skew.spec.ts` passes `--repeat-each=16 --retries=0` with `CI=true`.
- Verify: per-phase local gate (contract § Verification), full E2E in phase 2, the installer container test and
  shellcheck in phase 1, the `[reviewer] (CI at ship)` rows, the post-ship `[human]` rows.

### Key Discoveries:

- Compatibility rule (research): the counts line keeps its exact field sequence; new facts go on new lines. The new
  `held` line starts `newsletter: send held ` and matches neither `NEWSLETTER_SEND_ERE` nor the new outcome ERE.
- `systemctl start --no-block` returning 0 enqueues the job; the list unit has no `Condition*=` and only weak `Wants=`,
  and `OnFailure=` covers every non-zero end, so the Friday reason plus the `result=none` guard close OB-419 without a
  09:15 check question (research § OB-419).
- Friday mode has no advisory concept: any reason is exit ≥ 1 and mails (`deploy/systemd/ai-digest-friday.service` has
  no `SuccessExitStatus`). The 07:30 run re-enters `mode_friday` and retries the start.
- `PORTAL_ERROR_EREs.doorFailed`/`fault` end the word with `( |$)` and `originMismatch` needs `=refused reason=origin
  cause=mismatch` contiguous; a ` via=` tail after `reason=` on result lines keeps all three matching.
- CI logs of `38dac1bb0a935bd93badfa4db8e005237053e5e2` (read in this step with `scripts/ci-local.sh --log`): gate
  `Test Files  250 passed (250)`, ops-check `ALL PASSED`, e2e `142 passed (3.0m)`.

## What We're NOT Doing

- **OB-424** (no signal for a recipient rejected across editions): deferred to `follow-ups/review-fixes.md` #1 (needs an
  owner decision and a per-subscriber counter, i.e. a forward-only schema change).
- No change to the counts line `newsletter: send edition=… left=…[ stopped=…][ smtp=…]`, to `NEWSLETTER_SEND_ERE`, to
  `runSend`, the owner's mail, `step send`, `step`, `HARDEN`, any stamp, `record-run` grammar or any migration track
  (`ai-digest.db` stays at 8; `newsletter-sends-migrations` stays at `0001`).
- No 09:15 check question for the list (decision 2).
- No new copy for the `result=none` case in `INTRO["ai-digest-newsletter.service"]` and none in `DOOR_FAILED_CLAUSE`
  (decision 6).
- No `via=` on confirm lines or on refusal lines (origin, window, bad_type, too_large, config).
- No product change in `src/app/settings/prompt-editor.tsx` (#155 is the spec's fill timing).
- Out of scope follow-ups (triggers not met, research table): `2026-12-02-newsletter-delivery` #1, #2, #4;
  `2026-11-29-two-weekly-editions` #1; `2026-11-23-engine-store-faults` OB-221; `2026-11-11-audit-fixes-batch` #8, #10;
  `2026-11-26-summarise-failure-visibility` #2 (carried from `2026-11-11-digest-email-delivery` #1 /
  `2026-11-11-failed-item-retries` #7: its current trigger is an edit of `render.ts` **together with** a migration on
  `digest_items`; phase 3 only exports two title constants from `render.ts` and adds no migration, so it does not fire;
  plan-review F3).
- No roadmap status edit (non-roadmap fix).

## Implementation Approach

Three coarse phases (research proposed four and allowed merging 2 and 3; each phase pays a fixed gate cost). Phase 1
is the wrapper half (reaches the server only with the reinstall). Phase 2 is the engine/portal half of the delivery
and the door (routes → full E2E), and carries the #155 spec wait so its own full E2E runs without the known flaky.
Phase 3 is the list mail strip, the docs and the seam sweep (the last `impl`/`tdd` phase). No `e2e` phase: no new
browser-level risk (the one-click 200 path is already covered by `tests/e2e/newsletter-delivery.anon.spec.ts`; a busy
store cannot be produced from the browser without a test hook).

Rollout (research § Rollout): no ordering constraint. Deploy then reinstall as usual (profile § 5 `DEPLOY_CMD`), never
in the Friday/Tuesday window 05:00–09:15 or 15 min before 03:30/05:00/09:15.

| Combination | Effect | Safe? |
|---|---|---|
| new image + old wrapper | counts line unchanged → old ERE matches; `held` line ignored; skipped/refused not copied (as today); start failure still silent until reinstall | yes |
| old image + new wrapper (rollback) | the old image prints the same counts/skipped/refused lines → copied; `result=none` fires only if no line at all and exit 0 (not reachable from `dba2468`'s `deliverEdition`) | yes |
| new image + new wrapper | intended state | yes |
| 0 confirmed subscribers (today) | every combination prints `skipped reason=no_subscribers`, exit 0 | yes |
| old image's `notify-failure` + new wrapper's `newsletter-start` | `FRIDAY_SENTENCE` lookup filters unknown tokens (`t in FRIDAY_SENTENCE`): the alarm mail still goes out with the generic Friday/Tuesday intro and the journal; `record-run` of both images accepts the token by grammar (plan-review F1) | yes |

## Phase 1: List run alarm and run-line words (wrapper)

Driver: tdd
Driver why: the reorder, the reason and the copied words are absent wrapper behaviour that the fake-docker/systemctl rows of `ai-digest-run.test.ts` can lead red first.
Full e2e in phase gate: no

### Overview

OB-419 and OB-423. **Engine image affected: yes** (only `src/core/run-notify-failure.ts` copy and the fixture module).
**`deploy/` affected: yes** (reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy).

### Changes Required:

#### 1. Start the list before the alert line; `newsletter-start` reason

**File**: `deploy/systemd/ai-digest-run.sh` `mode_friday` (and the file header comment for the newsletter mode),
`deploy/systemd/ai-digest-run.test.ts`

**Intent**: a failed list start becomes a Friday/Tuesday reason that raises the exit, shows in the alert line and the run
record, and mails the owner (OB-419; reverses the S-08 „outcome never touches the alert” decision, decision 1).

**Contract**: the `if ((send_ran == 1))` start block moves above `if [[ -n "$RUN_REASONS" && "$WORST" -lt 1 ]]`; its
`else` branch adds `check_fail newsletter-start` after printing `run: mode=$MODE newsletter=start_failed`. The
`started`/`start_failed` line now precedes the alert line; the comment and header say a failed start is the reason
`newsletter-start`. A successful start changes neither the alert line nor the exit.

#### 2. Copy `skipped|refused reason=<w>`; `result=none` guard

**File**: `deploy/engine-line-fixtures.ts` (new `NEWSLETTER_OUTCOME_ERE`), `deploy/systemd/ai-digest-run.sh` (wrapper
copy beside `NEWSLETTER_SEND_ERE`, `step` newsletter branch, `mode_newsletter`), `deploy/systemd/ai-digest-run.test.ts`

**Intent**: the list run's own run line says why it sent nothing (OB-423), and a list run that ended 0 without any
result line alerts (OB-419 second half).

**Contract**: `NEWSLETTER_OUTCOME_ERE = '^newsletter: send (skipped|refused) reason=([a-z_]{1,20})( |$)'`, a wrapper copy
kept equal by a test (the `NEWSLETTER_SEND_ERE` equality pattern). The `step` newsletter branch stores the last match as
`NEWSLETTER_OUTCOME="<skipped|refused> reason=<w>"`. `mode_newsletter`, after the `image_predates` check: counts →
the counts line as today; else outcome → `run: mode=newsletter <outcome>`; else, when `WORST == 0`, `run:
mode=newsletter result=none` and `WORST=1`. Exit stays `finish "$WORST"` (skipped 0, refused 2 as the step returned).

#### 3. Alarm sentence (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`, `src/core/run-notify-failure.test.ts`

**Intent**: the owner's Friday/Tuesday alarm mail explains the new reason without claiming the owner's mail went out.

**Contract**: `"newsletter-start"`: „Jednostka wysyłki wydania do subskrybentów (`ai-digest-newsletter.service`) nie
wystartowała (`newsletter=start_failed`), więc subskrybenci nie dostali wydania; uruchom `systemctl start
ai-digest-newsletter.service` w ciągu 36 h od wysyłki (runbook § 15).” under `// DESIGN-GAP: sentence proposed by the
plan (owner accepts it in a [human] row).` Other entries byte-identical.

### Success Criteria:

#### Automated Verification:

- `ai-digest-run.test.ts` (fake docker/systemctl), the rewritten list-start row for `friday` and `tuesday`: with `STUB_START_FAIL` the `newsletter=start_failed` line precedes `run: mode=<m> alert=yes reasons=newsletter-start`, exit 1, the `record-run` call carries `--reasons newsletter-start`; without it `newsletter=started` precedes an alert line and exit byte-identical to a run without the start; `send` skipped (build exit 2) → no start, no `newsletter-start`.
- `ai-digest-run.test.ts` `newsletter` mode: a step printing `newsletter: send skipped reason=no_subscribers` (exit 0) → `run: mode=newsletter skipped reason=no_subscribers`, exit 0; `newsletter: send refused reason=config missing=PORTAL_PUBLIC_URL` (exit 2) → `run: mode=newsletter refused reason=config`, exit 2, no address or `missing=` copied; a counts line → the counts run line as today and no outcome line; no line at all with exit 0 → `run: mode=newsletter result=none`, exit 1; the old usage line → `skipped reason=image_predates`, exit 0 (unchanged); a step exit 1 with no line → exit 1 and no `result=none`.
- Fixture equality test: the wrapper's `NEWSLETTER_OUTCOME_ERE` equals `deploy/engine-line-fixtures.ts`; the real engine lines of `deliverEdition` (`skipped reason=no_edition|stale … edition=|no_store|no_subscribers`, `refused reason=config|compose|no_file …`) match it and the counts line and the phase-2 `held` line do not.
- „every literal check_fail word … has a FRIDAY_SENTENCE entry” (in `deploy/systemd/ai-digest-run.test.ts`) green with the new entry; `run-notify-failure.test.ts`: a Friday and a Tuesday alarm whose reasons line carries `newsletter-start` contain the new sentence, other units' mails unchanged.
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: leave the start block after the alert line (the order row must go red on the line order, not only on the exit); drop `check_fail newsletter-start` (the reasons row goes red and the FRIDAY_SENTENCE key test goes red on the orphan entry); drop the `result=none` guard (the silent-run row goes red); change one character of the wrapper's ERE copy (the equality row goes red).
- Gate: lint, typecheck, Vitest baseline (250 files / 5013 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` and decision 1 (`[human-review]`: a failed list start now raises the Friday/Tuesday exit and mails, reversing the S-08 rule „the list outcome never touches the alert”) — blocks: none
- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 ops-check`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Delivery state words, one-click 503 and the skew spec wait

Driver: tdd
Driver why: the uncertain count, the held split, the read-state line and the 503 are absent behaviour of pure functions (`deliverEdition`, `createDeliveryStore`, `handleDoor`) that failing unit rows can lead; the #155 spec edit is test-only and proven by repeat runs.
Full e2e in phase gate: yes

### Overview

OB-421, OB-422, OB-425, OB-420 and #155. **Engine image affected: yes. `deploy/` affected: no. Migration: none.**
Touches the behaviour of the route `POST /api/newsletter/unsubscribe` (through `handleDoor`), hence the full E2E.

### Changes Required:

#### 1. Store answers the existing row's state

**File**: `src/core/db/newsletter-sends.ts` `DeliveryStore.begin`, `src/core/db/newsletter-sends.test.ts`

**Intent**: a rerun can tell `sent`, `rejected` and `started` (uncertain) rows apart without a migration (OB-422).

**Contract**: `begin(edition, key, now): "begun" | "sent" | "rejected" | "started"` — `INSERT … ON CONFLICT DO NOTHING`
as today; on no change, one `SELECT state` of that pair. The only production caller is `deliverEdition`. A `state`
outside `sent|rejected` (including `started` and any value a later track might add) answers `"started"`: the safe
side, counted as held-uncertain, never re-mailed (plan-review F2).

#### 2. Delivery loop words

**File**: `src/core/newsletter/deliver.ts` `deliverEdition`, `src/core/db/newsletter.ts` `NewsletterRead` /
`withNewsletterRead`, `src/core/newsletter/deliver.test.ts`, `src/core/db/newsletter.test.ts`

**Intent**: no delivery outcome is counted nowhere, the held total is explained, and a read fault says which state
(OB-421, OB-422, OB-425).

**Contract**:
- `NewsletterRead` failure gains an optional `code?: string` (filled from the handle's or the pass's `OpenFailure.code`;
  absent for `none`). Callers that read only `ok`/`state` stay unchanged.
- Mid-run `isConfirmed` read failure: `stopped = "store"`, `newsletter: send store=<busy|unavailable>[ | <CODE>]`
  (`none` → `unavailable`: the file vanished mid-run), then break — no `throw new Error("read")`. The initial
  `confirmedSubscribers` read's `storeFault` also appends ` | <CODE>` when present.
- Certain failure with a `forget` fault: `uncertain++` and `newsletter: send store=unavailable | <describeDbError(f)>`;
  `stopped` keeps the SMTP word.
- `held` per state: counters `heldSent`, `heldRejected`, `heldStarted`; before the counts line, only when `held > 0`:
  `newsletter: send held edition=<label> sent=<n> rejected=<n> started=<n>`. The counts line keeps `held=<total>` and
  its exact field sequence.

#### 3. One-click 503 and `via=`

**File**: `src/core/newsletter/door.ts` `handleDoor`, `doorLog`; `src/core/newsletter/door.test.ts`;
`src/core/portal/journal-emitters-scan.test.ts` (door row example), `src/core/portal/journal-seam.test.ts` (seam rows)

**Intent**: a provider's one-click retry is possible when the store was busy or failed (OB-420), and the journal says
which path removed (or failed to remove) a subscriber.

**Contract**: in the one-click branch `busy|failed` → `answer(503)` (no-store, as `answer` sets), other results
`answer(200)`; the form branch unchanged. The final unsubscribe result line `newsletter_unsubscribe=<result>[
reason=<r>] via=<one_click|page>`; `doorLog` takes an optional `via` placed after `reason=`; confirm lines and every
refusal line unchanged. Seam rows: `newsletter_unsubscribe=failed via=one_click` and `=busy via=one_click` count in
`PORTAL_ERROR_EREs.doorFailed`; `=failed via=page` counts in `fault`; `=refused reason=origin cause=mismatch` still counts
in `originMismatch`.

#### 4. #155 hydration wait (test-only)

**File**: `tests/e2e/action-skew.spec.ts` („a skewed prompt save keeps the draft…”)

**Intent**: the draft fill lands after hydration, so React's initial value never merges with it (#155, follow-up 3).

**Contract**: before `editor.fill(draft)`: `await expect(async () => { await editor.fill("x"); await
expect(card).toContainText("niezapisane zmiany", { timeout: 1000 }); }).toPass();` (the client-only marker, idiom of
`tests/e2e/signal-portal-settings.spec.ts`), then the draft fill and the existing assertions. No `waitForTimeout`, no
retry change. Commit body `Refs: #155`.

### Success Criteria:

#### Automated Verification:

- `newsletter-sends.test.ts`: first `begin` → `begun`; a second `begin` of the same pair after `started`, `sent`, `rejected` → that word; a different pair → `begun`.
- `deliver.test.ts` (fake transport): a 421 whose `forget` throws → `uncertain=1`, one `store=unavailable | <Name CODE>` line, exit 1, `left` excludes it; a rerun over rows `sent`, `rejected`, `started` → `newsletter: send held edition=<label> sent=1 rejected=1 started=1` before the counts line, `held=3` in the counts line; no held line when `held=0`; the mid-run read returning busy → `store=busy`, `stopped=store`, exit 2, and unavailable with a code → `store=unavailable | <CODE>`; the counts line of every row still matches `NEWSLETTER_SEND_ERE` from `deploy/engine-line-fixtures.ts`; no output line contains `@` or a token.
- `newsletter.test.ts`: `withNewsletterRead` failure carries `code` for a busy and a too-new file, none for an absent file.
- `door.test.ts`: one-click with the store answering `busy` → 503 no-store, line `newsletter_unsubscribe=busy via=one_click`; `failed` → 503; `ok|unknown|expired|full` → 200 with `via=one_click`; the form branch → 303 with `via=page`; a `reason=` line keeps `reason=` before `via=`; confirm lines carry no `via=`; refusal lines unchanged.
- `journal-emitters-scan.test.ts` and `journal-seam.test.ts` green with the new example lines.
- `CI=true pnpm exec playwright test tests/e2e/action-skew.spec.ts --repeat-each=16 --retries=0` → 0 failed (with the sandbox disabled; quoted in handoff §3).
- Deliberate breaks, each red then restored, meta-check in handoff §3: answer 200 for one-click `busy` (the 503 row goes red); drop `uncertain++` in the forget catch (the uncertain row goes red on the count, not only on the line); answer `started` for every conflict (the split row goes red); remove the hydration wait and run the spec `--repeat-each=8 --retries=0` (expected red at least once — research saw 2/8; if it stays green, say so: a sampled flaky cannot be forced red, the meta-check records the research run as the red evidence).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta 0, with `CI=true`, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] `tests/e2e/action-skew.spec.ts`: the only edit is the hydration wait in the prompt-draft test; no other assertion, timeout or retry setting changed
- [reviewer] (CI at ship) ci-local e2e: the whole suite green with no flaky — regex `^\s+[0-9]+ passed`, line `142 passed (3.0m)` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 e2e`, expected 142 + this change's E2E delta (0), and no `flaky` line (lesson)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 3: List mail without the owner sections, docs and seam sweep

Driver: tdd
Driver why: the strip is absent pure Markdown logic in `composeListMail` that a failing list-mail test can lead.
Full e2e in phase gate: no

### Overview

H-328 (follow-up 5), the docs for phases 1–3 and the seam sweep — the last `impl`/`tdd` phase. **Engine image
affected: yes. `deploy/` affected: docs only (`deploy/README.md`).**

### Changes Required:

#### 1. One source of the two titles; strip in the list path

**File**: `src/core/digest/render.ts` (exported title constants used by `renderDigest`), `src/core/mail/list-mail.ts`
`composeListMail`, `src/core/mail/list-mail.test.ts`, `src/core/mail/compose.test.ts` (owner byte-identity)

**Intent**: subscribers do not see the owner-facing sections; the owner's mail is untouched by construction.

**Contract**: `render.ts` exports `NO_TRANSCRIPT_TITLE = "⚠️ Bez transkryptu"` and `SOURCES_FAILING_TITLE = "⚠️ Źródła z
błędami"` (and uses them in `section(...)`). `composeListMail` removes each block that starts with the exact line
`## <title>` up to the next line starting with `## ` or the end, collapses the blank lines left at the cut to the
render's single blank-line separator and keeps one trailing `\n`, then calls `composeDigestMail` with the stripped
Markdown. The summary line, the subject and every other section are unchanged; a Markdown without either heading is
returned unchanged.

#### 2. Docs

**File**: `AGENTS.md` (the `deploy/` bullet's newsletter unit sentence, the Friday/Tuesday reasons list, the newsletter
sign-up journal words, `pnpm run newsletter … send` line), `deploy/README.md` §§ 7, 15

**Intent**: the operator and the agent guide state the new words exactly as the code does.

**Contract**: `newsletter-start` reason (exit ≥ 1, mail), `run: mode=newsletter skipped|refused reason=<w>` and
`result=none` (exit 1), the `held` line, `store=<busy|unavailable>[ | CODE]`, one-click `503` on `busy|failed`, `via=`,
the list mail without the two owner sections; § 15: the wrapper half needs the reinstall after the deploy.

#### 3. Follow-ups and seam sweep

**File**: touched modules' comments; `context/changes/newsletter-delivery-audit-fixes/follow-ups/review-fixes.md`

**Intent**: no stale „never touches WORST/the alert”, „the row stays started” comment, `Error("read")`, duplicated title
literal or stale test name is left by phases 1–3; the follow-ups file records what this change closed and deferred.

**Contract**: greps recorded in handoff §3 over `src/`, `deploy/`, `tests/`, `AGENTS.md` for `never touches`,
`never changes the exit`, `Error("read")`, `Bez transkryptu`, `Źródła z błędami` (only `render.ts` and tests may hold
the literals), `after the alert line`. Follow-ups file: OB-424 stays deferred with its `Trigger:` (written by the plan
step); entries closed by this change (archived `2026-12-02-newsletter-delivery` #3, #5; `2026-11-30-tester-request-form`
#2) are marked with the closing phase sha.

### Success Criteria:

#### Automated Verification:

- `list-mail.test.ts`: a Markdown rendered by `renderDigest` with both sections → the list text and html contain neither heading nor any of their item lines, every other section and the summary line survive, the subject equals `composeDigestMail`'s; with only one of the two sections → only that one cut; with neither → text byte-identical to the unstripped compose (plus the footer); a section in the middle (fixture with a section after it) → cut up to the next `## `.
- `compose.test.ts`: `composeDigestMail` for a fixture holding both sections is byte-identical to its output before the change (the owner mail; snapshot or literal hash taken before the edit) and still contains both headings.
- `render.test.ts` green unchanged (titles come from the constants).
- Seam-sweep greps recorded in handoff §3.
- Deliberate breaks, each red then restored, meta-check in handoff §3: strip inside `composeDigestMail` instead of `composeListMail` (the owner byte-identity row must go red); cut to the end of the Markdown instead of the next `## ` (the middle-section row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] Seam sweep: no stale comment, duplicated title literal or stale test name left by phases 1–3; `AGENTS.md` and `deploy/README.md` match the code for `newsletter-start`, the run-line words, the `held` line, the one-click 503, `via=` and the list mail sections
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  250 passed (250)` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 gate`, expected 250 + the new test files of this change
- [human] Post-ship: after the deploy, `scripts/prod-reinstall-local.sh <sha>` installs the wrapper half outside the Friday/Tuesday window 05:00–09:15 and the 15 min before 03:30/05:00/09:15 (the run does it as part of `DEPLOY_CMD`; the owner checks only when the run reports a refusal) — blocks: none
- [human] Post-ship: the first Friday or Tuesday run after the reinstall shows in `ssh ad-ops runs` `run: mode=<friday|tuesday> newsletter=started` before its alert line and a `run: mode=newsletter skipped reason=no_subscribers` line (or, with a confirmed subscriber, the counts line); no `result=none` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Wrapper: start order, `newsletter-start` reason and exit, copied outcome words, `result=none`, ERE equality.
- Notify: the new sentence in Friday/Tuesday alarm mails.
- Store/loop: `begin` states, uncertain on forget fault, held split line, read-state words, counts line grammar kept.
- Door: 503 on one-click busy/failed, `via=` placement, seam EREs.
- List mail: strip boundaries, owner byte-identity.

### Integration Tests:

- Installer container test and shellcheck (phase 1); full Playwright suite with `CI=true` (phase 2); the #155 repeat run.

### Manual Testing Steps:

1. Owner reads the `newsletter-start` sentence and decision 1 (row 1.8).
2. Post-ship reinstall and the first Friday/Tuesday journal lines (rows 3.9, 3.10).

## Performance Considerations

One extra `SELECT` per conflicting `begin` (at most 50 per run); nothing else.

## Migration Notes

None. `deliveries.state` already exists; `newsletter.db`, `ai-digest.db` and every other track are untouched.
`deploy/` reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy.

## References

- Research: `context/changes/newsletter-delivery-audit-fixes/research.md`
- Change identity and scope: `context/changes/newsletter-delivery-audit-fixes/change.md`
- Audit: `context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md` (OB-419..OB-425)
- Owner inputs: `context/foundation/human-ledger.md` H-328, H-334, H-335
- Precedent and format: `context/archive/2026-12-02-newsletter-delivery/plan.md` and its `follow-ups/review-fixes.md` #3, #5
- Code: `deploy/systemd/ai-digest-run.sh` `mode_friday`, `mode_newsletter`, `step`; `deploy/engine-line-fixtures.ts`;
  `src/core/run-notify-failure.ts`; `src/core/newsletter/deliver.ts`; `src/core/db/newsletter-sends.ts`;
  `src/core/db/newsletter.ts`; `src/core/newsletter/door.ts`; `src/core/mail/list-mail.ts`; `src/core/digest/render.ts`;
  `tests/e2e/action-skew.spec.ts`

## Known risks

- Provider behaviour on a one-click `503` (Gmail, Outlook) is not checked; RFC 8058 does not forbid it. A provider that
  does not retry leaves the subscriber on the list; the `door_failed=` count tells the owner.
- The wrapper half lands only after the reinstall; until then a failed start stays silent (harmless at 0 subscribers).
- A list run's alarm can now come from two units on one Friday: the Friday unit (`newsletter-start`) and, if it started
  and failed, the list unit itself. Different causes, different mails.
- The #155 wait is proven by sampling (16/16); impl-review's `CI=true` full suite and ci-local stay the gate.
- A Friday/Tuesday alarm whose only reason is `newsletter-start` keeps the unit's generic intro „Piątkowy run
  (build-digest → send) zakończył się błędem.” although the owner's mail went out; the new sentence names the list
  explicitly and the journal shows the `send: … sent` line. The owner may reword it in row 1.8 (plan-review F1).
- An edition whose only items sit in „⚠️ Bez transkryptu” reaches subscribers as the header, the summary line and the
  footer (`deliverEdition` does not skip an edition that is empty after the strip). Rare (summaries exist for nearly
  every item); not in H-328's scope (plan-review F4).

## Autonomous decisions

1. **OB-419 as a mail-raising Friday/Tuesday reason `newsletter-start`** (change.md decision 2, research)
   `[human-review]`. Against the S-08 plan decision „the list outcome never touches WORST, RUN_REASONS or the alert”
   (owner-accepted in row 4.7 of that plan); H-335 („fix OB-419 now”) read as consent. Not against PRD v4 FR-025
   (a list failure never blocks the owner's mail or alarms; an extra alarm after the send blocks neither). Rejected:
   keep the start after the alert and only log. Would change: the owner wanting the list never to raise the Friday
   exit (fallback: a 09:15 check question). Row 1.7.
2. **No 09:15 check question.** The unit has no `Condition*=`/`Requires=`; a 0-return start always ends in either a
   result line or `OnFailure=`. Would change: a `Condition*=` on the unit or live evidence of a silently dropped job.
3. **`result=none` guard only when `WORST == 0`** (a non-zero step already alerts through `OnFailure=`). Rejected: print
   it on every run without a line (noise next to an already failing step). Would change: a reader that needs the word on
   failed runs too.
4. **Counts line byte-compatible; `held` split on its own line, printed only when `held > 0`** (research). Rejected:
   extending the counts line (breaks the old wrapper's anchored ERE). Would change: the owner accepting a lost run line
   during a mixed wrapper/image window.
5. **`via=` only on unsubscribe result lines, after `reason=`.** Keeps every daily ERE unchanged. Would change: a reader
   that needs `via=` on refusals or on confirm.
6. **No new copy for `result=none` and none in `DOOR_FAILED_CLAUSE`** (research recommendation). The journal line names
   the case; the owner accepted the intro and the clause (H-329, H-332). Would change: the owner asking for the wording.
7. **Three phases** (research's phases 2 and 3 merged; the #155 wait moved into the phase that runs the full E2E so that
   gate runs without the known flaky). No `e2e` phase: no new browser risk. Would change: a gate that proves too large
   for one phase (then split the door out of phase 2).
8. **#155 in scope, test-only** (research decision 1; H-334 „only if the cause is simple”). Would change: the flaky
   recurring in impl-review's `CI=true` run with the wait in place.
9. **OB-424 deferred** to `follow-ups/review-fixes.md` #1 (change.md decision 3). Would change: the owner asking for
   automatic removal of dead addresses now.
10. **Follow-up `2026-11-30-tester-request-form` #2 closed with evidence, no code**: `src/core/newsletter/door.ts`
    already imports `NO_STORE`, `JSON_TYPE`, `answer`, `accepted` from `src/core/portal/public-form.ts`. Would change:
    a second copy found by the seam sweep.
11. **The skill's interview** (complexity, questions, phase approval) decided in place: LOW–MEDIUM complexity, zero
    questions (owner inputs, change.md and research settle every choice; product reversals tagged above). No roadmap
    edit (non-roadmap fix; `roadmap.md` has no item with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: List run alarm and run-line words (wrapper)

#### Automated

- [x] 1.1 `ai-digest-run.test.ts` (fake docker/systemctl), the rewritten list-start row for `friday` and `tuesday`: with `STUB_START_FAIL` the `newsletter=start_failed` line precedes `run: mode=<m> alert=yes reasons=newsletter-start`, exit 1, the `record-run` call carries `--reasons newsletter-start`; without it `newsletter=started` precedes an alert line and exit byte-identical to a run without the start; `send` skipped (build exit 2) → no start, no `newsletter-start`. — 6ee6507
- [x] 1.2 `ai-digest-run.test.ts` `newsletter` mode: a step printing `newsletter: send skipped reason=no_subscribers` (exit 0) → `run: mode=newsletter skipped reason=no_subscribers`, exit 0; `newsletter: send refused reason=config missing=PORTAL_PUBLIC_URL` (exit 2) → `run: mode=newsletter refused reason=config`, exit 2, no address or `missing=` copied; a counts line → the counts run line as today and no outcome line; no line at all with exit 0 → `run: mode=newsletter result=none`, exit 1; the old usage line → `skipped reason=image_predates`, exit 0 (unchanged); a step exit 1 with no line → exit 1 and no `result=none`. — 6ee6507
- [x] 1.3 Fixture equality test: the wrapper's `NEWSLETTER_OUTCOME_ERE` equals `deploy/engine-line-fixtures.ts`; the real engine lines of `deliverEdition` (`skipped reason=no_edition|stale … edition=|no_store|no_subscribers`, `refused reason=config|compose|no_file …`) match it and the counts line and the phase-2 `held` line do not. — 6ee6507
- [x] 1.4 „every literal check_fail word … has a FRIDAY_SENTENCE entry” (in `deploy/systemd/ai-digest-run.test.ts`) green with the new entry; `run-notify-failure.test.ts`: a Friday and a Tuesday alarm whose reasons line carries `newsletter-start` contain the new sentence, other units' mails unchanged. — 6ee6507
- [x] 1.5 `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — 6ee6507
- [x] 1.6 Deliberate breaks, each red then restored, meta-check in handoff §3: leave the start block after the alert line (the order row must go red on the line order, not only on the exit); drop `check_fail newsletter-start` (the reasons row goes red and the FRIDAY_SENTENCE key test goes red on the orphan entry); drop the `result=none` guard (the silent-run row goes red); change one character of the wrapper's ERE copy (the equality row goes red). — 6ee6507
- [x] 1.7 Gate: lint, typecheck, Vitest baseline (250 files / 5013 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 6ee6507

#### Manual

- [x] 1.8 [human] Owner accepts the DESIGN-GAP sentence `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` and decision 1 (`[human-review]`: a failed list start now raises the Friday/Tuesday exit and mails, reversing the S-08 rule „the list outcome never touches the alert”) — blocks: none — decyzja właściciela 2026-12-04: zdanie i reguła alarmu przy nieudanym starcie listy przyjęte bez zmian
- [x] 1.9 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 ops-check` — CI ci-local@a95445e

### Phase 2: Delivery state words, one-click 503 and the skew spec wait

#### Automated

- [x] 2.1 `newsletter-sends.test.ts`: first `begin` → `begun`; a second `begin` of the same pair after `started`, `sent`, `rejected` → that word; a different pair → `begun`. — 4957595
- [x] 2.2 `deliver.test.ts` (fake transport): a 421 whose `forget` throws → `uncertain=1`, one `store=unavailable | <Name CODE>` line, exit 1, `left` excludes it; a rerun over rows `sent`, `rejected`, `started` → `newsletter: send held edition=<label> sent=1 rejected=1 started=1` before the counts line, `held=3` in the counts line; no held line when `held=0`; the mid-run read returning busy → `store=busy`, `stopped=store`, exit 2, and unavailable with a code → `store=unavailable | <CODE>`; the counts line of every row still matches `NEWSLETTER_SEND_ERE` from `deploy/engine-line-fixtures.ts`; no output line contains `@` or a token. — 4957595
- [x] 2.3 `newsletter.test.ts`: `withNewsletterRead` failure carries `code` for a busy and a too-new file, none for an absent file. — 4957595
- [x] 2.4 `door.test.ts`: one-click with the store answering `busy` → 503 no-store, line `newsletter_unsubscribe=busy via=one_click`; `failed` → 503; `ok|unknown|expired|full` → 200 with `via=one_click`; the form branch → 303 with `via=page`; a `reason=` line keeps `reason=` before `via=`; confirm lines carry no `via=`; refusal lines unchanged. — 4957595
- [x] 2.5 `journal-emitters-scan.test.ts` and `journal-seam.test.ts` green with the new example lines. — 4957595
- [x] 2.6 `CI=true pnpm exec playwright test tests/e2e/action-skew.spec.ts --repeat-each=16 --retries=0` → 0 failed (with the sandbox disabled; quoted in handoff §3). — 4957595
- [x] 2.7 Deliberate breaks, each red then restored, meta-check in handoff §3: answer 200 for one-click `busy` (the 503 row goes red); drop `uncertain++` in the forget catch (the uncertain row goes red on the count, not only on the line); answer `started` for every conflict (the split row goes red); remove the hydration wait and run the spec `--repeat-each=8 --retries=0` (expected red at least once — research saw 2/8; if it stays green, say so: a sampled flaky cannot be forced red, the meta-check records the research run as the red evidence). — 4957595
- [x] 2.8 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta 0, with `CI=true`, no retry-only pass (lesson). — 4957595

#### Manual

- [x] 2.9 [reviewer] `tests/e2e/action-skew.spec.ts`: the only edit is the hydration wait in the prompt-draft test; no other assertion, timeout or retry setting changed — impl-review (diff +5 lines, wait only)
- [x] 2.10 [reviewer] (CI at ship) ci-local e2e: the whole suite green with no flaky — regex `^\s+[0-9]+ passed`, line `142 passed (3.0m)` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 e2e`, expected 142 + this change's E2E delta (0), and no `flaky` line (lesson) — CI ci-local@60319ca (`142 passed (2.9m)`, no flaky line, `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e e2e`)

### Phase 3: List mail without the owner sections, docs and seam sweep

#### Automated

- [x] 3.1 `list-mail.test.ts`: a Markdown rendered by `renderDigest` with both sections → the list text and html contain neither heading nor any of their item lines, every other section and the summary line survive, the subject equals `composeDigestMail`'s; with only one of the two sections → only that one cut; with neither → text byte-identical to the unstripped compose (plus the footer); a section in the middle (fixture with a section after it) → cut up to the next `## `. — 30c0f7b
- [x] 3.2 `compose.test.ts`: `composeDigestMail` for a fixture holding both sections is byte-identical to its output before the change (the owner mail; snapshot or literal hash taken before the edit) and still contains both headings. — 30c0f7b
- [x] 3.3 `render.test.ts` green unchanged (titles come from the constants). — 30c0f7b
- [x] 3.4 Seam-sweep greps recorded in handoff §3. — 30c0f7b
- [x] 3.5 Deliberate breaks, each red then restored, meta-check in handoff §3: strip inside `composeDigestMail` instead of `composeListMail` (the owner byte-identity row must go red); cut to the end of the Markdown instead of the next `## ` (the middle-section row goes red). — 30c0f7b
- [x] 3.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 30c0f7b

#### Manual

- [x] 3.7 [reviewer] Seam sweep: no stale comment, duplicated title literal or stale test name left by phases 1–3; `AGENTS.md` and `deploy/README.md` match the code for `newsletter-start`, the run-line words, the `held` line, the one-click 503, `via=` and the list mail sections — 84b9bc1 (impl-review F1, F2)
- [x] 3.8 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  250 passed (250)` seen in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 gate`, expected 250 + the new test files of this change — CI ci-local@a95445e
- [x] 3.9 [human] Post-ship: after the deploy, `scripts/prod-reinstall-local.sh <sha>` installs the wrapper half outside the Friday/Tuesday window 05:00–09:15 and the 15 min before 03:30/05:00/09:15 (the run does it as part of `DEPLOY_CMD`; the owner checks only when the run reports a refusal) — blocks: none — zamknięte z dowodem 2026-12-04: reinstalacja w runie 2026-12-03 (drzewo deploy/ 48c4e04a3540, exit 0, prod-verify 0)
- [x] 3.10 [human] Post-ship: the first Friday or Tuesday run after the reinstall shows in `ssh ad-ops runs` `run: mode=<friday|tuesday> newsletter=started` before its alert line and a `run: mode=newsletter skipped reason=no_subscribers` line (or, with a confirmed subscriber, the counts line); no `result=none` — blocks: none — zamknięte z dowodem 2026-12-04: `ssh ad-ops runs` 2026-12-04T05:00:06Z `run: mode=friday newsletter=started` przed `alert=no`, 05:00:09Z `run: mode=newsletter skipped reason=no_subscribers` exit=0; tak samo 06:30Z; brak `result=none`
