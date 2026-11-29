# audit-m3-fixes — Plan Brief

> Full plan: `context/changes/audit-m3-fixes/plan.md`
> Research: `context/changes/audit-m3-fixes/research.md`

## What & Why

The closing observability audit of run 2026-11-28-m3 (PR #141) found one critical and ten high gaps in the M-3 code:
a failed newsletter unsubscribe or confirm disappears without a trace (OB-345), the daily alarm's fault list lags the
code, four new stores are invisible in readiness, a missing guest store is silent, a truncated chat answer is stored
as complete, and a lost `editions.db` reads as an ordinary sent week while Friday exits alarm without naming why.
This change makes each of those failures leave a fixed word that a parser counts or names.

## Starting Point

Production runs `a6743ad` (S-07). The journal contract is „fixed words + parser + seam test”, but nothing forces a
new failure word into the `fault` ERE; the stores added in M-3 reuse other stores' words or none.

## Desired End State

A failed unsubscribe alarms the owner the same day; every failure emitter is either counted or listed as a state with
a reason (a scan test enforces it); `ssh ad-ops status` shows the four new stores and the check alarms on a bad or
vanished one; plan tiles say „Silnik pracuje”/„Niedostępne” instead of „brak odczytu”; a cut chat answer ends as an
error; an orphaned Tuesday edition and every alarming Friday exit carry a named reason with a (proposed) sentence.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Failed unsubscribe threshold | New last daily field `door_failed=`, threshold 1 `[human-review]` | One fault yields two lines, under `faults` 3; PRD „wypis zawsze działa” | Research / Plan |
| Relay-wide SMTP refusal | Classify by nodemailer `err.command`; only `RCPT TO` 55x stays `rejected` `[human-review]` | Keeps S-07 F4 without a bot-raisable threshold | Research |
| Absent newsletter store, visitor page | Stays `done`/`invalid`; journal `reason=no_store`, null root counted `failed` | No subscriber exists there; accepted copy H-208/H-209 | Research |
| Lost guests/newsletter store | Check-mode stamps + `guests-lost`/`newsletter-lost` | Only the check reads readiness; no sentence needed | Research |
| Store identity on fault lines | `<store>_db=error` head, `withReadPass` store parameter, `guests_db=error op=` | Same-phase ERE rule keeps every renamed line counted | Research / Plan |
| `plan_unparsed` | Informational only | No owner action; no new sentence | Research |
| Chat truncation | `error` with fixed `cause=`, shipped generic copy | No new UI copy | Research |
| Orphaned edition | `-2.md` file without rows → `by=week orphaned=<n>`, exit 1, current image only | H-145: no rollback alarm | Research |
| Friday reasons | Five new reasons + DESIGN-GAP sentences + equality test | Every editions-era alarming exit named (older ones stay OB-337) | Research / Plan |
| Phase count | Six: door ERE words ride with the door, plan+chat merge, store words split portal/parsers (plan review) | Same files, each phase vertical, each sized for one agent | Plan / Plan review |

## Scope

**In scope:** OB-345, OB-346, OB-347, OB-353, OB-354, OB-359, OB-360, OB-369, OB-376, OB-377, OB-382, OB-383 and the
same-line OB-388, OB-387, OB-361/OB-290, OB-352, OB-355, OB-357, OB-375, F7, editions follow-ups #6, #9, #10.

**Out of scope:** migrations, new page copy, rollback alarms (H-145), Tuesday windows (H-177), other audit findings,
timers/secrets/Caddy/home device.

## Architecture / Approach

Each phase changes a word together with every parser that reads it (`deploy/engine-line-fixtures.ts`, the wrapper's
verbatim copy, `ad-ops-root`, `prod-verify.sh`, seam tests). Deploy order at ship: image, then reinstall `deploy/`;
the plan's table shows every image/wrapper combination stays parseable.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Newsletter door (tdd, e2e yes) | fault callback, busy/no_store/no_root, SMTP stages, `door_failed=` | page states must not change (E2E) |
| 2. Store words, portal (tdd, e2e yes) | 4 readiness lines + F7, store heads, guest identity, ERE heads | renamed fault lines left uncounted |
| 3. Store words, parsers (tdd, e2e no) | `ad-ops-root`/wrapper/`prod-verify` keys, new check line, lost stamps | an arm default swallowing a new key |
| 4. Fault list + scan (tdd, e2e no) | ERE completion, `journal-emitters-scan.test.ts` | scan too loose to catch a real emitter |
| 5. Agent adapters (tdd, e2e yes) | plan counters + tiles, chat/share/preview end of turn, two auth words | SDK shape of a truncated turn unproven |
| 6. Editions + seam sweep (tdd, e2e no) | orphan check, five Friday reasons, #9/#10, docs | grep tolerance for ` edition=` tags |

**Prerequisites:** branch `feat/audit-m3-fixes` at `a6743ad` + docs; no owner action before implement.
**Estimated effort:** six implement sessions plus review and ship.

## Open Risks & Assumptions

- Whether the CLI ends a `max_output_tokens` turn as success + `stop_reason` or `is_error` is unproven; both handled.
- A short uncounted window for `guests_db=error` between the image deploy and the reinstall.
- Owner rows: threshold 1, SMTP classification, five Friday sentences.

## Success Criteria (Summary)

- No M-3 failure word ships without being counted or listed with a reason (scan test green).
- After the ship, `ssh ad-ops status` shows the four new store keys and the daily line ends ` door_failed=<n>`.
- Local gate and `ci-local` green with baseline + delta, no retry-only passes.
