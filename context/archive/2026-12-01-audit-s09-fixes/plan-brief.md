# audit-s09-fixes — Plan Brief

> Full plan: `context/changes/audit-s09-fixes/plan.md`
> Research: `context/changes/audit-s09-fixes/research.md`

## What & Why

The S-09 audit and its verify report found three silent losses: a tester request whose SMTP reply is lost answers
„Prośba wysłana” and never alarms (OB-407); a `PORTAL_PUBLIC_URL` that differs from the address visitors use closes both
public forms with an uncounted `refused reason=origin` (OB-408/OB-386); and a restore from backup hides a lost Tuesday
edition, so the Friday edition is never built and nothing says so (OB-389). The alarm mails are also vague or stale
(OB-411, follow-up 4).

## Starting Point

`door_failed=` (threshold 1) counts only a failed unsubscribe; Origin refusals are one word for absent, `null` and a
different origin; the orphan rule needs a `digest/<week>-2.md` file that snapshots never carry; the check reads an
orphaned week as „not sent”; the `verdict-skew` sentence calls the shipped one-pick rule „planowana”.

## Desired End State

One lost or refused visitor request, and one Origin mismatch, each raise the advisory `portal-errors` mail, which says
which door or what to check. After a restore, a week whose Tuesday send survives only in `ai-digest.db` prints
`by=week orphaned=1` and the check names it `edition-orphaned`. No visitor copy, snapshot set, store or migration changes.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| Tester lost request alarm | widen `door_failed=` to `tester_request=failed\|uncertain` and `newsletter_unsubscribe=busy`, threshold 1 `[human-review]` | same field and threshold the owner accepted for the unsubscribe | change.md / Research |
| Origin signal | `cause=absent\|null\|mismatch`, count only `mismatch` | a same-origin `fetch` always sends the real Origin, so only a mismatch is the config case | Research (Fetch Standard) |
| Origin count home (QUESTION 1) | new 14th field `origin_mismatch=`, threshold 1 `[human-review]` | different cause and remedy than a lost request | Plan |
| Orphan rule | week row `sent_at` Mon–Thu of its own ISO week, no edition rows | survives a restore without touching the snapshot (H-220) | Research |
| Weekday window (QUESTION 2) | Monday–Thursday, one constant | a manual Monday `send --tuesday` is possible; no added false positive | Plan |
| Mail copy | conditional clauses from the daily line + new `verdict-skew` ending, DESIGN-GAP | the daily line is in the alert's own journal | Research |
| Door helpers | move to `public-form.ts`, byte-identical | fired follow-up tester-request-form #2 | Research |

## Scope

**In scope:** OB-407 (alarm side), OB-396, OB-408 + OB-386, OB-411 + OB-402, OB-389, OB-391, OB-404, follow-up 4
(`verdict-skew`), follow-up tester-request-form #2; docs and seam sweep.

**Out of scope:** visitor copy (H-254), `capped` alarm (H-253), `accepted` count, snapshot set and pull script,
migrations, `newsletter_confirm=busy`, readiness origin check, the `readBoundedBody` follow-ups, other verify findings.

## Architecture / Approach

Each word ships with its parsers: TS fixture ERE + verbatim shell copy + seam rows in one phase. Doors log fixed words;
the wrapper counts them into the daily line; `notify-failure` reads that line from the same journal; the pure
`orphanedEditions` gets the week row's `sentAt`; a `check_alerts` hook in `step` turns the check's orphan exit into a
named reason.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Public doors (tdd, full E2E) | `cause=`, widened `door_failed=`, `origin_mismatch=`, shared helpers | fourteen-field line breaks a fixture or reader |
| 2. Mail sentences (tdd) | door/origin clauses, `verdict-skew` pointer | copy needs owner acceptance |
| 3. Restore-proof orphan (tdd) | `sent_at` rule, check `edition-orphaned`, real fixtures | Warsaw/UTC boundary of the weekday window |
| 4. Docs and seam sweep (impl) | AGENTS.md, runbook §§ 15–16, follow-ups file | stale „thirteen fields” text |

**Prerequisites:** branch `feat/audit-s09-fixes` at `350d342`; Docker for the installer test and shellcheck.
**Estimated effort:** ~4 implement sessions; deploy plus `prod-reinstall-local.sh` at ship.

## Open Risks & Assumptions

- A script forging `Origin` with JSON triggers an advisory mail (accepted).
- The previous image's manual Mon–Thu send of its own week reads as orphaned on the new image (rare).
- An explicit Tuesday resend moves `sent_at`; a later restore stays silent (documented false negative).
- No production browser sample yet; the Fetch Standard text is the evidence.

## Success Criteria (Summary)

- One lost tester request, one busy unsubscribe or one Origin mismatch produces an advisory mail naming its cause.
- A restored root with a Tuesday-sent week and no edition rows alarms on Friday and in the check as `edition-orphaned`.
- Gates green at baseline + delta (unit 246 files / 4905 tests, E2E 140), no retry-only pass.
