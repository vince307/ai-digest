---
date: 2026-12-02T15:39:13+01:00
researcher: Claude (autonomous run 2026-12-02-origin-mismatch-threshold, research step)
git_commit: 332d96ff22990e1a356e12351cc1fce9fac3fb03
branch: feat/origin-mismatch-threshold
repository: ai-digest
topic: "origin-mismatch-threshold: Origin after the honeypot, threshold 3, cause word on confirm/unsubscribe, check-mail orphan sentence, runbook § 7 risk"
tags: [research, public-doors, newsletter, tester-request, portal-errors, notify-failure, wrapper, runbook]
status: complete
last_updated: 2026-12-02
last_updated_by: Claude (research step)
---

# Research: origin-mismatch-threshold

**Date**: 2026-12-02T15:39:13+01:00
**Git Commit**: `332d96f` (code tree = `eb619b5` = production; `git diff eb619b5..2a01213 -- src deploy scripts` empty per the `/10x-new` handoff)
**Branch**: `feat/origin-mismatch-threshold`

## Research Question

From `change.md` (scope, „Claims checked”) and handoff §5 of the `/10x-new` step: how to implement follow-ups 5–8 of
`context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md` (OB-413, OB-412, OB-415, OB-414), resolving
the five open questions:

- (a) where the honeypot goes relative to the config check in both sign-up doors;
- (b) how `doorLog` in `src/core/newsletter/door.ts` carries a `cause=` tail;
- (c) whether `cause=mismatch` is the only reachable Origin refusal of `handleDoor`;
- (d) how threshold 3 stays equal between the wrapper and the clause-O gate;
- (e) whether `deploy/ops/ad-ops-root` `cmd_runs` needs anything.

The substance (threshold 3, Origin after the honeypot, clause O and the `edition-orphaned` sentence) is the owner's
(`context/foundation/human-ledger.md` H-301, H-303, H-306/H-318) and is not reopened. The PRD (`prd-v4.md` FR-025,
FR-026) is silent on Origin, honeypot and alarm thresholds; the ledger is the authority here.

## Summary

All five questions are answered from code; no gap.

- (a) Keep configuration first and put the honeypot between config and Origin. Order in both doors becomes: type,
  size, body, config, **honeypot**, **Origin**, consent, … The config-first rule (comment in `handleSubscribe`,
  plan-review F2; test „answers 503 on missing configuration before the origin check” in `src/core/tester/door.test.ts`)
  stays true unchanged.
- (b) `doorLog(kind, word, reason?)` writes `detail: reason=${reason}`; passing
  `` `origin cause=${originCause(...)}` `` as `reason` gives `reason=origin cause=<w>` without a signature change. The
  emitter-scan needle `newsletter_${kind}=${word}` (`journal-emitters-scan.test.ts` `TEMPLATES`) must stay literal.
- (c) Confirmed: in `handleDoor` the only reachable Origin refusal is `cause=mismatch` (reasoning in Detailed Findings).
- (d) Gate clause O numerically on an exported constant in `run-notify-failure.ts` (value 3) and add a test that reads
  `PORTAL_ORIGIN_MISMATCH_MAX=<n>` from the real `deploy/systemd/ai-digest-run.sh` and asserts equality — the existing
  pattern is the test „the bash advisory set equals ADVISORY_REASONS (the row reads the real script)”.
- (e) No `ad-ops` change: `cmd_runs` in `deploy/ops/ad-ops-root` already keeps `newsletter_confirm=` and
  `newsletter_unsubscribe=` lines, and its tail cut removes only a ` | …` tail, so ` cause=mismatch` survives.

Proposed plan shape: three coarse phases (Phase Shape below); only phase 1 touches routes (the door handlers).

## Detailed Findings

### OB-413 / FU 5 — door order (`src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts` `handleSubscribe`)

- Today both doors run: content type (415) → `readBoundedBody` (413) → JSON body (400) → `readSessionConfig` +
  `readTransportConfig` (503 `reason=config`) → `originAllowed(…, { required: true })` (403
  `reason=origin cause=<originCause>`) → `honeypotFilled(fields.website)` (`202 {}`, `reason=bot`) → consent → address →
  (tester: note) → `windowAllows` → send.
- Change: swap the Origin and honeypot blocks. Effect, by input:
  - filled honeypot + any Origin (`mismatch`, `absent`, `null`, ok): `202 {}` + `reason=bot`, never counted in
    `origin_mismatch=` (today: 403 + `reason=origin cause=<w>` for the first three).
  - empty honeypot: unchanged (403 + cause for a bad Origin).
- Why config stays before the honeypot (option chosen over „honeypot first”): the comment in `handleSubscribe`
  („Configuration before the origin check and any store access … no oracle”, plan-review F2) and the tester test
  „answers 503 on missing configuration before the origin check” keep holding; the owner's rule is only „Origin after
  the honeypot” (H-301). Putting the honeypot before config would change a misconfigured server's answer to bots
  (503 → 202) for no signal gain.
- Comment to update in `handleSubscribe` („Configuration before the origin check …”): still true; the plan may add „and
  the honeypot”.
- Tests affected (unit): none of the existing door tests sends a filled honeypot together with a bad Origin
  (`src/core/tester/door.test.ts` uses `website: ""` in `ok()`; `src/core/newsletter/door.test.ts` `ok()` the same), so
  existing rows stay green; new rows needed: filled honeypot + foreign/null/absent Origin → 202 and the single line
  `…=refused reason=bot` in each door. The AGENTS.md tester-request bullet states the order („order: type, size, body,
  config, `Origin` = `PORTAL_PUBLIC_URL`, honeypot, consent, …”) and must be updated.
- E2E: `tests/e2e/newsletter-door.anon.spec.ts` and `tests/e2e/tester-request.anon.spec.ts` foreign-Origin cases send
  `website: ""` (checked: newsletter-door sign-up body `website: ""`; tester-request `body(website)` is called with the
  foreign Origin only in its 403 case), so no spec changes are expected; the spec run is still due because the door
  handlers are routes.

### OB-412 / FU 6 — cause word on confirm/unsubscribe (`handleDoor`, `doorLog`)

- `doorLog(kind, word, reason?)` → `portalLog(\`newsletter_${kind}=${word}\`, { detail: \`reason=${reason}\` })`.
  The Origin branch calls `doorLog(kind, "refused", "origin")` → `portal: newsletter_<kind>=refused reason=origin`.
- Recommended edit: `doorLog(kind, "refused", \`origin cause=${originCause(request.headers.get("origin"), session.config.publicUrl)}\`)`
  — same computation as the two sign-up doors (`originCause` is already imported in `door.ts`). Rejected: hard-coding
  `cause=mismatch` (true today, but it would silently lie if `originAllowed`'s rule ever changes); a new `doorLog`
  parameter (more surface for one call site).
- The emitter scan (`src/core/portal/journal-emitters-scan.test.ts` `TEMPLATES`, needle `newsletter_${kind}=${word}`)
  keeps matching as long as `doorLog`'s template literal is unchanged; `refused` is not a failure word, so
  `STATE_WORDS` is untouched.
- (c) Reachability: `handleDoor` returns `page("error")` when `readSessionConfig(env)` is not ok; `readSessionConfig`
  only succeeds when `parsePublicUrl` (`src/core/portal/config.ts`) returned `{ publicUrl: url.origin }`, so
  `ownOrigin(publicUrl)` in `public-form.ts` is never null on this path. With `{ required: false }`,
  `originAllowed` passes `ok`, `absent` and `null` (`public-form.ts` `originAllowed`), so the refusal branch is reached
  only for `originCause` = `mismatch`. The unit test „Origin: a foreign one is refused, a missing one and the literal
  null are accepted (F1)” in `src/core/newsletter/door.test.ts` covers exactly these three; it needs one added
  assertion on the logged word.
- Counter: `PORTAL_ERROR_EREs.originMismatch` in `deploy/engine-line-fixtures.ts` and the wrapper literal in
  `portal_errors_line` (`origin_mismatch="$(portal_count '…')"`) both read
  `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)`. Widen both to
  `^portal: (newsletter_(signup|confirm|unsubscribe)|tester_request)=refused reason=origin cause=mismatch( |$)`.
  Equality of the two copies is already enforced: `deploy/systemd/ai-digest-run.test.ts` asserts
  `for (const re of Object.values(PORTAL_ERROR_EREs)) expect(sh).toContain(re)`.
- Seam rows: `src/core/portal/journal-seam.test.ts` „`originMismatch` matches only a present, different Origin on the
  two required doors” lists `portal: newsletter_unsubscribe=refused reason=origin cause=mismatch` as a NON-match; it
  flips to a match (add `newsletter_confirm` too); `portal: newsletter_unsubscribe=refused reason=origin` (old image,
  no cause) stays a non-match. Test title and the fixture comment („on the two required doors (OB-408)”) change.
- Wrapper test „origin_mismatch counts only cause=mismatch on the two required doors and alarms alone at 1”
  (`ai-digest-run.test.ts`) gains the confirm/unsubscribe lines and the threshold change (below).
- Noise note (carried risk, not a blocker): confirm/unsubscribe have no honeypot, so a script POSTing a form with a
  foreign Origin is counted; threshold 3 per 24 h is the only damping. This is inside change.md decision 2
  (`[human-review]`).

### Threshold 3 — every copy

Observed copies of „1” for `origin_mismatch` (grep of `ORIGIN_MISMATCH|origin_mismatch` over `deploy/`, `src/`,
`AGENTS.md`, `deploy/README.md`):

| Where | Symbol / text | Change |
|---|---|---|
| `deploy/systemd/ai-digest-run.sh` | `PORTAL_ORIGIN_MISMATCH_MAX=1` and its comment („on the two required doors … one is enough”) | `=3`; comment: four doors, after the honeypot, 3 per 24 h (H-301) |
| `deploy/systemd/ai-digest-run.test.ts` | „… alarms alone at 1” | 1 and 2 lines → `alert=no`; 3 → `alert=yes reasons=portal-errors`; confirm/unsubscribe counted |
| `src/core/run-notify-failure.ts` | `ORIGIN_MISMATCH_RE` + `portalErrorClauses` (clause added on any value ≥ 1) | gate on `Number(m[1]) >= ORIGIN_MISMATCH_MAX` (new export, 3) |
| `src/core/run-notify-failure.test.ts` | `describe("portal-errors names the failing door (OB-411)")`: „origin_mismatch above 0 adds clause O only” uses `FIELDS("0","2")`; „both add D then O” uses `"2"` | use 3; add a row: `origin_mismatch=2` (with `door_failed=1`) gives D and no O |
| `deploy/README.md` § 16 (portal-error bullet, „Alarm błędów portalu”) | „próg 1, `PORTAL_ORIGIN_MISMATCH_MAX`”; „zdanie dla każdego z dwóch liczników większego od 0” | próg 3; O from 3, D above 0; four doors; after the honeypot |
| `AGENTS.md` Client errors bullet | „`origin_mismatch=` counts `newsletter_signup|tester_request=refused reason=origin cause=mismatch`, threshold 1” | threshold 3, confirm/unsubscribe |

`deploy/engine-line-fixtures.ts` holds no threshold (only the ERE). Equality wrapper ↔ clause gate: a new test in
`run-notify-failure.test.ts` reading the real script with `/^PORTAL_ORIGIN_MISMATCH_MAX=(\d+)$/m` and comparing to the
exported constant, modelled on „the bash advisory set equals ADVISORY_REASONS (the row reads the real script)” (same
file, `readFileSync(join(REPO, "deploy/systemd/ai-digest-run.sh"))`). Rejected: an ERE like `([3-9]|[1-9][0-9]+)` in
`ORIGIN_MISMATCH_RE` (no link to the wrapper value, unreadable).

### Clause O copy (`ORIGIN_MISMATCH_CLAUSE`, `src/core/run-notify-failure.ts`)

Current (exact):

> `` `origin_mismatch=` powyżej 0: formularz newslettera lub testera odrzucił żądanie z adresu strony innego niż `PORTAL_PUBLIC_URL` (`reason=origin cause=mismatch`) — porównaj `PORTAL_PUBLIC_URL` w portal.env z adresem, którego używają odwiedzający (runbook § 16). ``

Proposed (DESIGN-GAP, `[human-review]` per change.md decision 2; the owner accepted „co najmniej 3 żądania” in FU 5 /
H-303, the confirm/unsubscribe noun phrase is the addition):

> `` `origin_mismatch=` co najmniej 3: formularz newslettera lub testera albo potwierdzenie lub wypis z linku w mailu odrzuciły w ciągu doby co najmniej 3 żądania z adresu strony innego niż `PORTAL_PUBLIC_URL` (`reason=origin cause=mismatch`) — porównaj `PORTAL_PUBLIC_URL` w portal.env z adresem, którego używają odwiedzający (runbook § 16). ``

The test anchors „porównaj `PORTAL_PUBLIC_URL` w portal.env” and „`reason=origin cause=mismatch`” are kept, so the
existing `O` constant in the test stays valid. `DOOR_FAILED_CLAUSE` (clause D) is unchanged.

### OB-415 / FU 7 — check mail sentence (`notify-failure`, branch `parsed.unit === "ai-digest-check.service"`)

- Today: `tokens = lastTokens(allLines, CHECK_REASONS_LINE_RE)`; `intro = \`${intro} Powody: ${tokens.join(", ")}.\``.
- Change: when `tokens.includes("edition-orphaned")`, append `FRIDAY_SENTENCE["edition-orphaned"]` after „Powody: ….”
  (space-joined, like the Friday branch). „Powody:” still lists the bare token; no other check token gains a sentence.
- Sentence (exact, unchanged, accepted H-306/H-318): „Tydzień jest oznaczony jako wysłany we wtorek (albo ma plik
  wtorkowego wydania), ale w root/data/editions.db nie ma jego wierszy (`by=week orphaned=`): magazyn wydań zniknął,
  np. po odtworzeniu kopii, i wydanie piątkowe nie zostanie zbudowane — sprawdź skrzynkę i runbook § 7.”
- The wrapper emits `check_fail edition-orphaned` in the check paths (`ai-digest-run.sh`, `CHECK_ORPHANED == yes`
  branches for `check-sent` and `check-sent --previous`), so the token reaches `run: mode=check alert=yes reasons=…`.
- Tests: `describe("check mail: the reasons line (daily-guardian OB-249)")` in `run-notify-failure.test.ts` pins the
  first text line as `${PLAIN} Powody: <tokens>.` for other tokens; add a row with `edition-orphaned` (line =
  `${PLAIN} Powody: edition-orphaned. ${FRIDAY_SENTENCE["edition-orphaned"]}`) and keep the existing rows byte-equal.
- Known inaccuracy (OB-414): after a restore following both editions, the sentence's „wydanie piątkowe nie zostanie
  zbudowane” is false; the owner accepted reuse (FU 7) and FU 8 records the risk in the runbook.

### OB-414 / FU 8 — runbook § 7 line (`deploy/README.md`, Wydania paragraph)

- Existing text (exact): „Znane fałszywe alarmy: (a) odtworzony tydzień, którego oba wydania wyszły (wiersz tygodnia
  trzyma `sent_at` wtorku, nic w `ai-digest.db` nie zapisuje wysyłki piątkowej), alarmuje w sprawdzeniu, dopóki
  tydzień nie wyjdzie z okna bieżący/poprzedni, a skrzynka to rozstrzyga; (b) ręczna wysyłka poprzedniego obrazu
  własnego tygodnia w poniedziałek–czwartek.”
- Missing (per FU 8 / audit OB-414): the count („do 6 alarmów kontroli, sob.–czw.”) and that the mailed sentence
  („wydanie piątkowe nie zostanie zbudowane”), now also in the check mail, is then wrong. Proposed amendment of (a):
  „… alarmuje w sprawdzeniu (do 6 razy, sobota–czwartek), dopóki tydzień nie wyjdzie z okna bieżący/poprzedni; zdanie
  maila („wydanie piątkowe nie zostanie zbudowane”, także w mailu kontroli) jest wtedy nieprawdziwe, a skrzynka to
  rozstrzyga”. No code.

### (e) `deploy/ops/ad-ops-root` `cmd_runs`

- The portal sed filter lists `newsletter_signup=`, `newsletter_confirm=`, `newsletter_unsubscribe=`,
  `newsletter_admin=`, `newsletter_db=`, `tester_request=` among kept words; the only rewrite on kept lines removes a
  ` | …` tail that is not an error name, then `cut -c1-330`. ` cause=mismatch` is not a `|` tail, so it is kept. No
  change; the reinstall after the deploy is needed only for `ai-digest-run.sh`.

### Other copies of the order/threshold facts

- `deploy/README.md` § 16 „Publiczne drzwi” bullet (sign-up: „nagłówek `Origin` musi równać się `PORTAL_PUBLIC_URL`,
  ukryte pole `website` to pułapka: wypełnione daje 202 i nic nie zapisuje …”) lists Origin before the honeypot but
  states no order explicitly; the docs phase may add „także przy obcym `Origin`” after „wypełnione daje 202”.
- `AGENTS.md` newsletter bullet („`Origin` must equal `PORTAL_PUBLIC_URL`, honeypot answers 202 and writes nothing”)
  states no order; the tester-request bullet does (above).

## Code References

- `src/core/tester/door.ts` `handleTesterRequest` — Origin block before `honeypotFilled`
- `src/core/newsletter/door.ts` `handleSubscribe`, `handleDoor`, `doorLog`
- `src/core/portal/public-form.ts` `originCause`, `originAllowed`, `ownOrigin`, `honeypotFilled` (no edit expected, so the audit-m3-fixes `readBoundedBody` follow-up does not fire)
- `src/core/portal/config.ts` `parsePublicUrl`, `readSessionConfig`
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch`
- `deploy/systemd/ai-digest-run.sh` `PORTAL_ORIGIN_MISMATCH_MAX`, `portal_errors_line`
- `deploy/systemd/ai-digest-run.test.ts` „origin_mismatch counts only cause=mismatch … alarms alone at 1”; the `PORTAL_ERROR_EREs` containment loop
- `src/core/portal/journal-seam.test.ts` „`originMismatch` matches only …”
- `src/core/portal/journal-emitters-scan.test.ts` `TEMPLATES` (needle `newsletter_${kind}=${word}`)
- `src/core/run-notify-failure.ts` `ORIGIN_MISMATCH_RE`, `ORIGIN_MISMATCH_CLAUSE`, `portalErrorClauses`, `FRIDAY_SENTENCE`, `CHECK_REASONS_LINE_RE`, check branch of the notify function
- `src/core/run-notify-failure.test.ts` „portal-errors names the failing door (OB-411)”, „check mail: the reasons line (daily-guardian OB-249)”, „the bash advisory set equals ADVISORY_REASONS”
- `deploy/ops/ad-ops-root` `cmd_runs` portal filter
- `deploy/README.md` § 7 Wydania „Znane fałszywe alarmy”, § 16 „Alarm błędów portalu”, „Publiczne drzwi”
- `AGENTS.md` tester-request bullet (door order), Client errors bullet (`origin_mismatch=` threshold)

## Architecture Insights

- Journal-word grammar is shared by three copies kept equal by tests: the emitter (`portalLog` detail), the fixture ERE
  (`deploy/engine-line-fixtures.ts`), and the wrapper literal (containment test). Thresholds live only in the wrapper;
  the mail clause reading a threshold is new, so it needs its own wrapper-reading test.
- Mail clauses read the wrapper's final daily line, never the journal tail (`PORTAL_ERRORS_LINE_RE`).

## Historical Context (from prior changes)

- `context/archive/2026-12-01-audit-s09-fixes/` — introduced `originCause`, `origin_mismatch=` (OB-408, threshold 1),
  clauses D/O (OB-411) and the `edition-orphaned` sentence rewrite; its plan used 4 phases (doors; daily mail; orphan;
  docs sweep), the doors phase with `Full e2e in phase gate: yes`, the others `no`.
- `context/foundation/human-ledger.md` H-301 (threshold 3 per day, after the honeypot), H-303 (clauses accepted, O
  follows the threshold), H-306/H-318 (orphan sentence accepted).

## Phase Shape (for `/10x-plan`)

1. **Doors: Origin after the honeypot; cause word on confirm/unsubscribe** — `src/core/tester/door.ts`,
   `src/core/newsletter/door.ts` + their unit tests. Driver: `tdd` (new rows fail first: filled honeypot + foreign
   Origin → 202 `reason=bot`; foreign Origin on confirm/unsubscribe logs `cause=mismatch`). Touches routes (the door
   handlers behind `/api/tester-request`, `/api/newsletter/*`) → `Full e2e in phase gate: yes`. Green on its own: the
   seam row asserting `newsletter_unsubscribe=… cause=mismatch` is a non-match is a static string and stays green.
2. **Counter and mails: ERE widened, threshold 3, clause O at ≥ 3, check-mail orphan sentence** —
   `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-run.test.ts`,
   `src/core/portal/journal-seam.test.ts`, `src/core/run-notify-failure.ts` (+ test). Driver: `tdd`. No rendered UI, no
   route → `Full e2e in phase gate: no`.
3. **Docs sweep** — `deploy/README.md` §§ 7 and 16 (and the „Publiczne drzwi” bullet: filled honeypot answers 202 also with a foreign `Origin`),
   `AGENTS.md` (tester-request order, Client errors threshold/doors). Driver: `impl`. `Full e2e in phase gate: no`.

No migration; no rendered UI and no visual gate (no view, nothing in `designs/` applies). `deploy/` changes need the
reinstall after the deploy (`scripts/prod-reinstall-local.sh`).

## Open Questions

- None blocking. `[human-review]` (carried from change.md decision 2): clause O's added noun phrase naming the mailed
  confirm/unsubscribe link and „w ciągu doby”; the counted confirm/unsubscribe refusals have no honeypot damping.
