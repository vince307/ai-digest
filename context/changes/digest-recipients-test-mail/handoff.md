# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-new` step of run `2026-11-18-silent-fallbacks-s09`. The change folder exists with `change.md`
(status `new`), roadmap claims checked against the repo, scope, design gaps and triggered follow-ups. The next agent
must not get wrong: `MAIL_TO` stays required and stays the alert address; `PORTAL_LOGIN_EMAIL` never enters the portal
store; recipients are a key in the existing `settings.db` `settings` table, so no migration (unless research proves a
table is needed — then the migration-triggered follow-ups enter scope).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `eb72da0` |
| Commits | 1 on this step: `docs(digest-recipients-test-mail): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/change.md` | identity; roadmap-claim table; scope; migration verdict (none expected); `deploy/` impact; design source and DESIGN-GAP candidates G1–G3; triggered follow-ups; coarse phase cut; `## Autonomous decisions` 1–8 |
| `context/changes/digest-recipients-test-mail/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-recipients-test-mail` |
| kebab-case + uniqueness of the change id (`context/changes/`, `context/archive/`) | ok, no collision |
| `diff` of FR-013 lines between `prd-v2.md` and `prd-v3.md` | identical |
| gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research digest-recipients-test-mail`

## 5. Open

- Research questions (from `change.md`): storage format of `digest_recipients` (JSON vs joined); To vs Bcc and
  partial `rejected` handling in `src/core/run-send.ts` `sendOneWeek` with several recipients and the
  `send_started_at` marker; redaction of stored addresses in `src/core/mail/smtp.ts` `redactor`; reuse or lift of
  `src/core/share/rules.ts` `parseRecipients`; the Friday alarm word in `deploy/systemd/ai-digest-run.sh` for a
  store-fault fallback; whether `portal.env` and `secrets.env` SMTP copies make a portal test mail misleading
  (decision 6); test-mail cap and journal word `test_mail=`; `deploy/ops/ad-ops-root` word list.
- DESIGN-GAPs to number in the plan: G1 „Adresy digestu” card on `/settings`; G2 „Wyślij mail testowy” states; G3 the
  test mail's subject/body. The kit (`designs/`) has only `RecipientForm` copy and `SentConfirmation`.
- Triggered follow-ups: filters-prompts-model 11 (`src/core/settings/operations.ts`/`src/core/db/settings.ts` one
  transaction) and 13 (`src/app/settings/settings-props.ts` store words) — fold in or re-defer at plan time;
  team-summary-share „recent-recipients” — out of scope (decision 8); usage-metering 6.7 cost line — out (owner
  2026-11-18 „nie teraz”).
- Roadmap still cites `prd-v2.md`; current PRD is `prd-v3.md` (FR-013/014 unchanged). Not edited here.
- Server steps after ship (candidate `[human]` rows): reinstall `deploy/` for the new `portal:` and Friday words.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` rows 1–8 (each with the reversal condition). Summary: next step research
(fixed by the run); recipients as a `settings` key, no migration (reverses if history/metadata is needed); `MAIL_TO`
stays as fallback and alert address (reverses if the owner wants alerts on the list); engine reads through an
effective read (FR-014); a store-fault fallback is loud (reverses if the owner accepts silence); test mail through the
portal transport (reverses if the SMTP copies diverge or the owner wants the engine path proven, then an S-08 spool
kind); the portal never shows `MAIL_TO`'s value (reverses if the owner wants it visible); share default recipients out
of scope. The skill's „copy next command to clipboard” step was skipped (unattended run).
