# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-research` step of run 2026-11-30-s09: `research.md` is complete, `change.md` is `preparing`, no
product code exists yet. The next agent must not get wrong: research recommends a **synchronous** SMTP send (revising
change.md decision 7, see §6), there is **no `rejected` state** for the tester word (fixed recipient = our fault), and
the unfiltered `getByRole("checkbox")` in `tests/e2e/signal-landing.anon.spec.ts` breaks once a second checkbox exists.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form`, cut from `main` at `a2257af` |
| Commits | 2 on the branch (`docs(tester-request-form): change identity (autonomous run)`, this step's `docs(tester-request-form): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/tester-request-form/research.md` | research: shared guard and its per-kind window change, door/route/gate shape, mail + Reply-To, sync-send recommendation, journal word and its seven places, landing CSS/400 px answer, E2E traps, 5-phase proposal |
| `context/changes/tester-request-form/change.md` | frontmatter only: `status: new → preparing`, `updated` (body unchanged) |
| `context/changes/tester-request-form/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/tester-request-form` |
| Source reads behind every claim (`public-form.ts`, `newsletter/door.ts`, `newsletter/operations.ts`, `mail/smtp.ts`, `newsletter-mail.ts`, `share/operations.ts`, `gate.ts`, `proxy.ts`, `role-guard-scan.test.ts`, `landing/*`, `landing.css`, `engine-line-fixtures.ts`, `ai-digest-run.sh`/`.test.ts`, `ad-ops-root`/`ad-ops.test.ts`, `journal-*.test.ts`, E2E specs, kit `dist/`, `BACKEND-HANDOFF.md`) | observed this step |
| `metadata-guard.mjs mark-researched` | `changed: true` |
| Gate suites (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step, no code changed (baseline per the contract: unit 243 files / 4838 tests, e2e 137 passed — inherited, unverified) |

## 4. Next command

`/10x-plan tester-request-form`

## 5. Open

- DESIGN-GAP 1 (form labels, note field + textarea style, consent sentence, button label), DESIGN-GAP 2 (status lines,
  incl. the 502 line), DESIGN-GAP 3 (mail template) — `src/app/landing/newsletter.tsx` `Newsletter`, new
  `src/lib/tester-request.ts`, new `src/core/mail/tester-mail.ts` `composeTesterMail`; the plan needs a `[human]` copy row.
- Cap 5 accepted / 60 min per process — `src/core/portal/public-form.ts` `windowAllows` (change.md decision 5
  `[human-review]`); E2E may submit at most 4 valid tester requests per run.
- Follow-up `2026-11-29-newsletter-signup` #1 (`readBoundedBody` copies in four owner routes) fires on the
  `public-form.ts` edit; out of scope, re-arm in the plan's follow-ups with Trigger S-08 or an edit of one of those routes.
- Follow-up `2026-11-23-portal-error-alarms` F7 fires (second landing client leaf) — in scope as the E2E failing-fetch case.
- Server side: `deploy/ops/ad-ops-root` `cmd_runs` gains `tester_request=` → needs the authorised reinstall at ship.

## 6. Autonomous decisions

1. **Sync send instead of `202` + `after()`** (revises change.md decision 7). Chosen: the door awaits the send with
   bounded timeouts; certain failure → 502 + `tester_request=failed`, lost reply → 202 + `tester_request=uncertain`.
   Rejected: `after()` (a failed send after a 202 loses the request — no store, no retry; the same-answer rule protects
   a per-address store the tester flow does not have). Why: fixed recipient = no oracle; kit rule „awaria … nie pokazuje
   sukcesu”; `sendShare` precedent. Would change: the owner preferring an instant answer over a lost-request risk, or a
   store being added (then `after()` plus a retry from the store).
2. **No `rejected` word**: a `RCPT TO` refusal of the owner's own inbox is a fault (`failed`). Would change: nothing short
   of a visitor-chosen recipient.
3. **Window shape**: per-kind `{ ms, cap }` in `public-form.ts`, newsletter kinds unchanged. Rejected: a second module
   or a separate tester counter (two mechanisms; FR-026 says „wspólny mechanizm”). Would change: S-08 needing a
   different window semantics.
4. **Five phases** (core tdd → route/gate tdd → landing impl → ops/docs impl → E2E e2e); phases 2, 3, 5 touch routes/UI.
   Would change: the planner merging 1 and 4.
5. **Body cap 4096 bytes and a 500-character note** (newsletter stays 1024). Would change: the owner dropping the note.
6. `/10x-research`'s clarifying questions were not asked (unattended run; scope from change.md and the step prompt).
