# Handoff — `newsletter-delivery` (slice S-08)

Written by the `/10x-research` step: `research.md` answers the five open design questions with code anchors and
proposes a 4-phase shape; nothing is planned or built. The next agent must not get wrong: the list send must not add a
migration to `newsletter-migrations` or `editions-migrations` (the previous image would refuse those files) and must not
run inside the Friday unit's alarm path — and no step ever mails the real list (smtp-server / E2E sink only).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery`, cut from `main` at `fbd0e48` |
| Commits | 2 on the branch: `docs(newsletter-delivery): change identity (autonomous run)`, `docs(newsletter-delivery): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery/research.md` | research: Q1 delivery record (new `newsletter-sends.db`, key `sha256(unsubscribe_token)`), Q2 base URL (`portal.env`), Q3 one-click unsubscribe (query-token branch + GET redirect), Q4 separate static unit started `--no-block` from `mode_friday`, Q5 stop at first 4xx; reuse anchors; open questions 1–5 |
| `context/changes/newsletter-delivery/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/newsletter-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery` (observed) |
| Re-read in main context | `mode_friday` (every `step` folds into `WORST`, no advisory path), `handleDoor` token from body only, `isCertainlyUndelivered` 400–599, `0001_subscribers.sql` (`id INTEGER PRIMARY KEY`, no AUTOINCREMENT), `EditionStore`, `runs-migrations/0001_runs.sql` mode CHECK, wrapper manual refusal loop over `daily friday tuesday check backup` |
| Worker claims not re-read | nodemailer `List-Unsubscribe-Post` via `list` would be URL-formatted (inferred from `_formatListUrl`, not run); 4800 s lock budget arithmetic (estimate) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan newsletter-delivery`

## 5. Open

- Proposed phases (plan decides; research § Summary/Detailed Findings):
  1. **Delivery store + confirmed reader** — `newsletter-sends-migrations/0001_deliveries.sql`, `src/core/db/newsletter-sends.ts`, confirmed-list reader in `src/core/db/newsletter.ts`, `next.config.ts` + `scripts/image-smoke.sh` track lines. Driver `tdd`. UI/routes: no.
  2. **List send command** — `pnpm run newsletter send` in `src/core/run-newsletter.ts` over a new `src/core/newsletter/deliver.ts`: newest owner-sent edition ≤ 36 h, one mail per subscriber, footer + `List-Unsubscribe`/`List-Unsubscribe-Post` headers (`MailTransport` widened), injected 5 s `sleep`, stop at 4xx/conn, `rejected` on RCPT 550–554, `started` marker = uncertain never re-sent, counts-only lines, `portal.env` names (`readTransportConfig` + `readSessionConfig`). Driver `tdd`. UI/routes: no.
  3. **One-click unsubscribe door** — `handleDoor` query-token branch for the exact body `List-Unsubscribe=One-Click` (200, no-store), `GET /api/newsletter/unsubscribe` → 303 to the page, `gate.ts` `newsletterOpen` pair, `role-guard-scan.test.ts`, E2E rows in `tests/e2e/newsletter-door.anon.spec.ts` / a one-click spec. Driver `tdd` + `e2e`. UI/routes: **yes** (`Full e2e in phase gate: yes`).
  4. **Ops** — `mode_newsletter` in `deploy/systemd/ai-digest-run.sh` (`--env-file portal.env`, `lock 600`, journal-only, no `record-run`), `ai-digest-newsletter.service` (static, `TimeoutStartSec=20min`, `OnFailure`), `systemctl start --no-block` at the end of `mode_friday` after a run `send` step, `units.test.ts`, `install-ops.sh`/test, `ad-ops-root` `cmd_runs` `mode=newsletter` tail, `prod-reinstall-local.sh` `SERVICES`, `prod-deploy-local.sh` busy list, the manual refusal loop, `run-notify-failure.ts` intro for the unit (DESIGN-GAP 3), runbook §§ 15–17. Driver `impl`. UI/routes: no.
  Ship rows: `[human]` H-221 people backup before the first real list send (blocks: none); `[human]` first real list send observed (mail arrives, footer link and the provider's „Anuluj subskrypcję” remove the address, no address in the journal) — blocks: none.
- DESIGN-GAPs: 1 subscriber mail footer/intro copy (`src/core/mail/compose.ts` variant); 3 failure-mail intro for `ai-digest-newsletter.service` (`src/core/run-notify-failure.ts`). DESIGN-GAP 2 (owner view line in `subscribers-section.tsx`) recommended out of scope.
- Risks: provider handling of a 200 vs 303 and of Origin on one-click is unverified; a 07:30 Friday retry that waits out the lock could push the list run toward the 09:15 check (bounded by the list unit's `lock 600` + 20 min).
- H-179 (Tuesday timer) still open: subscribers get Friday only until it is enabled. H-220 ledger row still `open` (ledger pass).
- Follow-ups `2026-11-29-newsletter-signup` #1 and #4 stay out of scope; re-arm in this change's `follow-ups/review-fixes.md` at slice close.

## 6. Autonomous decisions

1. **Delivery record in a new file `data/newsletter-sends.db`.** Rejected: `newsletter-migrations/0002` or `editions-migrations/0002` (`openDatabase` `migrate` throws `DB_TOO_NEW` → previous image's sign-up 503, door error, backup `too_new`). Why: the repo's separate-file pattern. Would change: a reason to back the record up (then flag-gated backup + regex rollout first).
2. **Key = `sha256(unsubscribe_token)`, not `subscribers.id`.** Rejected: id (reusable without AUTOINCREMENT after a delete). Would change: a stable id column added to `subscribers` (needs the rejected migration).
3. **List unit reads `portal.env`; change.md decision 5's bias (new `secrets.env` line) reversed.** Why: no owner step, one source of `PORTAL_PUBLIC_URL`, precedent `pnpm run guests` with `--env-file portal.env`. Would change: the owner wanting engine units never to see `portal.env` (then a `secrets.env` line, fail-closed). `[human-review]`
4. **Separate static unit started `--no-block` from `mode_friday`, not an in-unit step (refines change.md decision 2).** Why: PRD v4 quality „alarmy nigdy nie są opóźnione” — an in-unit step delays the OnFailure mail by its runtime; `mode_friday` has no advisory path. Would change: the owner rejecting a wrapper-started unit (fallback: in-unit step after the alert line, kept out of `WORST`). `[human-review]`
5. **Journal-only for the new unit (no `record-run`).** Rejected: a `runs-migrations` change to allow `mode='newsletter'` (previous image's `record-run` → `DB_TOO_NEW` → `record-failed` alarm). Would change: the dashboard needing a list-run tile.
6. **Uncertain = never re-sent; certain failure = retried on next trigger; 4xx/conn stop the run.** Why: no duplicate mail to a stranger; the 07:30 timer run is a natural retry. Would change: the owner preferring at-least-once.
7. **One-click via a query-token branch + GET redirect on the existing route,** not a new route. Why: one route, header URI usable by GET and POST, GET never mutates. Would change: E2E showing a provider needs a different status.
8. **Owner view line out of scope.** Why: FR-025/FR-028 do not require it; no kit view. Would change: the plan finding the owner cannot otherwise see list sends (journal + `ssh ad-ops runs` cover it).
Skill checkpoints decided in place: no clarifying questions (scope from change.md); 3 parallel read-only workers; next step §4.
