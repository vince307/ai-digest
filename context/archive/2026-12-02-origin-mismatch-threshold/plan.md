# origin-mismatch-threshold Implementation Plan

## Overview

Non-roadmap change `fix:origin-mismatch-threshold` (run `2026-12-02-origin-mismatch-threshold`, the run's only change).
It carries out follow-ups 5–8 of the archived `audit-s09-fixes` (audit OB-413, OB-412, OB-415, OB-414) as the owner
decided them on 2026-12-02 (`context/foundation/human-ledger.md` H-301 threshold 3 per day and Origin after the
honeypot; H-303 clauses D and O accepted, O follows the threshold; H-306/H-318 the `edition-orphaned` sentence
accepted). Every fix is a door order, a journal word, an ERE, a threshold, a mail sentence or a runbook line: **no
migration**, no rendered UI, no visitor-facing copy change.

Inputs: `change.md` (scope, copy keys, claims checked, decisions 1–2), `research.md` (answers (a)–(e), every threshold
copy, exact proposed copy, phase shape), the `/10x-research` handoff. Lesson (`lessons.md`, the only entry): „accept a
retry-only pass only for a known flaky with an open issue” — binds phase 1's full E2E and every `(CI at ship)` row.

## Current State Analysis

- Both sign-up doors (`src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts` `handleSubscribe`)
  run: content type → `readBoundedBody` → JSON body → `readSessionConfig` + `readTransportConfig` (503 `reason=config`)
  → `originAllowed(…, { required: true })` (403 `reason=origin cause=<originCause>`) → `honeypotFilled(fields.website)`
  (`202 {}`, `reason=bot`) → consent → address → … So a bot that fills the honeypot AND forges or omits `Origin` gets a
  403 and, with `cause=mismatch`, is counted in `origin_mismatch=` (OB-413).
- `handleDoor` (confirm/unsubscribe, `required: false`) logs `doorLog(kind, "refused", "origin")` →
  `portal: newsletter_<kind>=refused reason=origin`, no cause word, counted nowhere (OB-412). Only `cause=mismatch` can
  reach that branch: `readSessionConfig` guarantees a parsable `publicUrl`, and `required: false` passes `absent`/`null`
  (research (c)).
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch` and its verbatim wrapper copy in
  `deploy/systemd/ai-digest-run.sh` `portal_errors_line` read only
  `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)`; `PORTAL_ORIGIN_MISMATCH_MAX=1`.
- `src/core/run-notify-failure.ts` `portalErrorClauses` adds clause O (`ORIGIN_MISMATCH_CLAUSE`, „powyżej 0”) whenever
  `ORIGIN_MISMATCH_RE` matches any count ≥ 1.
- The check-mail branch of `runNotifyFailure` (`parsed.unit === "ai-digest-check.service"`) prints only
  „Powody: <tokens>.” from `CHECK_REASONS_LINE_RE`; `edition-orphaned` gets no sentence (OB-415), while the Friday branch
  maps it through `FRIDAY_SENTENCE`.
- Runbook `deploy/README.md` § 7 (Wydania, „Znane fałszywe alarmy” (a)) names the restored-both-editions false alarm but
  not its count nor that the mailed sentence is then false (OB-414).

## Desired End State

- A filled honeypot answers `202 {}` and logs `…=refused reason=bot` whatever the `Origin` (absent, `null`, foreign or
  own), in both sign-up doors; with an empty honeypot every answer is byte-identical to today. Configuration stays first
  (order: type, size, body, config, honeypot, Origin, consent, …).
- Confirm/unsubscribe log `newsletter_<kind>=refused reason=origin cause=<word>` from `originCause` (in practice
  `cause=mismatch`); the daily `origin_mismatch=` counts `cause=mismatch` on all four doors; the alarm fires at 3 per
  24 h (`PORTAL_ORIGIN_MISMATCH_MAX=3`).
- The `portal-errors` mail adds clause O only when `origin_mismatch=` ≥ 3 (an exported constant equal to the wrapper's
  value, held equal by a test reading the real script); clause O says „co najmniej 3 żądania” and names the mailed
  confirm/unsubscribe link too.
- The check mail adds `FRIDAY_SENTENCE["edition-orphaned"]` after „Powody: …” when the check's reasons carry
  `edition-orphaned`; every other check mail is byte-identical.
- Runbook § 7 names „do 6 alarmów kontroli, sobota–czwartek” and the then-false mailed sentence; § 16 and `AGENTS.md`
  state the new order, threshold 3 and the four doors.
- The daily line keeps its fourteen fields; no new field, reason or store.

Verify: the local gate per phase (contract § Verification), full E2E in phase 1, shellcheck and the installer container
test in phase 2 (wrapper edit), the `[reviewer] (CI at ship)` rows and the post-ship `[human]` row.

### Key Discoveries:

- `deploy/systemd/ai-digest-run.test.ts` asserts `for (const re of Object.values(PORTAL_ERROR_EREs)) expect(sh).toContain(re)`:
  the ERE widening goes into the fixture and the wrapper in the same phase.
- `src/core/run-notify-failure.test.ts` „the bash advisory set equals ADVISORY_REASONS (the row reads the real script)”
  is the pattern for the new threshold-equality row (`readFileSync` of `deploy/systemd/ai-digest-run.sh`).
- `src/core/portal/journal-emitters-scan.test.ts` `TEMPLATES` needle `newsletter_${kind}=${word}` stays literal: `doorLog`
  keeps its signature and template; the cause rides in its `reason` argument (`origin cause=<w>`).
- `deploy/ops/ad-ops-root` `cmd_runs` already keeps `newsletter_confirm=`/`newsletter_unsubscribe=` lines and only cuts a
  ` | …` tail: no `ad-ops` change (research (e)).
- Existing door unit tests and both E2E specs (`tests/e2e/newsletter-door.anon.spec.ts`,
  `tests/e2e/tester-request.anon.spec.ts`) send `website: ""` with a foreign Origin, so their 403 rows stay green.
- CI logs of `2a012130c06bb3b5295aa27101d4192391887318` (read in this step from `.ci-local/<sha>/`): gate
  `Test Files  246 passed (246)`, ops-check `ALL PASSED`, e2e `140 passed (3.1m)`.

## What We're NOT Doing

- No visitor-facing copy change (`src/lib/tester-request.ts`, `src/lib/newsletter-signup.ts`, the newsletter pages).
- No honeypot on confirm/unsubscribe (form POST from a page button; out of the owner's decision).
- No new daily field, advisory reason or alarm reason; the daily line stays fourteen fields.
- No change to `src/core/portal/public-form.ts` (so the audit-m3-fixes `readBoundedBody` follow-up does not fire) and none
  to `deploy/ops/ad-ops-root`.
- No change to `FRIDAY_SENTENCE["edition-orphaned"]` text (accepted, H-306/H-318), nor to clause D.
- audit-s09-fixes follow-up 4 (Tuesday-resend false negative; trigger is an owner report) and every other audit finding.
- No migration (`ai-digest.db` track 8), no snapshot change; timers, secrets, Caddy untouched.

## Implementation Approach

Three coarse phases, each green alone (research Phase Shape). Phase 1 changes the two door cores and the
confirm/unsubscribe word (routes → full E2E). Phase 2 changes every reader of those words: the ERE in both copies, the
threshold, clause O's gate and copy, and the check-mail sentence (one `run-notify-failure.ts` pass). Phase 3 is docs and
the seam sweep (last impl/tdd phase). No `e2e` phase: no new browser risk (the existing anon specs already drive both
public routes with an empty honeypot and keep their status codes).

Deploy order at ship: `scripts/prod-deploy-local.sh deploy <sha>`, then `scripts/prod-reinstall-local.sh <sha>`.
Mixed versions:

| Combination | Effect | Parsers green? |
|---|---|---|
| new image + old wrapper (between the halves) | confirm/unsubscribe `cause=mismatch` lines uncounted (old ERE); threshold still 1 for the sign-up doors; bots with a filled honeypot now `reason=bot`, uncounted | yes |
| new image + new wrapper | four doors counted, threshold 3 | yes |
| previous image (`eb619b5`) + new wrapper (rollback) | no confirm/unsubscribe `cause=` → those uncounted; sign-up mismatches counted at 3 (a filled-honeypot bot with a foreign Origin counts again on the old image) | yes |
| old `notify-failure` + new daily line | the line is unchanged in shape; old clause O at > 0 (old image only) | yes |

## Phase 1: Doors — Origin after the honeypot, cause word on confirm/unsubscribe

Driver: tdd
Driver why: a filled honeypot with a foreign Origin answering 202 and the `cause=` word on confirm/unsubscribe are absent, and door test rows can fail first.
Full e2e in phase gate: yes

### Overview

OB-413 (door side), OB-412 (emitter side). **Engine image affected: yes** (portal). **`deploy/` affected: no.**

### Changes Required:

#### 1. Sign-up doors: honeypot before Origin

**File**: `src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts` `handleSubscribe`, both
`door.test.ts`

**Intent**: a bot that fills the honeypot is answered as a bot (`202 {}`, `reason=bot`) and is never counted as an
Origin mismatch (H-301).

**Contract**: order becomes type, size, body, config, `honeypotFilled(fields.website)`, `originAllowed(…, { required:
true })`, consent, …; status codes, bodies and line words unchanged per branch. The comment in `handleSubscribe`
(„Configuration before the origin check …”) also names the honeypot. Config stays first (plan-review F2 of
tester-request-form; tester test „answers 503 on missing configuration before the origin check” stays green).

#### 2. Confirm/unsubscribe: cause word

**File**: `src/core/newsletter/door.ts` `handleDoor`, `src/core/newsletter/door.test.ts`

**Intent**: the confirm/unsubscribe Origin refusal carries the same cause word as the sign-up doors so the counter can
read it (OB-412).

**Contract**: the Origin branch calls `doorLog(kind, "refused", \`origin cause=${originCause(header, publicUrl)}\`)`;
`doorLog`'s signature and template literal unchanged (emitter-scan needle). Answer (303 to the page) unchanged.

### Success Criteria:

#### Automated Verification:

- Both `door.test.ts`: a filled honeypot with a foreign, `null`, absent and own Origin → `202 {}` and exactly one line
  `…=refused reason=bot` (no `reason=origin`); empty honeypot + foreign Origin still 403 `reason=origin cause=mismatch`;
  missing configuration + filled honeypot still 503 `reason=config` (config first).
- `src/core/newsletter/door.test.ts` (the F1 Origin row of `handleDoor`): a foreign Origin on confirm and on unsubscribe
  logs `newsletter_<kind>=refused reason=origin cause=mismatch`; absent and `null` stay accepted.
- `journal-emitters-scan.test.ts` green (needle unchanged).
- Deliberate breaks, each red then restored, meta-check in handoff §3: move the Origin block back before the honeypot in
  `handleTesterRequest` (the new row must go red on the status 202, not only on the log word); pass a literal `"origin"`
  again in `handleDoor` (the confirm/unsubscribe row must go red).
  (plan-review O1: the same Origin-before-honeypot break in `handleSubscribe` is cheap and recommended; its red goes in
  handoff §3 beside the tester one.)
- Gate: lint, typecheck, Vitest baseline (246 files / 4936 tests) + delta, build, smoke 3100, full E2E baseline (140) + 0,
  no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] The two anon E2E specs (`tests/e2e/newsletter-door.anon.spec.ts`, `tests/e2e/tester-request.anon.spec.ts`) are unchanged and their foreign-Origin cases still send an empty honeypot and expect 403

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 2: Counter, threshold 3, clause O at 3, check-mail orphan sentence

Driver: tdd
Driver why: the widened ERE, the threshold 3 rows, the clause gate at 3 and the check-mail sentence are absent and seam, wrapper and notify-failure rows can fail first.
Full e2e in phase gate: no

### Overview

OB-412 (counter side), OB-413 (threshold), H-303 (clause O), OB-415. **Engine image affected: yes** (CLI
`notify-failure`). **`deploy/` affected: yes** (wrapper, fixtures).

### Changes Required:

#### 1. ERE over four doors

**File**: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch`, `deploy/systemd/ai-digest-run.sh`
`portal_errors_line`, `src/core/portal/journal-seam.test.ts`

**Intent**: a confirm/unsubscribe Origin mismatch counts in `origin_mismatch=` like the two sign-up doors.

**Contract**: both copies become
`^portal: (newsletter_(signup|confirm|unsubscribe)|tester_request)=refused reason=origin cause=mismatch( |$)`. Seam row
„`originMismatch` matches only …”: `newsletter_confirm|newsletter_unsubscribe=refused reason=origin cause=mismatch` flip to
matches; `cause=absent`, `cause=null`, a bare `reason=origin` (previous image) and `newsletter_admin=…` stay non-matches;
title and fixture comment („two required doors”) updated to four doors.

#### 2. Threshold 3

**File**: `deploy/systemd/ai-digest-run.sh` `PORTAL_ORIGIN_MISMATCH_MAX` (+ its comment), `deploy/systemd/ai-digest-run.test.ts`
„origin_mismatch counts only cause=mismatch … alarms alone at 1”

**Intent**: three mismatches per 24 h alarm, one or two do not (H-301).

**Contract**: `PORTAL_ORIGIN_MISMATCH_MAX=3`; wrapper rows: 1 and 2 mismatch lines alone → `alert=no`; 3 →
advisory `portal-errors`; confirm/unsubscribe `cause=mismatch` lines counted; `cause=absent|null` never.

#### 3. Clause O gated at the threshold, new copy

**File**: `src/core/run-notify-failure.ts` (`ORIGIN_MISMATCH_RE`, `ORIGIN_MISMATCH_CLAUSE`, `portalErrorClauses`, new
export `ORIGIN_MISMATCH_MAX`), `src/core/run-notify-failure.test.ts` („portal-errors names the failing door (OB-411)”)

**Intent**: clause O is true whenever it appears (change.md decision 1).

**Contract**: clause O when `Number(count) >= ORIGIN_MISMATCH_MAX` (exported, 3); a new row reads
`/^PORTAL_ORIGIN_MISMATCH_MAX=(\d+)$/m` from the real `deploy/systemd/ai-digest-run.sh` and asserts equality. Copy under
`// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).`
(plan-review F1: the existing rows „origin_mismatch above 0 adds clause O only” and „both add D then O” of
„portal-errors names the failing door (OB-411)” feed `FIELDS("…", "2")` and flip at the new gate; rewrite them to 3 and
add the „2 → no O” row, never delete them):
„`origin_mismatch=` co najmniej 3: formularz newslettera lub testera albo potwierdzenie lub wypis z linku w mailu
odrzuciły w ciągu doby co najmniej 3 żądania z adresu strony innego niż `PORTAL_PUBLIC_URL` (`reason=origin
cause=mismatch`) — porównaj `PORTAL_PUBLIC_URL` w portal.env z adresem, którego używają odwiedzający (runbook § 16).”
Clause D unchanged.

#### 4. Check mail names an orphaned edition

**File**: `src/core/run-notify-failure.ts` check branch of `runNotifyFailure`, `src/core/run-notify-failure.test.ts`
(„check mail: the reasons line (daily-guardian OB-249)”)

**Intent**: the check mail explains `edition-orphaned` with the accepted sentence (OB-415, H-306/H-318).

**Contract**: when `tokens` include `edition-orphaned`, the intro becomes
`${intro} Powody: ${tokens.join(", ")}. ${FRIDAY_SENTENCE["edition-orphaned"]}`; other tokens get no sentence; the
`FRIDAY_SENTENCE` text is unchanged.

### Success Criteria:

#### Automated Verification:

- `journal-seam.test.ts`: confirm/unsubscribe `cause=mismatch` match `originMismatch`; `cause=absent`, `cause=null`, bare
  `reason=origin` do not; the containment loop in `ai-digest-run.test.ts` covers the widened ERE.
- `ai-digest-run.test.ts`: 1 and 2 mismatch lines alone → `alert=no`; 3 (mixed doors, including confirm/unsubscribe) →
  `portal-errors` advisory; the fourteen-field line shape and the `unknown` line unchanged.
- `run-notify-failure.test.ts`: `origin_mismatch=3` → base + O (new text); `origin_mismatch=2` with `door_failed=1` → base
  + D, no O; both at threshold → D then O; the threshold-equality row reads the real wrapper; check mail with
  `edition-orphaned` → `${PLAIN} Powody: …edition-orphaned…. ${FRIDAY_SENTENCE["edition-orphaned"]}`; existing check rows
  byte-equal.
- Deliberate breaks, each red then restored, meta-check in handoff §3: set the wrapper to `PORTAL_ORIGIN_MISMATCH_MAX=2`
  (the equality row AND the wrapper „2 → alert=no” row must go red); drop `confirm|` from the wrapper ERE copy only (the
  containment check must go red, not only the seam); drop the orphan-sentence append (the check-mail row goes red).
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck
  (AGENTS.md command) clean.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP clause O text in `src/core/run-notify-failure.ts` `ORIGIN_MISMATCH_CLAUSE` (names the mailed confirm/unsubscribe link and „w ciągu doby”) and counting confirm/unsubscribe mismatches with no honeypot damping (decision `[human-review]` 2)
- [human] Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the first daily line in `ssh ad-ops runs` still has fourteen fields ending ` door_failed=<n> origin_mismatch=<n>` and no `portal-errors` reason from `origin_mismatch` below 3
- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 ops-check`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Docs and seam sweep

Driver: impl
Driver why: runbook, AGENTS.md and comments only; no behaviour a test could lead.
Full e2e in phase gate: no

### Overview

OB-414 and the doc copies of OB-413/OB-412. Last impl/tdd phase: the seam sweep. **Engine image affected: no.
`deploy/` affected: yes** (runbook only).

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` § 7 (Wydania, „Znane fałszywe alarmy” (a)), § 16 („Alarm błędów portalu”, „Publiczne drzwi”)

**Intent**: the runbook states the risk and the rules exactly as the code does.

**Contract**: § 7 (a) becomes „… alarmuje w sprawdzeniu (do 6 razy, sobota–czwartek), dopóki tydzień nie wyjdzie z okna
bieżący/poprzedni; zdanie maila („wydanie piątkowe nie zostanie zbudowane”, także w mailu kontroli) jest wtedy
nieprawdziwe, a skrzynka to rozstrzyga”. § 16: `origin_mismatch=` próg 3 (`PORTAL_ORIGIN_MISMATCH_MAX`), liczy cztery
drzwi (zapis do newslettera, prośba testera, potwierdzenie, wypis), sprawdzane po pułapce; zdanie O od 3, zdanie D
powyżej 0; „Publiczne drzwi”: wypełnione pole `website` daje 202 także przy obcym `Origin`.

#### 2. AGENTS.md

**File**: `AGENTS.md` tester-request bullet (door order), Client errors bullet (`origin_mismatch=`), newsletter bullet if it
states the order

**Intent**: the agent guide names the same order, doors and threshold.

**Contract**: order „type, size, body, config, honeypot, `Origin` = `PORTAL_PUBLIC_URL`, consent, …”; `origin_mismatch=`
counts `newsletter_signup|newsletter_confirm|newsletter_unsubscribe|tester_request=refused reason=origin cause=mismatch`,
threshold 3; confirm/unsubscribe log `reason=origin cause=<w>`; clause O from the threshold.

#### 3. Seam sweep

**File**: touched modules' comments (`ai-digest-run.sh` comment above `PORTAL_ORIGIN_MISMATCH_MAX`, fixture comment,
door comments), `context/changes/origin-mismatch-threshold/follow-ups/review-fixes.md` (only if a follow-up remains)

**Intent**: no stale „threshold 1”, „two required doors”, „powyżej 0” for O, or „Origin before the honeypot” left by
phases 1–2.

**Contract**: greps recorded in handoff §3 over `src/`, `deploy/`, `AGENTS.md`: no `próg 1` / `threshold 1` next to
`origin_mismatch`; no „two required doors” in comments about `originMismatch`; no second copy of the threshold besides
the wrapper constant and `ORIGIN_MISMATCH_MAX`.

### Success Criteria:

#### Automated Verification:

- Seam-sweep greps recorded in handoff §3 (each fact of § 1 and § 2 found in `deploy/README.md` and `AGENTS.md`; no stale
  copy).
- Deliberate break, red then restored, meta-check: reintroduce „próg 1” beside `PORTAL_ORIGIN_MISMATCH_MAX` in
  `deploy/README.md` and watch the seam grep report it (proves the grep reads the right file and phrase).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped.

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, stale fixture rows, AGENTS.md bullets and `deploy/README.md` lines match the code for the door order, the four counted doors, threshold 3, clause O at 3 and the check-mail sentence
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 gate`, expected baseline + the new rows of this change
- [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (3.1m)` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 e2e`, expected 140 + 0, no flaky (lesson)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Doors: filled honeypot × every Origin cause → 202 `reason=bot`; config first; confirm/unsubscribe `cause=mismatch`.
- Seam: the widened `originMismatch` over four heads, non-matches for `absent|null` and the previous image's bare word.
- Wrapper (bash under Vitest): threshold 3 alone, mixed doors, containment of the widened ERE.
- Mail: clause O at ≥ 3 only, wrapper-equality row, check-mail orphan sentence.

### Integration Tests:

- Full Playwright suite in phase 1 (both anon specs drive the real routes).

### Manual Testing Steps:

1. Owner reads clause O in `src/core/run-notify-failure.ts` (row 2.7).
2. After ship and reinstall: the first daily line in `ssh ad-ops runs` (row 2.8).

## Performance Considerations

None: same journal read, one wider alternation.

## Migration Notes

None. `deploy/` reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy.

## References

- Research: `context/changes/origin-mismatch-threshold/research.md`
- Change identity and scope: `context/changes/origin-mismatch-threshold/change.md`
- Owner decisions: `context/foundation/human-ledger.md` H-301, H-303, H-306/H-318
- Follow-ups: `context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md` #5–#8
- Audit: `context/audits/observability/2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md`
- Format and precedent: `context/archive/2026-12-01-audit-s09-fixes/plan.md`

## Known risks

- Confirm/unsubscribe have no honeypot: a script POSTing a form with a foreign Origin is counted; threshold 3 per 24 h is
  the only damping (`[human-review]` decision 2).
- Between the deploy and the reinstall the old wrapper (threshold 1, two doors) reads the new image's lines; a filled
  honeypot no longer counts, so the window can only alarm less.
- After a restore of a week whose both editions went out, the check mail now repeats the sentence „wydanie piątkowe nie
  zostanie zbudowane”, which is then false; the owner accepted reuse (FU 7) and § 7 documents it (phase 3).

## Autonomous decisions

1. **Clause O fires at ≥ 3 on an exported constant tied to the wrapper by a test** (from change.md decision 1, research
   (d)). Rejected: keep `> 0` (false sentence when 1–2 mismatches share a mail with another cause); a threshold ERE (no
   link to the wrapper). Would change: the owner wanting the clause to describe any count.
2. **Confirm/unsubscribe ride the same counter and clause O names them** `[human-review]` (carried from change.md
   decision 2). Chosen: widen `originMismatch` to four doors; clause O's copy grows one noun phrase and „w ciągu doby”
   beyond the owner-accepted „co najmniej 3” adaptation. Rejected: a fifteenth field (every parser touched for a low
   finding). Not against the PRD (silent on Origin, honeypot and thresholds); against nothing the owner wrote, but the
   copy is new. Would change: the owner preferring clause O about the two forms only. `[human]` row 2.7.
3. **Honeypot after config, before Origin** (research (a)). Rejected: honeypot before config (a misconfigured server would
   answer bots 202 instead of 503, breaking the config-first rule and its test). Would change: the owner wanting bots to
   get 202 on a misconfigured server.
4. **`doorLog` keeps its signature**; the cause rides in its `reason` argument (research (b)). Rejected: hard-coded
   `cause=mismatch`, a new parameter. Would change: a second call site needing a tail.
5. **Three phases** (research shape), not change.md's four: the check-mail sentence shares `run-notify-failure.ts` and its
   test file with clause O, so a separate phase would only pay the fixed cost twice. Phase 1 `Full e2e: yes` (door route
   cores), 2–3 `no`. `Driver: tdd` for 1–2, `impl` for 3. No `e2e` phase (no new browser risk). Would change: a gate
   failure showing phase 2 too large to stay green.
6. **The skill's interview** (complexity, questions, phase approval) decided in place: LOW complexity, zero questions
   (owner decisions, change.md and research settle every choice). No roadmap edit (non-roadmap change). No
   `plan-brief` skip: written as the skill requires.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Doors — Origin after the honeypot, cause word on confirm/unsubscribe

#### Automated

- [x] 1.1 Both `door.test.ts`: a filled honeypot with a foreign, `null`, absent and own Origin → `202 {}` and exactly one line `…=refused reason=bot` (no `reason=origin`); empty honeypot + foreign Origin still 403 `reason=origin cause=mismatch`; missing configuration + filled honeypot still 503 `reason=config` (config first). — dbe107e
- [x] 1.2 `src/core/newsletter/door.test.ts` (the F1 Origin row of `handleDoor`): a foreign Origin on confirm and on unsubscribe logs `newsletter_<kind>=refused reason=origin cause=mismatch`; absent and `null` stay accepted. — dbe107e
- [x] 1.3 `journal-emitters-scan.test.ts` green (needle unchanged). — dbe107e
- [x] 1.4 Deliberate breaks, each red then restored, meta-check in handoff §3: move the Origin block back before the honeypot in `handleTesterRequest` (the new row must go red on the status 202, not only on the log word); pass a literal `"origin"` again in `handleDoor` (the confirm/unsubscribe row must go red). — dbe107e
- [x] 1.5 Gate: lint, typecheck, Vitest baseline (246 files / 4936 tests) + delta, build, smoke 3100, full E2E baseline (140) + 0, no retry-only pass (lesson). — dbe107e

#### Manual

- [x] 1.6 [reviewer] The two anon E2E specs (`tests/e2e/newsletter-door.anon.spec.ts`, `tests/e2e/tester-request.anon.spec.ts`) are unchanged and their foreign-Origin cases still send an empty honeypot and expect 403 — impl-review

### Phase 2: Counter, threshold 3, clause O at 3, check-mail orphan sentence

#### Automated

- [x] 2.1 `journal-seam.test.ts`: confirm/unsubscribe `cause=mismatch` match `originMismatch`; `cause=absent`, `cause=null`, bare `reason=origin` do not; the containment loop in `ai-digest-run.test.ts` covers the widened ERE. — 27b828e
- [x] 2.2 `ai-digest-run.test.ts`: 1 and 2 mismatch lines alone → `alert=no`; 3 (mixed doors, including confirm/unsubscribe) → `portal-errors` advisory; the fourteen-field line shape and the `unknown` line unchanged. — 27b828e
- [x] 2.3 `run-notify-failure.test.ts`: `origin_mismatch=3` → base + O (new text); `origin_mismatch=2` with `door_failed=1` → base + D, no O; both at threshold → D then O; the threshold-equality row reads the real wrapper; check mail with `edition-orphaned` → `${PLAIN} Powody: …edition-orphaned…. ${FRIDAY_SENTENCE["edition-orphaned"]}`; existing check rows byte-equal. — 27b828e
- [x] 2.4 Deliberate breaks, each red then restored, meta-check in handoff §3: set the wrapper to `PORTAL_ORIGIN_MISMATCH_MAX=2` (the equality row AND the wrapper „2 → alert=no” row must go red); drop `confirm|` from the wrapper ERE copy only (the containment check must go red, not only the seam); drop the orphan-sentence append (the check-mail row goes red). — 27b828e
- [x] 2.5 `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — 27b828e
- [x] 2.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — 27b828e

#### Manual

- [x] 2.7 [human] Owner accepts the DESIGN-GAP clause O text in `src/core/run-notify-failure.ts` `ORIGIN_MISMATCH_CLAUSE` (names the mailed confirm/unsubscribe link and „w ciągu doby”) and counting confirm/unsubscribe mismatches with no honeypot damping (decision `[human-review]` 2) — decyzja właściciela 2026-12-03: zdanie O przyjęte bez zmian, liczenie confirm/unsubscribe bez honeypota przyjęte
- [x] 2.8 [human] Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the first daily line in `ssh ad-ops runs` still has fourteen fields ending ` door_failed=<n> origin_mismatch=<n>` and no `portal-errors` reason from `origin_mismatch` below 3 — zweryfikowane 2026-12-03: `ssh ad-ops runs` 2026-12-03T04:01:17Z linia dzienna ma 14 pól, kończy się ` door_failed=0 origin_mismatch=0`, `alert=no`
- [x] 2.9 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 ops-check` — CI ci-local@8752159

### Phase 3: Docs and seam sweep

#### Automated

- [x] 3.1 Seam-sweep greps recorded in handoff §3 (each fact of § 1 and § 2 found in `deploy/README.md` and `AGENTS.md`; no stale copy). — ec8b997
- [x] 3.2 Deliberate break, red then restored, meta-check: reintroduce „próg 1” beside `PORTAL_ORIGIN_MISMATCH_MAX` in `deploy/README.md` and watch the seam grep report it (proves the grep reads the right file and phrase). — ec8b997
- [x] 3.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped. — ec8b997

#### Manual

- [x] 3.4 [reviewer] Seam sweep: duplicated helpers, stale comments, stale fixture rows, AGENTS.md bullets and `deploy/README.md` lines match the code for the door order, the four counted doors, threshold 3, clause O at 3 and the check-mail sentence — impl-review
- [x] 3.5 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 gate`, expected baseline + the new rows of this change — CI ci-local@8752159
- [x] 3.6 [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (3.1m)` seen in `scripts/ci-local.sh --log 2a012130c06bb3b5295aa27101d4192391887318 e2e`, expected 140 + 0, no flaky (lesson) — CI ci-local@8752159
