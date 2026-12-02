<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: origin-mismatch-threshold

- **Plan**: context/changes/origin-mismatch-threshold/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-02
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in the impl-review step)

Diff `main...HEAD` (code): `src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts`
`handleSubscribe` and `handleDoor`, `src/core/run-notify-failure.ts` (`ORIGIN_MISMATCH_MAX`, `ORIGIN_MISMATCH_RE`,
`ORIGIN_MISMATCH_CLAUSE`, `portalErrorClauses`, the check branch of `runNotifyFailure`), `deploy/engine-line-fixtures.ts`
`PORTAL_ERROR_EREs.originMismatch`, `deploy/systemd/ai-digest-run.sh` (`PORTAL_ORIGIN_MISMATCH_MAX`,
`portal_errors_line`), their tests, `deploy/README.md`, `AGENTS.md`. Every planned file is in the diff; nothing outside
the plan's file list changed in `src/`, `deploy/`, `scripts/`, `tests/`. No migration (no file under any
`*-migrations/` in the diff). No hook bypass: `.claude/` untouched, no `--no-verify` in the history (every phase commit
carries the normal message).

Plan adherence (each contract read against the code):

- Phase 1: both sign-up doors now run type, size, body, config, `honeypotFilled`, `originAllowed(required: true)`,
  consent; `handleDoor` logs `doorLog(kind, "refused", \`origin cause=${originCause(…)}\`)`, `doorLog`'s signature and
  template unchanged (emitter-scan needle `newsletter_${kind}=${word}` literal). MATCH.
- Phase 2: ERE identical in the fixture and the wrapper copy (four heads); `PORTAL_ORIGIN_MISMATCH_MAX=3`; clause O gated
  `Number(…) >= ORIGIN_MISMATCH_MAX` with the exported constant 3 held equal to the wrapper by a row that reads the real
  script; check mail appends `FRIDAY_SENTENCE["edition-orphaned"]` only when the token is present; clause D unchanged.
  MATCH.
- Phase 3: runbook § 7 (a) and § 16, `AGENTS.md` tester/newsletter order and Client errors bullet state the new order,
  four doors, threshold 3, clause O from 3. MATCH.

Write endpoints (the open doors): auth posture unchanged (`src/proxy.ts`, `src/core/portal/gate.ts`, the routes and
`role-guard-scan.test.ts` untouched). Input validation unchanged (type, size, body before everything; consent, address,
note after). Configuration stays first (503 before the honeypot). A filled honeypot answers `202 {}` with every Origin
(absent, `null`, foreign) and logs only `reason=bot`: the answer is byte-identical to a same-origin bot, so the Origin
refusal is not revealed; the honeypot branch writes nothing and sends nothing (the store directory of the scratch root
stayed empty), so accepting a cross-site POST there carries no CSRF effect. With an empty honeypot a foreign Origin is
still 403 `reason=origin cause=mismatch` on both sign-up doors (CSRF posture as before). Confirm/unsubscribe answer as
before (403 on a foreign Origin, `null` passes to the token path).

Real door handlers under `tsx` (scratch root under the session scratchpad, never `data/`), answers and lines:

```
tester  honeypot origin=https://evil.invalid|null|absent -> 202 {}   portal: tester_request=refused reason=bot (x3)
signup  honeypot origin=https://evil.invalid|null|absent -> 202 {}   portal: newsletter_signup=refused reason=bot (x3)
tester  empty honeypot foreign -> 403   portal: tester_request=refused reason=origin cause=mismatch
signup  empty honeypot foreign -> 403   portal: newsletter_signup=refused reason=origin cause=mismatch
confirm foreign -> 403                  portal: newsletter_confirm=refused reason=origin cause=mismatch
confirm null -> 303                     portal: newsletter_confirm=unknown reason=no_store
unsubscribe foreign -> 403              portal: newsletter_unsubscribe=refused reason=origin cause=mismatch
unsubscribe null -> 303                 portal: newsletter_unsubscribe=unknown reason=no_store
```

Real wrapper (`PORTAL_*_MAX`, `portal_count` and `portal_errors_line` extracted verbatim from
`deploy/systemd/ai-digest-run.sh`; only `run`/`unit_enabled`/`add_reason`/stamp writers stubbed; the journal is the
twelve lines above):

```
all 12 lines         -> run: mode=daily portal_errors=0 … door_failed=0 origin_mismatch=4   reasons=portal-errors
first 2 mismatches   -> run: mode=daily portal_errors=0 … door_failed=0 origin_mismatch=2   reasons=none
the 6 bot lines only -> run: mode=daily portal_errors=0 … door_failed=0 origin_mismatch=0   reasons=none
```

Real `pnpm run notify-failure` (CLI entry, scratch `AI_DIGEST_ROOT`, a local in-process `smtp-server` sink on
127.0.0.1:3199, never a real host; the SMTP password appears in no mail file):

- daily, `door_failed=1 origin_mismatch=2`, reasons `portal-errors` → subject „AI Digest — ostrzeżenie: portal-errors
  (dzienny run wykonany)”, intro + advisory sentence + clause D only (no clause O).
- daily, `door_failed=0 origin_mismatch=4` → intro + advisory sentence + clause O „`origin_mismatch=` co najmniej 3: …
  odrzuciły w ciągu doby co najmniej 3 żądania …”.
- check, reasons `edition-orphaned` → subject „AI Digest — alarm kontroli (exit 1)”, intro „… Powody:
  edition-orphaned. Tydzień jest oznaczony jako wysłany we wtorek … i wydanie piątkowe nie zostanie zbudowane — sprawdź
  skrzynkę i runbook § 7.”

Deliberate break re-executed (tdd RED of phases 1 and 2): Origin block moved back before the honeypot in
`handleSubscribe` and `ORIGIN_MISMATCH_MAX` set to 1 → 5 red: three `door.test.ts` rows „a filled honeypot with a
foreign | the literal null | an absent origin answers 202 as a bot” (`expected 403 to be 202`), „origin_mismatch below the
threshold (2) adds no clause O” and „ORIGIN_MISMATCH_MAX equals the wrapper's PORTAL_ORIGIN_MISMATCH_MAX” (`expected 1 to
be 3`); restored, `git diff --quiet`. Meta-check: the red is on the status code, not only the log word, so the door rows
prove the order; the own-Origin honeypot row stays green under the break by design (both orders answer 202 there), so
it guards the bot answer, not the order.

Seam sweep (row 3.4): one threshold pair only (wrapper `PORTAL_ORIGIN_MISMATCH_MAX=3`, `ORIGIN_MISMATCH_MAX`, equality
row); one ERE in two copies (containment row); no „two required doors”, „before the honeypot”, „threshold 1” beside
`origin_mismatch` in `src/`, `deploy/`, `AGENTS.md` (the „próg 1”/„threshold 1” hits are `PORTAL_DOOR_FAILED_MAX`, true);
`handleSubscribe` comment names the honeypot; `deploy/ops/ad-ops-root` `cmd_runs` already keeps `newsletter_confirm=`
and `newsletter_unsubscribe=` (no change needed); both anon E2E specs unchanged (`git diff main...HEAD -- tests/` empty)
and their foreign-Origin cases send `website: ""` and expect 403 (row 1.6).

## Findings

### F1 — Confirm/unsubscribe mismatches have no bot damping

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/door.ts `handleDoor`; deploy/systemd/ai-digest-run.sh `portal_errors_line`
- **Detail**: A script posting the confirm/unsubscribe form with a foreign Origin is counted in `origin_mismatch=` with no honeypot (the pages have none); threshold 3 per 24 h is the only damping. Already the plan's `[human-review]` decision 2 and `[human]` row 2.7.
- **Fix**: none in this change; the owner decides in row 2.7.
- **Decision**: ACCEPTED — carried by `[human]` row 2.7

### F2 — The own-Origin honeypot row cannot prove the order

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/core/newsletter/door.test.ts, src/core/tester/door.test.ts (the „filled honeypot … own origin” rows)
- **Detail**: Under the Origin-before-honeypot break the own-Origin row stays green (both orders answer 202). The three other Origin rows go red, so the order is proved; the own-Origin row only pins the bot answer.
- **Fix**: none needed.
- **Decision**: ACCEPTED

### F3 — Mixed-version window after deploy, before reinstall

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `PORTAL_ORIGIN_MISMATCH_MAX`; scripts/prod-reinstall-local.sh
- **Detail**: Between `prod-deploy-local.sh deploy` and `prod-reinstall-local.sh` the old wrapper (threshold 1, two doors) reads the new image's lines; a filled-honeypot bot no longer counts, so the window can only alarm less. The plan's mixed-version table covers it; the ship step must run the reinstall.
- **Fix**: none; ship runs `scripts/prod-reinstall-local.sh <sha>` after the deploy.
- **Decision**: ACCEPTED

MERGE: CLEAR — no critical finding, every automated criterion met and observed green (lint, typecheck, Vitest 246/4951, build, smoke, full E2E), the real wrapper and the real notify-failure path behave as planned.
