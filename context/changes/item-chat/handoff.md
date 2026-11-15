# Handoff — `item-chat` (slice S-04)

Written by the `/10x-research item-chat` step of run `2026-11-15-obsfix4-s04-s06-s05`. `research.md` answers the
seven unknowns (a–g) with symbol anchors and proposes six coarse phases; no product code yet. The next agent must not
assume the SDK reaches the portal's standalone build or that the portal container can run the CLI: today neither holds
(`research.md` § (d)), and the production token is an owner decision.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | 2 on the branch: `docs(item-chat): change identity (autonomous run)`, `docs(item-chat): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat/research.md` | answers (a)–(g): `chat.db` own track in `root/data` + backup touch points; wrapper run-active marker + schedule window; limit stop rule on `rate_limit_event` status; SDK packaging/container flags; POST route-handler SSE; context via `readItem` + `trimTranscript`; availability gate + informational readiness line; 6-phase shape |
| `context/changes/item-chat/change.md` | frontmatter only: `status` `new` → `preparing` |
| `context/changes/item-chat/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat` |
| Spot-checks of worker claims (`grep` of `PORTAL_FLAGS`/`HARDEN`/`lock` in `deploy/systemd/ai-digest-run.sh`, `allowed_warning`/`rate_limits_available` in `sdk.d.ts`, `cacheComponents`/`output` in `next.config.ts`, `DEFAULT_LIMITS` in `src/core/summarise/input.ts`) | all matched the reports |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Local gate (lint/typecheck/unit/build/smoke/e2e) | not run: docs-only step, no code changed; baseline on main inherited, unverified (`b18539c`: unit 81 files / 1811 tests, e2e 26) |
| Builds / Claude calls | none (research only; standalone tracing and CLI RSS left as plan proofs) |
| `lessons.md` in the foundation folder | absent; nothing to apply |

No deliberate break: nothing testable changed.

## 4. Next command

`/10x-plan item-chat`

## 5. Open

Proofs the plan must carry (unproven in research, `research.md` § Open Questions):
- SDK JS in the standalone output (`next.config.ts` `serverExternalPackages`/trace) and `pathToClaudeCodeExecutable`
  to the engine's binary in `/app/node_modules` — image-smoke proof under `PORTAL_FLAGS`.
- CLI memory vs `--memory 512m`, `exec` on `/tmp`, writable `/home/node` + `CLAUDE_CONFIG_DIR` (`PORTAL_FLAGS` and
  `scripts/image-smoke.sh` `portal_flags` together).
- `request.signal` abort on client disconnect in the standalone server (route test).
- `scripts/portal-local.sh` must unset `CLAUDE_CODE_OAUTH_TOKEN` and isolate `CLAUDE_CONFIG_DIR`, or an E2E could
  spend the real subscription.
- Runbook `deploy/README.md` § 16 self-contradiction (portal „nie widzi `/opt/ai-digest/root`” vs the `/srv/engine`
  mount) — fix when the slice edits § 16.

[human] / owner (not blocking the plan; blocking production use of chat):
- [ ] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env` (runbook § 7, § 16).
- [ ] Server step: add the token and restart the portal unit (runbook § 16 step 5) after the merge.
- [ ] Reinstall `deploy/` per runbook § 15 after the deploy (run-active marker, `PORTAL_FLAGS`, backup regexes) and
      update the home device's `deploy/home/ai-digest-pull.sh`.

Expected DESIGN-GAPs: chat pane visuals in the board theme, „wstrzymana” copies (run active / limit / budget),
„niedostępna” copy, regenerate version switcher. Follow-ups: none written; F-02 #1 (`backup=not-enabled` alarm) joins
only if `/10x-plan` takes it while it changes the backup set.

## 6. Autonomous decisions

- **Thread store: separate `chat.db` in `root/data` with its own track** (chosen); rejected `portal.db` 0002 (backup
  cannot see `portal-state`, snapshot would carry session/token hashes) and engine 0009 (portal must not write the engine
  DB; tolerance policy). Would change: owner wanting threads disposable, or a rule that the portal never writes in
  `root/data`.
- **Run-active: wrapper marker `root/data/run-active` + schedule window** (chosen); rejected mounting `.run.lock`
  (flock from Node) and a start row in `runs.db` (track change + extra container). Would change: the maintainer refusing
  a wrapper change/reinstall (then window only).
- **Limit stop rule on `rate_limit_event` `status !== 'allowed'` / `rate_limit` / 429 → pause until `resetsAt`, plus a
  daily turn budget; experimental usage API not used** (its name says not to rely on it). Would change: the usage API
  becoming stable and available with the server token.
- **Streaming via POST route handler (SSE), not a Server Action** (Next docs: actions are sequential, one round trip).
  Would change: nothing short of a Next API that streams from actions.
- **Missing token = informational readiness line, never a `problems` name** (a name makes `prod-verify.sh` exit 3 on
  every deploy). Would change: owner wanting the Friday check to alarm on a disabled chat.
- Research delegated to three read-only workers (SDK, runtime/backup, Next/design); key claims spot-checked locally.
  No `AskUserQuestion`.
