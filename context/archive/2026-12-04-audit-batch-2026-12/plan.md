# audit-batch-2026-12 Implementation Plan

## Overview

Non-roadmap batched audit fix of run `2026-12-04-audit-batch` (owner rule: no per-run audit fixes, one periodic batch;
H-339 merges #160 and puts its findings here; H-179 enables the Tuesday timer only after this run's reinstall). It closes:

- **OB-426** (medium): a manual `send` never starts the subscriber list and nothing asks later → a read-only
  `newsletter check`, a 09:15 check reason `newsletter-missing`, and a hint in the `send-error`/`send-not-built` sentences.
- **OB-417, OB-431**: an own check-mail sentence for `edition-orphaned`; runbook § 15 no longer says the list start
  changes neither exit nor alarm.
- **OB-392, OB-403** (medium): an uncertain edition repeats `edition-uncertain` forever → `send --confirm <label|week>`
  marks it sent without mail; the sentence names current or earlier editions and the confirm path.
- **OB-427, OB-428, OB-424**: the list run's journal carries held `started` rows, the store that faulted, and a count of
  subscribers rejected three editions in a row.
- **OB-416** (medium): a wrong `PORTAL_PUBLIC_URL` is silent → the 09:15 check compares the portal's own public host with
  the domain Caddy serves (`portal_url=`, reason `portal-url`).
- **OB-429, OB-418, OB-430**: `via=` on every unsubscribe POST line plus `reason=no_one_click_field`; `origin_mismatch=`
  counts only the doors that require `Origin`; the `door_failed=` clause explains one-click retries.
- **OB-432** and the fired runbook follow-up: a list-mail test over real `renderDigest` output; four runbook spots that
  still present `Deploy` as live.

Deferred (follow-ups with triggers, phase 6): OB-414, OB-401, OB-409, OB-410. Inputs: `change.md` (claims checked
against the repo, scope per finding, decisions 1–9), `research.md` (anchors, designs, proposed phases), the research
handoff (decisions 1–7). Lesson (`lessons.md`, the only entry): „accept a retry-only pass only for a known flaky with
an open issue” — binds phase 5's full E2E and every `(CI at ship)` row.

## Current State Analysis

- The list starts only in `deploy/systemd/ai-digest-run.sh` `mode_friday` (`if ((send_ran == 1))`,
  `systemctl start --no-block ai-digest-newsletter.service`). `mode_check` asks nothing about the list. Its budget
  comment sums 595 s of `TimeoutStartSec=11min` (660 s), pinned by `deploy/systemd/units.test.ts` (`["11min"]`).
- `src/core/run-newsletter.ts` `USAGE` = `counts | remove <address> | prune | send`; no read-only list question.
  `src/core/db/newsletter-sends.ts` has only `openNewsletterSendsWriter` (creates and migrates); `src/core/db/newsletter.ts`
  `withNewsletterRead` is the read-only pattern (`readOnlyHandle` + `withReadPass`, absent → `none`).
- `src/core/run-notify-failure.ts`: `FRIDAY_SENTENCE` (key-equality test in `deploy/systemd/ai-digest-run.test.ts`
  „every literal check_fail word of friday_alerts and mode_friday has a FRIDAY_SENTENCE entry…”); the check branch
  (`CHECK_REASONS_LINE_RE`) has no sentence map and appends `FRIDAY_SENTENCE["edition-orphaned"]` (Friday wording).
  `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE` are DESIGN-GAP proposals already accepted once by the owner.
- `src/core/run-send.ts` `runSend` takes at most one argument; the `refuse` closure of `sendOne` prints
  `… uncertain: … check the inbox, then run send <name>` and the only way out is a duplicate send.
  `src/core/db/editions.ts` `unsentBefore` has no date bound; `markSent`, `beginSend` exist;
  `src/core/db/digests.ts` `createWeekMirror(db).sent(week, at, ownPrevious)` mirrors a sent edition into the week row.
- `src/core/newsletter/deliver.ts` `deliverEdition`: `summary()` prints the `held` line (with `started=`) before the
  anchored counts line; `code()` ignores held `started` rows; `storeFault` prints `newsletter: send store=<w>` with no
  store name and, for editions, no code (`withEditionsRead` drops `handle.code`/`pass.code`). The wrapper's `step`
  newsletter branch reads the whole capture (`2>&1`, so stderr too) for `NEWSLETTER_SEND_ERE` and
  `NEWSLETTER_OUTCOME_ERE` only.
- `deliveries(edition, subscriber_key, state, …)` keeps `started|sent|rejected` rows for `RETAIN_MS` 35 days (≈10
  editions); `subscriberKey` is the sha256 of the unsubscribe token, reset by a re-signup.
- `src/core/newsletter/door.ts` `handleDoor`: refusals (`bad_type`, `too_large`, `config`, `origin`, `window`, the
  multipart refusal) log without `via=`; `oneClick = queryToken !== null && oneClickField(…)`, so a query token without
  the field logs `via=page`. The page form (`src/app/newsletter/newsletter-page.tsx`) never posts a query token.
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch` names all four doors; confirm/unsubscribe pass
  `required: false`, so only a present foreign `Origin` (a script) counts there. Two positive rows in
  `src/core/portal/journal-seam.test.ts` („`originMismatch` matches only a present, different Origin on the four doors”).
- No check compares `PORTAL_PUBLIC_URL` with the served domain. Production runs Caddy Variant A (runbook § 16): the domain
  is the first line of `/etc/caddy/sites/ai-digest-portal.caddy`; Variant B uses `{$AI_DIGEST_PORTAL_DOMAIN}` with the
  drop-in `/etc/systemd/system/caddy.service.d/ai-digest-portal.conf`. The wrapper runs as root and never parses `*.env`;
  portal values reach it only through `docker exec ai-digest-portal node -e` (`portal_landing`, `portal_ready`).
- `src/core/mail/list-mail.ts` `stripOwnerSections` matches `## <title>`; `list-mail.test.ts` builds Markdown by hand.
- `deploy/ops/ad-ops-root` `cmd_runs` keeps `check:48 … newsletter:12`.
- CI logs of `60319ca4eda53d5d1eab4de4771cabc2b581244e` (the baseline sha, read in this step from `.ci-local/`): gate
  `Test Files  250 passed (250)`, ops-check `ALL PASSED`, e2e `142 passed (2.9m)`.

## Desired End State

- The 09:15 check prints `run: mode=check newsletter_check=<ok|missing|skipped|predates|busy|unavailable|unknown>`; only
  `missing` (an edition sent within 36 h, confirmed subscribers, no `deliveries` row for it) adds the reason
  `newsletter-missing` and the check mail names the fix (`systemctl start ai-digest-newsletter.service`).
- The check mail's sentences come from a `CHECK_SENTENCE` map (`newsletter-missing`, `edition-orphaned`, `portal-url`);
  the orphaned sentence no longer claims the Friday edition will not be built.
- `pnpm run send --confirm <YYYY-Www-d|YYYY-Www>` marks an uncertain edition (or a legacy week with no editions) sent at
  its `send_started_at`, mirrors the week row, sends no mail, prints one fixed line; anything not uncertain is refused.
- A list run's journal carries one extra `run: mode=newsletter detail …` line with `started=`, `dead=` and/or
  `store= db=` when the engine printed them; the counts line and `NEWSLETTER_SEND_ERE` stay byte-equal.
- The check prints `run: mode=check portal_url=<ok|mismatch|unknown|not-enabled>`; `mismatch` alarms `portal-url`.
- Every unsubscribe POST line carries ` via=one_click|page` (refusals too); a query token without the
  `List-Unsubscribe=One-Click` field adds `reason=no_one_click_field`. `origin_mismatch=` counts signup and tester only.
- Runbook §§ 7, 13, 15, 16 and `AGENTS.md` state the new words; `ai-digest-check.service` `TimeoutStartSec=13min`.
- Verify: per-phase local gate (contract § Verification), full E2E in phase 5, the installer container test and
  shellcheck in every phase that edits `deploy/systemd/` or `deploy/ops/`, the `[reviewer] (CI at ship)` rows, the
  post-ship `[human]` rows.

### Key Discoveries:

- Compatibility rule (research § 2, Architecture Insights): an anchored engine ERE stays byte-equal; new facts go on new
  lines with their own fixture ERE and the `toContain` equality test; a new wrapper subcommand meets an older image
  through a `*_PREDATES` word, never an alarm.
- `prod-reinstall-local.sh` refuses unless production runs the sha, so a new wrapper meets a new image except after a
  rollback (the previous image prints `usage: newsletter counts | remove <address> | prune | send` → `predates`).
- The 36 h window means a missed list alarms at most twice (Friday + Saturday, or Tuesday + Wednesday); afterwards
  `deliverEdition` refuses the edition as `stale`, so the alarm ends by itself.
- Production has no confirmed subscriber yet (H-337/H-338): today the new check prints `skipped reason=no_subscribers`.
- `record-run` `TOKEN` (`^(?!sk-)[a-z0-9-]{1,40}$`) accepts `newsletter-missing` and `portal-url` in both images; an
  old image's `notify-failure` filters unknown tokens, so its mail still lists them under „Powody:”.

## What We're NOT Doing

- **OB-414** (restore after both editions alarms up to 6 times), **OB-401** (lost-store stamps for plan/editions, stamp
  ages in `ad-ops status`), **OB-409/OB-410** (tester `capped`/`accepted` counts): deferred, follow-ups with triggers.
- No automatic removal of dead addresses (OB-424 is a signal; follow-up #1 of
  `2026-12-03-newsletter-delivery-audit-fixes` asks the owner). No change to the list exit for dead addresses.
- No change to the counts line, `NEWSLETTER_SEND_ERE`, `NEWSLETTER_OUTCOME_ERE`, `step send`, `HARDEN`, the daily
  fourteen-field line, any threshold, the `door_failed=` counting (OB-430 is copy only), any migration track
  (`ai-digest.db` stays at 8, `newsletter-sends-migrations` and `editions-migrations` unchanged).
- No `ad-ops status` key and no `prod-verify.sh` read for `portal_url=` or `newsletter_check=` (check-mode words only).
- No parsing of `portal.env` by the wrapper; no external fetch of `PORTAL_PUBLIC_URL` (OB-416 option c).
- No `via=` on confirm lines. No new browser test (no new rendered state; the one-click 200 path stays covered by
  `tests/e2e/newsletter-delivery.anon.spec.ts`).
- Follow-ups not fired (research table): `2026-11-29-two-weekly-editions` #1 (no `step send` edit),
  `2026-11-29-audit-m3-fixes` `readBoundedBody` and `mv -fT` (no `public-form.ts` or `write_stamp` edit),
  `2026-12-02-newsletter-delivery` #1, #2, #4, `2026-12-01-audit-s09-fixes` #4.
- No roadmap status edit (non-roadmap fix; `roadmap.md` has no item with this Change ID).
- Fired follow-ups deferred with reason (plan-review F5): `2026-11-23-wrapper-alarm-gaps` „Retry count on `send: recipients=`”
  (trigger: any change touching `run-send.ts`; phase 2 does) — its later restatement in `2026-11-29-audit-m3-fixes`
  narrowed the trigger to a slice that edits the `send: recipients=` line, which `--confirm` does not touch;
  `2026-11-13-portal-backup-watch` #1 (digest-oriented check intro; trigger: the next edit of `notify-failure`) — the
  owner kept the INTRO text on 2026-11-25 (daily-guardian row 4.8, comment in the check branch) and chose „Powody:” plus
  per-reason sentences, which `CHECK_SENTENCE` extends; phase 6 records both in the new follow-ups file with their reason.

## Implementation Approach

Six coarse phases in research's order. Phase 1 carries OB-426 (the Tuesday deadline): it also raises the check unit's
timeout once for phases 1 and 4. Phases 1, 2 and 4 edit `mode_check`, `run-notify-failure.ts` and
`ai-digest-run.test.ts`, so they run strictly in order. Phase 5 is the only one with a route-level behaviour change and
runs the full E2E. Phase 6 is the last `impl` phase: OB-432's test, the runbook `Deploy` wording, `AGENTS.md`, the
follow-ups file and the seam sweep. No `e2e` phase: no new browser-level risk (test-plan risks 1 and 6 are covered at
the wrapper/CLI level by Vitest).

Rollout: one deploy plus `scripts/prod-reinstall-local.sh <sha>` between Friday 2026-12-04 09:15 and Monday 2026-12-07,
outside 05:00–09:15 on Friday/Tuesday and the 15 min before 03:30/05:00/09:15; the owner then enables
`ai-digest-tuesday.timer` (H-179). If the run must park, every green phase still ships; phase 1 alone closes OB-426.

| Combination | Effect | Safe? |
|---|---|---|
| new image + old wrapper (between deploy and reinstall) | no check question, no `portal_url=`; counts line unchanged → old ERE matches; new `detail`/`dead`/`db=` lines ignored | yes |
| old image + new wrapper (rollback) | `newsletter check` → usage exit 2 → `newsletter_check=predates`, no alarm; `portal_url=` independent of the image's engine (needs only `node` in the portal container); `detail` line finds nothing | yes |
| new image + new wrapper | intended | yes |
| 0 confirmed subscribers (today) | `newsletter_check=skipped`, no alarm | yes |

## Phase 1: List after a manual send (check question, check sentences, budget)

Driver: tdd
Driver why: the `newsletter check` subcommand, the read-only sends opener, the check step and the sentence map are absent and each has a fake-store or fake-docker test that can go red first.
Full e2e in phase gate: no

### Overview

OB-426, OB-417, OB-431. **Engine image affected: yes. `deploy/` affected: yes** (wrapper, check unit; reaches the
server only through the reinstall).

### Changes Required:

#### 1. Read-only sends opener

**File**: `src/core/db/newsletter-sends.ts`, `src/core/db/newsletter-sends.test.ts`

**Intent**: the check can count an edition's `deliveries` rows without creating or migrating the file.

**Contract**: `withNewsletterSendsRead<T>(root, fn)` mirroring `withNewsletterRead`: absent file → `{ ok: false, state:
"none" }`, `readOnlyHandle(path, newsletterSendsMigrationsDir)` + `withReadPass`, fault → `busy|unavailable` with
`code`; never creates the file (test: absent path stays absent). A read helper `deliveryRowCount(db, edition)`.

#### 2. `newsletter check` subcommand

**File**: `src/core/run-newsletter.ts` (`USAGE`, `runNewsletter`), `src/core/newsletter/check.ts` (new, pure over injected
reads) with `check.test.ts`, `src/core/db/editions.ts` (`withEditionsRead` keeps `code` on faults; also used by phase 3)

**Intent**: one read-only question the wrapper can ask with no env file: did the latest sent edition reach the list?

**Contract**: `USAGE` = `usage: newsletter counts | remove <address> | prune | send | check`. Order: editions
`latestSent()` (none → `skipped reason=no_edition`; older than `LIST_STALE_MS` → `skipped reason=stale`), then
`newsletter.db` count of subscribers confirmed **at or before the edition's `sent_at`** (`state = 'confirmed' AND
confirmed_at <= <sentAt>`, both ISO strings; plan-review F2: a first subscriber who confirms after a list run that said
`no_subscribers` must not read as a missed list) (absent → `skipped reason=no_store`; 0 → `skipped reason=no_subscribers`),
then the sends rows for that edition (absent store → 0 rows). `confirmed=` prints that bounded count. One stdout line:
`newsletter: check edition=<label|none> confirmed=<n> rows=<n> result=<ok|missing|skipped>[ reason=<no_edition|stale|no_store|no_subscribers>]`.
`missing` = confirmed > 0 and rows = 0 inside the window. Store fault: stderr
`newsletter: check store=<busy|unavailable> db=<editions|newsletter|sends>[ | <CODE>]`, exit 2. Exit 0 ok/skipped, 1
missing, 2 usage or fault. No transport, no `PORTAL_PUBLIC_URL`, no address in any line.

#### 3. Wrapper check step and reason

**File**: `deploy/engine-line-fixtures.ts` (`NEWSLETTER_CHECK_ERE`, `NEWSLETTER_CHECK_PREDATES_ERE`),
`deploy/systemd/ai-digest-run.sh` (copies, `mode_check`, a helper `newsletter_check_line`), `deploy/systemd/ai-digest-run.test.ts`

**Intent**: the 09:15 check alarms a missed list once or twice, never on an older image or a store fault.

**Contract**: `step newsletter-check no no 30 newsletter check` (no env file). The helper reads the capture:
result line → `NEWSLETTER_CHECK=<ok|missing|skipped>`; usage line matching
`^usage: newsletter counts \| remove <address> \| prune( \| send)?$` with exit 2 → `predates`; the `store=` line →
`busy|unavailable`; anything else → `unknown`. It prints `run: mode=check newsletter_check=<word>`; only `missing`
calls `check_fail newsletter-missing`. The step's own non-zero exit must not raise `WORST` beyond what the word decides
(exit 1 is the `missing` signal, exit 2 a notice). Mechanism (plan-review F1; `step` raises `WORST` unconditionally from
`rc` and deletes `OUT_FILE` before returning): parse the capture inside `step` (from `check_alerts`, keyed on the step
name `newsletter-check`, into a global `NEWSLETTER_CHECK`), and in `mode_check` save `WORST` before the step and restore
it right after (`local w=$WORST; step newsletter-check …; WORST=$w`), so `predates`, `busy`, `unavailable`, `unknown`
(including a timeout `rc` 124/137 or a `docker run` failure) leave the check's exit and alarm untouched; only the reason
`newsletter-missing` raises `WORST` to 1 through the existing `RUN_REASONS` rule. Fixture ERE copies kept equal by the `toContain` test (the
`CHECK_ORPHANED_ERE` pattern); the real engine lines of item 2 match it.

#### 4. Check budget

**File**: `deploy/systemd/ai-digest-check.service`, `deploy/systemd/units.test.ts`, the `mode_check` comment

**Intent**: the new step (30 s + 30 s kill-after) and phase 4's `docker exec` (timeout 15) fit the unit.

**Contract**: `TimeoutStartSec=13min` (780 s); `units.test.ts` pins `["13min"]`; the comment sum becomes 595 + 60 = 655 s
in this phase (phase 4 adds its 15 s → 670 s), naming the remaining margin of 780 s.

#### 5. Sentences (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` (`FRIDAY_SENTENCE`, new `CHECK_SENTENCE`, check branch),
`src/core/run-notify-failure.test.ts`, `deploy/systemd/ai-digest-run.test.ts` (key-subset test)

**Intent**: the owner learns how to start the list after a manual repair, and the check mail stops quoting the Friday
sentence for `edition-orphaned`.

**Contract**: `FRIDAY_SENTENCE["send-not-built"]` and `["send-error"]` each end with „ Po ręcznym `send` uruchom listę:
`systemctl start ai-digest-newsletter.service` (runbook § 15).”. `CHECK_SENTENCE` (exported, DESIGN-GAP comment) with
`newsletter-missing`: „Wydanie wysłane w ciągu ostatnich 36 h ma potwierdzonych subskrybentów, ale lista nie została do
nich wysłana (`newsletter_check=missing`) — uruchom `systemctl start ai-digest-newsletter.service` (runbook § 15).” and
`edition-orphaned`: „Tydzień jest oznaczony jako wysłany, ale w root/data/editions.db nie ma jego wierszy
(`by=week orphaned=`), np. po odtworzeniu kopii — sprawdź w skrzynce, czy wyszły oba wydania tego tygodnia (runbook § 7).”
The check branch appends, after „Powody: …”, the sentence of each token present, in the map's order.
New test: every `CHECK_SENTENCE` key is a literal `check_fail` word of `mode_check`, `check_alerts` or a helper they call
(the literal scan covers those function bodies).

#### 6. Runbook (OB-431)

**File**: `deploy/README.md` § 15 (paragraph „Piętnasta jednostka…”, check reasons list)

**Intent**: the runbook says what the code does.

**Contract**: the sentence „ani kod wyjścia, ani linia alarmu, ani powody piątku się od tego nie zmieniają” is replaced by
the `newsletter-start` behaviour; the check list gains `newsletter_check=` and `newsletter-missing` with the manual start
command; `TimeoutStartSec=13min`.

### Success Criteria:

#### Automated Verification:

- `newsletter-sends.test.ts`: `withNewsletterSendsRead` on an absent path answers `none` and the path stays absent; on a populated temp store counts one edition's rows; a locked writer → `busy` with a code.
- `check.test.ts` / `run-newsletter.test.ts`: each branch prints its exact line and exit — no edition, stale (36 h + 1 min), no store, 0 confirmed, confirmed with rows → `ok`, confirmed without rows → `missing` exit 1, a subscriber confirmed only after the edition's `sent_at` is not counted (alone: `skipped reason=no_subscribers`, exit 0), an editions/newsletter/sends fault → stderr `store=… db=…` exit 2; the usage line names `check`; no address in any output.
- `ai-digest-run.test.ts` (fake docker): `check` mode with a stubbed `missing` line → `run: mode=check newsletter_check=missing` and `reasons=…newsletter-missing`, exit ≥ 1; `ok`/`skipped` → no reason; the previous image's usage line with exit 2 → `newsletter_check=predates`, no reason; a `store=busy` line → `newsletter_check=busy`, no reason; a step timeout or empty output → `newsletter_check=unknown`, no reason; in every non-`missing` row (`ok`, `skipped`, `predates` with step exit 2, `busy`, `unknown`) the check ends `alert=no` and `run: mode=check exit=0` when no other reason is set (the step's exit never reaches `WORST`); the step is called without `--env-file`.
- Fixture equality: the wrapper's `NEWSLETTER_CHECK_ERE` and predates ERE equal `deploy/engine-line-fixtures.ts`; real lines from `check.ts` match and the `send` counts line does not.
- `units.test.ts` pins `TimeoutStartSec=13min` for `ai-digest-check.service`.
- `run-notify-failure.test.ts`: a check mail with `newsletter-missing` and with `edition-orphaned` carries the `CHECK_SENTENCE` text (not the Friday one); Friday/Tuesday mails with `send-error`/`send-not-built` carry the list hint; the new key-subset test is green and the FRIDAY_SENTENCE key-equality test still green.
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: make `check` open the writer (the absent-path row goes red on file creation); let `predates` call `check_fail` (the rollback row goes red); drop `newsletter-missing` from `CHECK_SENTENCE` while keeping the `check_fail` (the mail row goes red) and add a key with no `check_fail` (the subset test goes red); leave `TimeoutStartSec=11min` (the units row goes red).
- Gate: lint, typecheck, Vitest baseline (250 files / 5041 tests at `0c33ee0`, re-measured on the branch) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 1 `[human-review]`: accept the new 09:15 check reason `newsletter-missing` (alarms at most twice per missed edition, never on `predates` or a store fault) — blocks: none
- [human] DESIGN-GAP: accept the list hint appended to `FRIDAY_SENTENCE["send-error"]` and `["send-not-built"]` — blocks: none
- [human] DESIGN-GAP: accept `CHECK_SENTENCE["newsletter-missing"]` and `CHECK_SENTENCE["edition-orphaned"]` — blocks: none
- [reviewer] Runbook § 15 no longer claims the list start leaves exit and alarm unchanged; the check budget comment sums correctly against `TimeoutStartSec=13min`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Uncertain editions (`send --confirm`)

Driver: tdd
Driver why: the confirm path is absent and a temp-store `run-send.test.ts` row can lead it red first.
Full e2e in phase gate: no

### Overview

OB-392, OB-403; closes follow-up `2026-11-29-two-weekly-editions` #9 with evidence. **Engine image affected: yes.
`deploy/` affected: docs only** (`deploy/README.md`).

### Changes Required:

#### 1. Confirm command

**File**: `src/core/run-send.ts` (`USAGE`, argument guard, a `confirmOne` path), `src/core/db/editions.ts` (a
`confirmUncertain`-style store method if the existing `markSent` cannot express the guard), `src/core/run-send.test.ts`

**Intent**: after checking the inbox, the owner closes an uncertain edition without mailing it again.

**Contract**: `send --confirm <YYYY-Www-d|YYYY-Www>`; no SMTP configuration is read or required. Edition label: refused
unless the row exists and `editionSendState(...) === "uncertain"`; then `editions.markSent(label, T)` and
`createWeekMirror(db).sent(week, T, null)` in the same order and fault handling the normal sent branch of `sendOne`
uses, with `T` = the `View`'s `sendStartedAt` (`ed.sendStartedAt ?? weekRow?.sendStartedAt`, as `view()` in `sendOne` builds it): the edition's own marker, or, for an edition whose `uncertain` state comes from `startedByTheWeek` (a send the previous image started on the week after this edition was built), the week row's marker. The `uncertain` state guarantees one of them is non-null; a null `T` is refused (`not uncertain`), never written (plan-review F3: an edition never started can never be confirmed). The state is re-read and both writes happen inside one `.immediate()` transaction, like `beginSend`. `--confirm` takes exactly one label (`--confirm --tuesday`, no label or a second argument → usage, exit 2). Legacy `YYYY-Www`: accepted only when the week has no edition rows and
its week row is uncertain (`send_started_at` set, `sent_at` null) → the week row's `markSent(week, T)`. A bare week of
a week with editions keeps today's refusal. Lines: `send: week=<w> edition=<l> confirmed sent_at=<ts> (no mail)` /
`send: week=<w> confirmed sent_at=<ts> (no mail)`, exit 0; `send: <tag> not uncertain (state=<word>); nothing
confirmed`, exit 1; a store write failure prints `… confirm failed | <Name CODE>`, exit 2. The `uncertain:` refusal text
of `refuse` names both ways: „check the inbox, then run send --confirm <name> (delivered) or send <name> (not
delivered)”.

#### 2. Sentence (DESIGN-GAP) and runbook

**File**: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-uncertain"]`, `src/core/run-notify-failure.test.ts`,
`deploy/README.md` § 7 (after „Wydania (two-weekly-editions)”) and the § 15 `edition-uncertain` hint

**Intent**: the alarm no longer says „Wcześniejsze” for the current edition and points at the confirm path.

**Contract**: „Wydanie (bieżące lub wcześniejsze) ma niepotwierdzoną wysyłkę (`uncertain:`); sprawdź skrzynkę: jeśli mail
doszedł, `send --confirm <wydanie>`, jeśli nie, `send <wydanie>` (runbook § 7).” § 7 explains both commands, that the
confirmed edition counts from its `send_started_at`, that inside 36 h the list may still be started by hand, and that
`--confirm` is run only while no Friday/Tuesday unit is active.

### Success Criteria:

#### Automated Verification:

- `run-send.test.ts` (temp stores): an uncertain edition → confirm line, exit 0, then `editionSendState` = `sent`, the week row `sent_at` = `send_started_at`, `unsentBefore` no longer lists it, no SMTP call (transport factory never called, no mail variables set); an unsent, sent or unknown edition → `not uncertain (state=…)`, exit 1, nothing written; an edition `uncertain` only through the week row (own `send_started_at` null, week row marker after its `built_at`) → confirmed with `sent_at` = the week row's `send_started_at`; a legacy uncertain week with no editions → week confirm line, exit 0; `--confirm` with no label or with `--tuesday` → usage exit 2; a bare week of a week with editions → today's refusal; usage lists `--confirm`.
- `run-check-sent.test.ts`: after a confirm, `check-sent` for that edition prints `sent at <send_started_at>` exit 0.
- `run-notify-failure.test.ts`: the `edition-uncertain` mail carries the new sentence.
- Deliberate breaks, each red then restored, meta-check in handoff §3: write `sent_at = now` (the `send_started_at` equality row goes red); skip the week mirror (the week-row row goes red); drop the uncertain guard (the sent/unsent refusal rows go red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 4 `[human-review]`: `send --confirm` writes `sent_at = send_started_at`, so an edition confirmed within 36 h of its send may still go to the list on a manual start; a legacy week is confirmable too — blocks: none
- [human] DESIGN-GAP: accept the new `FRIDAY_SENTENCE["edition-uncertain"]` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: List-run words (held, dead, store)

Driver: tdd
Driver why: the `dead=` count, the `db=` word and the wrapper's `detail` copy line are absent and fit fake-store and fake-docker rows.
Full e2e in phase gate: no

### Overview

OB-427, OB-428, OB-424. **Engine image affected: yes. `deploy/` affected: yes** (wrapper, `ad-ops-root`).

### Changes Required:

#### 1. Engine lines

**File**: `src/core/newsletter/deliver.ts` (`storeFault`, `summary`), `src/core/db/newsletter-sends.ts` (dead-key query),
`deliver.test.ts`, `newsletter-sends.test.ts`

**Intent**: the list run names the store that faulted and counts subscribers rejected three editions in a row.

**Contract**: every store fault line becomes `newsletter: send store=<busy|unavailable> db=<editions|newsletter|sends>[ | <CODE>]`
(editions now with its code, phase 1's `withEditionsRead`). After the loop, when the sends store is open: count confirmed
subscribers whose newest 3 `deliveries` rows (by `edition` label, descending) exist and are all `rejected`; when > 0,
print `newsletter: send dead=<n> editions=3` before the counts line. Exit codes and the counts line unchanged.

#### 2. Wrapper copy line

**File**: `deploy/engine-line-fixtures.ts` (`NEWSLETTER_HELD_ERE`, `NEWSLETTER_DEAD_ERE`, `NEWSLETTER_STORE_ERE`),
`deploy/systemd/ai-digest-run.sh` (`step` newsletter branch, `mode_newsletter`), `ai-digest-run.test.ts`

**Intent**: the `run:` journal shows held `started` rows, dead addresses and the faulted store (the reader of
`ssh ad-ops runs` sees only `run:` lines).

**Contract**: after the counts/outcome/`result=none` line, `mode_newsletter` prints at most one
`run: mode=newsletter detail[ started=<n>][ dead=<n>][ store=<w> db=<d>]` when any field was captured (`started=` only
when > 0). Exit unchanged. Fixture EREs equal the wrapper copies; the counts line matches none of them.

#### 3. Ops tails

**File**: `deploy/ops/ad-ops-root` `cmd_runs`, its test

**Intent**: the extra lines of phases 1, 3 and 4 do not shorten the visible history.

**Contract**: `newsletter:12` → `newsletter:18`, `check:48` → `check:60`.

### Success Criteria:

#### Automated Verification:

- `deliver.test.ts`: a fault on each of the three stores prints `db=<that store>` (editions with its code); a subscriber with 3 newest rows `rejected` → `dead=1 editions=3`; 2 rejected + 1 sent → no `dead` line; fewer than 3 rows → not dead; the counts line still matches `NEWSLETTER_SEND_ERE` and the exit is unchanged in every row.
- `ai-digest-run.test.ts`: a step printing the `held` line with `started=2`, a `dead=1` line and the counts line → the counts run line unchanged plus `run: mode=newsletter detail started=2 dead=1`, exit unchanged; a `store=busy db=editions` stderr line with exit 2 → `detail store=busy db=editions`; `held … started=0` and no dead/store → no detail line; fixture equality for the three EREs.
- `ad-ops-root` test: the tails `check:60` and `newsletter:18`.
- `install-ops.test.sh` → `ALL PASSED`; shellcheck clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: order the dead query by `started_at` ascending (the newest-3 row goes red); extend the counts line instead of a separate dead line (the counts-ERE row goes red); print `started=0` (the no-detail row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 3 `[human-review]`: OB-424 is a signal only (`dead=<n>` after 3 rejected editions, exit unchanged, no automatic removal) — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Served-URL check (`portal_url=`)

Driver: tdd
Driver why: the comparison helper is absent and fake-docker rows with temp Caddy files can lead it red first.
Full e2e in phase gate: no

### Overview

OB-416 (option a'). **Engine image affected: copy only** (`run-notify-failure.ts`). **`deploy/` affected: yes.**

### Changes Required:

#### 1. Wrapper helper

**File**: `deploy/systemd/ai-digest-run.sh` (`portal_url_line`, path variables, `mode_check`), `ai-digest-run.test.ts`

**Intent**: the check alarms when the host in the portal's `PORTAL_PUBLIC_URL` is not the domain Caddy serves, which
also kills the list mail's `List-Unsubscribe` link.

**Contract**: path variables `CADDY_SITE_FILE` (default `/etc/caddy/sites/ai-digest-portal.caddy`) and `CADDY_DROPIN`
(default `/etc/systemd/system/caddy.service.d/ai-digest-portal.conf`), overridable in tests like
`AI_DIGEST_RUN_PULL_STAMP`. Only when the portal unit is enabled and active (after `portal_line`): `run timeout 15 docker
exec ai-digest-portal node -e '<fixed text>'` printing the lower-case host (with port, if any) of
`process.env.PORTAL_PUBLIC_URL` or nothing; accepted only if it matches `^[a-z0-9.-]{1,253}(:[0-9]{1,5})?$`. Served
domain: the site address list of the file's first line that is neither blank nor a comment, i.e. everything before
its opening `{`, split on commas and spaces (Caddy allows `a.example, www.a.example {` and `https://a.example {`); each
address loses an optional `https://` and a `:443`; when the list is exactly `{$AI_DIGEST_PORTAL_DOMAIN}`, the value of
`Environment=AI_DIGEST_PORTAL_DOMAIN=` in the drop-in. Any address that then fails the same host regex (a wildcard, a
path, another placeholder, `http://`, a missing `{`) makes the word `unknown`, never `mismatch` (plan-review F4: a parse
miss must not alarm daily). Compare lower-cased host names; `ok` when the portal host equals any listed address,
`mismatch` only when every address parsed and none equals it. Line
`run: mode=check portal_url=<ok|mismatch|unknown|not-enabled>[ cause=<site_file|dropin|exec|parse>]` (`cause=` only on
`unknown`, so a wrong server path is visible in `ssh ad-ops runs` instead of a silent pass) — no host is ever printed;
only `mismatch` calls `check_fail portal-url`. An enabled but inactive portal reads `unknown cause=exec` (the reason
`portal` already alarms). The `mode_check` budget comment adds the 15 s (670 s of
780 s).

#### 2. Sentence (DESIGN-GAP) and runbook

**File**: `src/core/run-notify-failure.ts` `CHECK_SENTENCE["portal-url"]`, its test, `deploy/README.md` § 16

**Contract**: „Adres `PORTAL_PUBLIC_URL` z portal.env wskazuje inną domenę niż ta, którą serwuje Caddy
(`portal_url=mismatch`): formularze, potwierdzenia i link wypisu w mailu listy nie działają — popraw `PORTAL_PUBLIC_URL`
i zrestartuj portal (runbook § 16).” § 16 names both file paths, the four words and that `unknown` is a notice.

### Success Criteria:

#### Automated Verification:

- `ai-digest-run.test.ts` (fake docker, temp files): Variant A file with the same host → `portal_url=ok`; another host → `portal_url=mismatch`, `reasons=…portal-url`, exit ≥ 1; Variant B placeholder + drop-in value equal → `ok`; missing site file, unreadable drop-in, exec failure, empty or malformed exec output → `unknown` with `cause=site_file|dropin|exec` respectively, no reason; a two-address list `other.example, Portal.Example {` → `ok`; `https://portal.example {` → `ok`; a wildcard or unparsable first line → `unknown cause=parse`, no reason; portal not enabled → `not-enabled`, no exec call; upper-case and `:443` variants compare equal; no host string appears in any `run:` line.
- `run-notify-failure.test.ts`: a check mail with `portal-url` carries the sentence; the phase-1 key-subset test green with the new key.
- `install-ops.test.sh` → `ALL PASSED`; shellcheck clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: compare case-sensitively (the upper-case row goes red); let `unknown` call `check_fail` (the missing-file row goes red); echo the host into the line (the no-host row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 2 `[human-review]`: accept the new check reason `portal-url`, read from the Caddy site file (and the Variant B drop-in) whose server path the run has not observed — blocks: none
- [human] DESIGN-GAP: accept `CHECK_SENTENCE["portal-url"]` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Doors and daily counters

Driver: tdd
Driver why: `via=` on refusals, the new reason and the narrowed ERE are absent and the door, route and seam tests can go red first.
Full e2e in phase gate: yes

### Overview

OB-429, OB-418, OB-430. **Engine image affected: yes** (door, copy, fixtures). **`deploy/` affected: yes** (wrapper ERE
copy).

### Changes Required:

#### 1. `via=` everywhere on unsubscribe POST

**File**: `src/core/newsletter/door.ts` `handleDoor`/`doorLog`, `door.test.ts`, `src/app/api/newsletter/routes.test.ts`,
`src/core/portal/journal-emitters-scan.test.ts` if the new word needs a row

**Intent**: every one-click line, including refusals, is attributable; a provider that posts the query token without the
RFC 8058 field is named instead of read as the page.

**Contract**: for `kind === "unsubscribe"`, `via` is decided right after `kind` from `searchParams.has("token")`
(`one_click` | `page`) and every `newsletter_unsubscribe=` line (refusals `bad_type`, `too_large`, `config`, `origin`,
`window`, the multipart refusal, results) ends with ` via=<w>` after any `reason=`/`cause=`. A query token without the
`List-Unsubscribe=One-Click` field adds `reason=no_one_click_field` to the result line; the token source and the
answer (status, `no-store`) stay as today (`oneClick` unchanged). Confirm lines unchanged.

#### 2. Narrowed `originMismatch`

**File**: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch`, the wrapper copy in `portal_errors_line`,
`src/core/portal/journal-seam.test.ts`

**Contract**: `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)`. The confirm and
unsubscribe mismatch rows move to the negative list; the journal still logs `cause=` on all four doors.

#### 3. Clauses (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`, test

**Contract**: `DOOR_FAILED_CLAUSE` appends „Jeśli po `newsletter_unsubscribe=busy via=one_click` jest późniejsza linia
`newsletter_unsubscribe=ok via=one_click`, dostawca poczty ponowił wypis i nic nie zginęło.”; `ORIGIN_MISMATCH_CLAUSE`
starts „`origin_mismatch=` co najmniej 3: formularz newslettera lub testera odrzucił w ciągu doby…” (the confirm/unsubscribe
wording dropped, the rest kept).

### Success Criteria:

#### Automated Verification:

- `door.test.ts`: with a query token each refusal (`bad_type`, `too_large`, `config`, `origin`, `window`) logs `via=one_click`, without one `via=page`; a query token without the field → `reason=no_one_click_field via=one_click` and the same status as today; one-click `busy|failed` still 503, `ok` 200; confirm lines carry no `via=`.
- `routes.test.ts` green with the new tails; `journal-emitters-scan.test.ts` green (row added only if the scan demands it).
- `journal-seam.test.ts`: `originMismatch` matches signup and tester `cause=mismatch`, not confirm/unsubscribe; `doorFailed` and `fault` still match lines with a `via=` tail; the wrapper/fixture equality loop green.
- `run-notify-failure.test.ts`: the daily mail's D and O clauses carry the new texts.
- `install-ops.test.sh` → `ALL PASSED`; shellcheck clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: decide `via` from `oneClick` instead of the query (the no-field row goes red); keep `confirm` in the ERE (the seam negative row goes red); put `via=` before `reason=` (the `originMismatch`/`doorFailed` tail rows go red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E `pnpm exec playwright test` (baseline 142 passed, ports 3102/3103 free first; no retry-only pass, lesson).

#### Manual Verification:

- [human] Decision 5 `[human-review]`: OB-430 copy only, `busy via=one_click` stays counted in `door_failed=` (threshold 1) — blocks: none
- [human] Decision 6 `[human-review]`: `origin_mismatch=` no longer counts confirm/unsubscribe, reversing the counting part of follow-up 6 of `2026-12-01-audit-s09-fixes` — blocks: none
- [human] DESIGN-GAP: accept the new `DOOR_FAILED_CLAUSE` and `ORIGIN_MISMATCH_CLAUSE` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Phase 6: Mail composition test, docs, follow-ups and seam sweep

Driver: impl
Driver why: a characterization test of existing behaviour plus documentation and bookkeeping; nothing absent for a test to lead.
Full e2e in phase gate: no

### Overview

OB-432, the fired runbook follow-up (`2026-11-27-digest-always-one-pick` #2), `AGENTS.md`, follow-up bookkeeping and the
seam sweep — the last `impl`/`tdd` phase. **Engine image affected: test only. `deploy/` affected: docs only.**

### Changes Required:

#### 1. List-mail test over real render output

**File**: `src/core/mail/list-mail.test.ts`

**Intent**: a heading-level change in `renderDigest` turns the strip test red instead of silently mailing owner sections.

**Contract**: build a `RenderModel` with one no-transcript entry and one `FailingSource`, render it with `renderDigest`,
assert the rendered Markdown holds both `## ${NO_TRANSCRIPT_TITLE}` and `## ${SOURCES_FAILING_TITLE}`, and that
`composeListMail` text and html hold neither title nor their item lines while the summary line and the other sections
survive.

#### 2. Docs

**File**: `deploy/README.md` (header line, file-table row `.github/workflows/deploy.yml`, „Normalnie obraz wypycha i
wdraża workflow `Deploy`…”, § 13 title and its „powyżej”), `AGENTS.md`

**Intent**: the runbook says deploys go through `scripts/prod-deploy-local.sh` while `Deploy` is disabled; `AGENTS.md`
states every new word exactly as the code does.

**Contract**: `AGENTS.md`: `pnpm run newsletter … check` and its line, `send --confirm`, `newsletter_check=`,
`newsletter-missing`, `portal_url=`/`portal-url`, `CHECK_SENTENCE`, the `detail` run line, `dead=`, `db=`, `via=` on
refusals and `no_one_click_field`, the narrowed `origin_mismatch=`, `TimeoutStartSec=13min`, the `ad-ops runs` tails.

#### 3. Follow-ups and seam sweep

**File**: `context/changes/audit-batch-2026-12/follow-ups/review-fixes.md` (new); the archived follow-up files whose
entries this change closes; touched modules' comments

**Intent**: deferred findings stay findable; closed entries name their evidence; no stale text is left by phases 1–5.

**Contract**: new file with OB-414, OB-401, OB-409, OB-410, each with a `Trigger:` line (change.md table), plus the two fired-but-deferred entries of „What We're NOT Doing” (wrapper-alarm-gaps retry count, portal-backup-watch #1) with their reason. Mark closed:
`2026-12-03-newsletter-delivery-audit-fixes` #1 (OB-424 signal, phase 3 sha), `2026-11-27-digest-always-one-pick` #2
(this phase), `2026-11-29-two-weekly-editions` #9 (evidence: `run-send.ts` `sentByTheWeekRow`). Seam-sweep greps
recorded in handoff §3 over `src/`, `deploy/`, `AGENTS.md`: `Wcześniejsze wydanie`, `FRIDAY_SENTENCE["edition-orphaned"]`
outside the Friday path, `11min`, `595 s`, `newsletter:12`, `check:48`, `send store=` without `db=`, `four doors`,
`potwierdzenie lub wypis`; duplicated helpers (a second read-only opener pattern, a second host parser, duplicated ERE
literals outside the fixture/wrapper pairs).

### Success Criteria:

#### Automated Verification:

- `list-mail.test.ts` new row green; `render.test.ts` and `compose.test.ts` unchanged and green.
- Seam-sweep greps and their results recorded in handoff §3.
- Deliberate break, red then restored, meta-check in handoff §3: change `section()` in `render.ts` to emit `### ` (the new row goes red, the old hand-built row stays green — proving the gap OB-432 named).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] Seam sweep: no stale comment, sentence, budget number, tail or duplicated helper left by phases 1–5; `AGENTS.md` and `deploy/README.md` match the code for every new word
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  250 passed (250)` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e gate`, expected 250 + the new test files of this change (impl review measured `Test Files  251 passed (251)`, `Tests  5122 passed (5122)`)
- [reviewer] (CI at ship) ci-local ops-check: installer container test and shellcheck — line `ALL PASSED` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e ops-check`
- [reviewer] (CI at ship) ci-local e2e: the whole Playwright suite — regex `[0-9]+ passed \(`, line `142 passed (2.9m)` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e e2e`, no `flaky` line
- [human] Post-ship: after the deploy, `scripts/prod-reinstall-local.sh <sha>` installs `deploy/` before Monday 2026-12-07 evening, outside the Friday/Tuesday window 05:00–09:15 and the 15 min before 03:30/05:00/09:15 (the run does it in `DEPLOY_CMD`; the owner acts only on a reported refusal); then the owner enables `ai-digest-tuesday.timer` (H-179) — blocks: none
- [human] Post-ship: the first 09:15 check after the reinstall shows in `ssh ad-ops runs` `run: mode=check newsletter_check=skipped` (or `ok`) and `portal_url=ok`, and `alert=no` unless another reason is named — blocks: none
- [human] Post-ship: the first Tuesday (2026-12-08) and Friday (2026-12-11) runs show `newsletter=started` and a `run: mode=newsletter` result line; no `newsletter-missing` at the next 09:15 check — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Store: read-only sends opener (absent, rows, busy), dead-key query.
- Engine: `newsletter check` branches and exits; `send --confirm` guards, timestamps, mirror, no SMTP; `deliverEdition`
  `db=` and `dead=` lines with the counts line unchanged; door `via=` placement and `no_one_click_field`.
- Wrapper (fake docker/systemctl): check step words and reasons, predates, `portal_url=` variants, `detail` line,
  fixture/wrapper ERE equality, the sentence-key tests.
- Notify: `CHECK_SENTENCE` per reason, the changed Friday sentences and daily clauses.

### Integration Tests:

- Installer container test and shellcheck in phases 1, 3, 4, 5; full Playwright suite in phase 5; impl-review and
  ci-local run the whole suite with `CI=true`.

### Manual Testing Steps:

1. Owner accepts the `[human-review]` decisions and DESIGN-GAP sentences (rows in phases 1–5).
2. Post-ship reinstall, first check line, first Tuesday/Friday lines (phase 6 rows).

## Performance Considerations

The check gains one ~5–30 s container run and one ≤ 15 s `docker exec`; the unit timeout rises to 13 min. The dead-key
query reads at most ≈10 editions × 50 subscribers rows once per list run.

## Migration Notes

None. `deliveries`, `editions.send_started_at`/`sent_at` and the week row already exist; no track changes. `deploy/`
reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy.

## References

- Research: `context/changes/audit-batch-2026-12/research.md`
- Change identity and scope: `context/changes/audit-batch-2026-12/change.md`
- Audits: `context/audits/observability/2026-12-03_list-run-start-outcome-one-click-unsubscribe-list-mail-composition.md`
  (OB-426…OB-432), `2026-12-03_verify-newsletter-delivery-list-run-one-click-unsubscribe.md` (still-open list) and the
  older reports named in change.md
- Owner inputs: `context/foundation/human-ledger.md` H-339, H-179, H-337/H-338
- Format: `context/archive/2026-12-03-newsletter-delivery-audit-fixes/plan.md`
- Code: `deploy/systemd/ai-digest-run.sh` `mode_check`, `check_alerts`, `step`, `mode_newsletter`, `portal_errors_line`,
  `portal_landing`; `deploy/engine-line-fixtures.ts`; `deploy/ops/ad-ops-root` `cmd_runs`; `src/core/run-newsletter.ts`;
  `src/core/newsletter/deliver.ts`; `src/core/db/newsletter-sends.ts`, `newsletter.ts`, `editions.ts`, `digests.ts`;
  `src/core/run-send.ts`; `src/core/run-notify-failure.ts`; `src/core/newsletter/door.ts`; `src/core/mail/list-mail.ts`;
  `src/core/digest/render.ts`

## Known risks

- The Caddy file paths come from the runbook, not from the server; any deviation reads `unknown` (a notice), so a
  wrong path hides OB-416 rather than raising a false alarm. Row 4.6 asks the owner.
- `newsletter-missing` can fire for an edition whose every subscriber went `gone` mid-run (zero rows) — rare, at most
  twice; the journal shows the list run's own counts line.
- A check run between deploy and reinstall has none of the new words (old wrapper); harmless.
- Two extra `run:` lines per check: `check:60` keeps about the same depth as before.
- `send --confirm` run while a send of the same edition is still in flight (marker set, mail not yet answered) marks it
  sent; if that send then fails, the edition stays `sent` without a delivered mail. The command is the owner's, run after
  checking the inbox; runbook § 7 says to run it only when no Friday/Tuesday unit is active (plan-review F6).
- A Caddy site file the parser cannot read reads `portal_url=unknown cause=…` every day without an alarm; row 6.10 (first
  check after the reinstall must show `portal_url=ok`) is the one place a wrong path is caught.

## Autonomous decisions

1. **OB-426 as a read-only `newsletter check` plus the check reason `newsletter-missing`** (change.md decision 2, research
   handoff decision 1) `[human-review]`: a new alarm reason of the daily check. Rejected: sentence only (misses every
   start path outside `mode_friday`); passing `portal.env` to the check (the reads need none). Would change: the owner
   refusing the unit timeout bump → sentence only.
2. **OB-416 option (a')** `[human-review]`: compare the portal's own `PORTAL_PUBLIC_URL` host (via `docker exec`) with the
   Caddy site file / Variant B drop-in; `unknown` never alarms. Rejected: (a) as written (no drop-in in Variant A), (b)
   streak stamp (blind to unclicked list links; fallback), (c) external fetch. Would change: the owner reporting another
   layout on the server → (b), which also fires the `mv -fT` follow-up.
3. **OB-424 signal only, K = 3, exit unchanged** `[human-review]`. Rejected: raising the list exit (a mail every list run
   for one dead address), automatic removal (needs the owner). Would change: the owner asking for a mail or removal.
4. **`send --confirm` writes `sent_at = send_started_at` and accepts a legacy week** `[human-review]`. Rejected: `now`
   (could push an old edition to the list on a later start). Would change: the owner wanting a confirmed edition never to
   reach the list (needs a marker).
5. **OB-430 copy only** `[human-review]`: counting stays as the owner set it (H-300…H-321). Would change: production
   evidence that providers retry after 503.
6. **OB-418 in, narrowing `originMismatch` to signup and tester** `[human-review]`: reverses the counting part of follow-up
   6 of `2026-12-01-audit-s09-fixes` (owner 2026-12-02); consent inferred from H-339's range. Would change: the owner
   keeping the confirm/unsubscribe count.
7. **`TimeoutStartSec=13min` set once in phase 1** for phases 1 and 4 (research). Rejected: bumping twice. Would change:
   a measured check run far below the budget.
8. **One `detail` copy line for `started=`/`dead=`/`store= db=`** (research handoff decision 5) and the `ad-ops-root` tails
   `newsletter:18`, `check:60`. Would change: a reader needing one line per word.
9. **`via=` from the query alone; `oneClick` keeps choosing the token source and answer** (research § 4). Would change: a
   provider found posting the field without a query token.
10. **Six phases, research's order; no `e2e` phase** (no new browser-level risk). Phase 5 is the only full-E2E phase
    (door behaviour behind the newsletter routes). Would change: a phase that proves too large for one agent (split
    phase 1 into engine and wrapper halves, both before phase 2).
11. **The skill's interview decided in place** (contract rule 1): complexity MEDIUM, zero questions (change.md,
    research and the owner's ledger settle every choice; product reversals tagged above); phase structure approved as
    proposed by research. No roadmap edit (`roadmap.md` has no item with this Change ID).

12. **Plan-review fixes applied in place** (`reviews/plan-review.md` F1–F6): the check step's exit kept out of `WORST`
    (save/restore, parse inside `step`); `newsletter check` counts only subscribers confirmed by the edition's `sent_at`;
    `send --confirm` takes `T` from the `View` (own marker else the week row's), never null, in one immediate
    transaction; the Caddy address list parsed with `unknown cause=` on any miss; two fired follow-ups deferred with
    reason. Would change: the owner reading `newsletter-missing` as wanted for late confirmers too.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: List after a manual send (check question, check sentences, budget)

#### Automated

- [x] 1.1 `newsletter-sends.test.ts`: `withNewsletterSendsRead` on an absent path answers `none` and the path stays absent; on a populated temp store counts one edition's rows; a locked writer → `busy` with a code. — f94858b
- [x] 1.2 `check.test.ts` / `run-newsletter.test.ts`: each branch prints its exact line and exit — no edition, stale (36 h + 1 min), no store, 0 confirmed, confirmed with rows → `ok`, confirmed without rows → `missing` exit 1, a subscriber confirmed only after the edition's `sent_at` is not counted (alone: `skipped reason=no_subscribers`, exit 0), an editions/newsletter/sends fault → stderr `store=… db=…` exit 2; the usage line names `check`; no address in any output. — f94858b
- [x] 1.3 `ai-digest-run.test.ts` (fake docker): `check` mode with a stubbed `missing` line → `run: mode=check newsletter_check=missing` and `reasons=…newsletter-missing`, exit ≥ 1; `ok`/`skipped` → no reason; the previous image's usage line with exit 2 → `newsletter_check=predates`, no reason; a `store=busy` line → `newsletter_check=busy`, no reason; a step timeout or empty output → `newsletter_check=unknown`, no reason; in every non-`missing` row (`ok`, `skipped`, `predates` with step exit 2, `busy`, `unknown`) the check ends `alert=no` and `run: mode=check exit=0` when no other reason is set (the step's exit never reaches `WORST`); the step is called without `--env-file`. — f94858b
- [x] 1.4 Fixture equality: the wrapper's `NEWSLETTER_CHECK_ERE` and predates ERE equal `deploy/engine-line-fixtures.ts`; real lines from `check.ts` match and the `send` counts line does not. — f94858b
- [x] 1.5 `units.test.ts` pins `TimeoutStartSec=13min` for `ai-digest-check.service`. — f94858b
- [x] 1.6 `run-notify-failure.test.ts`: a check mail with `newsletter-missing` and with `edition-orphaned` carries the `CHECK_SENTENCE` text (not the Friday one); Friday/Tuesday mails with `send-error`/`send-not-built` carry the list hint; the new key-subset test is green and the FRIDAY_SENTENCE key-equality test still green. — f94858b
- [x] 1.7 `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — f94858b
- [x] 1.8 Deliberate breaks, each red then restored, meta-check in handoff §3: make `check` open the writer (the absent-path row goes red on file creation); let `predates` call `check_fail` (the rollback row goes red); drop `newsletter-missing` from `CHECK_SENTENCE` while keeping the `check_fail` (the mail row goes red) and add a key with no `check_fail` (the subset test goes red); leave `TimeoutStartSec=11min` (the units row goes red). — f94858b
- [x] 1.9 Gate: lint, typecheck, Vitest baseline (250 files / 5041 tests at `0c33ee0`, re-measured on the branch) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — f94858b

#### Manual

- [x] 1.10 [human] Decision 1 `[human-review]`: accept the new 09:15 check reason `newsletter-missing` (alarms at most twice per missed edition, never on `predates` or a store fault) — blocks: none — decyzja właściciela 2026-12-06: przyjęte (najwyżej 2 alarmy na wydanie)
- [x] 1.11 [human] DESIGN-GAP: accept the list hint appended to `FRIDAY_SENTENCE["send-error"]` and `["send-not-built"]` — blocks: none — decyzja właściciela 2026-12-06: zdania przyjęte bez zmian
- [x] 1.12 [human] DESIGN-GAP: accept `CHECK_SENTENCE["newsletter-missing"]` and `CHECK_SENTENCE["edition-orphaned"]` — blocks: none — decyzja właściciela 2026-12-06: zdania przyjęte bez zmian
- [x] 1.13 [reviewer] Runbook § 15 no longer claims the list start leaves exit and alarm unchanged; the check budget comment sums correctly against `TimeoutStartSec=13min` — impl review (670 s of 780 s)

### Phase 2: Uncertain editions (`send --confirm`)

#### Automated

- [x] 2.1 `run-send.test.ts` (temp stores): an uncertain edition → confirm line, exit 0, then `editionSendState` = `sent`, the week row `sent_at` = `send_started_at`, `unsentBefore` no longer lists it, no SMTP call (transport factory never called, no mail variables set); an unsent, sent or unknown edition → `not uncertain (state=…)`, exit 1, nothing written; an edition `uncertain` only through the week row (own `send_started_at` null, week row marker after its `built_at`) → confirmed with `sent_at` = the week row's `send_started_at`; a legacy uncertain week with no editions → week confirm line, exit 0; `--confirm` with no label or with `--tuesday` → usage exit 2; a bare week of a week with editions → today's refusal; usage lists `--confirm`. — 7c6b708
- [x] 2.2 `run-check-sent.test.ts`: after a confirm, `check-sent` for that edition prints `sent at <send_started_at>` exit 0. — 7c6b708
- [x] 2.3 `run-notify-failure.test.ts`: the `edition-uncertain` mail carries the new sentence. — 7c6b708
- [x] 2.4 Deliberate breaks, each red then restored, meta-check in handoff §3: write `sent_at = now` (the `send_started_at` equality row goes red); skip the week mirror (the week-row row goes red); drop the uncertain guard (observed: the `sent` refusal row goes red; the `unsent` row stays green because the null `send_started_at` guard refuses it too, so that half is covered by the null guard, not by the state guard). — 7c6b708
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 7c6b708

#### Manual

- [x] 2.6 [human] Decision 4 `[human-review]`: `send --confirm` writes `sent_at = send_started_at`, so an edition confirmed within 36 h of its send may still go to the list on a manual start; a legacy week is confirmable too — blocks: none — decyzja właściciela 2026-12-06: ODWRÓCONE — od #166 `send --confirm` zapisuje czas potwierdzenia (audit-165-newsletter-demo-fixes 1.7, H-343)
- [x] 2.7 [human] DESIGN-GAP: accept the new `FRIDAY_SENTENCE["edition-uncertain"]` — blocks: none — decyzja właściciela 2026-12-06: zdanie przyjęte bez zmian

### Phase 3: List-run words (held, dead, store)

#### Automated

- [x] 3.1 `deliver.test.ts`: a fault on each of the three stores prints `db=<that store>` (editions with its code); a subscriber with 3 newest rows `rejected` → `dead=1 editions=3`; 2 rejected + 1 sent → no `dead` line; fewer than 3 rows → not dead; the counts line still matches `NEWSLETTER_SEND_ERE` and the exit is unchanged in every row. — 9589a2a
- [x] 3.2 `ai-digest-run.test.ts`: a step printing the `held` line with `started=2`, a `dead=1` line and the counts line → the counts run line unchanged plus `run: mode=newsletter detail started=2 dead=1`, exit unchanged; a `store=busy db=editions` stderr line with exit 2 → `detail store=busy db=editions`; `held … started=0` and no dead/store → no detail line; fixture equality for the three EREs. — 9589a2a
- [x] 3.3 `ad-ops-root` test: the tails `check:60` and `newsletter:18`. — 9589a2a
- [x] 3.4 `install-ops.test.sh` → `ALL PASSED`; shellcheck clean. — 9589a2a
- [x] 3.5 Deliberate breaks, each red then restored, meta-check in handoff §3: order the dead query by `started_at` ascending (the newest-3 row goes red); extend the counts line instead of a separate dead line (the counts-ERE row goes red); print `started=0` (the no-detail row goes red). — 9589a2a
- [x] 3.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 9589a2a

#### Manual

- [x] 3.7 [human] Decision 3 `[human-review]`: OB-424 is a signal only (`dead=<n>` after 3 rejected editions, exit unchanged, no automatic removal) — blocks: none — decyzja właściciela 2026-12-06: przyjęte (tylko sygnał `dead=`, bez automatycznego usuwania)

### Phase 4: Served-URL check (`portal_url=`)

#### Automated

- [x] 4.1 `ai-digest-run.test.ts` (fake docker, temp files): Variant A file with the same host → `portal_url=ok`; another host → `portal_url=mismatch`, `reasons=…portal-url`, exit ≥ 1; Variant B placeholder + drop-in value equal → `ok`; missing site file, unreadable drop-in, exec failure, empty or malformed exec output → `unknown` with `cause=site_file|dropin|exec` respectively, no reason; a two-address list `other.example, Portal.Example {` → `ok`; `https://portal.example {` → `ok`; a wildcard or unparsable first line → `unknown cause=parse`, no reason; portal not enabled → `not-enabled`, no exec call; upper-case and `:443` variants compare equal; no host string appears in any `run:` line. — f973779
- [x] 4.2 `run-notify-failure.test.ts`: a check mail with `portal-url` carries the sentence; the phase-1 key-subset test green with the new key. — f973779
- [x] 4.3 `install-ops.test.sh` → `ALL PASSED`; shellcheck clean. — f973779
- [x] 4.4 Deliberate breaks, each red then restored, meta-check in handoff §3: compare case-sensitively (the upper-case row goes red); let `unknown` call `check_fail` (the missing-file row goes red); echo the host into the line (the no-host row goes red). — f973779
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — f973779

#### Manual

- [x] 4.6 [human] Decision 2 `[human-review]`: accept the new check reason `portal-url`, read from the Caddy site file (and the Variant B drop-in) whose server path the run has not observed — blocks: none — decyzja właściciela 2026-12-06: przyjęte; odczyt potwierdzony na produkcji: kontrole 05.12 i 06.12 `portal_url=ok`
- [x] 4.7 [human] DESIGN-GAP: accept `CHECK_SENTENCE["portal-url"]` — blocks: none — decyzja właściciela 2026-12-06: zdanie przyjęte bez zmian

### Phase 5: Doors and daily counters

#### Automated

- [x] 5.1 `door.test.ts`: with a query token each refusal (`bad_type`, `too_large`, `config`, `origin`, `window`) logs `via=one_click`, without one `via=page`; a query token without the field → `reason=no_one_click_field via=one_click` and the same status as today; one-click `busy|failed` still 503, `ok` 200; confirm lines carry no `via=`. — a8a30b5
- [x] 5.2 `routes.test.ts` green with the new tails; `journal-emitters-scan.test.ts` green (row added only if the scan demands it). — a8a30b5
- [x] 5.3 `journal-seam.test.ts`: `originMismatch` matches signup and tester `cause=mismatch`, not confirm/unsubscribe; `doorFailed` and `fault` still match lines with a `via=` tail; the wrapper/fixture equality loop green. — a8a30b5
- [x] 5.4 `run-notify-failure.test.ts`: the daily mail's D and O clauses carry the new texts. — a8a30b5
- [x] 5.5 `install-ops.test.sh` → `ALL PASSED`; shellcheck clean. — a8a30b5
- [x] 5.6 Deliberate breaks, each red then restored, meta-check in handoff §3: decide `via` from `oneClick` instead of the query (the no-field row goes red); keep `confirm` in the ERE (the seam negative row goes red); put `via=` before `reason=` (the `originMismatch`/`doorFailed` tail rows go red). NOTE: that last break went red in `door.test.ts` (7 rows), NOT in the seam tail rows (the EREs end in `( |$)`, so token order is invisible to them); the claim for the seam rows is not made. — a8a30b5
- [x] 5.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E `pnpm exec playwright test` (baseline 142 passed, ports 3102/3103 free first; no retry-only pass, lesson). — a8a30b5

#### Manual

- [x] 5.8 [human] Decision 5 `[human-review]`: OB-430 copy only, `busy via=one_click` stays counted in `door_failed=` (threshold 1) — blocks: none — decyzja właściciela 2026-12-06: przyjęte (`busy via=one_click` zostaje w `door_failed=`)
- [x] 5.9 [human] Decision 6 `[human-review]`: `origin_mismatch=` no longer counts confirm/unsubscribe, reversing the counting part of follow-up 6 of `2026-12-01-audit-s09-fixes` — blocks: none — decyzja właściciela 2026-12-06: przyjęte (potwierdzenia i wypisy poza `origin_mismatch=`)
- [x] 5.10 [human] DESIGN-GAP: accept the new `DOOR_FAILED_CLAUSE` and `ORIGIN_MISMATCH_CLAUSE` — blocks: none — decyzja właściciela 2026-12-06: zdania przyjęte bez zmian

### Phase 6: Mail composition test, docs, follow-ups and seam sweep

#### Automated

- [x] 6.1 `list-mail.test.ts` new row green; `render.test.ts` and `compose.test.ts` unchanged and green. — 2cf4b7a
- [x] 6.2 Seam-sweep greps and their results recorded in handoff §3. — 2cf4b7a
- [x] 6.3 Deliberate break, red then restored, meta-check in handoff §3: change `section()` in `render.ts` to emit `### ` (the new row goes red, the old hand-built row stays green — proving the gap OB-432 named). — 2cf4b7a
- [x] 6.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 2cf4b7a

#### Manual

- [x] 6.5 [reviewer] Seam sweep: no stale comment, sentence, budget number, tail or duplicated helper left by phases 1–5; `AGENTS.md` and `deploy/README.md` match the code for every new word — impl review (F3, F4 fixed)
- [x] 6.6 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  250 passed (250)` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e gate`, expected 250 + the new test files of this change (impl review measured `Test Files  251 passed (251)`, `Tests  5122 passed (5122)`) — CI ci-local@2277b2a
- [x] 6.7 [reviewer] (CI at ship) ci-local ops-check: installer container test and shellcheck — line `ALL PASSED` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e ops-check` — CI ci-local@2277b2a
- [x] 6.8 [reviewer] (CI at ship) ci-local e2e: the whole Playwright suite — regex `[0-9]+ passed \(`, line `142 passed (2.9m)` seen in `scripts/ci-local.sh --log 60319ca4eda53d5d1eab4de4771cabc2b581244e e2e`, no `flaky` line — CI ci-local@2277b2a
- [x] 6.9 [human] Post-ship: after the deploy, `scripts/prod-reinstall-local.sh <sha>` installs `deploy/` before Monday 2026-12-07 evening, outside the Friday/Tuesday window 05:00–09:15 and the 15 min before 03:30/05:00/09:15 (the run does it in `DEPLOY_CMD`; the owner acts only on a reported refusal); then the owner enables `ai-digest-tuesday.timer` (H-179) — blocks: none — decyzja właściciela 2026-12-06: zweryfikowane: reinstalacja 05.12 (f185e03) i 06.12 (1ab0cab, drzewo d891640164c4)
- [x] 6.10 [human] Post-ship: the first 09:15 check after the reinstall shows in `ssh ad-ops runs` `run: mode=check newsletter_check=skipped` (or `ok`) and `portal_url=ok`, and `alert=no` unless another reason is named — blocks: none — decyzja właściciela 2026-12-06: zweryfikowane: kontrole 05.12 i 06.12 `portal_url=ok`, `newsletter_check=skipped`, `alert=no`
- [ ] 6.11 [human] Post-ship: the first Tuesday (2026-12-08) and Friday (2026-12-11) runs show `newsletter=started` and a `run: mode=newsletter` result line; no `newsletter-missing` at the next 09:15 check — blocks: none
