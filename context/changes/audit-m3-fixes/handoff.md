# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-plan` step of run `2026-11-29-audit-fixes`. `plan.md` has five `tdd` phases with `## Progress`
(46 rows, all open); the next step reviews it. The next agent must not drop the same-phase ERE rule (a phase that
renames a counted line adds the new head to both `fault` copies and the seam in that phase), nor the S-07 F4 rule
(`newsletter_signup=rejected` only for a `RCPT TO` 550–554 refusal), nor add a rollback alarm (H-145).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes`, cut from `main` at `a6743ad` |
| Commits | 3 on top of `a6743ad`: change identity, research, `docs(audit-m3-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| Progress rows remaining | 46 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/plan.md` | the plan: 5 phases (door; store words; fault list + scan; agent adapters; editions + seam sweep), deploy/rollback combination table, 12 autonomous decisions, Progress |
| `context/changes/audit-m3-fixes/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/audit-m3-fixes/change.md` | frontmatter `status: planned` |
| `context/changes/audit-m3-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/audit-m3-fixes` |
| `grep -c '^- \[ \]' plan.md` / `^Driver: ` / `^Full e2e in phase gate:` | 46 / 5 / 5 |
| CI log lines cited by `(CI at ship)` rows, read from `.ci-local/c7f764aa3a04784c74ca6339a3a61aa00c0ed164/` | gate `Test Files  242 passed (242)`; ops-check `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED`; e2e `137 passed (2.9m)` |
| Spot checks: `run-notify-failure.ts` `FRIDAY_SENTENCE` (4 keys), wrapper `friday_alerts`, `portal_errors_line` `fault` ERE, `PORTAL_FAULTS_MAX=3`, editions follow-ups #6/#9/#10 | match research |
| `context/foundation/roadmap.md` grep for the change id | 0 hits: no roadmap edit |
| `lessons.md` (branch `docs/human-decisions-2026-11-29`) | read; the retry-only lesson named in phases 1, 2, 4 and row 5.8 |
| Gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review audit-m3-fixes`

## 5. Open

- `[human]` rows (Step 6): 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 5.12 the five
  DESIGN-GAP `FRIDAY_SENTENCE` proposals (`src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`).
- `[visual]` row 4.8 (plan tiles in four store states) needs the visual gate in impl-review.
- Unproven at runtime: whether the CLI ends a `max_output_tokens` chat turn as success + `stop_reason` or `is_error`
  (`src/core/chat/agent.ts` `createChatAgent`); phase 4 covers both.
- PR #142 (owner decisions, `lessons.md`) still unmerged; its lesson binds implement and impl-review.
- Carried risk: a short uncounted window for `guests_db=error` between the image deploy and the reinstall (plan table).

## 6. Autonomous decisions

- **Five phases, not six**: the door's fault ERE words and `door_failed=` ship with the door (phase 1), the store-head
  ERE words with the store words (phase 2), plan and chat merge (phase 4, same adapters). No `e2e` phase: existing
  specs are extended. Would change: plan-review finding a phase too large (split at its sub-headings).
- **`door_failed=` threshold 1** `[human-review]` (plan decision 1), **SMTP classification** `[human-review]` (plan
  decision 2): both carry `[human]` rows.
- **`plan_unparsed` informational only**; would change: stale tiles in production while events arrive.
- **Follow-ups #9 and #10 in phase 5** (#10's trigger fires on the `runBuildDigest` edit), #6 closes in phase 2.
- **Skill interview decided in place**: HIGH complexity, zero questions (research settles every choice; product
  choices are `[human-review]`). The clipboard copy of the skill's Step 5 skipped (unattended run).
