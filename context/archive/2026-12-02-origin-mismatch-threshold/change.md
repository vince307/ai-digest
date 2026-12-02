---
change_id: origin-mismatch-threshold
title: Próg origin_mismatch 3 po honeypocie, przyczyna originu na potwierdzeniu i wypisie, zdanie sieroty w mailu kontroli
status: archived
created: 2026-12-02
updated: 2026-12-02
archived_at: 2026-12-02T15:23:07Z
---

## Notes

NON-ROADMAP change `fix:origin-mismatch-threshold` (run `2026-12-02-origin-mismatch-threshold`, the run's only change),
branch `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` (merge of #151; code tree = `eb619b5`, #149
`audit-s09-fixes`, = production; `git diff eb619b5..2a01213 -- src deploy scripts` is empty). Not in
`context/foundation/roadmap.md`: no roadmap status edit. HOW FAR: full ship (profile § 5).

Sources (all on `main`):

- Owner decisions 2026-12-02: `context/foundation/human-ledger.md` `## Session 2026-12-02 (Step 6 after run
  2026-12-01-audit-s09-fixes)`, rows H-300…H-326; binding here: H-301 group (check `Origin` after the honeypot,
  threshold 3 per day, chosen over 2 and 5), H-303 (clauses D and O accepted; clause O follows the threshold change),
  H-306/H-318 (`FRIDAY_SENTENCE["edition-orphaned"]` accepted as shown), audit PR #150 row (OB-413 → follow-up 5,
  OB-412 → 6, OB-415 → 7, OB-414 → 8).
- `context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md` follow-ups 5, 6, 7, 8 (all
  `Trigger: fix:origin-mismatch-threshold`).
- Audit report `context/audits/observability/2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md`
  (OB-412…OB-415).
- Worked examples: `context/archive/2026-12-01-audit-s09-fixes/`, `context/archive/2026-11-30-tester-request-form/`.

Lesson applied (`lessons.md`, the only lesson): a retry-only pass is accepted only for a known flaky with an open
issue — binds the implement, impl-review and ship steps of this change.

The substance is decided by the owner (threshold 3, Origin after the honeypot, clause O accepted, Friday sentence
accepted); this change does not reopen it.

## Scope

**In:**

- **OB-413 / follow-up 5**: move the `Origin` check after `honeypotFilled` in both sign-up doors
  (`src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts` `handleSubscribe`); a filled honeypot
  stays `202 {}` + `reason=bot` whatever its `Origin`. Raise `PORTAL_ORIGIN_MISMATCH_MAX` to 3 in the wrapper and in
  every place that states the threshold (tests, runbook § 16, AGENTS.md). Clause O of `src/core/run-notify-failure.ts`
  (`ORIGIN_MISMATCH_CLAUSE`) says „co najmniej 3 żądania” and fires only when the count reaches the threshold.
- **OB-412 / follow-up 6**: `handleDoor` (confirm/unsubscribe) logs `reason=origin cause=<word>` from `originCause`
  like the two sign-up doors; `origin_mismatch=` counts it only for `cause=mismatch` (widen the `originMismatch` ERE in
  `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` and its wrapper copy in `portal_errors_line`, plus the seam rows).
- **OB-415 / follow-up 7**: the check-mail branch of `notify-failure` adds `FRIDAY_SENTENCE["edition-orphaned"]` when
  the check's reasons carry `edition-orphaned` (the bare token stays in „Powody:”).
- **OB-414 / follow-up 8**: runbook `deploy/README.md` § 7 known-risk line only (no code).

**Out:** follow-up 4 of audit-s09-fixes (Tuesday-resend false negative; trigger is an owner report), every other open
finding of the audit (OB-412…OB-415 are its only new ids), owner-route `readBoundedBody` copies (follow-up 1, trigger not
fired: no owner route is edited).

**No migration** (profile § 4): no store, table or track changes; `ai-digest.db` stays at track length 8.

**No rendered UI**: no view, no kit screen and no visual gate are involved; nothing in `designs/` applies. The copy this
change binds is mail and runbook text only (below). E2E: no spec is expected to change (the existing foreign-Origin
cases in `tests/e2e/newsletter-door.anon.spec.ts` and `tests/e2e/tester-request.anon.spec.ts` send an empty honeypot,
so they still answer 403); the full suite runs in CI as usual.

**`deploy/` changes → reinstall needed after the deploy**: `deploy/systemd/ai-digest-run.sh` (`PORTAL_ORIGIN_MISMATCH_MAX`,
the `origin_mismatch` ERE in `portal_errors_line`) and `deploy/README.md`; `deploy/engine-line-fixtures.ts` is test
data. `deploy/ops/ad-ops-root` `cmd_runs` already keeps `newsletter_confirm=`/`newsletter_unsubscribe=` lines, so no
`ad-ops` change is expected (research confirms).

Expected coarse phases (the plan fixes them, ≤ 4): (1) door order + `handleDoor` cause word (core + unit tests);
(2) threshold 3 + ERE widening in fixtures, wrapper and seam + clause O; (3) check-mail sentence; (4) docs sweep
(runbook §§ 7, 16, AGENTS.md).

### Copy keys this change binds

| Key | File | Change |
|---|---|---|
| `ORIGIN_MISMATCH_CLAUSE` (clause O) | `src/core/run-notify-failure.ts` | „powyżej 0” → „co najmniej 3 żądania”; names the mailed confirm/unsubscribe link too (OB-412 counts it) |
| `FRIDAY_SENTENCE["edition-orphaned"]` | `src/core/run-notify-failure.ts` | text unchanged (accepted H-306); reused in the check mail |
| `DOOR_FAILED_CLAUSE` (clause D) | `src/core/run-notify-failure.ts` | unchanged |
| runbook § 7 (Wydania paragraph, „Znane fałszywe alarmy”) | `deploy/README.md` | known-risk sentence for OB-414 |
| runbook § 16 (portal-error-counting bullet, `origin_mismatch`) | `deploy/README.md` | threshold 3, order after the honeypot, confirm/unsubscribe in the count |
| AGENTS.md tester-request bullet (door order), Client errors bullet (`origin_mismatch=` threshold, doors) | `AGENTS.md` | same facts |

## Claims checked against the repo (`feat/origin-mismatch-threshold` at `2a01213`, 2026-12-02)

Every claim below is a plan-time claim from the follow-ups (written on `eb619b5`) or the audit; each was re-read in code
now.

| Claim (source) | Repo now (symbol) | Correction |
|---|---|---|
| Both sign-up doors check `Origin` before the honeypot (FU 5, OB-413) | **True.** `handleTesterRequest`: config → `originAllowed(…, { required: true })` → `honeypotFilled(fields.website)`; `handleSubscribe` same order, with the comment „Configuration before the origin check and any store access” | none; the config-first rule stays (the honeypot moves between config and Origin, or right after Origin is checked — research picks; the owner's rule is only „after the honeypot”) |
| `PORTAL_ORIGIN_MISMATCH_MAX` lives in the wrapper „and every copy: `deploy/engine-line-fixtures.ts`, seam rows, runbook § 16, AGENTS.md” (FU 5) | **Partly.** The constant exists once: `deploy/systemd/ai-digest-run.sh` `PORTAL_ORIGIN_MISMATCH_MAX=1`. `deploy/engine-line-fixtures.ts` holds only the ERE `PORTAL_ERROR_EREs.originMismatch` (no threshold); `src/core/portal/journal-seam.test.ts` has ERE rows only. The threshold „1” is stated in `deploy/systemd/ai-digest-run.test.ts` (`origin_mismatch counts only cause=mismatch … alarms alone at 1`), runbook § 16 („próg 1, `PORTAL_ORIGIN_MISMATCH_MAX`”) and AGENTS.md (Client errors bullet, „threshold 1”) | threshold copies = wrapper constant, wrapper test, runbook § 16, AGENTS.md; fixtures and seam change only for OB-412 (ERE widening) |
| Clause O wording becomes „co najmniej 3 żądania” (FU 5, H-303) | `ORIGIN_MISMATCH_CLAUSE` starts „`origin_mismatch=` powyżej 0”; `portalErrorClauses` adds it whenever `ORIGIN_MISMATCH_RE` (`origin_mismatch=([1-9][0-9]*)`) matches | **Addition:** with threshold 3, a count of 1–2 can share a mail with another `portal-errors` cause, and the clause would then be false. The clause fires only at ≥ 3 (a fourth copy of the threshold; research decides between an ERE and a numeric compare and how the copies stay equal, e.g. a seam test against the wrapper constant) |
| `handleDoor` refuses confirm/unsubscribe on `Origin` with no cause word and no count (FU 6, OB-412) | **True.** `handleDoor`: `originAllowed(…, { required: false })` → `doorLog(kind, "refused", "origin")` → `newsletter_<kind>=refused reason=origin`; `journal-seam.test.ts` asserts `newsletter_unsubscribe=refused reason=origin cause=mismatch` does NOT match `originMismatch` | With `required: false`, `absent` and `null` pass, so the only reachable refusal is `cause=mismatch` (an unparsable `PORTAL_PUBLIC_URL` is refused earlier by `readSessionConfig` `parsePublicUrl` — research confirms). The seam row flips to a match; `doorLog` gains a detail tail (it takes a single `reason` word today) |
| Check mail prints only the bare token (FU 7, OB-415) | **True.** `notify-failure` check branch: `intro = \`${intro} Powody: ${tokens.join(", ")}.\`` from `CHECK_REASONS_LINE_RE`; the Friday/Tuesday branch maps tokens through `FRIDAY_SENTENCE` | add `FRIDAY_SENTENCE["edition-orphaned"]` after „Powody:” when the token is present; other check tokens unchanged |
| Runbook § 7 lacks the OB-414 risk (FU 8) | **Partly false.** § 7 Wydania paragraph already says „Znane fałszywe alarmy: (a) odtworzony tydzień, którego oba wydania wyszły … alarmuje w sprawdzeniu, dopóki tydzień nie wyjdzie z okna bieżący/poprzedni” | the line adds only what is missing: up to 6 check alarms (Sat–Thu) and that the mail sentence („wydanie piątkowe nie zostanie zbudowane”), now also in the check mail (OB-415), is then wrong — the inbox decides |
| `origin_mismatch=` counts only `newsletter_signup|tester_request` (audit) | **True.** `PORTAL_ERROR_EREs.originMismatch` = `^portal: (newsletter_signup|tester_request)=refused reason=origin cause=mismatch( |$)`; wrapper `portal_errors_line` same literal | widen both copies to `newsletter_confirm|newsletter_unsubscribe` (fixture comment „on the two required doors” changes too) |

## Open follow-ups whose trigger names this change

Only `context/archive/2026-12-01-audit-s09-fixes/follow-ups/review-fixes.md` carries `Trigger: fix:origin-mismatch-threshold`:

| Follow-up | Take |
|---|---|
| 5 — Origin after honeypot, threshold 3, clause O | **In** (with the clause-fires-at-3 addition above) |
| 6 — cause word on confirm/unsubscribe | **In** |
| 7 — check mail sentence | **In** |
| 8 — restore after both editions (runbook only) | **In**, runbook line only |

Other open follow-ups touching the same symbols (cheap check only):

| Follow-up | Take |
|---|---|
| audit-m3-fixes „`readBoundedBody` follow-up (public-form) — Trigger: the next change to `src/core/portal/public-form.ts`” | Fires only if the plan edits `public-form.ts`; `originCause` already exists there, so no edit is expected. If one is made, re-arm (the four owner-route copies are out of scope, same as audit-s09-fixes FU 1) |
| summarise-failure-visibility #4 (`verdict-skew` „planowana”, Trigger: next alarm fix slice) | Already closed by audit-s09-fixes phase 2 (its FU 3 records it); nothing to do |
| audit-s09-fixes FU 4 (Tuesday-resend false negative) | Out: trigger is an owner report, not this change |

## Autonomous decisions

1. **Clause O fires only at the threshold (≥ 3), not at > 0.** Chosen: gate the clause on the same number as the wrapper.
   Rejected: keep `> 0` with the new wording (a false sentence whenever 1–2 mismatches share a mail with another
   `portal-errors` cause); keep the old wording (contradicts H-301/H-303). Why: the owner accepted „co najmniej 3
   żądania”, which is only true at ≥ 3. Would change: the owner wanting the clause to describe any count (then the
   wording, not the gate, changes).
2. **OB-412 rides the same counter and the same clause.** Chosen: `newsletter_confirm|newsletter_unsubscribe=refused
   reason=origin cause=mismatch` join `origin_mismatch=` (the follow-up says so) and clause O names the mailed
   confirm/unsubscribe link besides the two forms. `[human-review]`: the clause text grows beyond the owner-accepted
   „co najmniej 3” adaptation (one more noun phrase). Rejected: a separate field (the 14-field line has readers; a 15th
   field needs every parser touched for a low finding). Would change: the owner preferring the clause to stay about the
   two forms only.
3. **Next step is `/10x-research`, not `/10x-plan`** (the skill's default). Why: the step prompt fixes it, and the
   order inside the doors (honeypot vs config), the `doorLog` tail and the way the four threshold copies stay equal need
   code reading first. Would change: nothing in this run.
4. **No `/10x-frame`.** The framing was settled by the owner (H-301 picked among threshold 2/3/5 and the order); there
   is no symptom-vs-cause ambiguity left.
