# origin-mismatch-threshold — Plan Brief

> Full plan: `context/changes/origin-mismatch-threshold/plan.md`
> Research: `context/changes/origin-mismatch-threshold/research.md`

## What & Why

Follow-ups 5–8 of the archived `audit-s09-fixes`, as the owner decided them on 2026-12-02 (H-301, H-303, H-306/H-318):
a bot that fills the honeypot must never count as an Origin mismatch, the `origin_mismatch=` alarm fires at 3 per day,
confirm/unsubscribe Origin refusals get a cause word and join the count, the check mail explains `edition-orphaned`, and
the runbook names the restore false alarm honestly.

## Starting Point

Both sign-up doors check `Origin` before the honeypot; confirm/unsubscribe log `reason=origin` with no cause; the daily
counter reads two doors at threshold 1; clause O fires on any count; the check mail prints only the bare token.

## Desired End State

Filled honeypot → `202 {}` `reason=bot` whatever the Origin; four doors counted at `PORTAL_ORIGIN_MISMATCH_MAX=3`;
clause O („co najmniej 3 żądania”) only at ≥ 3, tied to the wrapper constant by a test; the check mail appends the
accepted orphan sentence; runbook § 7/§ 16 and AGENTS.md match. Daily line shape unchanged (fourteen fields).

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Threshold, door order, sentences | 3 per day; Origin after the honeypot; clause O and orphan sentence accepted | Owner decided | Owner (ledger) |
| Where the honeypot goes | after config, before Origin | keeps the config-first rule and its test | Research |
| Cause on confirm/unsubscribe | `doorLog(…, "origin cause=<originCause>")`, signature unchanged | emitter-scan needle stays literal | Research |
| Clause O gate | numeric ≥ exported `ORIGIN_MISMATCH_MAX`, equality test reads the real wrapper | the clause is never false | change.md / Research |
| Confirm/unsubscribe in the same counter and clause | widen `originMismatch`, clause names the mail link `[human-review]` | no fifteenth field for a low finding | change.md |
| Phases | 3 (doors; readers + mails; docs) | the check-mail sentence shares the notify-failure file with clause O | Plan |

## Scope

**In scope:** door order (2 doors), cause word (`handleDoor`), ERE widening (fixture + wrapper + seam), threshold 3,
clause O gate and copy, check-mail orphan sentence, runbook §§ 7/16, AGENTS.md.

**Out of scope:** visitor copy, honeypot on confirm/unsubscribe, new fields/reasons, `public-form.ts`, `ad-ops-root`,
audit-s09-fixes FU 4, migrations, snapshots.

## Architecture / Approach

Words flow emitter (doors, `portalLog`) → fixture ERE + wrapper copy (containment test) → daily line → mail clauses
(`run-notify-failure.ts`). Phase 1 changes the emitters, phase 2 every reader, phase 3 the docs; each green alone.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Doors (tdd, full E2E) | honeypot before Origin; `cause=` on confirm/unsubscribe | breaking the config-first order |
| 2. Readers + mails (tdd) | four-door ERE, threshold 3, clause O at 3, check-mail sentence | wrapper and fixture copies drifting |
| 3. Docs + seam sweep (impl) | runbook §§ 7/16, AGENTS.md, stale comments | a stale „próg 1” left behind |

**Prerequisites:** branch `feat/origin-mismatch-threshold`; Docker for the installer test and shellcheck (phase 2).
**Estimated effort:** 3 short phases; reinstall of `deploy/` after the deploy.

## Open Risks & Assumptions

- Confirm/unsubscribe have no honeypot; threshold 3 is the only damping (`[human-review]`, row 2.7).
- Between deploy and reinstall the old wrapper reads the new lines; it can only alarm less.
- After a restore of a week with both editions sent, the check mail's orphan sentence is false; documented in § 7.

## Success Criteria (Summary)

- A honeypot bot never reaches `origin_mismatch=`; 1–2 mismatches a day stay quiet, 3 alarm with a true clause O.
- The check mail for `edition-orphaned` explains it; the runbook says when that explanation is wrong.
