# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-research` step of run `2026-11-15-obsfix4-s04-s06-s05`. `research.md` answers unknowns (a)–(g) and
proposes six phases. Do not get this wrong: research **reverses `change.md` D2** — shares go to a new file
`data/share.db` with its own track (`src/core/db/share-migrations/`), not `chat.db` 0002, because `6f421de` breaks every
item page, the chat route and the nightly backup on a `chat.db` at `user_version` 2; `share.db` is therefore not
backed up (a [human] acceptance row for the plan).

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` (merge of PR #79) |
| Commits | 2 on the branch: `docs(team-summary-share): change identity (autonomous run)`, `docs(team-summary-share): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/team-summary-share/research.md` | research: rollback table and option comparison (a), generation/storage/budget (b), e-mail share (c), copy-for-Slack (d), F5–F8 scope (e), UI placement + DESIGN-GAPs (f), production gate + E2E (g), proposed phases, open [human] questions |
| `context/changes/team-summary-share/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/team-summary-share/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `git diff --stat 6f421de HEAD -- src deploy scripts` (via a read-only sub-agent) | empty: the tree's code = the previous image's code |
| Live experiment on a temporary root in the step scratchpad (never `data/`): `node --import tsx exp.ts <tmp root>` | absent `chat.db` → `listThreads` `[]`; chat disabled → `chatAvailability` `{"state":"disabled"}` without opening the file; `chat.db` set to `user_version 2` → `listThreads` threw `DB_TOO_NEW` (the call `chatProps` makes unguarded) |
| `grep -rln 'openDatabase(' src` (non-test) and `grep -rli 'share\.db' src deploy scripts` | callers: engine `run-*.ts`, `run-record-run.ts`, `db/portal-auth.ts`, `db/chat.ts`; nothing names `share.db` |
| `grep SNAP_FILE_RE/SUMS_LINE_RE` in `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh` | file-name allowlists name only `data/(ai-digest|chat).db`, `sources.yaml`, `meta`, `SHA256SUMS`, `digest/*.md` |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true` |
| Code gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no product code changed |

No real Claude call, no SMTP, no server contact in this step.

## 4. Next command

`/10x-plan team-summary-share`

## 5. Open

- [human] Accept `share.db` without backup coverage until FR-009 or an ops slice (reinstall + Pi `SUMS_LINE_RE`), or
  choose `chat.db` 0002 with the stated rollback break (`research.md` § (a) options table). The plan proceeds on
  `share.db`.
- [human] Product values: recipients per send, sends per day, subject/body caps, EN default (D4) — the plan proposes.
- [human] Maintainer reinstall of `deploy/ops/ad-ops-root` (runbook § 15) for the new `portal:` words `chat_turn=`,
  `share_generate=`, `share_send=`.
- [human] Inherited S-04 rows 3.8 (token), 5.6 (first live turn), 5.7 (copy) gate the production outcome.
- DESIGN-GAPs to record in the UI phase (`research.md` § (f)): share layout values, per-address error, SMTP failure /
  uncertain, caps, no completed answer, `disabled` on the share page, generating/sending labels, regenerate confirm,
  SMTP unconfigured, „Adresy z ustawień…” (no settings source until S-09).
- New follow-up for the plan to file: `src/core/run-backup.ts` `runBackup` fails the whole snapshot on a newer optional
  `chat.db` (Trigger: first `chat-migrations/0002`).
- Chat answers as Markdown stays out (`context/archive/2026-11-15-item-chat/follow-ups/review-fixes.md`), new trigger
  row 5.7 or a chat UI slice.
- Proxy real 404: `src/core/status/item-route.ts` `itemRouteDecision` must cover `/items/<id>/share`.

## 6. Autonomous decisions

- **R1 — `share.db` (own track) instead of `chat.db` 0002.** Rejected: `chat.db` 0002 (item pages, chat route and
  nightly backup of `6f421de` break once chat is enabled → violates the AGENTS.md rollback rule), `portal.db` 0002
  (login breaks on rollback), shares as chat turns in 0001 tables (pollutes history, no edit/sent rows), out-of-track
  `CREATE TABLE IF NOT EXISTS` (breaks the migration convention). Why: the only option the previous image provably
  never opens, with no reinstall. Would change: the owner accepting the `chat.db` rollback break, or wanting shares
  backed up now (then `share.db` + reinstall + Pi change in this slice).
- **R2 — reuse `createChatAgent` and the chat guards/single-flight; budget = chat turns + generations.** Rejected: a
  sibling adapter (no behaviour differs). Would change: the generation needing different SDK options (e.g. tools).
- **R3 — dedicated `/items/[id]/share` page** over a panel in the chat column (the kit's 50/50 composer does not fit
  `max-w-chat`). Would change: the owner preferring an in-pane composer.
- **R4 — copy-for-Slack on `markdown-it`**, no `marked` dependency. Would change: a fidelity gap the port cannot close.
- **R5 — F5, F6, F7 (rest), F8 in; chat-answer Markdown out.** Would change: plan sizing phase 1 over one phase.
- Research questions derived from `change.md` and the step prompt; no AskUserQuestion. Two read-only sub-agents
  (design kit; ops/backup behaviour) — their claims about `run-backup.ts` and the allowlist regexes were re-checked
  directly.
