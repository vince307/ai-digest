# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-plan` step of run `2026-11-15-obsfix4-s04-s06-s05`. `plan.md` has six phases (tdd, tdd, tdd, tdd,
impl, e2e) and 35 Progress rows. Do not get this wrong: the plan **reverses research R1 on backup** — `share.db` (own
track, never opened by `6f421de`) IS snapshotted when present and both installed-script regexes gain `data/share.db`;
that is safe only because `share.db` can exist only after the chat token, and `[human]` row 2.7 orders the reinstall +
pull-script copy before the token.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` (merge of PR #79) |
| Commits | 3 on the branch: change identity, research, `docs(team-summary-share): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`): 20 automated, 15 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/team-summary-share/plan.md` | the plan: 6 phases, Driver/Driver why/Full e2e lines, `## Autonomous decisions`, `## Progress` |
| `context/changes/team-summary-share/plan-brief.md` | two-page brief with key decisions and phase table |
| `context/changes/team-summary-share/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-05 status `proposed → planning` (table row and item body) |
| `context/changes/team-summary-share/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `scripts/ci-local.sh --log d5c026044ca93df304dc88fd2733186b9699bb2f image` (sandbox disabled) | seen: `PASS: backup in the image: snapshot verified`, `PASS: portal starts the bundled Claude CLI under the server flags`, `ALL PASSED` — cited in rows 2.6 and 3.6 |
| `scripts/ci-local.sh --log d5c0260… ops-check` | seen: `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED` — cited in row 1.6 |
| `scripts/ci-local.sh --log d5c0260… gate` | seen: `Test Files 96 passed (96)`, `Tests 2187 passed \| 2 skipped (2189)` (= contract baseline 96 / 2189) |
| `grep SNAP_FILE_RE/SUMS_LINE_RE` in `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh`; read `src/core/run-backup.ts` `runBackup`, `publish_backup`; grep `deploy/ops/ad-backup` | file names checked only by those regexes; `meta` never parsed; `ad-backup` checks `NAME_RE` (directory) only → backup decision evidence |
| Success Criteria ↔ Progress mapping | 1:1 per phase (4+2, 4+3, 4+2, 3+2, 3+5, 2+1) |
| `metadata-guard.mjs inspect` / `mark-planned` | `changed: true` |
| Code gates | not run: docs-only step, no product code changed |

## 4. Next command

`/10x-plan-review team-summary-share`

## 5. Open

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
