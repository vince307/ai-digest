# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-research` step of run `2026-11-11-audit-fixes-s09`. `research.md` answers the three unknowns
(#14 `check-mail` via `verify()`, #15 wrapper stamp file, #16 wrapper reads the engine's `stopped:` / `0/<n> channels
ok` lines) and proposes six coarse phases. The next agent must not pick a mechanism that makes a stop silent in the
"new wrapper + old image" order (a new engine exit code does exactly that) and must not re-open owner decisions #14–#16.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | 2 on top of `0eca3c0`: change identity; `docs(audit-fixes-batch): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-batch/research.md` | answers Q1–Q4 by file + symbol; options tables for #15/#16; proposed phases with drivers; `[human]` reinstall row draft |
| `context/changes/audit-fixes-batch/change.md` | frontmatter only: `status: new → preparing`, `updated` (via the skill's metadata guard) |
| `context/changes/audit-fixes-batch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| Source reads by symbol | `cli.ts` `main`; `mail/smtp.ts` `createTransport`/`readMailConfig`/`redactor`; `run-send.ts` `runSend`/`ensureVerified`; `run-check-sent.ts` `runCheckSent`; `run-fetch.ts` `runFetch`; `run-transcripts.ts` `runTranscripts`; `run-summarise.ts` `runSummarise`; `run-notify-failure.ts` `runNotifyFailure`; `ai-digest-run.sh` (whole); the 7 units; `ad-ops-root` `cmd_runs`; `ai-digest-run.test.ts` test list |
| `git log -S'stopped: ${FAILURE_STREAK_LIMIT}' -- src/core` | `dd81c5a`, `90c51f6` — the `stopped:` lines predate the deployed image |
| `metadata-guard.mjs mark-researched` | `{"changed":true}` |
| lint / typecheck / vitest / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan audit-fixes-batch`

## 5. Open

- Plan choices left open in `research.md`: B1 (`SuccessExitStatus=1` on `ai-digest-daily.service`, wrapper raises a
  stop to 2) vs B2 (wrapper maps items-only to 0); OB-4 subject wording in `run-notify-failure.ts` `runNotifyFailure`;
  `check-mail` first or last in `ai-digest-run.sh` `mode_daily`; lock wait vs `ai-digest-check.service`
  `TimeoutStartSec=10min` for #11.
- `[human]` reinstall row (plan phase 6): after merge + `scripts/prod-verify.sh <sha>` exit 0, on Saturday–Thursday,
  re-run `install-ops.sh` per `deploy/README.md` § 15 (a Friday 05:00–09:15 reinstall gives a missing stamp → false
  loud alarm; reinstall before deploy gives a daily `check-mail` exit 2 alarm until deploy — both loud, never silent).
- Server journal persistence unknown (not in the repo); irrelevant with the stamp recommendation.
- Migration: none (research § Schema).
- Deferred with Triggers (to `follow-ups/review-fixes.md` at impl-review/archive): DG-1, DG-2, SE-5, PL-3, EF-3, EF-4,
  friday-run #12, #13 d (change.md).
- PRD gap: `prd.md` FR-012 silent on daily alert granularity/SMTP readiness/liveness; owner decisions bind; no PRD edit.
- No `lessons.md` in the foundation folder (contract rule 8: nothing to apply).

## 6. Autonomous decisions

- **#16 mechanism: wrapper reads engine output lines, not a new exit code.** Rejected a distinct exit code: new
  wrapper + old image would read the old image's stop (exit 1) as items-only → silent. Would change: the engine's
  `stopped:` prefix or the fetch summary line not being in the deployed image (they are, `dd81c5a`).
- **#15 source: root-owned stamp `$APP_DIR/last-daily-ok`, not journal or SQLite.** Rejected journal (persistence
  unknown), SQLite (migration + engine command, decision lives in the wrapper), `systemctl show Result` (last run
  only). Would change: evidence that the server journal is persistent and the owner preferring no new state file.
- **#14: new engine command `check-mail` (`verify()`), any non-zero alerts.** Rejected a wrapper-side SMTP probe
  (would need secrets/tools in the wrapper). Would change: none in this run.
- **Six phases, drivers tdd ×3 / impl ×3, no UI.** Would change: plan finding P1/P2 smaller (merge them).
- Research done locally without sub-agents: the scope was three targeted questions over ~10 files already mapped
  by change.md; fan-out would have re-read the same files. Would change: none.
- PRD silent/partly contradictory (FR-012 literal reading) → owner decisions bind, noted for the plan, no PRD edit.
