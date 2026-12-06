# audit-165-newsletter-demo-fixes Implementation Plan

## Overview

Non-roadmap fix change of run `2026-12-06-audit-165-fixes`. Source: the closing audit of run `2026-12-04-audit-batch`
(`context/audits/observability/2026-12-05_manual-send-and-list-demo-account.md` on the head branch of PR #165). Owner
2026-12-06: „jedziemy z poprawką” — this ships, deploy plus reinstall in one sitting, before the owner opens the demo door
(`PORTAL_DEMO=1`). It closes:

- **OB-433** (high): `send --confirm` back-dates `sent_at` to the send start, so a confirm more than 36 h later makes both
  `newsletter check` and the list run read the edition as `stale` and the list is skipped silently → `sent_at` = the
  confirm time, a refusal while a scheduled run is active (follow-up `audit-batch-2026-12` #7), a list hint on the
  confirm line and in `FRIDAY_SENTENCE["edition-uncertain"]`. OB-443 (no trace of a confirm) rides along for free.
- **OB-434** (medium): a partially delivered list reads `ok` → a per-subscriber comparison and the result
  `partial reason=left|started`, the check reason `newsletter-partial`, an honest list-failure intro.
- **OB-436** (medium): `demo_db` is missing from the 09:15 check, `ssh ad-ops status` and `prod-verify.sh`, and the owner
  views say „Niedostępne” with no journal line → the store joins the ops triple (own check line, reason `demo-db`, lost
  stamp `demo-configured` → `demo-lost`, key `portal_demo_db=`, own `prod-verify.sh` group), the owner-side props log
  `demo_db=<busy|unavailable>`, and a test that enumerates the readiness store names against every surface.
- **OB-437** (medium): `demo_request=failed` (after the visitor saw „sent”) is not in `door_failed=` → added; the clause
  names it. Follow-up `2026-12-04-demo-account` #7 (`demo_sample=refused reason=config|file|compose` uncounted) → `fault`.

Inputs: `change.md` (claims checked against the repo, scope, follow-up table), `research.md` (readers of `sent_at`, the
partial-list design, the `demo_db` surface map, the ERE copies, a proposed phase shape), the research handoff
(decisions 1–5). Lesson (`context/foundation/lessons.md`, the only entry, „accept a retry-only pass only for a known
flaky with an open issue”) binds phase 3's full E2E and every `(CI at ship)` row.

## Current State Analysis

- `src/core/run-send.ts` `runConfirm`: inside one immediate `ai-digest.db` transaction, `at = ed.sendStartedAt ??
  weekRow?.sendStartedAt`, then `mirror.sent(week, new Date(at), ed.sentAt)` and `editions.markSent(label, new Date(at))`
  (legacy week: `store.markSent(week, new Date(at))`); prints `send: <tag> confirmed sent_at=<at> (no mail)`. A normal
  send (`sendOne`) writes `begun.markSent(deps.now())` after the SMTP reply. No run-active guard; the runbook § 7 sentence
  „`--confirm` uruchamiaj tylko wtedy, gdy nie działa żadna jednostka…” is the only guard.
- `src/core/newsletter/check.ts` `runCheck` and `src/core/newsletter/deliver.ts` `deliverEdition` both skip an edition
  whose `sent_at` is older than `LIST_STALE_MS` (36 h); `runCheck` then prints `result=skipped reason=stale`, exit 0.
  `runCheck` tests only `rows === 0` (`deliveryRowCount` counts `started|sent|rejected` rows of the edition).
- Every reader of `sent_at` was traced by research § 1; none uses it for `since` (that is `built_at`), the mirror
  compares strings written from one `Date`, `orphanedEditions` cannot gain a false positive from a later time.
- `src/core/db/newsletter-sends.ts`: `deliveries(edition, subscriber_key, state, …)`, `subscriberKey(token)` = sha256 of
  the unsubscribe token; `withNewsletterSendsRead` passes `head: "newsletter_sends_db=error"`, a failure word neither the
  `fault` ERE nor `STATE_WORDS` names (follow-up `audit-batch-2026-12` #8). `src/core/db/newsletter.ts`
  `confirmedCountAtOrBefore(db, atIso)` is the predicate `state='confirmed' AND confirmed_at <= atIso`.
- Wrapper `deploy/systemd/ai-digest-run.sh`: `NEWSLETTER_CHECK_ERE` result group `(ok|missing|skipped)` (copy of
  `deploy/engine-line-fixtures.ts`, `toContain` test); `check_alerts` takes `BASH_REMATCH[2]`; `mode_check` saves and
  restores `WORST` around `step newsletter-check` and only `missing` calls `check_fail newsletter-missing`.
- Readiness `src/core/portal/readiness.ts` already prints `demo_db=` (nine `line("<name>_db", …)` calls). The wrapper's
  `portal_ready` case, its `PORTAL_*_DB` resets (three places), the four-field M-3 check line (pinned by a test), the
  `case … check_fail <name>-db` block and `portal_lost_store guests|newsletter` know eight of them; `deploy/ops/ad-ops-root`
  `portal_state` ends `portal_editions_db=` then `portal_landing=` (asserted in `deploy/ops/ad-ops.test.ts`);
  `scripts/prod-verify.sh` reads `mkeys=(portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db)` with
  one missing notice. `deploy/readiness-fixtures.ts` row „demo-account: the new image's demo_db= … ignored by the
  parsers (rollback proof of an old deploy/)” (`demo_db=SQLITE_CORRUPT`, `checkReasons: []`) runs against the current
  parsers, so it must flip.
- Owner side: `src/app/dashboard/demo-tile.tsx` `demoTileFor`/`demoTileProps` and `src/app/guests/guests-props.ts`
  `contactsProps` turn `demoCounts`/`listDemoContacts` `busy|unavailable` into „Silnik pracuje”/„Niedostępne” with no line.
  Pattern: `src/app/settings/settings-props.ts` `subscribersView` logs `portalLog(\`newsletter_db=${c.state}\`)`.
- `PORTAL_ERROR_EREs.doorFailed` = `^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain))( |$)`
  (wrapper `portal_errors_line` copy); `fault` counts `demo_request=failed` but not `demo_sample=refused`.
  `src/core/demo/sample.ts` logs `demo_sample=${word}`; `src/core/demo/door.ts` logs `demo_request=failed …` in the
  scheduled task after the 202.
- `src/core/run-notify-failure.ts`: `INTRO["ai-digest-newsletter.service"]` promises „ponowienie 07:30” (false after the
  07:30 list), `FRIDAY_SENTENCE["edition-uncertain"]` names only `send --confirm`/`send`, `CHECK_SENTENCE` holds
  `portal-url`, `newsletter-missing`, `edition-orphaned` (keys must be literal `check_fail` words — test in
  `ai-digest-run.test.ts`), `DOOR_FAILED_CLAUSE` names unsubscribe and tester only.
- CI logs of the last full run on this tree (`6ad6debfc86e6fe305f5b50fabea1f472a2b89db`; `f185e03` and `e237a0e` reuse it,
  `summary` „reused … same tree / only context/ changed”), read in this step from `.ci-local/`: gate `Test Files  267
  passed (267)`, ops-check `ALL PASSED`, e2e `153 passed (3.4m)`, no `flaky` line.

## Desired End State

- `send --confirm <label>` writes `sent_at` = the confirm time (edition and week mirror alike, legacy week too), refuses
  while `data/run-active` is live, and prints a second line naming the list start. The 09:15 check then reads a
  forgotten list as `missing` for 36 h after the confirm, never as a silent `stale`.
- `newsletter check` prints `result=partial reason=left` (an expected subscriber has no row) or `reason=started` (a row is
  still `started`), exit 1; the wrapper prints `newsletter_check=partial` and alarms `newsletter-partial`; the check
  mail names the fix. `ok` means every subscriber confirmed by `sent_at` and still confirmed has a finished row.
- The 09:15 check prints `run: mode=check demo_db=<w>` (own line, same condition as the M-3 line) and alarms `demo-db`
  on any word but `ok|absent|unknown|DB_TOO_OLD`, and `demo-lost` when `absent` follows a stamped `ok`;
  `ssh ad-ops status` prints `portal_demo_db=` between `portal_editions_db=` and `portal_landing=`; `prod-verify.sh`
  classifies it in its own one-key group with its own missing notice; the owner's dashboard and `/guests` log
  `portal: demo_db=busy|unavailable` when they show the degraded state. A test fails when a readiness store name is
  missing from any of those surfaces.
- `door_failed=` counts `demo_request=failed`; `faults=` counts `demo_sample=refused reason=config|file|compose`.
- Runbook `deploy/README.md` §§ 7, 15, 16 and `AGENTS.md` state the new words; no migration track changes.

### Key Discoveries:

- Compatibility (change.md § Timing fact): between deploy and reinstall the old wrapper reads `result=partial` through the
  old ERE as no match → `newsletter_check=unknown`, no alarm; the old `ad-ops-root` prints no `portal_demo_db=` → the new
  `prod-verify.sh` gives one notice and exits unchanged (hence the separate group); after a rollback the new wrapper meets
  an image that prints `demo_db=` already (S-10) or none (→ `unknown`, quiet).
- The 09:15 check runs daily, so any 36 h window after a confirm contains a check (research § 1).
- `portal_lost_store` builds the reason as `"$1-lost"`, so `demo-lost` cannot have a `CHECK_SENTENCE` key (the
  literal-word test); `guests-lost`/`newsletter-lost` have none either.
- `record-run` `TOKEN` (`^(?!sk-)[a-z0-9-]{1,40}$`) accepts `newsletter-partial`, `demo-db`, `demo-lost` in both images.
- Production has no confirmed subscriber and the demo door is closed (`demo.db` absent): after the ship the check prints
  `newsletter_check=skipped`, `demo_db=absent`, no new alarm.

## What We're NOT Doing

- **OB-435, OB-442, OB-448** („since” stamps for `unknown|busy|unavailable` words), **OB-439, OB-449** (demo cap burst,
  `pending=`), **OB-440, OB-446** and the rest of #165 (OB-438, OB-441, OB-444, OB-445, OB-447, OB-450): different root
  causes, not named by the owner (change.md § Other findings). The new owner-side line logs busy as `demo_db=busy`
  (OB-446's rule), never `error`.
- No migration (`ai-digest.db` stays at 8; `editions-migrations`, `newsletter-sends-migrations`, `demo-migrations`
  unchanged). No `editions.confirmed_at` column (rollback hazard: the previous image would refuse a newer track).
- No `newsletter send <label>` override and no change to `LIST_STALE_MS`, the list counts line, `NEWSLETTER_SEND_ERE`,
  `NEWSLETTER_OUTCOME_ERE`, `mode_friday`, the daily fourteen-field line or any threshold.
- No change to the four-field `run: mode=check plan_db= …` line, `M3Words`/`NO_M3`, `M3_KEYS`/`M3_MISSING_NOTICE`.
- No log line in `src/core/demo/operations.ts` (keeps follow-up `2026-12-04-demo-account` #8 unfired); no backup of
  `demo.db` (D16, follow-up #2 not fired).
- No `portal_url_line` change (follow-up `audit-batch-2026-12` #8, second part, not fired by this change's files).
- No rendered UI change and no new browser test (no new rendered state; phase 3 touches only server props).
- No roadmap status edit (non-roadmap fix).

## Implementation Approach

Four coarse phases in research's order, phases 4 and 5 of research merged (OB-437 is a few ERE alternatives; the docs and
closures belong to the last phase's seam sweep). Phase 1 is engine-only; phases 2–4 also edit `deploy/` and therefore run
the installer container test and shellcheck. Phase 3 is the only one touching page props → full E2E in its gate. Phases
2, 3 and 4 all edit `run-notify-failure.ts`, `ai-digest-run.sh` and `ai-digest-run.test.ts`, so they run strictly in order.

Rollout (ship step): deploy plus `scripts/prod-reinstall-local.sh <sha>` in one sitting, outside Tuesday 2026-12-08
05:00–09:15, the Friday window and the 15 min before 03:30/05:00/09:15; before the owner sets `PORTAL_DEMO=1`.

| Combination | Effect | Safe? |
|---|---|---|
| new image + old wrapper / old `ad-ops-root` (between deploy and reinstall) | `partial` → old ERE no match → `newsletter_check=unknown`, no alarm; no `demo_db=` check line; no `portal_demo_db=` → new `prod-verify.sh` one notice, exit unchanged; old daily ERE ignores the new demo counts | yes |
| old image + new wrapper (rollback) | never prints `partial`; prints `demo_db=` (S-10 image) or nothing (`unknown`, quiet); a confirm by the old image writes `send_started_at` again (the old meaning) | yes |
| new image + new wrapper | intended | yes |
| today's production (0 confirmed subscribers, `demo.db` absent) | `newsletter_check=skipped`, `demo_db=absent`, no stamp, no alarm | yes |

## Phase 1: Confirm time and the list after a confirmed send

Driver: tdd
Driver why: the confirm-time write, the run-active refusal and the hint line are absent and temp-store `run-send.test.ts` rows can go red first.
Full e2e in phase gate: no

### Overview

OB-433, OB-443, follow-up `audit-batch-2026-12` #7. **Engine image affected: yes. `deploy/` affected: no** (runbook text
only).

### Changes Required:

#### 1. `runConfirm` writes the confirm time

**File**: `src/core/run-send.ts` (`runConfirm`, `RunSendDeps`), `src/core/run-send.test.ts`

**Intent**: give `sent_at` the meaning every other send has (the moment the engine learned the mail was delivered), so
the 36 h list window and the check count from the confirm.

**Contract**: `const at = deps.now()` read once before the transaction; the uncertain test keeps requiring a non-null
`send_started_at` (own or the week row's) but the write uses `at` for `mirror.sent(week, at, ed.sentAt)`,
`editions.markSent(label, at)` and the legacy `store.markSent(week, at)`; `send_started_at` stays untouched (the gap
`sent_at − send_started_at` is OB-443's trace). The success line keeps its grammar `send: <tag> confirmed
sent_at=<ISO of at> (no mail)` and is followed by `send: <tag> list: systemctl start ai-digest-newsletter.service (within
36 h)`. No parser reads either line (research § 1).

#### 2. Refusal while a scheduled run is active

**File**: `src/core/run-send.ts`, `src/core/run-send.test.ts`

**Intent**: a confirm during an in-flight send can mark an undelivered edition sent (follow-up #7).

**Contract**: optional seam `RunSendDeps.runActive?: (root: string, now: Date) => { mode: string } | null`, default
`runActiveMarker({ AI_DIGEST_ROOT: root }, now, <LogDeps that writes to deps.err>)` from `src/core/status/run-active.ts`
(a stale marker is ignored by that reader). Checked after the usage check and before the database is opened: live marker
→ `send: <tag> not confirmed: run active (mode=<m>); try again after it ends`, exit 1, nothing written. No `portal:`
line on stdout.

#### 3. Sentence (DESIGN-GAP) and runbook

**File**: `src/core/run-notify-failure.ts` (`FRIDAY_SENTENCE["edition-uncertain"]`), `src/core/run-notify-failure.test.ts`,
`deploy/README.md` § 7 (paragraph „Niepotwierdzona wysyłka”)

**Intent**: the owner learns the list must be started after a confirm or a manual resend.

**Contract**: the sentence keeps its text and appends „ Po `send --confirm` albo ręcznym `send` uruchom listę w ciągu
36 h: `systemctl start ai-digest-newsletter.service` (runbook § 15).” with a `// DESIGN-GAP` comment. Runbook § 7:
„wpisuje `sent_at` równe `send_started_at`” → the confirm time; „Wydanie potwierdzone liczy się od `send_started_at`…”
→ counts from the confirm, the 09:15 check names a forgotten list (`newsletter-missing`) within 36 h; the run-active
refusal replaces „uruchamiaj tylko wtedy…” as the guard (the sentence stays as advice).

### Success Criteria:

#### Automated Verification:

- `run-send.test.ts` (temp stores, fixed clock): an uncertain edition confirmed 40 h after its `send_started_at` → `sent_at` of the edition and of the week row both equal the injected confirm time, `send_started_at` unchanged, the confirm line prints that time and is followed by the list hint line, exit 0, no transport created; the week-row-only uncertain edition and a legacy week likewise get the confirm time; a live run-active marker (seam) → the refusal line, exit 1, no row changed; a stale or absent marker → confirmed; existing refusal rows (`not uncertain`, usage, bare week with editions) unchanged.
- `run-check-sent.test.ts` „check-sent after send --confirm”: expects `sent at <confirm time>`.
- `check.test.ts`: an edition whose `send_started_at` is 40 h old but confirmed 1 h ago, with confirmed subscribers and no sends store → `result=missing` exit 1 (not `stale`); `deliver.test.ts`: the same edition is delivered, not `skipped reason=stale`.
- `run-notify-failure.test.ts`: the `edition-uncertain` mail carries the list hint; the FRIDAY_SENTENCE key-equality test still green.
- Deliberate breaks, each red then restored, meta-check in handoff §3: write `new Date(at)` from `send_started_at` again (the confirm-time row and the `check.test.ts` missing row go red); drop the run-active guard (the refusal row goes red); confirm the run-active seam row does not pass merely because the database open fails (meta-check: the row asserts rows unchanged AND the refusal text).
- Gate: lint, typecheck, Vitest baseline (267 files / 5372 tests at `f185e03`, re-measured on the branch) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 1 `[human-review]`: `send --confirm` writes `sent_at` = the confirm time (late list delivery instead of a silent skip). This reverses decision 4 of `audit-batch-2026-12` and supersedes its unticked row 2.6 — blocks: none
- [human] DESIGN-GAP: accept the list hint appended to `FRIDAY_SENTENCE["edition-uncertain"]` — blocks: none
- [reviewer] Runbook § 7 says `sent_at` = confirm time, the 36 h window from the confirm and the run-active refusal; no sentence still claims `send_started_at`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Partial list (`result=partial`)

Driver: tdd
Driver why: the per-subscriber reads and the `partial` word are absent and fake-store `check.test.ts` and fake-docker wrapper rows can lead red.
Full e2e in phase gate: no

### Overview

OB-434, follow-up `audit-batch-2026-12` #8 (first and third parts). **Engine image affected: yes. `deploy/` affected:
yes** (wrapper ERE copy and check reason; reaches the server only through the reinstall).

### Changes Required:

#### 1. Store reads

**File**: `src/core/db/newsletter.ts`, `src/core/db/newsletter-sends.ts`, their tests

**Intent**: the check needs who the edition was for and each one's delivery state, without printing or storing tokens.

**Contract**: `confirmedTokensAtOrBefore(db, atIso): string[]` (same predicate as `confirmedCountAtOrBefore`, returns
unsubscribe tokens); `deliveryStates(db, edition): Map<string, "started" | "sent" | "rejected">` keyed by
`subscriber_key`. Both read-only, used inside the existing `withNewsletterRead`/`withNewsletterSendsRead` passes.

#### 2. `runCheck` classification

**File**: `src/core/newsletter/check.ts`, `src/core/newsletter/check.test.ts`, `src/core/run-newsletter.test.ts`

**Intent**: a list stopped mid-run, or one with uncertain rows, must not read `ok`.

**Contract**: expected keys = `subscriberKey(t)` for the tokens above (hashed in memory, never printed); `confirmed=` stays
their count, `rows=` stays all rows of the edition. Order: rows = 0 → `missing` (unchanged); any expected key with no
row → `result=partial reason=left`; else any expected key whose row is `started` → `result=partial reason=started`;
else `ok`. Exit 1 for `partial`. Rows of people not expected (unsubscribed since, confirmed after `sent_at`) are ignored.
Line grammar unchanged apart from the new word.

#### 3. Wrapper and fixtures

**File**: `deploy/engine-line-fixtures.ts` (`NEWSLETTER_CHECK_ERE`), `deploy/systemd/ai-digest-run.sh` (copy,
`mode_check`, the `check_alerts` comment), `deploy/systemd/ai-digest-run.test.ts`

**Intent**: the 09:15 check alarms a partial list like a missing one.

**Contract**: result group `(ok|missing|partial|skipped)`, result still capture group 2; `mode_check`:
`partial` → `check_fail newsletter-partial` beside `newsletter-missing`; `WORST` save/restore unchanged.

#### 4. Sentences (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` (`CHECK_SENTENCE`, `INTRO["ai-digest-newsletter.service"]`), its test

**Intent**: the owner learns what partial means and that the automatic retry exists only after the 06:00 list.

**Contract**: `CHECK_SENTENCE["newsletter-partial"]`: „Wysyłka listy dla wydania z ostatnich 36 h nie objęła wszystkich
potwierdzonych subskrybentów (`newsletter_check=partial reason=left`) albo ma niepotwierdzone doręczenia
(`reason=started`) — przy `left` uruchom `systemctl start ai-digest-newsletter.service` (wznowi od brakujących), przy
`started` sprawdź linię `run: mode=newsletter detail started=` w `ssh ad-ops runs` (runbook § 15).” INTRO: „…następne
uruchomienie wznowi wysyłkę: po liście z 06:00 ponowi ją przebieg 07:30, w każdym innym wypadku uruchom `systemctl start
ai-digest-newsletter.service` w ciągu 36 h od wysłania wydania.” Both with `// DESIGN-GAP`.

#### 5. Sends-store head word (follow-up #8)

**File**: `src/core/portal/journal-emitters-scan.test.ts` (`STATE_WORDS`, `TEMPLATES`)

**Intent**: `newsletter_sends_db=error` stops being an unnamed failure word.

**Contract**: a `TEMPLATES` row (`core/db/newsletter-sends.ts`, needle `newsletter_sends_db=error`, `counted: false`) with
a `STATE_WORDS` reason: only the engine CLI `newsletter check`/`send` reach it, never the portal journal; its visible form
is `newsletter_check=unavailable` on the 09:15 check line and `stopped=store` on the list run. No ERE change.

#### 6. Runbook

**File**: `deploy/README.md` § 15 (list check paragraph)

**Contract**: `newsletter_check=partial`, `reason=left|started`, the reason `newsletter-partial` and what to do.

### Success Criteria:

#### Automated Verification:

- `newsletter.test.ts` / `newsletter-sends.test.ts`: `confirmedTokensAtOrBefore` excludes unsubscribed and later-confirmed rows; `deliveryStates` returns one entry per key with its state.
- `check.test.ts` / `run-newsletter.test.ts`: 2 expected, both `sent` → `ok`; 2 expected, one `sent` + one `rejected` → `ok`; 2 expected, one row → `partial reason=left` exit 1; 2 expected, one `started` → `partial reason=started` exit 1; a row for a subscriber unsubscribed since and a subscriber confirmed after `sent_at` without a row → `ok`; rows 0 → `missing` unchanged; no token or address in any output.
- `ai-digest-run.test.ts` (fake docker): a stubbed `partial reason=left` line → `run: mode=check newsletter_check=partial` and `reasons=…newsletter-partial`; `ok`/`skipped`/`missing` rows unchanged; the fixture/wrapper `NEWSLETTER_CHECK_ERE` equality green; the real `partial` line from `check.ts` matches the ERE; the CHECK_SENTENCE literal-word test green.
- `run-notify-failure.test.ts`: a check mail with `newsletter-partial` carries the sentence; the newsletter failure mail carries the new INTRO.
- `journal-emitters-scan.test.ts` green with the new row.
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: compare totals (`rows >= confirmed`) instead of keys (the unsubscribed-since row goes red: proves the key comparison, not the count); treat `started` as finished (the `reason=started` row goes red); drop `partial` from the wrapper ERE copy only (the equality test goes red); remove the `check_fail newsletter-partial` while keeping the sentence (the literal-word test goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Decision 2 `[human-review]`: accept the new 09:15 check reason `newsletter-partial`, alarming on `reason=left` and on `reason=started` (uncertain rows, bounded by the 36 h window) — blocks: none
- [human] DESIGN-GAP: accept `CHECK_SENTENCE["newsletter-partial"]` and the rewritten `INTRO["ai-digest-newsletter.service"]` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: `demo_db` in the ops triple and the owner views

Driver: tdd
Driver why: every surface lacks the demo store and the shared readiness fixtures plus a new enumerating test can go red before the shell and props change.
Full e2e in phase gate: yes

### Overview

OB-436, the demo part of follow-up `audit-batch-2026-12` #2 (OB-401). **Engine image affected: yes** (props logging).
**`deploy/` affected: yes** (wrapper, `ad-ops-root`; `scripts/prod-verify.sh` runs locally).

### Changes Required:

#### 1. Fixtures and the enumerating test (red first)

**File**: `deploy/readiness-fixtures.ts`, new `deploy/readiness-names.test.ts` (inside the existing Vitest glob
`deploy/**`; the gate command is unchanged)

**Intent**: one seam binds the two shell parsers to the demo word, and a test fails whenever a readiness store name is
missing from a surface (audit root cause 3).

**Contract**: `ReadinessFixture.demo?: string` (absent = `unknown`); the frozen row is renamed „demo-account: a
`demo_db=SQLITE_CORRUPT` line alarms `demo-db`” with `checkReasons: ["demo-db"]`, `demo: "SQLITE_CORRUPT"`; new rows:
`demo_db=absent` → `demo: "absent"`, no reason; `demo_db=DB_TOO_OLD` → quiet; an older image with no `demo_db=` line →
`unknown`, no reason (the rollback proof of the new `deploy/`). The enumerating test reads the names from
`readiness.ts` (`/line\("([a-z]+_db)"/g`) and asserts, per name, that the wrapper text holds `<name>=*` and
`PORTAL_<NAME>`, a `run: mode=check` echo carrying `<name>=$PORTAL_<NAME>` and an alarm arm `check_fail <name with `-`
for `_`>` (plan review F1: the audit's root cause is a store missing from the check line and the alarm, not only from the
parser), `ad-ops-root` holds `<name>=*` and `echo "portal_<name>=`, and `prod-verify.sh` names `portal_<name>`
in a key array. Any name that legitimately misses a surface goes into an explicit exception list with a reason.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` (`portal_ready` case, `portal_line` and `mode_check` resets, check lines,
alarm block, `portal_lost_store`), `deploy/systemd/ai-digest-run.test.ts`

**Contract**: `demo_db=*` joins the informational case → `PORTAL_DEMO_DB`; reset to `unknown` everywhere
`PORTAL_EDITIONS_DB` is; a separate line `run: mode=check demo_db=$PORTAL_DEMO_DB` right after the four-field M-3 line,
under the same `ready != unknown` condition (the four-field line stays byte-identical);
`case "$PORTAL_DEMO_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail demo-db ;; esac`;
`portal_lost_store demo "$PORTAL_DEMO_DB"` (stamp `demo-configured`, reason `demo-lost`), with the comment above it
naming demo beside guests and newsletter.

#### 3. `ad-ops-root` status

**File**: `deploy/ops/ad-ops-root` (`portal_state`, `portal_ready`), `deploy/ops/ad-ops.test.ts`

**Contract**: `demo_db` local (default and `unknown` reset), the case arm, `echo "portal_demo_db=$demo_db"` after
`portal_editions_db=`; the test asserts `portal_landing=` directly after `portal_demo_db=` and the fixture loop compares
`portal_demo_db=` with `f.demo ?? "unknown"`. Blast radius (plan review F4): every hard-coded status sequence in
`deploy/ops/ad-ops.test.ts` (`PORTAL_NONE`, the `portal=disabled|not-found|other` and `ready=unknown` sequences,
`M3_UNKNOWN`/`M3_UNKNOWN_KEYS` users) gains `portal_demo_db=unknown` before `portal_landing=`; the M-3 helpers stay four keys.

#### 4. `prod-verify.sh`

**File**: `scripts/prod-verify.sh`, `scripts/prod-verify.test.ts`

**Contract**: after the M-3 group, its own group over `dkeys=(portal_demo_db)` with the same `chat_class` rule and its own
notice `prod-verify: portal_demo_db missing (ad-ops-root not reinstalled yet); demo store not checked`; `M3_KEYS` and
`M3_MISSING_NOTICE` unchanged. Rows: missing → that notice only, exit unchanged; `ok|absent|DB_TOO_OLD` quiet;
`DB_TOO_NEW` a notice; a fault word exit 1; a file-system word exit 3 with `EXTERNAL:`.

#### 5. Owner-side lines

**File**: `src/app/dashboard/demo-tile.tsx` (`demoTileFor`), `src/app/guests/guests-props.ts` (`contactsProps`), their
tests (`src/app/dashboard/dashboard.demo-props.test.ts`, `src/app/guests/guests-props.demo-props.test.ts`, or a sibling
test file beside each), `src/core/portal/journal-emitters-scan.test.ts` (`TEMPLATES`)

**Intent**: the „Niedostępne”/„Silnik pracuje” states leave one journal line (pattern `subscribersView`).

**Contract**: for the owner only, a `busy` or `unavailable` read logs `portalLog(\`demo_db=${state}\`)` (an optional
`LogDeps` parameter for tests); no line for `ok|absent` and nothing for other roles (the store is not read for them).
`TEMPLATES` rows: `portal: demo_db=unavailable` counted (already in `fault`), `portal: demo_db=busy` not counted, reason
in `STATE_WORDS` (a busy store is a state, OB-446's rule). No rendered change.

#### 6. Sentence (DESIGN-GAP) and runbook

**File**: `src/core/run-notify-failure.ts` (`CHECK_SENTENCE["demo-db"]`), its test, `deploy/README.md` § 16

**Contract**: „Magazyn kontaktów demo (root/data/demo.db) jest nieczytelny albo ma wersję spoza obrazu
(`run: mode=check demo_db=<słowo>`): wejścia demo i „Kontakty demo” nie działają — sprawdź `ssh ad-ops status`
(`portal_demo_db=`) i runbook § 16.” with `// DESIGN-GAP`. No `demo-lost` key. Runbook § 16: the new check line, the
reasons `demo-db` and `demo-lost`, the stamp `demo-configured` and how to remove it after a deliberate reset,
`portal_demo_db=` in the status key list, the new `prod-verify.sh` notice; runbook § 17 (restore): `demo.db` is not in
the snapshot (D16), so after a restore of `root/data` the next check alarms `demo-lost` by design (the contacts are gone) —
the owner removes `/opt/ai-digest/demo-configured` once he accepts the loss (plan review F3).

### Success Criteria:

#### Automated Verification:

- `readiness-names.test.ts`: green with all nine names; red before the wrapper/`ad-ops-root`/`prod-verify.sh` edits (observed in the red step).
- `ai-digest-run.test.ts` (fixture loop + rows): the flipped fixture → `run: mode=check demo_db=SQLITE_CORRUPT` and `reasons=…demo-db`; `absent`/`DB_TOO_OLD`/no line → no reason (`unknown` printed for no line); the four-field M-3 line byte-identical in every row; unknown readiness → no `demo_db=` line; a stamped `demo-configured` with `demo_db=absent` → `demo-lost`; `ok` writes the stamp; `unknown` leaves it.
- `ad-ops.test.ts`: the fixture loop prints `portal_demo_db=<f.demo ?? unknown>`; `portal_landing=` directly follows `portal_demo_db=`; unknown readiness → `portal_demo_db=unknown`.
- `prod-verify.test.ts`: the five demo rows above; the M-3 rows and their single notice unchanged.
- `demo-tile` / `guests-props` tests: owner + `busy` → one `demo_db=busy` line; owner + `unavailable` → `demo_db=unavailable`; owner + `ok`/`absent` → no line; demo/guest roles → no read, no line; `journal-emitters-scan.test.ts` green with the new rows.
- `run-notify-failure.test.ts`: a check mail with `demo-db` carries the sentence; the literal-word test green.
- `install-ops.test.sh` → `ALL PASSED`; shellcheck clean.
- Deliberate breaks, each red then restored, meta-check in handoff §3: drop `demo_db=*` from the `ad-ops-root` case only (the enumerating test and the `ad-ops` fixture loop go red, the wrapper rows stay green: proves the two parsers are checked separately); append `demo_db=` to the four-field line instead of its own line (the byte-identical row goes red); put `portal_demo_db` into `mkeys` (the M-3 missing-notice row goes red on an old status); log `demo_db=error` for busy (the props row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E `pnpm exec playwright test` (baseline 153 passed, ports 3102/3103 free first; no retry-only pass, lesson).

#### Manual Verification:

- [human] Decision 3 `[human-review]`: accept the new 09:15 check reasons `demo-db` and `demo-lost` (stamp `demo-configured`, written on the first `ok` after the first demo link request) — blocks: none
- [human] DESIGN-GAP: accept `CHECK_SENTENCE["demo-db"]` — blocks: none
- [reviewer] Runbook § 16 lists `run: mode=check demo_db=`, `portal_demo_db=`, both reasons, the stamp and the new `prod-verify.sh` notice

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Lost demo link in `door_failed=`, docs, follow-ups and seam sweep

Driver: tdd
Driver why: the `doorFailed`/`fault` seam rows for the demo lines are absent and can go red before the ERE and its wrapper copy change.
Full e2e in phase gate: no

### Overview

OB-437, follow-up `2026-12-04-demo-account` #7, the docs of every phase, closures with evidence, the seam sweep.
**Engine image affected: yes** (fixture module only; the clause). **`deploy/` affected: yes** (the wrapper's ERE copies).

### Changes Required:

#### 1. Daily EREs

**File**: `deploy/engine-line-fixtures.ts` (`PORTAL_ERROR_EREs.doorFailed`, `.fault`), `deploy/systemd/ai-digest-run.sh`
(`portal_errors_line` copies), `src/core/portal/journal-seam.test.ts`

**Intent**: a demo link lost after the visitor saw „sent” alarms at threshold 1; an owner-side refusal of the sample
counts as a fault.

**Contract**: `doorFailed` gains `|demo_request=failed` (never `rejected|capped|unavailable`); `fault` gains
`demo_sample=refused reason=(config|file|compose)`. Seam rows: positive `demo_request=failed stage=conn | Error
ECONNREFUSED` for `doorFailed`, negatives `demo_request=rejected smtp=550`, `demo_request=capped reason=global`;
positives `demo_sample=refused reason=config|file|compose` for `fault`, negatives `demo_sample=refused reason=session`
(an ended session, the visitor's state) and `demo_sample=capped reason=contact`. The fixture/wrapper equality loop stays green.

#### 2. Clause (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` (`DOOR_FAILED_CLAUSE`), its test

**Contract**: the clause gains „, link demo mógł nie dotrzeć (`demo_request=failed`; odwiedzający widział potwierdzenie)”
in its list of causes, rest unchanged, `// DESIGN-GAP`.

#### 3. Docs

**File**: `AGENTS.md` (bullets „Demo account”, „Observability words”, „Audit batch 2026-12”, „Error counting”, commands
`send --confirm` and `newsletter check`), `deploy/README.md` § 16 (daily counters)

**Contract**: `send --confirm` writes the confirm time, refuses on a live run marker, prints the list line;
`newsletter: check … result=<ok|missing|partial|skipped>`, `edition=<label|none>` (follow-up #8 part 3);
`newsletter-partial`; the `demo_db=` check line, `portal_demo_db=`, `demo-db`/`demo-lost`, `demo-configured`, the demo
`prod-verify.sh` group, `readiness-names.test.ts`; `door_failed=` names `demo_request=failed`; `faults=` names
`demo_sample=refused reason=config|file|compose`.

#### 4. Follow-ups and seam sweep

**File**: `context/changes/audit-165-newsletter-demo-fixes/follow-ups/review-fixes.md` (new), the touched code

**Intent**: close what this change fired, record what it did not, leave no copy out of step.

**Contract**: closures with evidence: `audit-batch-2026-12` #7 (phase 1), #8 parts 1 and 3 (phases 2, 4; part 2
`portal_url_line` stays, trigger kept), #2 demo part (phase 3); `2026-12-04-demo-account` #7 (this phase);
`2026-11-17-audit-fixes-ob158` and `2026-11-13-portal-login-readiness` „db-offsite-backup #4 still open” (both already
met: `ad-ops-root` `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`); `2026-11-29-audit-m3-fixes`
re-armed „landing-gates F10” (Trigger: next edit of `portal_state`, fired by phase 3; already met: `portal_state` calls
`portal_landing` only when `ready` is `yes|no`, comment `landing-gates F10`); `2026-11-13-portal-login-readiness` „Two
readiness parsers kept in step by hand” (not fired — the body format is unchanged — but `readiness-names.test.ts` now binds
the store names; record as addressed, plan review F2); `2026-11-26-summarise-failure-visibility` #4 (already met: `ADVISORY_SENTENCE["verdict-skew"]` ends with
„⭐ Wybór automatyczny”). Out-of-scope #165 findings each get an entry with `Trigger:`. Sweep greps (results in handoff
§3): `NEWSLETTER_CHECK_ERE`/`PORTAL_ERROR_EREs` copies equal; every `CHECK_SENTENCE` key a literal `check_fail`;
`PORTAL_DEMO_DB` resets beside every `PORTAL_EDITIONS_DB` reset; no comment still says `sent_at = send_started_at`,
„ponowienie 07:30” or „ignored by the parsers” for demo; no duplicated token-hash helper.

### Success Criteria:

#### Automated Verification:

- `journal-seam.test.ts`: the new positive and negative rows; the wrapper/fixture equality loop green.
- `run-notify-failure.test.ts`: the daily mail's D clause names the demo link.
- `install-ops.test.sh` → `ALL PASSED`; shellcheck clean.
- Seam-sweep greps and their results recorded in handoff §3.
- Deliberate breaks, each red then restored, meta-check in handoff §3: add `demo_request=failed` to the fixture only (the equality loop goes red); add `rejected` to the `doorFailed` alternative (the negative row goes red); put `demo_sample=refused` without the reason restriction into `fault` (the `reason=session` negative row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] DESIGN-GAP: accept the new `DOOR_FAILED_CLAUSE` — blocks: none
- [reviewer] Seam sweep: no stale comment, sentence, ERE copy or key order left by phases 1–3; `AGENTS.md` and `deploy/README.md` match the code for every new word; follow-ups file closes and records as listed
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  267 passed (267)` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db gate`, expected 267 + the new test files of this change
- [reviewer] (CI at ship) ci-local ops-check: installer container test and shellcheck — line `ALL PASSED` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db ops-check`
- [reviewer] (CI at ship) ci-local e2e: the whole Playwright suite — regex `[0-9]+ passed \(`, line `153 passed (3.4m)` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db e2e`, no `flaky` line
- [human] Post-ship: the run's `DEPLOY_CMD` (deploy, then `scripts/prod-reinstall-local.sh <sha>`) lands in one sitting outside Tuesday 2026-12-08 05:00–09:15, the Friday window and the 15 min before 03:30/05:00/09:15; the owner acts only on a reported refusal — blocks: none
- [human] Post-ship: the first 09:15 check after the reinstall shows in `ssh ad-ops runs` `run: mode=check demo_db=absent` and `newsletter_check=skipped` (or `ok`), `alert=no` unless another reason is named; `ssh ad-ops status` shows `portal_demo_db=absent` — blocks: none
- [human] Post-ship: the owner sets `PORTAL_DEMO=1` only after the reinstall; after the first demo link request the next check prints `demo_db=ok` and writes `demo-configured` — blocks: none

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Engine: `runConfirm` confirm time, run-active refusal, hint line; `runCheck` `partial` branches; the store reads; the
  check/deliver window from the confirm.
- Wrapper (fake docker/systemctl): `newsletter_check=partial`, the `demo_db=` check line, `demo-db`/`demo-lost`, fixture
  equality; `ad-ops-root` key order; `prod-verify.sh` demo group; the enumerating test.
- Props: owner-only `demo_db=` lines. Notify: sentences per reason, INTRO, D clause. Seam: `doorFailed`/`fault` rows.

### Integration Tests:

- Installer container test and shellcheck in phases 2, 3, 4; full Playwright suite in phase 3; impl-review and ci-local
  run the whole suite with `CI=true`.

### Manual Testing Steps:

1. Owner accepts the `[human-review]` decisions and the DESIGN-GAP sentences (rows in phases 1–4).
2. Post-ship deploy plus reinstall, first check line, then opening the demo door (phase 4 rows).

## Performance Considerations

The check hashes at most 50 tokens and reads at most 50 delivery rows once a day. The props log only on a degraded read
(the portal's dedup applies).

## Migration Notes

None. `editions.sent_at`, `send_started_at`, the week row, `deliveries` and `subscribers` already exist; no track
changes. A rollback to the previous image is safe (combination table above). `deploy/` reaches the server only through
`scripts/prod-reinstall-local.sh <sha>` after the deploy.

## References

- Research: `context/changes/audit-165-newsletter-demo-fixes/research.md`
- Change identity, claims and follow-up table: `context/changes/audit-165-newsletter-demo-fixes/change.md`
- Audit: `context/audits/observability/2026-12-05_manual-send-and-list-demo-account.md` (PR #165 head branch)
- Reversed decision: `context/archive/2026-12-04-audit-batch-2026-12/plan.md` decision 4, row 2.6
- Follow-ups: `context/archive/2026-12-04-audit-batch-2026-12/follow-ups/review-fixes.md` (#2, #7, #8),
  `context/archive/2026-12-04-demo-account/follow-ups/review-fixes.md` (#7, #8)
- Format: `context/archive/2026-12-04-audit-batch-2026-12/plan.md`
- Code: `src/core/run-send.ts` `runConfirm`; `src/core/newsletter/check.ts` `runCheck`; `src/core/newsletter/deliver.ts`;
  `src/core/db/newsletter.ts`, `newsletter-sends.ts`; `src/core/status/run-active.ts` `runActiveMarker`;
  `src/core/portal/readiness.ts`; `deploy/systemd/ai-digest-run.sh` `check_alerts`, `mode_check`, `portal_ready`,
  `portal_line`, `portal_lost_store`, `portal_errors_line`; `deploy/ops/ad-ops-root` `portal_state`, `portal_ready`;
  `scripts/prod-verify.sh`; `deploy/engine-line-fixtures.ts`; `deploy/readiness-fixtures.ts`;
  `src/core/run-notify-failure.ts`; `src/app/dashboard/demo-tile.tsx`; `src/app/guests/guests-props.ts`

## Known risks

- A confirm stays possible after the window for the list has a business meaning (a very late confirm now sends the list
  late rather than never); that is decision 1, the owner's to accept.
- `reason=started` can alarm for up to two checks after an uncertain delivery that did arrive; the line tells the owner
  to look at `detail started=`; no automatic resend (OB-421 holds the row).
- A manual list run in progress at 09:15 can read `partial reason=started` transiently once.
- `demo-lost` relies on the check's stamp; after a deliberate reset of `demo.db` the owner removes
  `/opt/ai-digest/demo-configured` (runbook § 16), as for guests and newsletter.
- Between deploy and reinstall `prod-verify.sh` prints the demo missing notice once; expected.
- The confirm's list hint holds only while the confirmed edition is the newest sent label (`latestSent` orders by label):
  a late confirm of an older edition (a Tuesday edition confirmed after Friday's was sent) never reaches the list and the
  check reads the newer edition. Accepted: the list carries the newest edition by design (plan review F5).
- After a restore of `root/data` (no `demo.db` in the snapshot, D16) the check alarms `demo-lost` until the owner removes
  the stamp; intended (runbook § 17, plan review F3).
- Phase 3 is the largest phase (five surfaces + full E2E); if one agent cannot finish it, split shell (wrapper,
  `ad-ops-root`, `prod-verify.sh`, fixtures, names test) from props + sentence, both before phase 4 (decision 7, F6).

## Autonomous decisions

1. **OB-433 → `sent_at` = confirm time, no migration** (research § 1, research handoff decision 1) `[human-review]`:
   reverses decision 4 of `audit-batch-2026-12` (it rejected `now` because an old edition could reach the list on a later
   start; research shows the list only mails the newest label, where late beats never). Rejected: (c) `newsletter send
   <label>` override (the check would still print a silent `stale`), (b) another anchor (no such marker), a column
   (`DB_TOO_NEW` rollback hazard). Would change: the owner preferring a silent skip over a late list.
2. **OB-434 → per-subscriber key comparison, `partial reason=left|started`, both alarm** `[human-review]`: a new check
   reason. Rejected: comparing totals (false alarms after unsubscribes); counts on the line (the reason word suffices and
   keeps the ERE tail). Would change: the owner not wanting an alarm for uncertain rows → alarm on `left` only.
3. **OB-436 → mirror `newsletter_db` with an own check line and an own `prod-verify.sh` group, plus the enumerating test
   and props logging** `[human-review]` for the new reasons `demo-db`, `demo-lost`. Rejected: one combined line (breaks
   the pinned four-field line), adding to `mkeys` (an un-reinstalled `ad-ops-root` would mute the M-3 group), logging in
   `operations.ts` (fires follow-up #8). Would change: plan review preferring one combined line.
4. **demo-account #7 → `fault`, not `door_failed`**: the visitor saw the refusal; nothing was lost silently. Would change:
   the owner wanting threshold 1 for it.
5. **`newsletter_sends_db=error` → a `STATE_WORDS`/`TEMPLATES` entry, no ERE**: only the engine CLI reaches it, and its
   visible form is the check word. Would change: a portal reader of `newsletter-sends.db` appearing.
6. **Run-active refusal exits 1 with a fixed line, checked before the database opens**: same class as `not uncertain`
   (a refusal the owner retries). Would change: a wrapper parser wanting exit 2.
7. **Four phases, not five**: research's phases 4 (OB-437) and 5 (docs) merged — each phase pays a full gate, and the
   docs belong to the last phase's seam sweep. Phase 3 alone runs the full E2E (page props). Would change: phase 3
   proving too large for one agent (split shell from props, both before phase 4).
8. **The skill's interview decided in place** (contract rule 1): complexity MEDIUM, zero questions (change.md, research and
   the step prompt settle every choice; product reversals tagged above); the phase structure approved as written. No
   roadmap edit (`roadmap.md` has no item with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Confirm time and the list after a confirmed send

#### Automated

- [x] 1.1 `run-send.test.ts` (temp stores, fixed clock): an uncertain edition confirmed 40 h after its `send_started_at` → `sent_at` of the edition and of the week row both equal the injected confirm time, `send_started_at` unchanged, the confirm line prints that time and is followed by the list hint line, exit 0, no transport created; the week-row-only uncertain edition and a legacy week likewise get the confirm time; a live run-active marker (seam) → the refusal line, exit 1, no row changed; a stale or absent marker → confirmed; existing refusal rows (`not uncertain`, usage, bare week with editions) unchanged. — b2c0d80b
- [x] 1.2 `run-check-sent.test.ts` „check-sent after send --confirm”: expects `sent at <confirm time>`. — b2c0d80b
- [x] 1.3 `check.test.ts`: an edition whose `send_started_at` is 40 h old but confirmed 1 h ago, with confirmed subscribers and no sends store → `result=missing` exit 1 (not `stale`); `deliver.test.ts`: the same edition is delivered, not `skipped reason=stale`. — b2c0d80b
- [x] 1.4 `run-notify-failure.test.ts`: the `edition-uncertain` mail carries the list hint; the FRIDAY_SENTENCE key-equality test still green. — b2c0d80b
- [x] 1.5 Deliberate breaks, each red then restored, meta-check in handoff §3: write `new Date(at)` from `send_started_at` again (the confirm-time row and the `check.test.ts` missing row go red); drop the run-active guard (the refusal row goes red); confirm the run-active seam row does not pass merely because the database open fails (meta-check: the row asserts rows unchanged AND the refusal text). — b2c0d80b (partial: the `check.test.ts` missing row stays green under the first break, it seeds `sent_at` directly; the break went red on 4 `run-send.test.ts` rows, the guard break on 2)
- [x] 1.6 Gate: lint, typecheck, Vitest baseline (267 files / 5372 tests at `f185e03`, re-measured on the branch) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — b2c0d80b

#### Manual

- [x] 1.7 [human] Decision 1 `[human-review]`: `send --confirm` writes `sent_at` = the confirm time (late list delivery instead of a silent skip). This reverses decision 4 of `audit-batch-2026-12` and supersedes its unticked row 2.6 — blocks: none — decyzja właściciela 2026-12-06: przyjęte (sent_at = czas potwierdzenia)
- [x] 1.8 [human] DESIGN-GAP: accept the list hint appended to `FRIDAY_SENTENCE["edition-uncertain"]` — blocks: none — decyzja właściciela 2026-12-06: zdanie przyjęte bez zmian
- [x] 1.9 [reviewer] Runbook § 7 says `sent_at` = confirm time, the 36 h window from the confirm and the run-active refusal; no sentence still claims `send_started_at` — reviewed 93d395d0 (fixes in the impl-review commit: F1, F3, F4)

### Phase 2: Partial list (`result=partial`)

#### Automated

- [x] 2.1 `newsletter.test.ts` / `newsletter-sends.test.ts`: `confirmedTokensAtOrBefore` excludes unsubscribed and later-confirmed rows; `deliveryStates` returns one entry per key with its state. — ee4ce156
- [x] 2.2 `check.test.ts` / `run-newsletter.test.ts`: 2 expected, both `sent` → `ok`; 2 expected, one `sent` + one `rejected` → `ok`; 2 expected, one row → `partial reason=left` exit 1; 2 expected, one `started` → `partial reason=started` exit 1; a row for a subscriber unsubscribed since and a subscriber confirmed after `sent_at` without a row → `ok`; rows 0 → `missing` unchanged; no token or address in any output. — ee4ce156
- [x] 2.3 `ai-digest-run.test.ts` (fake docker): a stubbed `partial reason=left` line → `run: mode=check newsletter_check=partial` and `reasons=…newsletter-partial`; `ok`/`skipped`/`missing` rows unchanged; the fixture/wrapper `NEWSLETTER_CHECK_ERE` equality green; the real `partial` line from `check.ts` matches the ERE; the CHECK_SENTENCE literal-word test green. — ee4ce156
- [x] 2.4 `run-notify-failure.test.ts`: a check mail with `newsletter-partial` carries the sentence; the newsletter failure mail carries the new INTRO. — ee4ce156
- [x] 2.5 `journal-emitters-scan.test.ts` green with the new row. — ee4ce156
- [x] 2.6 `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — ee4ce156
- [x] 2.7 Deliberate breaks, each red then restored, meta-check in handoff §3: compare totals (`rows >= confirmed`) instead of keys (the unsubscribed-since row goes red: proves the key comparison, not the count); treat `started` as finished (the `reason=started` row goes red); drop `partial` from the wrapper ERE copy only (the equality test goes red); remove the `check_fail newsletter-partial` while keeping the sentence (the literal-word test goes red). — ee4ce156
- [x] 2.8 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — ee4ce156

#### Manual

- [x] 2.9 [human] Decision 2 `[human-review]`: accept the new 09:15 check reason `newsletter-partial`, alarming on `reason=left` and on `reason=started` (uncertain rows, bounded by the 36 h window) — blocks: none — decyzja właściciela 2026-12-06: przyjęte (alarm przy każdym braku)
- [x] 2.10 [human] DESIGN-GAP: accept `CHECK_SENTENCE["newsletter-partial"]` and the rewritten `INTRO["ai-digest-newsletter.service"]` — blocks: none — decyzja właściciela 2026-12-06: zdanie i wstęp maila przyjęte bez zmian

### Phase 3: `demo_db` in the ops triple and the owner views

#### Automated

- [x] 3.1 `readiness-names.test.ts`: green with all nine names; red before the wrapper/`ad-ops-root`/`prod-verify.sh` edits (observed in the red step). — 2c63b8b9
- [x] 3.2 `ai-digest-run.test.ts` (fixture loop + rows): the flipped fixture → `run: mode=check demo_db=SQLITE_CORRUPT` and `reasons=…demo-db`; `absent`/`DB_TOO_OLD`/no line → no reason (`unknown` printed for no line); the four-field M-3 line byte-identical in every row; unknown readiness → no `demo_db=` line; a stamped `demo-configured` with `demo_db=absent` → `demo-lost`; `ok` writes the stamp; `unknown` leaves it. — 2c63b8b9
- [x] 3.3 `ad-ops.test.ts`: the fixture loop prints `portal_demo_db=<f.demo ?? unknown>`; `portal_landing=` directly follows `portal_demo_db=`; unknown readiness → `portal_demo_db=unknown`. — 2c63b8b9
- [x] 3.4 `prod-verify.test.ts`: the five demo rows above; the M-3 rows and their single notice unchanged. — 2c63b8b9
- [x] 3.5 `demo-tile` / `guests-props` tests: owner + `busy` → one `demo_db=busy` line; owner + `unavailable` → `demo_db=unavailable`; owner + `ok`/`absent` → no line; demo/guest roles → no read, no line; `journal-emitters-scan.test.ts` green with the new rows. — 2c63b8b9
- [x] 3.6 `run-notify-failure.test.ts`: a check mail with `demo-db` carries the sentence; the literal-word test green. — 2c63b8b9
- [x] 3.7 `install-ops.test.sh` → `ALL PASSED`; shellcheck clean. — 2c63b8b9
- [x] 3.8 Deliberate breaks, each red then restored, meta-check in handoff §3: drop `demo_db=*` from the `ad-ops-root` case only (the enumerating test and the `ad-ops` fixture loop go red, the wrapper rows stay green: proves the two parsers are checked separately); append `demo_db=` to the four-field line instead of its own line (the byte-identical row goes red); put `portal_demo_db` into `mkeys` (the M-3 missing-notice row goes red on an old status); log `demo_db=error` for busy (the props row goes red). — 2c63b8b9
- [x] 3.9 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E `pnpm exec playwright test` (baseline 153 passed, ports 3102/3103 free first; no retry-only pass, lesson). — 2c63b8b9

#### Manual

- [x] 3.10 [human] Decision 3 `[human-review]`: accept the new 09:15 check reasons `demo-db` and `demo-lost` (stamp `demo-configured`, written on the first `ok` after the first demo link request) — blocks: none — decyzja właściciela 2026-12-06: przyjęte (demo-db i demo-lost jako alarmy)
- [x] 3.11 [human] DESIGN-GAP: accept `CHECK_SENTENCE["demo-db"]` — blocks: none — decyzja właściciela 2026-12-06: zdanie przyjęte bez zmian
- [x] 3.12 [reviewer] Runbook § 16 lists `run: mode=check demo_db=`, `portal_demo_db=`, both reasons, the stamp and the new `prod-verify.sh` notice — reviewed 93d395d0 (fixes in the impl-review commit: F1, F3, F4)

### Phase 4: Lost demo link in `door_failed=`, docs, follow-ups and seam sweep

#### Automated

- [x] 4.1 `journal-seam.test.ts`: the new positive and negative rows; the wrapper/fixture equality loop green. — 950eb054
- [x] 4.2 `run-notify-failure.test.ts`: the daily mail's D clause names the demo link. — 950eb054
- [x] 4.3 `install-ops.test.sh` → `ALL PASSED`; shellcheck clean. — 950eb054
- [x] 4.4 Seam-sweep greps and their results recorded in handoff §3. — 950eb054
- [x] 4.5 Deliberate breaks, each red then restored, meta-check in handoff §3: add `demo_request=failed` to the fixture only (the equality loop goes red); add `rejected` to the `doorFailed` alternative (the negative row goes red); put `demo_sample=refused` without the reason restriction into `fault` (the `reason=session` negative row goes red). — 950eb054
- [x] 4.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 950eb054

#### Manual

- [x] 4.7 [human] DESIGN-GAP: accept the new `DOOR_FAILED_CLAUSE` — blocks: none — decyzja właściciela 2026-12-06: zdanie przyjęte bez zmian
- [x] 4.8 [reviewer] Seam sweep: no stale comment, sentence, ERE copy or key order left by phases 1–3; `AGENTS.md` and `deploy/README.md` match the code for every new word; follow-ups file closes and records as listed — reviewed 93d395d0 (fixes in the impl-review commit: F1, F3, F4)
- [x] 4.9 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  267 passed (267)` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db gate`, expected 267 + the new test files of this change — CI ci-local@2d7c1b20
- [x] 4.10 [reviewer] (CI at ship) ci-local ops-check: installer container test and shellcheck — line `ALL PASSED` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db ops-check` — CI ci-local@2d7c1b20
- [x] 4.11 [reviewer] (CI at ship) ci-local e2e: the whole Playwright suite — regex `[0-9]+ passed \(`, line `153 passed (3.4m)` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db e2e`, no `flaky` line — CI ci-local@2d7c1b20
- [x] 4.12 [human] Post-ship: the run's `DEPLOY_CMD` (deploy, then `scripts/prod-reinstall-local.sh <sha>`) lands in one sitting outside Tuesday 2026-12-08 05:00–09:15, the Friday window and the 15 min before 03:30/05:00/09:15; the owner acts only on a reported refusal — blocks: none — decyzja właściciela 2026-12-06: zweryfikowane: wdrożenie i reinstalacja 1ab0cab w niedzielę 18:52 (drzewo d891640164c4), `prod-verify.sh` exit 0
- [ ] 4.13 [human] Post-ship: the first 09:15 check after the reinstall shows in `ssh ad-ops runs` `run: mode=check demo_db=absent` and `newsletter_check=skipped` (or `ok`), `alert=no` unless another reason is named; `ssh ad-ops status` shows `portal_demo_db=absent` — blocks: none
- [ ] 4.14 [human] Post-ship: the owner sets `PORTAL_DEMO=1` only after the reinstall; after the first demo link request the next check prints `demo_db=ok` and writes `demo-configured` — blocks: none
