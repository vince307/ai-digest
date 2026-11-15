# Handoff — `item-chat` (slice S-04)

Written by the `/10x-new item-chat` step of run `2026-11-15-obsfix4-s04-s06-s05`. The change folder exists with
`change.md` (status `new`); no code yet. The next agent must not assume the portal can call Claude in production:
it has no token, a read-only container and no view of the engine's run lock (see `change.md` table).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | 1 on the branch: `docs(item-chat): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat/change.md` | change identity: roadmap-claim corrections, design sources + expected DESIGN-GAPs, migration expectation, triggered follow-ups, production risks, autonomous decisions |
| `context/changes/item-chat/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat` |
| change-id checks (kebab-case, unique in `context/changes/` and `context/archive/`) | pass |
| Local gate (lint/typecheck/unit/build/smoke/e2e) | not run: docs-only step, no code changed; baseline on main inherited, unverified (`b18539c`: unit 81 files / 1811 tests, e2e 26) |
| `lessons.md` in the foundation folder | absent; nothing to apply |

No deliberate break: nothing testable changed.

## 4. Next command

`/10x-research item-chat`

## 5. Open

Research questions (from `change.md` § Roadmap claims and § Production risks):
- Limit signal: `@anthropic-ai/claude-agent-sdk` `sdk.d.ts` — `rate_limit_event`, the experimental `/usage` request
  (`rate_limits_available`, utilization windows; needs the profile scope — does a `claude setup-token` token have it?),
  `SDKAssistantMessageError` `rate_limit`; versus a portal-side budget.
- Run-active signal: `deploy/systemd/ai-digest-run.sh` `lock` uses `$APP_DIR/.run.lock`, not mounted in the portal;
  `src/core/status/schedule.ts` `SCHEDULE`; `src/core/db/runs.ts` (written after a run). A marker under `root/data`
  needs a wrapper change → maintainer reinstall (runbook § 15).
- Portal runtime for the CLI: `next.config.ts` `outputFileTracingIncludes` (bundled CLI binary in standalone?),
  `PORTAL_FLAGS` (`--read-only`, 512m, pids 256), `CLAUDE_CONFIG_DIR`; streaming in Next 16 route handlers
  (`node_modules/next/dist/docs/01-app/`), abort on Stop/disconnect.
- Thread storage + backup: `src/core/db/portal-auth.ts` `openPortalDb`, `portal-migrations/`, `src/core/db/backup.ts`,
  `publish_backup`, `deploy/home/ai-digest-pull.sh`, runbook § 17.

[human] / owner (not blocking research or plan; blocking production use of chat):
- [ ] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env` (widens the portal's blast radius;
  runbook § 7, § 16 say the portal never gets it).
- [ ] Server step: add the token to `portal.env` and restart the portal unit (runbook § 16 step 5) after the merge.
- [ ] If the wrapper changes (run-active marker, backup set): reinstall `deploy/` per runbook § 15 after the deploy.

Expected DESIGN-GAPs: chat pane visuals (board has no chat view), the two „wstrzymana” copies, any nav entry.
Follow-ups: none written yet; triggered ones with scope in `change.md` § Follow-ups.

## 6. Autonomous decisions

- `/10x-new` would suggest `/10x-plan`; chose `/10x-research` (fixed by the step prompt; four unknowns need code/SDK
  reading). Would change: nothing — prompt-fixed.
- No `AskUserQuestion`; every skill STOP was decided and recorded in `change.md` § Autonomous decisions: thread
  storage on a portal-owned track (not `ai-digest.db`), backup coverage in scope, token as [human] + owner decision with
  chat gated „niedostępna” when absent, SCREENS.md starter prompts verbatim, follow-up scoping. Each entry there names
  what would change it.
- Clipboard copy of the next command skipped (unattended run; nothing reads it).
