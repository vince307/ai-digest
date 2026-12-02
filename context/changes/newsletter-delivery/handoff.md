# Handoff — `newsletter-delivery` (slice S-08)

Written by the `/10x-new` step: the change folder and its identity (`change.md`) exist, nothing is researched or
planned yet. The next agent must not get wrong: this slice mails **real subscribers** in production — no step of the run
ever sends to the list (smtp-server / E2E sink only), and the PRD to read is `context/foundation/prd-v4.md`, not
`prd.md` (v1).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery`, cut from `main` at `fbd0e48` |
| Commits | 1 on the branch: `docs(newsletter-delivery): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery/change.md` | identity: sources (PRD v4 US-03, FR-025), owner inputs (H-327 ceiling 50 / 5 s pause, H-222, H-220/H-221, H-179), roadmap-claim table, UI/copy bindings and DESIGN-GAPs, migration expectation, production risk, triggered follow-ups, 7 autonomous decisions |
| `context/changes/newsletter-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery` (observed) |
| `ls context/changes/newsletter-delivery context/archive \| grep newsletter-delivery` before creation | absent (id unique) |
| Repo checks behind the claims table | read in this step: `deploy/systemd/ai-digest-run.sh` `mode_friday`, `src/core/run-send.ts` `runSend`, `src/core/db/newsletter.ts` (`SUBSCRIBER_CAP`, `openNewsletterWriter`, `withNewsletterRead`), `newsletter-migrations/0001_subscribers.sql`, `src/core/newsletter/operations.ts` `signup`, `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault`, `grep List-Unsubscribe src` (none), `grep 'function readBoundedBody' src` (5 hits) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research newsletter-delivery`

## 5. Open

- Research questions (from `change.md` decisions 2, 5, 7 and § Migration expected): where the per-edition delivery
  record lives without making the previous image refuse `newsletter.db` (`openNewsletterWriter` → `openDatabase`
  refuses a newer `user_version`); how the engine step learns `PORTAL_PUBLIC_URL` (today only in `portal.env`; the
  engine `send` step reads `secrets.env`); `List-Unsubscribe` + RFC 8058 one-click POST vs the `Origin` rule of
  `src/core/newsletter/door.ts` `handleDoor`; the list step's timeout inside `mode_friday` (lock 4800 s, unit 2 h, owner
  `send` step 300 s); behaviour on an SMTP 4xx throttle mid-list.
- Planned `[human]` row (decision 4): owner enables the people backup (H-221, runbook § 17) before the first real
  confirmed subscriber gets an edition, or accepts sending without it — blocks: none.
- Ledger discrepancy: the step prompt says H-220 was done 2026-12-02 by the orchestrator; `context/foundation/human-ledger.md`
  row H-220 still reads `open`. Not edited here (skill-owned file); the next ledger pass should close it.
- H-179 (Tuesday timer enable) open: until done, subscribers get Friday only; `src/app/newsletter/newsletter-page.tsx`
  copy `ok` promises Tuesday or Friday.
- DESIGN-GAPs named (no code yet): subscriber mail copy and footer (`src/core/mail/compose.ts` base), an optional owner
  view line under `/settings` „Subskrybenci” (`subscribers-section.tsx`), the advisory/alarm sentence in
  `src/core/run-notify-failure.ts`.
- Follow-ups: `2026-11-29-newsletter-signup` #1 / `2026-12-01-audit-s09-fixes` #1 (`readBoundedBody`) and
  `2026-11-29-newsletter-signup` #4 (quiet window) judged out of scope and to be re-armed; #2 already closed in repo.
  The re-arm is written into this change's `follow-ups/review-fixes.md` by the step that closes the slice.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` 1–7 (each with chosen, rejected, why, what would change it). Summary:
1. next step `/10x-research` (fixed by the prompt); 2. list send = separate engine command + wrapper step after the
owner's `send`, advisory-only `[human-review]`; 3. `readBoundedBody` follow-up out of scope unless a public route is
added; 4. people backup as a `[human]` row, not a code gate `[human-review]`; 5. base URL for the unsubscribe link left
to research, bias towards one new `secrets.env` name `[human-review]`; 6. Tuesday delivery waits for H-179, no copy
change; 7. an owner's manual resend never re-sends to the list (delivery record per edition × subscriber).
Also decided in place of the skill's „copy to clipboard / next step” prompt: no clipboard, next step is §4.
