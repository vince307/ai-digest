# audit-s09-fixes Implementation Plan

## Overview

Non-roadmap change `fix:audit-s09-fixes` (run `2026-12-01-audit-s09-fixes`, the run's only change). It fixes the
closing observability audit of S-09 (`2026-11-30_tester-request-form.md`) and the still-open findings of the verify
report on the same lines: OB-407 (high, a lost tester request never alarms; alarm side only), OB-408 with OB-386
(medium, an Origin mismatch closes both public forms silently), OB-389 (high, a restore hides a lost Tuesday edition),
OB-391 + OB-404 (the check and the fixture that read the orphan words), OB-396 (busy unsubscribe uncounted), OB-411 +
the open half of OB-402 (the `portal-errors` mail sentence names no door), follow-up 4 of the archived
`summarise-failure-visibility` (the `verdict-skew` sentence still calls the one-pick rule „planowana”) and the fired
follow-up 2 of `tester-request-form` (door helpers duplicated). Every fix is a journal word, an ERE, a daily field, a
pure rule over existing rows, a wrapper reason or a sentence: **no migration**, no visitor-facing copy change.

Inputs: `change.md` (scope table, owner constraints H-254, H-253, H-257/H-281…H-291, H-228, H-145, H-177, H-220),
`research.md` (proofs, seam map § 6, proposed phases), handoff § 5 (two QUESTIONs, decided below), the step prompt.
Lesson (`lessons.md`, the only entry): „accept a retry-only pass only for a known flaky with an open issue” — binds every
gate row that reads a test run (phase 1 full E2E, every `(CI at ship)` row).

## Current State Analysis

- `src/core/tester/door.ts` `handleTesterRequest`: a lost SMTP reply logs `tester_request=uncertain` and answers 202
  „Prośba wysłana”; a certain failure logs `failed` and answers 502. Both count only in the daily `faults=` (threshold
  3). `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` = `^portal: newsletter_unsubscribe=failed( |$)`,
  copied verbatim in `deploy/systemd/ai-digest-run.sh` `portal_errors_line` (`PORTAL_DOOR_FAILED_MAX=1`, thirteenth
  and last field `door_failed=`). `newsletter_unsubscribe=busy` (from `src/core/newsletter/door.ts` `handleDoor` →
  `doorLog`) is counted nowhere.
- `src/core/portal/public-form.ts` `originAllowed(header, publicUrl, { required })` returns `false` alike for an absent
  header, the literal `"null"` and a different origin; both required doors (`handleSubscribe`, `handleTesterRequest`)
  log `refused reason=origin` (403), a state no ERE counts.
- Fetch Standard (research § 2): a same-origin `fetch()` POST is mode `cors` and always carries the page's real
  `Origin`, even under Caddy's `Referrer-Policy no-referrer`; so an absent/`null` Origin on these two routes is never
  the landing page, and a present, different Origin is either the config case (`PORTAL_PUBLIC_URL` ≠ the address
  visitors use) or a script forging it.
- `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]` is one generic sentence;
  `ADVISORY_SENTENCE["verdict-skew"]` ends „osobna reguła gwarantująca jeden wybór jest planowana” although
  `digest-always-one-pick` shipped (#132). The daily alert's journal (`mode_alert` → `notify-failure` stdin) contains
  the `run: mode=daily portal_errors=…` line of the same invocation (research § 4), so a conditional clause can read it.
- `src/core/db/digests.ts` `createWeekMirror.sent` keeps the Tuesday `sent_at` in the week row on the Friday send
  (`run-send.ts` `sendOne` passes the fresh Friday edition's null `sentAt` as `ownPrevious`). A snapshot carries
  `ai-digest.db` but no `editions.db` and no `digest/<label>.md` (`src/core/run-backup.ts` `WEEK_FILE`), so after a
  restore `src/core/digest/edition.ts` `orphanedEditions(week, rows, files)` (needs `<week>-2.md`) returns 0 and the
  week reads as a legacy week sent: the Friday edition is silently never built.
- The wrapper greps `by=week orphaned=` only in `friday_alerts`; `mode_check` maps the orphan exit of `check-sent` to
  `check-sent[-previous]-exit1`, and `check_previous` prints „previous week not sent” (OB-391).
  `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` carries `send: week=… edition=…-5 … orphaned=1`, a line `send`
  cannot print (its orphan path is week-keyed, no ` edition=`; OB-404).
- `src/core/tester/door.ts` and `src/core/newsletter/door.ts` each define `NO_STORE`, `JSON_TYPE`, `answer` and the
  `202 {}` builder (the newsletter `answer` takes `extra` headers).

## Desired End State

- A tester request that may be lost (`tester_request=uncertain`) or certainly failed (`failed`), and an unsubscribe
  refused on a busy store (`newsletter_unsubscribe=busy`), each raise the advisory `portal-errors` on a single
  occurrence through the existing `door_failed=` field; the visitor copy is unchanged (H-254).
- Both required public doors log `refused reason=origin cause=<absent|null|mismatch>` (fixed words, never the header);
  the daily line gains a fourteenth and last field `origin_mismatch=<n>` counting only `cause=mismatch` on the two
  doors, threshold 1, advisory `portal-errors`; the `unknown` line stays exactly `run: mode=daily portal_errors=unknown`.
- The daily advisory mail says, when `door_failed=` or `origin_mismatch=` of the last daily line is above 0, which door
  lost a visitor's request or that `PORTAL_PUBLIC_URL` differs from the address visitors use; the `verdict-skew`
  sentence points at „⭐ Wybór automatyczny”.
- A week with no edition rows whose row `sent_at` lies Monday–Thursday (Warsaw) of its own ISO week is orphaned, file or
  no file, so after a restore `build-digest`, `send` and `check-sent` print `by=week orphaned=1` and exit 1; the check
  names it `edition-orphaned` (and `check_previous` no longer says „not sent”); the fixtures hold lines the code prints.
- The snapshot file set, the Pi pull script, `ai-digest.db` (track 8) and `editions.db` are unchanged.

Verify: the local gate per phase (contract § Verification), full E2E in phase 1, the installer container test and
shellcheck in every phase that edits a shell file (1, 3), the `[reviewer] (CI at ship)` rows and the post-ship rows.

### Key Discoveries:

- `deploy/systemd/ai-digest-run.test.ts` „the script spells the EREs of the fixtures verbatim” is a substring check over
  `Object.values(PORTAL_ERROR_EREs)`: every ERE edit goes into both copies in the same phase.
- `step` calls `friday_alerts` for modes friday/tuesday only; `OUT_FILE` lives inside `step`, so a check-mode grep must
  be a hook called from `step` (`check_alerts`), not a later read.
- The sentence-key test (`ai-digest-run.test.ts`, literal `check_fail` words of `friday_alerts` and `mode_friday` equal
  to `FRIDAY_SENTENCE` keys) reads only those two bodies; check reasons need no sentence (`CHECK_REASONS_LINE_RE` →
  „Powody: <list>.”), so `edition-orphaned` in `mode_check`/`check_previous` adds none.
- `send` prints the orphan suffix only on a week-keyed target (`run-send.ts` `tagOf`), while `build-digest`'s tag
  carries ` edition=<label>`; `run-check-sent.ts` prints it only on the slot-5, no-rows path; `--tuesday` with no rows
  prints `sent` without a suffix (correct: the Tuesday edition did go out).
- `deploy/ops/ad-ops-root` `cmd_runs` already passes `newsletter_signup=` and `tester_request=` lines and prints `run:`
  lines whole up to 330 characters; the fourteen-field daily line stays far below.
- CI logs of `9cf14d8fd0c0b1854ab71e437ae2e24db188dae1` (read in this step from `.ci-local/<sha>/`): gate
  `Test Files  246 passed (246)`, ops-check `PASS: timers not enabled by the installer` and `ALL PASSED`, e2e
  `140 passed (2.9m)`.

## What We're NOT Doing

- No visitor-facing copy change: `src/lib/tester-request.ts` `TESTER_COPY`/`statusFor`, `src/lib/newsletter-signup.ts`
  and the newsletter pages stay (H-254, H-251, H-207…H-212); no address store for tester requests.
- No alarm on `tester_request=capped` (H-253, OB-409) and no `accepted` count (OB-410).
- No snapshot change: `WEEK_FILE`, `SNAP_FILE_RE`, `SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh` untouched (H-220 open).
- No migration, no new store, no new advisory reason (`ADVISORY_REASONS` unchanged), no new Friday sentence (the
  existing `edition-orphaned` text is rewritten in phase 3, decision 10).
- `newsletter_confirm=busy` stays uncounted (the visitor can retry; not a removal). The confirm/unsubscribe pages'
  `refused reason=origin` (required `false`) stays uncounted and gets no `cause=`.
- No readiness self-check of the public origin (the container cannot see the address Caddy serves).
- The `readBoundedBody` follow-ups (four owner routes) do not fire: this change edits no owner route; re-armed in this
  change's follow-ups file.
- Out-of-scope findings of the verify report: OB-390, OB-392–OB-395, OB-397–OB-401, OB-403, OB-405, OB-406, OB-409,
  OB-410 (change.md table). Timers, secrets, Caddy and the home device untouched.

## Implementation Approach

Four vertical phases, each green alone; each word ships with every parser, fixture and seam row that reads it (agent
contract). Phase 1 is the public doors end to end (words, both counts, the new field, the helper move) because it
changes the daily line the mail parses; phase 2 the mail sentences that read that line; phase 3 the editions rule with
the check reason and fixtures; phase 4 the docs and seam sweep (last impl/tdd phase). No `e2e` phase: no risk needs a new
browser spec (the landing specs already drive both routes and stay byte-identical in status codes).

Deploy order at ship: `scripts/prod-deploy-local.sh deploy <sha>`, then `scripts/prod-reinstall-local.sh <sha>`
(`DEPLOY_CMD`). Mixed versions:

| Combination | Effect | Parsers green? |
|---|---|---|
| new image + old wrapper (between the halves) | `cause=` lines uncounted, `door_failed=` counts only the unsubscribe as today; check-sent orphan exit stays `check-sent[-previous]-exit1`; the Friday wrapper already reads `by=week orphaned=` | yes: no old ERE reads a changed prefix (`refused` is no fault word) |
| new image + new wrapper | every word counted/named as planned | yes |
| previous image (`2bbc66d`) + new wrapper (rollback) | no `cause=` → `origin_mismatch=0`; its `tester_request=failed|uncertain` and `newsletter_unsubscribe=busy` now counted into `door_failed=` (correct); the previous image's orphan rule is the `-2.md` one and its lines match the same greps | yes |
| old notify-failure + new daily line | the fourteenth field is ignored, generic sentence | yes |

## Critical Implementation Details

- **Daily line shape.** `origin_mismatch=<n>` is appended after `door_failed=` as the last field; nothing parses past a
  field by position, the `unknown` branch keeps its one-field line, and the 13-field assertions of
  `ai-digest-run.test.ts` become 14-field ones in the same phase.
- **Order inside the doors stays** type → size → body → config → Origin (config before Origin guarantees a parsable
  `PORTAL_PUBLIC_URL` when `originCause` runs); status codes and bodies byte-identical.
- **Privacy.** No line gains the Origin value, an address or a note; `cause=` is one of three fixed words.

## Phase 1: Public doors — lost and mis-originated requests counted

Driver: tdd
Driver why: `originCause`, the `cause=` word, the widened `doorFailed` and the `origin_mismatch=` field are absent and door, seam and wrapper rows can fail first.
Full e2e in phase gate: yes

### Overview

OB-407 (alarm side), OB-396, OB-408 + OB-386, tester-request-form follow-up 2. **Engine image affected: yes** (portal).
**`deploy/` affected: yes** (fixtures, wrapper daily line).

### Changes Required:

#### 1. Origin cause and shared door helpers

**File**: `src/core/portal/public-form.ts` (+ its test), `src/core/newsletter/door.ts`, `src/core/tester/door.ts`, both
`door.test.ts`

**Intent**: tell an absent/`null` Origin (scanner, curl) from a present, different one (config case) in the journal,
and keep one copy of the small door helpers.

**Contract**:
- New pure `originCause(header: string | null, publicUrl: string): "ok" | "absent" | "null" | "mismatch"`;
  `originAllowed` keeps its signature and result, derived from `originCause` (one rule; an unparsable `publicUrl` still
  answers `false`). Exact derivation (plan review F4): an unparsable `publicUrl` makes `originAllowed` return `false`
  before any cause is read, whatever `required` says (as today, also for an absent header); `originCause` with an
  unparsable `publicUrl` answers `mismatch` for a present header other than `"null"` (unreachable from both doors, which
  check config first). Then `originAllowed` = `cause === "ok"` or (`!required` and `cause` is `absent`|`null`).
- `handleSubscribe` and `handleTesterRequest` log `newsletter_signup=refused reason=origin cause=<absent|null|mismatch>`
  and `tester_request=refused reason=origin cause=<…>`; status 403 unchanged. `handleDoor` (required `false`) unchanged.
- `NO_STORE`, `JSON_TYPE`, `answer(status, extra = {})` and the `202 {}` builder move to `public-form.ts` (exported) and
  both doors import them; responses byte-identical (existing door tests unchanged and green).

#### 2. Door counts and the fourteenth field

**File**: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`, `deploy/systemd/ai-digest-run.sh` `portal_errors_line`,
`deploy/systemd/ai-digest-run.test.ts`, `src/core/portal/journal-seam.test.ts`

**Intent**: one lost or refused visitor request alarms; an Origin mismatch alarms once.

**Contract**:
- `doorFailed` becomes `^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain))( |$)` (both
  copies). `tester_request=(failed|uncertain)` stays in `fault` too (one line counts in both fields, as the unsubscribe
  failure does today).
- New `originMismatch` `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)` (both
  copies), constant `PORTAL_ORIGIN_MISMATCH_MAX=1`, field ` origin_mismatch=<n>` appended last, joined to the threshold
  condition; advisory `portal-errors` (no new reason).
- Existing rows that assert the old meaning flip in this phase (plan review F5): `journal-seam.test.ts` „`doorFailed`
  matches only a failed unsubscribe” (its negative `newsletter_unsubscribe=busy`) and `ai-digest-run.test.ts` „door_failed
  counts the dedup's suppressed repeats and never a confirm, busy or unknown line” (busy becomes counted; confirm and
  unknown stay out); every exact `tail(...)`/`fullLine(...)` string ending `door_failed=<n>` gains ` origin_mismatch=0`.
- Seam rows: `tester_request=uncertain`, `tester_request=failed smtp=451 stage=data | Error EENVELOPE`,
  `newsletter_unsubscribe=busy` positive for `doorFailed`; `newsletter_confirm=busy`, `newsletter_unsubscribe=ok`,
  `tester_request=capped` negative; `originMismatch` positive for both heads with `cause=mismatch`, negative for
  `cause=absent`, `cause=null`, a bare `reason=origin` (previous image) and `newsletter_unsubscribe=refused reason=origin`.

### Success Criteria:

#### Automated Verification:

- `public-form.test.ts` `originCause`: absent → `absent`, `"null"` → `null`, own origin → `ok`, `https://www.` variant
  and `http:` scheme → `mismatch`; `originAllowed` answers as before for every case (required true/false).
- Both `door.test.ts`: the three `cause=` words on the refused line, 403 unchanged, no Origin value in any captured
  line; helper-move rows unchanged and green.
- `journal-seam.test.ts` rows above; `ai-digest-run.test.ts`: the daily line has fourteen fields ending
  ` door_failed=<n> origin_mismatch=<n>`; one `tester_request=uncertain`, one `newsletter_unsubscribe=busy` and one
  `cause=mismatch` line each alone → `portal-errors` advisory with every other count 0; a `cause=absent` line → no
  advisory; the `unknown` read still prints exactly `run: mode=daily portal_errors=unknown`; the verbatim-ERE check
  covers `doorFailed` and `originMismatch`.
- `tests/e2e` landing newsletter and tester specs unchanged and green.
- Deliberate breaks, each red then restored, meta-check in handoff §3: `originCause` answers `mismatch` for an absent
  header; drop `uncertain` from the wrapper copy of `doorFailed` only (the verbatim check must go red, not only the seam).
- Docker installer test `ALL PASSED` and shellcheck clean.
- Gate: lint, typecheck, Vitest baseline (246 files / 4905 tests) + delta, build, smoke 3100, full E2E baseline (140) +
  0, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 ops-check`
- [human] Owner accepts `tester_request=failed|uncertain` and `newsletter_unsubscribe=busy` in `door_failed=` at threshold 1 (decision `[human-review]` 1; H-254 had named `faults=` as the alarm side)
- [human] Owner accepts the fourteenth daily field `origin_mismatch=` at threshold 1, counting only `cause=mismatch` (decision `[human-review]` 2)
- [human] Post-ship: the first real daily line in `ssh ad-ops runs` after the reinstall has fourteen fields ending ` door_failed=<n> origin_mismatch=<n>`

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 2: Daily mail sentences — doors named, one-pick pointer

Driver: tdd
Driver why: the conditional clauses and the new `verdict-skew` ending are absent and `run-notify-failure.test.ts` rows can fail first.
Full e2e in phase gate: no

### Overview

OB-411, OB-402 (open half), summarise-failure-visibility follow-up 4. **Engine image affected: yes** (CLI
`notify-failure`). **`deploy/` affected: no.**

### Changes Required:

#### 1. `portal-errors` clauses

**File**: `src/core/run-notify-failure.ts` (`runNotifyFailure` advisory branch, `ADVISORY_SENTENCE`),
`src/core/run-notify-failure.test.ts`

**Intent**: the advisory mail says which door lost a visitor's request or that the public address is misconfigured.

**Contract**: when the daily tokens include `portal-errors`, read the last `^run: mode=daily portal_errors=[0-9]` line of
`allLines`; ` door_failed=([1-9][0-9]*)` appends clause D, ` origin_mismatch=([1-9][0-9]*)` appends clause O, after the
base sentence (unchanged). No clause for `unknown`, a zero count or a line without the field (previous wrapper). Each
clause under `// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).`; proposals:
- D: „`door_failed=` powyżej 0: wypis z newslettera nie przeszedł (`newsletter_unsubscribe=failed|busy`) albo prośba testera mogła nie dotrzeć do skrzynki (`tester_request=failed|uncertain`; odwiedzający widział „Prośba wysłana”, adresu nie zapisujemy) — sprawdź skrzynkę i `ssh ad-ops runs`.”
- O: „`origin_mismatch=` powyżej 0: formularz newslettera lub testera odrzucił żądanie z adresu strony innego niż `PORTAL_PUBLIC_URL` (`reason=origin cause=mismatch`) — porównaj `PORTAL_PUBLIC_URL` w portal.env z adresem, którego używają odwiedzający (runbook § 16).”

#### 2. `verdict-skew` ending

**File**: `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["verdict-skew"]`, its test row

**Intent**: drop „jest planowana” (H-228: rule and threshold stay).

**Contract**: the sentence ends „…(linia `summarise: … recent_watch=`); digest i tak pokazuje jedną pozycję w sekcji „⭐ Wybór automatyczny”.” under the DESIGN-GAP comment.

### Success Criteria:

#### Automated Verification:

- `run-notify-failure.test.ts`: `portal-errors` with `door_failed=1` → base + D; with `origin_mismatch=2` → base + O;
  both → base + D + O; zeros, `portal_errors=unknown` and a thirteen-field line → base only; no address or secret in the
  body (existing masking rows green); `verdict-skew` row asserts the new ending and no „planowana”.
- Deliberate break, red then restored, meta-check: read the first instead of the last daily line (a fixture with an
  earlier zero line and a later `door_failed=1` line must go red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP clauses D (`door_failed=`) and O (`origin_mismatch=`) of the `portal-errors` mail in `src/core/run-notify-failure.ts`
- [human] Owner accepts the DESIGN-GAP `verdict-skew` ending pointing at „⭐ Wybór automatyczny” (H-228)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Lost Tuesday edition survives a restore, and the check names it

Driver: tdd
Driver why: the `sent_at` rule, the `check_alerts` hook and the real fixture lines are absent and edition, CLI and wrapper rows can fail first.
Full e2e in phase gate: no

### Overview

OB-389, OB-391, OB-404. **Engine image affected: yes** (CLI). **`deploy/` affected: yes** (wrapper, fixtures).

### Changes Required:

#### 1. Orphan rule over the week row

**File**: `src/core/digest/edition.ts` `orphanedEditions` (+ `edition.test.ts`), callers in
`src/core/run-build-digest.ts` (closed state), `src/core/run-send.ts` `refuse`, `src/core/run-check-sent.ts`
`runCheckSent` (+ their tests, temp roots only)

**Intent**: a week whose Tuesday send survives only in `ai-digest.db` is named after a restore, without any snapshot change.

**Contract**: `orphanedEditions(week, rows, files, weekSentAt: string | null): number` — 0 when the week has edition rows;
else 1 when `files` has `<week>-2.md` OR `weekSentAt` is non-null, its Warsaw ISO week (`src/core/digest/week.ts`
`isoWeek`) equals `week` and its Warsaw ISO weekday is 1–4 (one named constant, `ORPHAN_WEEKDAYS` Mon–Thu); else 0.
Each caller passes the week row's `sentAt` it already holds. Output lines unchanged in form (`by=week orphaned=<n>`,
exit 1). Weeks with edition rows, legacy weeks sent Friday–Sunday and older weeks sent in a later week print exactly as
today.

#### 2. Check reason and fixtures

**File**: `deploy/systemd/ai-digest-run.sh` (`step`, new `check_alerts`, `mode_check`, `check_previous`),
`deploy/engine-line-fixtures.ts` (new `CHECK_ORPHANED_ERE`, `FRIDAY_OUTCOME_LINES["edition-orphaned"]`),
`deploy/systemd/ai-digest-run.test.ts`, `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-orphaned"]` (+ test)

**Intent**: the daily check says `edition-orphaned`, not „previous week not sent”; fixtures carry lines the code prints.

**Contract**:
- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-orphaned"]` (plan review F1): today it says „Tydzień ma plik
  wtorkowego wydania, ale brak jego wierszy …”, false for the `sent_at` path this phase adds (the restore case has no
  file). New text under `// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).`, proposal:
  „Tydzień jest oznaczony jako wysłany we wtorek (albo ma plik wtorkowego wydania), ale w root/data/editions.db nie ma jego
  wierszy (`by=week orphaned=`): magazyn wydań zniknął, np. po odtworzeniu kopii, i wydanie piątkowe nie zostanie
  zbudowane — sprawdź skrzynkę i runbook § 7.” The key set is unchanged (sentence-key test green); the owner accepted the
  old text (H-280…H-292), hence the `[human]` row 3.10.
- `CHECK_ORPHANED_ERE` `^check: week=[0-9]{4}-W[0-9]{2} sent at [^ ]+ by=week orphaned=[1-9]` (fixture + wrapper copy,
  containment test like `FRIDAY_OUTCOME_EREs`).
- `step` calls `check_alerts` when `MODE == check`; it sets a flag from `OUT_FILE`. `mode_check` (Fri–Sun `check-sent`)
  and `check_previous` record `check_fail edition-orphaned` instead of `check-sent[-previous]-exit1` when the flag is
  set; `check_previous` then prints `run: mode=check previous=orphaned` instead of the „missed … not sent” line. The
  `--tuesday` path is unchanged. The sentence-key test stays green (`check_alerts` is outside `friday_alerts`/`mode_friday`).
- `FRIDAY_OUTCOME_LINES["edition-orphaned"]`: `current` = the real send line
  `send: week=2026-W47 already sent at <ts>; nothing sent by=week orphaned=1`, plus the real build line
  `build-digest: week=2026-W47 edition=2026-W47-5 already sent; nothing added by=week orphaned=1`; both match the
  existing `friday_alerts` grep.

#### 3. Runbook sentence

**File**: `deploy/README.md` § 7 (Wydania paragraph)

**Intent**: remove the false claim „wydania odtwarza się z plików `digest/<etykieta>.md`” (§ 17 keeps them out by design).

**Contract**: after a restore the week reads as sent, `by=week orphaned=1` comes from the `sent_at` rule, the Friday
edition is not built. Recovery (plan review F2; `build-digest` and `send` both refuse a sent week, so „build and send by
hand” is not a path): check the inbox for the „· piątek” mail of that week; if it never went out, nothing is lost — the
items collected after the Tuesday build stay unclaimed in `digest_items` and the next edition's build claims them
(verify with a `run-build-digest.test.ts` row in this phase: restored root, next week's build lists an item added after
the Tuesday claim). Known false negative: an explicit Tuesday resend moves the week row's `sent_at`, so a later restore
stays silent. Known false positives: (a) a restored week whose both editions went out (the week row keeps the Tuesday
`sent_at`; nothing in `ai-digest.db` records the Friday send) alarms in the check until the week leaves the
current/previous window — the inbox check settles it; (b) the previous image's manual Monday–Thursday send of its own
week.

### Success Criteria:

#### Automated Verification:

- `edition.test.ts` `orphanedEditions`: rows present → 0; `-2.md` without rows → 1; no file, `sentAt` Tuesday of the
  week → 1; Monday → 1; Friday, Saturday, Sunday → 0; `sentAt` in the next ISO week → 0; null → 0; a Warsaw/UTC boundary
  case (Thursday 23:30 Warsaw = Thursday; Friday 00:30 Warsaw stored as Thursday 23:30 UTC = Friday → 0).
- `run-build-digest.test.ts`, `run-send.test.ts`, `run-check-sent.test.ts` with a restored root (week row sent Tuesday,
  no `editions.db`, no `-2.md`): orphan lines and exit 1; editions weeks and a legacy week sent Friday unchanged; the next
  week's build on that root claims an item added after the Tuesday claim (the recovery the runbook names).
- `run-notify-failure.test.ts`: the `edition-orphaned` Friday sentence names the Tuesday send and the restore and no
  longer claims a Tuesday file exists.
- `ai-digest-run.test.ts`: check Friday–Sunday and Monday–Thursday (`--previous`) with an orphan journal → reason
  `edition-orphaned`, no `-exit1`, `previous=orphaned`, no „not sent”; a plain exit 1 still gives
  `check-sent[-previous]-exit1`; the fixture lines match `friday_alerts`' grep and `CHECK_ORPHANED_ERE` is in the script.
- Deliberate breaks, red then restored, meta-check: widen `ORPHAN_WEEKDAYS` to Friday (the Friday row goes red); remove
  the `check_alerts` call from `step` (the check rows go red, not only the containment test).
- Docker installer test `ALL PASSED` and shellcheck clean.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped.

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: timers not enabled by the installer$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 ops-check`
- [human] (post-ship, retagged by impl-review) Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the next check line in `ssh ad-ops runs` (`run: mode=check alert=`) parses and carries no `edition-orphaned` (production has no orphaned week)
- [human] Owner accepts the DESIGN-GAP rewrite of `FRIDAY_SENTENCE["edition-orphaned"]` in `src/core/run-notify-failure.ts` (replaces the text accepted in H-280…H-292)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Docs and seam sweep

Driver: impl
Driver why: prose, comments and the follow-ups file only; no behaviour a test could lead.
Full e2e in phase gate: no

### Overview

Last impl/tdd phase: the seam sweep. **Engine image affected: no. `deploy/` affected: yes** (runbook only).

### Changes Required:

#### 1. Docs

**File**: `AGENTS.md` (observability, newsletter, tester-request, editions bullets), `deploy/README.md` §§ 15, 16

**Intent**: the docs name every new word exactly.

**Contract**: `refused reason=origin cause=<absent|null|mismatch>` on both required doors; the daily line has fourteen
fields ending ` door_failed=<n> origin_mismatch=<n>`; `door_failed=` counts `newsletter_unsubscribe=failed|busy` and
`tester_request=failed|uncertain` (threshold 1); `origin_mismatch=` (threshold 1, `PORTAL_ORIGIN_MISMATCH_MAX`); the
mail clauses; the `sent_at` orphan rule (Monday–Thursday of its own week); check reason `edition-orphaned` and
`previous=orphaned`; `CHECK_ORPHANED_ERE`; shared door helpers in `public-form.ts`; the reinstall after the deploy.

#### 2. Seam sweep and follow-ups

**File**: touched modules' comments, `context/changes/audit-s09-fixes/follow-ups/review-fixes.md` (new)

**Intent**: no duplicated helper, stale comment or stale fixture row left by phases 1–3; fired follow-ups closed,
unfired ones re-armed.

**Contract**: grep for a second `NO_STORE`/`JSON_TYPE`/`answer` in the doors, „thirteen”/„13 fields” in code comments
and docs, the old `orphanedEditions` three-argument call, the „planowana” clause; follow-ups file closes
tester-request-form #2 and summarise-failure-visibility #4, re-arms the `readBoundedBody` entries with their
triggers, and records the known Tuesday-resend false negative (Trigger: an owner report of a resend before a restore).

### Success Criteria:

#### Automated Verification:

- Seam-sweep greps recorded in handoff §3 (each word of § 1 found in `AGENTS.md` and `deploy/README.md`; no duplicate
  helper; no stale „thirteen” in docs or comments).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped.

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, stale fixture rows, AGENTS.md bullets and `deploy/README.md` runbook lines match the code for every new word, field, reason and rule of phases 1–3; follow-ups file written
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 gate`, expected baseline + the new files of this change
- [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (2.9m)` seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 e2e`, expected 140 + 0, no flaky (lesson)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Pure rules: `originCause`, `orphanedEditions` (weekday window, ISO week, Warsaw boundary), the clause reader of
  `runNotifyFailure`.
- Doors: refused lines with `cause=`, byte-identical responses after the helper move, no header value in a line.
- Wrapper (bash under Vitest): fourteen-field daily line, thresholds alone, `unknown` line, check reason paths, verbatim
  ERE containment for `doorFailed`, `originMismatch`, `CHECK_ORPHANED_ERE`.

### Integration Tests:

- CLI over a temp root that models a restore (week row sent Tuesday, no `editions.db`, no edition files): build, send,
  check-sent exit 1 with the orphan suffix.
- Full Playwright suite in phase 1 (landing forms against the real routes).

### Manual Testing Steps:

1. Owner reads the proposed sentences in `src/core/run-notify-failure.ts` (rows 2.4, 2.5).
2. After ship: the first daily line and the next check line in `ssh ad-ops runs`.

## Performance Considerations

Two more `portal_count` journal greps per daily run over the same 24 h read (already bounded at 20 s by the caller);
negligible.

## Migration Notes

None: `ai-digest.db` track stays 8, `editions.db` unchanged, no new store. `deploy/` reaches the server only through
`scripts/prod-reinstall-local.sh <sha>` after the deploy (inside `DEPLOY_CMD`).

## References

- Research: `context/changes/audit-s09-fixes/research.md`
- Change identity and scope: `context/changes/audit-s09-fixes/change.md`
- Audits: `context/audits/observability/2026-11-30_tester-request-form.md`,
  `context/audits/observability/2026-11-30_verify-newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md`
- Format and precedent: `context/archive/2026-11-29-audit-m3-fixes/plan.md` (introduced `door_failed=`, the `-2.md`
  orphan rule and `edition-orphaned`)
- Follow-ups: `context/archive/2026-11-30-tester-request-form/follow-ups/review-fixes.md` (#1, #2),
  `context/archive/2026-11-26-summarise-failure-visibility/follow-ups/review-fixes.md` (#4)

## Known risks

- A script forging `Origin` with JSON produces a counted `mismatch` (advisory mail, no harm); accepted, threshold 1 is a
  proposal (`[human]` row 1.10).
- The previous image's manual Monday–Thursday send of its own week, read by the new image without edition rows, is a
  false `orphaned=1`; rare and owner-made, the sentence says „check”.
- An explicit Tuesday resend moves the week row's `sent_at`; a later restore stays silent (false negative, documented).
- After a restore, a week whose Tuesday AND Friday editions both went out reads `orphaned=1` (the week row keeps the
  Tuesday `sent_at`, the Friday send leaves no trace in `ai-digest.db`): the check alarms `edition-orphaned` while that
  week is the current (Fri–Sun) or previous (Monday, or Mon–Thu with the Tuesday timer off) week. Accepted (plan review
  F3): restores are rare, the alarm only asks for an inbox check, and a suppression signal (a `digest_items.added_at`
  after `sent_at`) misses an empty Friday edition. Documented in runbook § 7 (phase 3).
- The `readBoundedBody` follow-up re-armed by audit-m3-fixes says „the next change to `public-form.ts`”, which this change
  literally is; decision 6 defers it to the narrower tester-request-form #1 trigger (four owner routes). Plan review F6
  accepts the deferral: consolidating owner routes is outside an alarm-fix change and needs its own E2E pass.
- No production sample of a real browser POST yet (no sign-up, no tester request in the journal); the Fetch Standard is
  the evidence.

## Autonomous decisions

1. **OB-407/OB-396 through the existing `door_failed=` field at threshold 1** `[human-review]`. Chosen: widen
   `doorFailed` to `newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain)`; the line keeps its field
   for these. Rejected: a separate `tester_lost=` field (same threshold, more seams); leaving the tester at `faults=` 3
   (the owner's H-254 note names `faults=` as the alarm side, but the audit and the step scope put a threshold-1 count in
   — hence the tag). Would change: the owner saying `faults=` is enough (then only the clause changes). `[human]` row 1.9.
2. **QUESTION 1 decided: a separate fourteenth field `origin_mismatch=` at threshold 1** `[human-review]`. Chosen over
   folding into `door_failed=`: a different cause (configuration vs a lost request) with a different remedy, so the mail
   clause can name it. Counts only `cause=mismatch` on the two required doors (absent/`null` never come from the landing
   in a current browser, research § 2). Would change: the owner wanting no new daily field (then fold into
   `door_failed=` and merge clauses D and O), or a production sample showing browsers omit Origin. `[human]` row 1.10.
3. **QUESTION 2 decided: weekday window Monday–Thursday** (`ORPHAN_WEEKDAYS`), not change.md's Tuesday–Thursday. Why: a
   manual `send --tuesday` on Monday is possible (`weekday_gate` gates only the timer modes) and no current-image path
   sends a Friday edition Monday–Thursday without writing edition rows, so Monday adds no false positive. Not against the
   PRD or an owner decision (change.md is the run's own text), so no `[human]` row. Would change: an owner preference for
   the timer's window, or a real legacy week sent on a Monday of its own week.
4. **No snapshot change for OB-389**: the rule reads `digests.sent_at` (H-220 open; the installed pull script would
   refuse new names). Would change: the owner copying a new pull script, then edition files could join the snapshot.
5. **`newsletter_confirm=busy` and the confirm/unsubscribe pages' `reason=origin` stay out** (retryable; a cross-site
   post, not the config case). Would change: a production sample of a confirm lost to busy.
6. **The `readBoundedBody` follow-ups do not fire** although `public-form.ts` is edited: the tester-request-form #1 entry
   (newer, narrower) names the four owner routes as its trigger and supersedes the older „next change to
   `public-form.ts`” wording; both re-armed in phase 4. Would change: an edit of any of those routes.
7. **Clauses read the daily line from the mail's own journal** (research § 4: same invocation); no new token, no new
   reason, base sentence unchanged. Copy is DESIGN-GAP with `[human]` rows 2.4, 2.5.
8. **Four phases** (research's shape), no `e2e` phase (no new browser risk); phase 1 carries the full E2E because it
   edits both public route cores. `Driver: tdd` for 1–3 (absent behaviour, failing tests lead), `impl` for 4.
9. **The skill's interview** (complexity, questions, phase approval) decided in place: MEDIUM complexity, zero
   questions (change.md and research settle every solution choice; the two open product choices are decisions 2 and 3,
   the owner confirms through the `[human]` rows). No roadmap edit (non-roadmap change).
10. **Plan review (2026-12-01) edits** `[human-review]` for the sentence only: `FRIDAY_SENTENCE["edition-orphaned"]` is
   rewritten in phase 3 because the `sent_at` path makes its „the week has a Tuesday file” claim false in the very
   restore case this change targets (an existing key, so „no new Friday sentence” holds); the runbook recovery no longer
   says „build and send by hand” (both commands refuse a sent week) but „check the inbox; unclaimed items go into the next
   edition”; the both-editions-sent false positive is a Known risk. Would change: the owner wanting a real rebuild path for
   a lost Friday edition (a new command, its own change). `[human]` row 3.10.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Public doors — lost and mis-originated requests counted

#### Automated

- [x] 1.1 public-form.test.ts originCause: absent, null, ok, www and scheme mismatch; originAllowed unchanged — a98a33c
- [x] 1.2 Both door.test.ts: three cause= words, 403 unchanged, no Origin value in a line, helper move byte-identical — a98a33c
- [x] 1.3 journal-seam and ai-digest-run rows: widened doorFailed, originMismatch, fourteen fields, thresholds alone, unknown line, verbatim ERE — a98a33c
- [x] 1.4 Landing newsletter and tester E2E specs unchanged and green (139 passed + 1 flaky team-summary-share.spec.ts:39, known flaky, open issue #143) — a98a33c
- [x] 1.5 Deliberate breaks (absent as mismatch, wrapper-only uncertain drop) red then restored, meta-check recorded — a98a33c
- [x] 1.6 Docker installer test ALL PASSED and shellcheck clean — a98a33c
- [x] 1.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no retry-only pass (E2E 139 passed + 1 flaky #143 under CI=true; baseline 140 total) — a98a33c

#### Manual

- [x] 1.8 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 ops-check` — CI ci-local@6620fcb
- [x] 1.9 [human] Owner accepts `tester_request=failed|uncertain` and `newsletter_unsubscribe=busy` in `door_failed=` at threshold 1 (decision `[human-review]` 1; H-254 had named `faults=` as the alarm side) — decyzja właściciela 2026-12-02: próg 1 w `door_failed=` zostaje; każde zgubione zgłoszenie lub wypis to mail (H-300)
- [x] 1.10 [human] Owner accepts the fourteenth daily field `origin_mismatch=` at threshold 1, counting only `cause=mismatch` (decision `[human-review]` 2) — decyzja właściciela 2026-12-02: ZMIANA — `origin_mismatch=` sprawdzany po honeypocie, próg 3 na dobę zamiast 1 (OB-413); follow-up 5 (H-301)
- [x] 1.11 [human] Post-ship: the first real daily line in `ssh ad-ops runs` after the reinstall has fourteen fields ending ` door_failed=<n> origin_mismatch=<n>` — zweryfikowane 2026-12-02: `ssh ad-ops runs` 2026-12-02T04:01:29Z `… door_failed=0 origin_mismatch=0`, 14 pól, `alert=no` (H-302)

### Phase 2: Daily mail sentences — doors named, one-pick pointer

#### Automated

- [x] 2.1 run-notify-failure.test.ts: clauses D, O, both, none for zeros/unknown/thirteen fields; verdict-skew new ending — 3b8a475
- [x] 2.2 Deliberate break (first instead of last daily line) red then restored, meta-check recorded — 3b8a475
- [x] 2.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 3b8a475

#### Manual

- [x] 2.4 [human] Owner accepts the DESIGN-GAP clauses D (`door_failed=`) and O (`origin_mismatch=`) of the `portal-errors` mail in `src/core/run-notify-failure.ts` — decyzja właściciela 2026-12-02: oba zdania D i O przyjęte; O dostosować do progu 3 w follow-upie 5 (H-303)
- [x] 2.5 [human] Owner accepts the DESIGN-GAP `verdict-skew` ending pointing at „⭐ Wybór automatyczny” (H-228) — decyzja właściciela 2026-12-02: zakończenie przyjęte (H-304)

### Phase 3: Lost Tuesday edition survives a restore, and the check names it

#### Automated

- [x] 3.1 edition.test.ts orphanedEditions: rows 0, -2.md 1, sentAt Mon/Tue 1, Fri–Sun 0, next week 0, null 0, Warsaw boundary — 2397f57
- [x] 3.2 run-build-digest, run-send, run-check-sent rows on a restored root: orphan lines exit 1, editions and legacy weeks unchanged, next week's build claims the later item — 2397f57
- [x] 3.3 ai-digest-run rows: check edition-orphaned on both paths, previous=orphaned, plain exit 1 unchanged, fixture lines match, CHECK_ORPHANED_ERE in the script — 2397f57
- [x] 3.4 Deliberate breaks (Friday in ORPHAN_WEEKDAYS, check_alerts call removed) red then restored, meta-check recorded — 2397f57
- [x] 3.5 Docker installer test ALL PASSED and shellcheck clean — 2397f57
- [x] 3.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 2397f57
- [x] 3.7 run-notify-failure.test.ts: edition-orphaned Friday sentence names the Tuesday send and the restore, no Tuesday-file claim — 2397f57

#### Manual

- [x] 3.8 [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: timers not enabled by the installer$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 ops-check` — CI ci-local@6620fcb
- [x] 3.9 [human] (post-ship; retagged from [reviewer] by impl-review: only production can prove it) Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the next check line in `ssh ad-ops runs` (`run: mode=check alert=`) parses and carries no `edition-orphaned` (production has no orphaned week) — zweryfikowane 2026-12-02: kontrola 2026-12-02T08:15Z na eb619b5 `previous=sent`, `alert=no`, bez `edition-orphaned` (H-305)
- [x] 3.10 [human] Owner accepts the DESIGN-GAP rewrite of `FRIDAY_SENTENCE["edition-orphaned"]` in `src/core/run-notify-failure.ts` (replaces the text accepted in H-280…H-292) — decyzja właściciela 2026-12-02: zdanie przyjęte (H-306)

### Phase 4: Docs and seam sweep

#### Automated

- [x] 4.1 Seam-sweep greps recorded in handoff §3 — b54c17e
- [x] 4.2 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — b54c17e
- [x] 4.2a (orchestrator, seam) `eslint.config.mjs` ignores `playwright-report/**`, `test-results/**`, `playwright/.auth/**`; `pnpm lint` exit 0 with `playwright-report/` present (without the ignore: 133 errors) — b54c17e
- [x] 4.2b (orchestrator, seam) `friday_alerts` comment for `edition-orphaned` in `deploy/systemd/ai-digest-run.sh` aligned with the `sent_at` rule — b54c17e

#### Manual

- [x] 4.3 [reviewer] Seam sweep: duplicated helpers, stale comments, stale fixture rows, AGENTS.md bullets and `deploy/README.md` runbook lines match the code for every new word, field, reason and rule of phases 1–3; follow-ups file written — impl-review 2026-12-01
- [x] 4.4 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 gate`, expected baseline + the new files of this change — CI ci-local@6620fcb
- [x] 4.5 [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (2.9m)` seen in `scripts/ci-local.sh --log 9cf14d8fd0c0b1854ab71e437ae2e24db188dae1 e2e`, expected 140 + 0, no flaky (lesson) — CI ci-local@6620fcb
