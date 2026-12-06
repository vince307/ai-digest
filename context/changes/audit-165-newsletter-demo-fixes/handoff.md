# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-new` step of run `2026-12-06-audit-165-fixes`: the change identity exists with the audit-claim table,
scope, follow-up takes and the migration stance. Next agent: do not add an `editions-migrations`/`newsletter-sends-migrations`
file for OB-433 — the previous image throws `DB_TOO_NEW` on a newer track (`src/core/db/open.ts`), see change.md § Migration.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes`, cut from `main` at `cd5de9d` (prod `f185e03` + AGENTS doc-path fix) |
| Commits | 1 on top of `cd5de9d` (this step: `docs(audit-165-newsletter-demo-fixes): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-165-newsletter-demo-fixes/change.md` | identity: source, timing, claim table (finding claim / repo now / correction), root-cause siblings, follow-up takes, migration stance, copy DESIGN-GAPs, `## Autonomous decisions` |
| `context/changes/audit-165-newsletter-demo-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-165-newsletter-demo-fixes` |
| `git show origin/docs/observability-audit-2026-12-04-audit-batch:context/audits/observability/2026-12-05_manual-send-and-list-demo-account.md` | read (after `git fetch origin`); OB-433, OB-434, OB-436, OB-437 and § 4 root causes |
| Claim checks (grep/sed at symbols) | all claims confirmed; OB-433 and OB-434 sharpened, the OB-436 fixture claim corrected — table in change.md |
| Gate suites (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed (baseline on main `f185e03`: unit 267 files / 5372 tests, e2e 153 passed — inherited from the contract, unverified here) |

## 4. Next command

`/10x-research audit-165-newsletter-demo-fixes`

## 5. Open

- Research questions (change.md § Autonomous decisions 3–5): what reads `editions.sent_at` besides the list window
  (`since` of the next build, `createWeekMirror`, `confirmedCountAtOrBefore`, `orphanedEditions` `ORPHAN_WEEKDAYS`) — decides
  OB-433 option (a) vs (c); how `gone`/`held`/`started` rows in `src/core/newsletter/deliver.ts` `deliverEdition` compare with
  `confirmedCountAtOrBefore` for OB-434 without false alarms; whether a structural test enumerating readiness store lines
  against the wrapper parser, `ad-ops-root` `cmd_status` and `prod-verify.sh` `mkeys` is cheap (audit root cause 3).
- Compatibility carried: an old wrapper (between deploy and reinstall) reads any new word on `newsletter: check` as `unknown`
  (`NEWSLETTER_CHECK_ERE` anchored `result=(ok|missing|skipped)`) — no alarm, acceptable; existing words must keep their meaning.
- DESIGN-GAP copy to be proposed by the plan (owner accepts in `[human]` rows): `FRIDAY_SENTENCE["edition-uncertain"]`,
  `INTRO["ai-digest-newsletter.service"]`, `CHECK_SENTENCE` for new check reasons, `DOOR_FAILED_CLAUSE`.
- Deploy timing: deploy + reinstall together, outside Tuesday 2026-12-08 05:00–09:15 and Friday windows, before the owner sets
  `PORTAL_DEMO=1`.
- Owner may pull OB-439/OB-449 (demo cap burst, `pending=` count) in as go-live conditions — recorded out of scope.

## 6. Autonomous decisions

Full entries (chosen, rejected, why, what would change the answer) in `change.md` § Autonomous decisions:

1. Next step research (fixed by the step prompt). Would change: none.
2. Scope: four named findings + same-file follow-ups (demo-account #7 in; audit-batch #7/#8, demo-account #8, OB-443
   conditional); OB-435/442/448/439/449 out. Would change: owner naming OB-439/OB-449 as go-live conditions.
3. OB-433 without a migration; option picked by research. Would change: research proving `sent_at` = confirm time harmless
   → option (a), else (c). `[human-review]` if `sent_at` meaning changes.
4. OB-434 alarms on a partial list. Would change: research showing false alarms from `confirmed` vs rows — then only on
   `started` rows. `[human-review]` (new check reason).
5. OB-436 mirrors `newsletter_db` across status/check/verify plus a `demo-configured` stamp. `[human-review]` (new check
   reasons). Would change: a cheap enumerating test → added in the same phase.
6. OB-437 counts `demo_request=failed` in `door_failed=` (threshold 1), `rejected` out. Would change: owner wanting a
   higher demo threshold.
7. Deploy timing as § 5. Would change: owner opening the demo door earlier.
