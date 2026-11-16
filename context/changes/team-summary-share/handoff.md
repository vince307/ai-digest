# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-plan-review` step of run `2026-11-15-obsfix4-s04-s06-s05`: verdict PROCEED, 1 critical + 3 warnings
fixed in `plan.md`. Do not get this wrong: `share.db` must never be created before `chatAvailability` passes — including
by `settleStaleShares`, which runs before the guard and must open only an existing file (plan-review F1).

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` (merge of PR #79) |
| Commits | 4 on the branch: change identity, research, plan, `docs(team-summary-share): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/team-summary-share/reviews/plan-review.md` | plan review: 1 critical, 3 warnings, 3 observations; ends `VERDICT: PROCEED` |
| `context/changes/team-summary-share/plan.md` | fixes F1–F4, F6, F7 (§ Critical, Phase 1 § 2, Phase 2 § 2, Phase 4 §§ 1, 3, tests, Open Risks) |
| `context/changes/team-summary-share/change.md` | `status: plan_reviewed` |
| `context/changes/team-summary-share/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `scripts/ci-local.sh --log d5c026044ca93df304dc88fd2733186b9699bb2f image` (sandbox disabled) | `PASS: backup in the image: snapshot verified`, `PASS: portal starts the bundled Claude CLI under the server flags`, `ALL PASSED` — rows 2.6, 3.6 hold |
| `scripts/ci-local.sh --log d5c0260… ops-check` | `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED` — row 1.6 holds |
| `git grep -n 'share\.db' 6f421de -- src deploy scripts` | empty (previous image never opens it) |
| `grep meta` in `ai-digest-run.sh`, `ai-digest-pull.sh`, `ad-backup` | only file-name regexes + presence of `meta`; content never parsed |
| read `src/core/db/chat.ts` `settleStale`/`readHandle`, `query-source.ts` `fakeAccepted`/`chatQueryFor`, `smtp.ts` timeouts, `item-route.ts`, `vitest.config.ts`, `ad-ops-root` filter, E2E seed/config | basis of findings F1–F7 |
| Progress↔Phase mapping | 1:1, no checkbox outside Progress |
| Code gates | not run: docs-only step |

## 4. Next command

`/10x-tdd team-summary-share` (Phase 1, `Driver: tdd`)

## 5. Open

- Plan review fixed in `plan.md`: `settleStaleShares` existence-gated (F1), settled also by `sendShare`/`saveShareDraft`/page
  loader (F2), daily cap inside the `BEGIN IMMEDIATE` of `beginSend` (F3), turn degrade covers `chatAvailability` (F4); F5–F7 in
  `reviews/plan-review.md` (F5 in `## Open Risks & Assumptions`).
- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` from this merge or later + copy `ai-digest-pull.sh` before
  the chat token; 4.5 product values (10 recipients, 10 sends/day, subject 200, body 32 000, EN default, generations in the
  daily 30, complete answers only); 5.7 DESIGN-GAP copy, route, auto-start, layout; 5.8 live generation + send after S-04
  rows 3.8/5.6.
- [reviewer] rows: 1.5, 1.6 (CI), 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5 (seam sweep), 6.3. [visual]: 5.6.
- Risk: token added before the reinstall → installed publisher refuses snapshots with `data/share.db` (loud alarm).
- Phase 1 is broad; split point after F6 + turn (`plan.md` Open Risks).
- DESIGN-GAPs to record in Phase 5 (`plan.md` Phase 5 § 4).
- Follow-ups the Phase 5 seam sweep files in `follow-ups/review-fixes.md`: `runBackup` newer optional db; chat-answer
  Markdown; FR-009.

## 6. Autonomous decisions

- **Plan review (this step)**: PROCEED, findings fixed in `plan.md` directly (unattended triage: CRITICAL/obvious WARNINGs
  fixed, OBSERVATIONs recorded). Rejected: RETHINK — the `share.db` + backup-when-present design holds in code (no writer
  before the chat gate once F1 is applied; `meta` never parsed; `6f421de` names no `share.db`). Would change: any path
  creating `share.db` without the token, or the owner having added the token before the reinstall.
- Earlier (plan step):
- **Backup `share.db` when present** (chosen) over research R1's „not backed up”. Why: only `runBackup`'s list and the
  `SNAP_FILE_RE`/`SUMS_LINE_RE` regexes gate names; a share needs the token; S-04 row 1.8 already orders reinstall before
  the token. Would change: the token being added before any reinstall.
- **SSE route for generation**, **auto-start on opening the share page**, **complete answers only**, **budget shared with
  chat (30/day)**, **one mail to all recipients**, **caps 10/10/200/32 000**, **`uncertain` resend behind a confirm**,
  **autosave + regenerate as a new row** — each with its reversal condition in `plan.md` `## Autonomous decisions`.
- **Journal filter words for the whole slice in Phase 1** so one reinstall covers them.
- **Image smoke in Phases 1–3** (ops filter, tracing, store list), install-ops test in 1–2; **`src/lib` added to the
  Vitest include** (item-chat plan-review F1 class).
- No decision against the PRD's literal text, so no PRD-deviation `[human]` row.
- No AskUserQuestion; the skill's complexity/phase approvals and clipboard step skipped (unattended run).
