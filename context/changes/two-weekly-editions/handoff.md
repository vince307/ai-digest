# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-research` step of run 2026-11-28-m3 wrote this. `research.md` is done and nothing is built yet.

The next agent must not lose the rollback design:
- `ai-digest.db` gets **no** migration.
- The edition split lives in a new optional `data/editions.db`.
- The new image keeps mirroring the week row's `send_started_at`/`sent_at` (set by the week's first edition). That mirror is what keeps the previous image from re-sending Tuesday's items after a rollback. See research § 2–3.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` (merge of #138) |
| Commits | 2 on the branch: `docs(two-weekly-editions): change identity (autonomous run)`, `docs(two-weekly-editions): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a: there is no `plan.md` yet |
| Working tree | clean after the commit; only the three files below were staged |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/two-weekly-editions/research.md` | The research, `status: complete`. It covers:<br>• the week-keyed baseline<br>• the separate-store design and its membership/repair rules 1–4<br>• the week-row mirror<br>• the rollback walk-through table<br>• the edition grammar `YYYY-Www-d`, the slot rule, the subject and file names, and the engine line-token placement<br>• the ops surface, the portal surface, and the triggered follow-ups verdicts<br>• the proposed 5 phases with drivers |
| `context/changes/two-weekly-editions/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/two-weekly-editions/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| gate (lint/typecheck/unit/build/smoke/e2e) | Not run: research-only step, no product code changed. Baseline on main at 3d0a8d8 (inherited, unverified): unit 229 files / 4256 tests, e2e 128 passed |
| Source reads (this step) | Read directly:<br>• `src/core/db/digests.ts` `createDigestStore`<br>• `src/core/db/migrations/0004_digests.sql`, `0006`<br>• `src/core/db/open.ts` (WAL, `foreign_keys = ON`, `DB_TOO_NEW`)<br>• `src/core/run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts`<br>• `src/core/mail/compose.ts` `WEEK_LABEL`<br>• `src/core/status/dashboard.ts` `lastDigest`<br><br>Two read-only workers covered the ops surface and the portal and store pattern. Their anchors were merged into research §§ 5–6 |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true`; frontmatter fields kept |
| Live DB experiments | none |

## 4. Next command

`/10x-plan two-weekly-editions`

## 5. Open

- `[human]` rows for the plan:
  - The owner enables `ai-digest-tuesday.timer` after the reinstall (`systemctl enable --now`). This is the owner's step and the unit ships disabled.
  - The runbook rollback note: disable the Tuesday timer when rolling back below this slice.
  - The owner accepts the subject, header and dashboard copy (DESIGN-GAP).
- DESIGN-GAP: there is no edition concept in `designs/signal/` for the following, and the proposals are in research § 4 and § 6:
  - `src/app/dashboard/dashboard-view.tsx` `LastDigestTile` (e.g. „W49 · wt”);
  - `StatTileNext` (Tuesday or Friday);
  - the mail subject in `src/core/mail/compose.ts` `composeDigestMail` (`AI Digest W49 · wtorek — …`).
- Risk to carry into the plan: `systemctl is-enabled` output for a missing unit on the server is unobserved. The plan's per-timer query in `scripts/prod-reinstall-local.sh` `timer_words` and a stub covering both forms make it moot.
- Risk to carry into the plan: the cross-file write ordering. Every `editions.db` write must be nested inside the `ai-digest.db` immediate transaction as its last statement, in `src/core/run-build-digest.ts` `runBuildDigest` and `src/core/run-send.ts` `sendOneWeek`. The repair rules in research § 2 cover a crash in between.
- Follow-ups to take in-slice (research „Historical Context”):
  - the `weekEntries` `summaryFailed` suffix in `src/core/db/digests.ts` `entries`;
  - `verdictOf` if `src/core/digest/render.ts` is edited;
  - the § 13 „Deploy disabled” wording in `deploy/README.md`;
  - the `tuesday:12` tail in `deploy/ops/ad-ops-root` `cmd_runs`.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm, as the cost of the rollback-tolerant mirror? — `src/core/db/digests.ts` `beginSend` / `markSent` (mirror) — blocks: none
- QUESTION: Edition subject/header copy (`AI Digest W49 · wtorek — <n> warto obejrzeć`) and Tuesday slot 06:00 + 07:30 — `src/core/mail/compose.ts` `composeDigestMail` / `deploy/systemd/ai-digest-friday.timer` — blocks: none

## 6. Autonomous decisions

1. **Rollback design: a separate `editions.db` plus a week-row mirror (option C).** Rejected:
   - A/B (any 0009 makes the previous CLI refuse `ai-digest.db`, `DB_TOO_NEW`; this fails the orchestrator's ruling);
   - D (no distinct Tuesday value fits the `digests.week` CHECK).

   Why: the claim-once rule (`digest_items.item_id` PK, `eligible` `NOT EXISTS`) and the week row stay shared with the previous image, and the walk-through in research § 3 shows no double send and no lost item.

   Would change: the owner accepting the 0002–0008 loud-refusal precedent, or a plan-time finding that the mirror cannot be kept inside one `ai-digest.db` transaction. `[human-review]` for the accepted cost (the skipped Friday after a rollback).
2. **Edition label `YYYY-Www-d` (d = ISO weekday of the slot).** Rejected:
   - `2026-W49a/b` (less meaning);
   - a date (loses the week prefix);
   - plain `YYYY-Www` for Friday (sorts before the Tuesday label of the same week).

   Would change: the owner naming another label. `[human-review]`
3. **Keep the cumulative week file `digest/<week>.md`, and keep edition files out of the backup.** No change to `WEEK_FILE`, `SNAP_FILE_RE` or `SUMS_LINE_RE`, so no copy to the Pi is needed. Also, `editions.db` is not backed up; repair rule 4 handles its loss. Rejected: widening the regexes, which would refuse whole snapshots on the old wrapper or Pi script until the Pi copy is made. Would change: the owner wanting edition files or `editions.db` in snapshots (then follow the § 17 usage rollout).
4. **Line grammar: keep `week=<YYYY-Www>` first.** Place ` edition=<label>` after `sent` on `send: … sent` lines and after `week=` elsewhere, so today's EREs and the old wrapper keep matching. Would change: the plan choosing to update every ERE together with its seam test instead.
5. **Portal: dashboard only, reading `editions.db` read-only.** `/items` stays grouped by ISO week. Tuesday appears in „Następny digest” only once a slot-2 edition exists. No readiness line. Would change: the owner wanting edition labels on `/items`.
6. **5 phases with no separate e2e phase.** No browser-only risk was found, and phase 4 runs the full suite. Would change: plan-review naming a rendered risk that needs its own spec.
7. **No `AskUserQuestion`.** The scope came from `change.md` and the step prompt (contract rule 1).
