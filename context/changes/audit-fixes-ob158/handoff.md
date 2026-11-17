# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-new` step. The change folder exists with `change.md` (status `new`): the three findings are
re-checked against the repo (all hold; OB-158 re-probed), OB-148 is excluded, `deploy/ops/ad-ops-root` will change
(maintainer reinstall needed), no migration. The next agent must not widen scope beyond OB-158, OB-149, OB-147.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | 1 on the branch: `docs(audit-fixes-ob158): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below changed) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-ob158/change.md` | identity; "finding claim \| repo now \| correction" table; migration (none); `deploy/` change and reinstall; `[human]` rows; triggered follow-ups with scope takes; suggested phase cut; `## Autonomous decisions` |
| `context/changes/audit-fixes-ob158/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-ob158` |
| OB-158 probe (scratchpad `probe158.mts`, tsx, sandbox disabled for tsx's IPC pipe; stub `lookup` into the real `createGuardedFetch` → `checkFeed` → `sourceCause`, no network) | `ENOTFOUND -> feed request failed (Error) cause= other`; `EAI_AGAIN -> … cause= other` — the finding holds |
| `git log` on `http.ts`, `feed-check.ts`, `operations.ts`, `ad-ops-root`, `prod-verify.sh`, `turn.ts`, `share.ts` | no commit after the audit touches the OB-158/OB-149 code; #85–#87 touched `agent.ts` only (OB-147 timer path unchanged) |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

No deliberate break: nothing was implemented.

## 4. Next command

`/10x-research audit-fixes-ob158`

## 5. Open

- `[human]` reinstall of `deploy/` (`install-ops.sh`, runbook § 15) after the verified deploy, so `ssh ad-ops status`
  prints the new `portal_chat*` keys (`deploy/ops/ad-ops-root` `portal_state`); until then `scripts/prod-verify.sh`
  must treat the missing keys as a notice (decision 4 in `change.md`).
- `[human]` post-token check in runbook § 16 moves from `portal_ready=yes` to the new chat key.
- Research questions: OB-158 fix point (`transportTags` level 0 vs `checkFeed` `{ cause }`) and proof that the
  collector's `getBounded` lines stay byte-identical (undici shape); OB-147 exact cause words for `turn.end`
  (`timeout`, `run_active`, `disconnected`, `stopped`) and whether any reader (`ad-ops-root` `cmd_runs` filter, the
  Friday check, fixtures) depends on `cause=none`; OB-149 key names, parser fed by `deploy/readiness-fixtures.ts`, and
  the `prod-verify.sh` rule for present keys (default proposed in decision 4).
- Follow-ups whose trigger may fire (db-offsite-backup #4 on a `cmd_status` edit; chat-share-obs-fixes "duplicate
  execute/log shape") are re-deferred; when the slice archives, write them to `follow-ups/review-fixes.md` with new
  `Trigger:` lines (table in `change.md`).
- OB-148, OB-129/OB-130, OB-119, OB-150, OB-152, OB-159, OB-163 stay for the periodic audit batch.

## 6. Autonomous decisions

See `change.md` § Autonomous decisions (1–5): research next (prompt-fixed); OB-148 excluded (different fix; would
change with an SDK bump in this run); OB-147 covers every abort-decided end (would change if a reader depends on
`cause=none`); `prod-verify.sh` tolerates old `ad-ops-root` and old image (would change if the owner wants chat out of
verify); backup keys in `cmd_status` re-deferred (would change if the plan edits `cmd_status` heavily anyway).
