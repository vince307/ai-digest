# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-new` step of run 2026-11-30-s09: the change identity exists (`change.md`, status `new`), nothing
else. The next agent must not get wrong: the beta contact is today a `mailto:` asserted by
`tests/e2e/signal-landing.anon.spec.ts` (`BETA_MAILTO`), and `public-form.ts` `windowAllows` has only 10-minute
windows — FR-026's hourly limit needs a change there.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form`, cut from `main` at `a2257af` |
| Commits | 1 on the branch (this step: `docs(tester-request-form): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/tester-request-form/change.md` | change identity: source (FR-026, kit BACKEND-HANDOFF), roadmap-claim table, UI/DESIGN-GAP table, migration statement, triggered follow-ups, autonomous decisions 1–7 |
| `context/changes/tester-request-form/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/tester-request-form` |
| Repo checks behind the claim table (`grep` of `newsletter.tsx` `BETA_HREF`, `signal-landing.anon.spec.ts` `BETA_MAILTO`, `public-form.ts` `WINDOW_MS`/`WindowKind`, `gate.ts` `newsletterOpen`, `landing-imports.test.ts` `ALLOWED`, `landing-footer.tsx` `ARIOM / 2026`, `landing-css.test.ts` `SIBLING`) | observed this step |
| Gate suites (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step, no code changed (baseline on main per the contract: unit 243 files / 4838 tests, e2e 137 passed — inherited, unverified) |

## 4. Next command

`/10x-research tester-request-form`

## 5. Open

- DESIGN-GAP 1 (no tester form in the kit: field, note, consent sentence, button label), DESIGN-GAP 2 (status copy),
  DESIGN-GAP 3 (the mail template) — `change.md` „UI this slice touches”; each becomes a `DESIGN-GAP` comment in
  `src/app/landing/newsletter.tsx` / the new mail module and a `[human]` copy row in the plan.
- Research must settle: route path (proposed `POST /api/tester-request`), the hour window shape in
  `src/core/portal/public-form.ts` `windowAllows`/`CAPS`, the cap value, the journal word and its places
  (`deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault`, the wrapper copy, `journal-emitters-scan.test.ts`,
  `deploy/ops/ad-ops-root` `cmd_runs`), and whether `.beta-contact` CSS fits the form at 400 px.
- Follow-up re-armed (not taken): `readBoundedBody` private copies in four owner routes
  (`2026-11-29-newsletter-signup` #1 / audit-m3-fixes) — fires on the `public-form.ts` edit, out of scope.
- No `[human]` Progress rows yet (no plan). Decisions 3, 5, 6 carry `[human-review]` in `change.md`.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` 1–7 (each with the reversal condition): next step `/10x-research`
(prompt-fixed); scope without store, portal view, newsletter consent or auto-invite; the mailto replaced, no fallback
link `[human-review]`; recipient = the owner-approved constant hello@ariom.cloud in server code, not a new env variable;
no store and no migration, per-process hourly window `[human-review]` (cap value); fields address + optional note +
consent `[human-review]`; same-answer `202` with the mail in `after()`. Also: `/10x-new`'s „display and copy the next
command to the clipboard” was skipped (unattended run; the orchestrator reads §4).
