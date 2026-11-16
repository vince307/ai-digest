# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-new` step of run `2026-11-15-obsfix4-s04-s06-s05`. The change folder exists with `change.md`
(roadmap claims checked against `6f421de`, design sources, migration expectation, triggered follow-ups, production
risks, decisions D1–D7). Do not get this wrong: production chat is `disabled` (owner row 3.8 of S-04 open), and a
`chat.db` migration 0002 makes the previous image (`6f421de`) fail every item page and its nightly backup after a
rollback — research must settle that before the plan.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` (merge of PR #79) |
| Commits | 1 on the branch: `docs(team-summary-share): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/team-summary-share/change.md` | change identity: Notes (roadmap/PRD/plan refs), roadmap-claims table, design sources, migration, follow-ups table, production risks, `## Autonomous decisions` D1–D7 |
| `context/changes/team-summary-share/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `ssh ad-ops status` (read-only) | `app_tag=portal_tag=6f421de…`, `portal_ready=yes`, `portal_problems=none` (no `chat=` line in `status`; chat mode inferred from S-04 row 3.8 still open, unverified on the server) |
| grep of `Trigger:` in `context/archive/*/follow-ups/review-fixes.md` | 4 item-chat entries name S-05 / chat migration 0002 / row 5.7; phase-1 `S-05` triggers belong to `markdown-weekly-digest` |
| Code gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research team-summary-share`

## 5. Open

- Research questions (from `change.md`): where drafts and sent records live (D2, `chat.db` 0002 `shares` vs
  alternatives) and the rollback consequence for `6f421de` (`src/core/db/open.ts` `DB_TOO_NEW`,
  `src/app/items/[id]/page.tsx` `chatProps`, `src/core/db/backup.ts` `snapshotDatabase`); how a generation counts
  against `CHAT_DAILY_TURNS` (`src/core/db/chat.ts` `countTurnsSince` counts `messages` only); reuse of
  `src/core/chat/turn.ts` `runChatTurn` / `active-turn.ts` for generation; multi-recipient send over
  `src/core/mail/smtp.ts` `createTransport`; porting `designs/src/lib/copy-for-slack.ts` and
  `designs/src/email/render.ts` `renderShare`; caps per send/day; `portal:` journal lines + `deploy/ops/ad-ops-root`
  allowlist (needs maintainer reinstall, runbook § 15).
- Follow-ups taken in (see `change.md` table): item-chat F6 (mandatory with 0002), F7 rest, F8, F5 (folded), Markdown
  for chat answers (conditional).
- Owner rows inherited from S-04 that gate the live outcome: 3.8 (token in `portal.env`), 5.6 (first live turn), 5.7
  (product defaults and DESIGN-GAP copy).
- DESIGN-GAPs expected (not yet written to code): share view layout (board has none), refusal/validation/SMTP-failure
  copy, caps copy, empty-thread copy, production `disabled` state.

## 6. Autonomous decisions

- **Next step research, not plan** — fixed by the step prompt; the skill's default `/10x-plan` rejected. Would change:
  nothing.
- **D2 migration on `chat.db` 0002** — rejected `portal.db` (not backed up), `ai-digest.db` (engine track), new
  `share.db` (installed backup/pull scripts whitelist file names → reinstall + home Pi change). Would change: research
  judging the rollback impact on `6f421de` unacceptable.
- **D3 no recipient allow-list**, owner-typed recipients with caps — PRD names none. Would change: the owner asking
  for one.
- **D4 EN default, PL selectable** for the generated summary (plan § 8.4, SCREENS.md); UI copy Polish. Would change:
  the owner preferring PL.
- **D5 FR-009 `/shares` out** (nice-to-have). Would change: a roadmap slice for it.
- **D6 follow-up scope** as listed. Would change: research sizing any above one phase.
- **D7 production stays dark until row 3.8**; proof by unit + E2E (fake `query`, SMTP sink). Would change: the owner
  adding the token before ship.
- Used `ssh ad-ops status` (allowlisted, read-only) to confirm production sha; no other server contact.
