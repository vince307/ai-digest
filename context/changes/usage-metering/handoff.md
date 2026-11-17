# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-plan usage-metering` step wrote this. `plan.md` (6 phases) and `plan-brief.md` are written and `change.md` is
`planned`. Nothing is implemented yet.

The next agent must not get these wrong:
- A recorder fault never changes an outcome or an exit code.
- `usage.db` enters the snapshot only with `AI_DIGEST_BACKUP_USAGE=1`, which only the reinstalled wrapper passes.
- The pool refuses **before** the call and fails closed on an unreadable store.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | 3 on top of `77468c8`: change identity, research, `docs(usage-metering): plan` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (through `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/usage-metering/plan.md` | Full plan: 6 phases, each with `Driver:` and `Full e2e in phase gate:`, deliberate breaks, rollout/rollback, `## Autonomous decisions`, `## Progress` (30 rows) |
| `context/changes/usage-metering/plan-brief.md` | Two-page brief |
| `context/changes/usage-metering/change.md` | frontmatter `status: planned`, `updated` |
| `context/changes/usage-metering/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/usage-metering` |
| `grep -c '^Driver: '` / `'^Full e2e in phase gate: '` in `plan.md` | 6 / 6 |
| awk check: Success Criteria bullets per phase against Progress rows per phase | 4/5/4/4/6/7, equal on both sides |
| `metadata-guard.mjs inspect` then `mark-planned` | `changed: true` |
| `grep usage-metering context/foundation/roadmap.md` | no item (non-roadmap change), so the roadmap is untouched |
| ARTIFACT GAP reads | `use-chat-stream.ts`: `done` is a bare end, and `chat-pane.tsx` `onEnd` calls `router.refresh()`. `db/settings.ts` `finishPreview`: status-only update |
| lint / typecheck / unit / build / smoke / e2e | not run. This was a docs-only step, so the baseline is unchanged from the contract line |

No deliberate break: nothing executable changed.

## 4. Next command

`/10x-plan-review usage-metering`

## 5. Open

- The research ARTIFACT GAP is closed (plan § Current State Analysis). As a result the `done` frame stays unchanged; see
  decision 2 below.
- Still open from research: whether SDK error results carry zeroed `modelUsage`. The rows keep `is_error`/`subtype`, and
  the first metered week answers it.
- Human checklist (plan Progress):
  - 6.5: after a week of data, the owner accepts or retunes the pool (200 000 / 1 000 000) and the DESIGN-GAP copy.
  - 6.6: reinstall `deploy/` and copy the Pi script in the same sitting:
    - `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`
    - `bash /root/ai-digest-deploy/ops/install-ops.sh` (runbook § 15)
    - `install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh` on the home device (§ 17)
  - 6.7: whether the digest mail gets a cost line.
- `[visual]` row 6.4: the dashboard card, the pane meter including both pool refusals, and the `/settings` pool card, in
  light and dark, at 1280 and 400 px.
- `[reviewer] (CI at ship)` row 5.6: the `image` and `ops-check` logs of the merge sha.
- DESIGN-GAP: the pool refusal and usage copy (change.md decision 10). It is written as code comments and a change.md
  note in Phase 4.
- Follow-ups for Phase 5 to write into `follow-ups/review-fixes.md`:
  - re-defer filters-prompts-model #1–#5;
  - the team-summary-share shared runner;
  - "a newer optional db fails the whole snapshot";
  - the `utilization` candidate.

## 6. Autonomous decisions

The skill's interactive checkpoints (complexity budget, approach, phase approval) were decided in place from research.md
and change.md, with no question asked. They are recorded in plan.md § Autonomous decisions 1–9. The main ones:

1. **Seed delete of `usage.db` moved from Phase 5 to Phase 2.** Phase 2 is when the E2E portal first writes the file.
   Phase 2 is therefore `Full e2e: yes` and Phase 5 is `no`. Would change: a per-spec data root.
2. **The meter refreshes through the existing `router.refresh()`, and the `done` frame is unchanged.** This reverses
   research (e). Would change: `onEnd` no longer refreshing.
3. **Pane copy and `chatProps` wiring sit in Phase 4,** so Phase 3 stays core and CLI with `Full e2e: no`. Would change:
   plan-review merging Phases 3 and 4.
4. **The pool spec gets its own Playwright project `usage` after `settings`,** so a lowered day pool cannot refuse S-07's
   parallel preview specs. Would change: a serial `settings` project.
5. **E2E sizes:** `[e2e:heavy]` = 300 000 tokens, and the day pool is lowered to 250 000 and restored in `finally`. Would
   change: other default pool values.
6. **Backup (ii′), with meta word `not_requested`** for a present file without the flag. Would change: a reinstall before
   the deploy.
7. **Readiness `usage_db=` line kept,** with an automated case that the shared parsers ignore it. Would change: a parser
   failing on an unknown line.
8. **` usage=<ok|record_failed>` is a suffix on the `summarise:` line,** so the summary line stays last. Would change: a
   consumer of that line.
9. **Phase count:** six, as research proposed. The step prompt asked for coarse phases sized for one agent. Would change:
   plan-review sizing.
