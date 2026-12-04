# Handoff — `demo-account` (slice S-10)

Written by the `/10x-new demo-account` step of run `2026-12-04-audit-batch`. The change folder exists with
`change.md` (status `new`: claims table, bound views and DESIGN-GAPs, migration expectation, triggered follow-ups,
owner rows); no research or plan yet. Do not get wrong: **S-03 is not a prerequisite any more** (owner 2026-12-04) and
the demo role must be refused by every Server Action and owner route on the server, whatever the screen shows.

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` (merge of #163) |
| Commits | 1 on the branch after `ce38697`: `docs(demo-account): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/demo-account/change.md` | change identity: source (US-04, FR-030–FR-033), roadmap claims vs repo table, UI/copy binding with DESIGN-GAPs 1–11, migration expectation, triggered follow-ups with scope take, owner rows, autonomous decisions |
| `context/changes/demo-account/handoff.md` | this file |
| `context/foundation/roadmap.md` | surgical edit ordered by the step prompt: S-10 `Prerequisites:` and the At-a-glance column → `S-02, S-08`; Backlog Handoff Notes cell „Po S-03 …” → „Przed S-03 (decyzja właściciela 2026-12-04 …)” |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/demo-account` (observed) |
| `ls context/changes/demo-account context/archive \| grep demo` | no collision before creation (observed) |
| `grep -n 'readBoundedBody' src/app/api/**/route.ts` | four private copies present (client-error, settings/preview, items/[id]/chat, items/[id]/share) — basis of the follow-up row |
| Paths cited in `change.md` | each `ls`-checked (`logout.ts`, `metric-strip.tsx`, `tester-form.tsx`, `newsletter-form.tsx`, `login-mail.ts`, `invite-mail.ts`, `subscribers-section.tsx`, `usage-card.tsx`, `prompt-editor.tsx`) |
| Gate (lint/typecheck/vitest/build/smoke/e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research demo-account`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (administrator ARIOM, purpose, 12 months, right to removal; PRD v4 OQ6, D13) before the first real outside entry on production — `context/changes/demo-account/change.md` „Owner rows (human)” / DESIGN-GAP 2 — blocks: none
- Research must decide: store shape (`data/demo.db` own track vs a `guests.db` role; see change.md „Migration expected?”), how the demo link confirms (`src/core/portal/login.ts` `confirmLoginLink`, `sessionRole`), the read guard for owner pages (`src/app/session.ts` `requireOwner` stays owner-only), redaction points (`src/app/settings/settings-props.ts`, `src/app/dashboard/usage-card.tsx`, `src/app/guests/guests-props.ts`, recipients/subscribers sections), durable per-address limits (FR-030/FR-032 — not `public-form.ts` `windowAllows` alone), retention prune (12 months → daily wrapper step → reinstall), backup file set (D16).
- DESIGN-GAPs 1–11 named in `change.md` „UI and copy this slice binds”; the kit's `.demo-strip` (`designs/signal/dist/app/index.html`) is the bound banner layout.
- Forward note for S-03 `guest-chat-pool`: a third role in `Role`/`Caller`/`NavRole`, `role-guard-scan.test.ts`, `gate.ts`, `chatForRole` and `src/core/chat/guards.ts` pool gate; to be written into this slice's `follow-ups/review-fixes.md` at archive.
- Roadmap prose left stale on purpose: S-10 `Risk:` „po S-03 …” and stream A chain order (owned by `/10x-roadmap`).

## 6. Autonomous decisions

See `change.md` „## Autonomous decisions” (1–5): S-10 before S-03 with prerequisites `S-02, S-08` and the surgical
roadmap edit (owner decision; changes if the owner reorders); next step research, not plan (step prompt); expected
migration = new `demo.db` track (changes if research shows the guests reader tolerates a newer track or the owner
wants one people list); consent text a DESIGN-GAP plus owner row, not a slice blocker (PRD OQ6 „Block: no”);
follow-up scope (`readBoundedBody` swap in edited owner routes, role-guard scan #5, role-union/dead-seam cleanup #6;
#4 and #7 carried). Also: the roadmap is a skill-owned foundation doc; this step edited it by hand only because the
step prompt orders that exact edit (`[human-review]` not needed: it restates the owner's own decision).
