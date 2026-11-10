# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-research observability-fixes` step of run `2026-11-10-s03-s04`. `research.md` gives, for every in-scope finding of the six phases, the current behaviour, the smallest fix, the test that is red today and the risk. It also sources the runtime facts and checks the deferrals. The next agent must not get two things wrong:
- **GitHub answers an unknown commit with HTTP 422** (`No commit found for SHA`), not 404. F4's "push it first" must key on that.
- **`ad-deploy-root` keeps exit 1 for every failure.** Only text is added, so an old server and a new workflow stay compatible either way round.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | 2 on top of `8eea528`: `docs(observability-fixes): change identity (autonomous run)`, `docs(observability-fixes): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/observability-fixes/research.md` | the research, organised by phase. Each in-scope finding gets a table row with: now / fix / red test / risk. The file also covers the runtime facts (proven and unproven), backward-compatibility constraints for `deploy/ops` and `deploy.yml`, the deferral check (one new deferral: P-5 zero-channel half) and open questions for the plan |
| `context/changes/observability-fixes/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/observability-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| `bash -c 'set -euo pipefail; false && true; echo continued'` | prints `continued`, rc 0. This proves F6: a failed `typegen` in `gate.sh` does not stop the script |
| `gh api repos/vince307/ai-digest/commits/0000…0001 --jq .sha` (read-only, sandbox disabled) | rc 1; stderr `gh: No commit found for SHA: … (HTTP 422)` |
| `node -e` fetch probes (by the research worker, local ports only, Node 22.22.3) | refused, DNS failure and reset each produce a `cause.code`. A proxy CONNECT that gets 403, 407 or 502 produces `DOMException` code 0 "Request was cancelled." with `cause.cause` set to `UND_ERR_ABORTED` "Proxy response (407) !== 200 when HTTP Tunneling" |
| yt-dlp 2026.10.26 source (`_video.py`, `common.py` at the tag) | rate limit → `<reason>. This content isn't available, try again later. The current session has been rate-limited…`, emitted as a `WARNING:` because of `--ignore-no-formats-error` |
| `sdk.d.ts` of `@anthropic-ai/claude-agent-sdk` 0.3.322 | `SDKResultSuccess.is_error`/`api_error_status`/`terminal_reason` (no `errors`); `SDKResultError.errors`; `SDKAssistantMessage.error`; `Options.stderr` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step with no product code. Baseline inherited from the contract and unverified: `8eea528`, 33 files / 577 tests |
| Deliberate break | none: no code changed |

## 4. Next command

`/10x-plan observability-fixes`

## 5. Open

- **Phases and drivers proposed** in `research.md` § Detailed Findings:
  1. engine errors (`tdd`);
  2. transcript classification (`tdd`);
  3. summarise SDK boundary (`tdd`);
  4. local CI (`tdd`, `scripts/ci-local.test.ts`);
  5. `ad-deploy-root` (`tdd`, `deploy/ops/ad-deploy.test.ts` + the `install-ops.test.sh` container test);
  6. `deploy.yml` + `scripts/prod-drift.sh`: `tdd` for the script, `impl` with extract-and-run step tests for the workflow.

  None touches UI or routes.
- **Unproven at runtime, to be pinned with fakes:**
  - the Claude CLI sequence for an expired `CLAUDE_CODE_OAUTH_TOKEN`, a usage limit and a 529;
  - whether YouTube's primary `reason` under a rate limit is "Video unavailable";
  - tinyproxy's wording;
  - the conclusion of an all-skipped Deploy run (`scripts/prod-deploy.sh` assumes `success`).
- **Must not change in `.github/workflows/deploy.yml`:**
  - the name, the input `sha`, the `status` trigger;
  - job ids `build`/`deploy` and both `if:` strings;
  - `concurrency.group` and the `Verify` keys.

  The new `decide` job must always exit 0. `scripts/deploy-workflow.test.ts` asserts the job set `["build","deploy"]`, and the plan updates that assertion.
- **Test-harness changes the plan must budget for:**
  - `scripts/ci-local.test.ts` `GH_STUB`: the unknown-commit path must print the 422 message.
  - The live-holder lock test writes `process.pid`. After C2 it must spawn a process whose command contains `ci-local.sh`.
  - Exact-string summary tests: `run-fetch.test.ts`, `run-transcripts.test.ts`, `run-summarise.test.ts`.
  - `primary.test.ts` / `proxy.test.ts` `Request was cancelled.`
  - `agent.test.ts` pinned options.
- **Test-plan Risk #7:** phase 1's `describeError` takes `createYouTubeClient` `redact` and `scrubUserinfo`; the `client.test.ts` key tests must stay green.
- **`[human]` rows** (unchanged from `change.md` § Scope):
  1. reinstall `deploy/ops/` with `install-ops.sh`, then read one journald `reason=` line;
  2. the first live `scripts/prod-drift.sh` run and the decision on profile § 5;
  3. C3 `ci-status.sh` age threshold (skill owner);
  4. T-3 egress proof at S-07.
- **Deferred:** as in `change.md`, plus the P-5 zero-channel half (`config/sources.ts` `sourcesSchema` `min(1)` makes it unreachable). The plan copies every deferral into `follow-ups/review-fixes.md` with its `Trigger:`. That file does not exist yet.

## 6. Autonomous decisions

- **Delegation.**
  - Chosen: four read-only workers (phase 1, phase 2, phase 3, phases 5–6), with phase 4 researched in the main context. Rejected: one worker per phase.
  - Why: the skill caps a fan-out at 2–4 workers, and phase 4 was small and local.
  - Would change: a worker returning contradictory anchors.
- **P-5 split.**
  - Chosen: keep the `truncated` count and defer the zero-channel half. Rejected: adding a `loadSources` injection seam only to test an unreachable branch.
  - Why: the schema forbids zero channels.
  - Would change: blog-only configs (S-09).
- **ad-deploy-root exit codes.**
  - Chosen: keep exit 1 and add `reason=` text. Rejected: distinct exit codes.
  - Why: (a) tests pin 1; (b) the codes would clash with 2 (reject) and ssh 255; (c) server and workflow are installed at different times.
  - Would change: a consumer that needs to branch on the cause.
- **`decide` job trigger.**
  - Chosen: run only on dispatch or a `ci-local` `success`. Rejected: every non-pending status.
  - Why: failure and noise statuses would add runner minutes from the pool shared with CoiledSpring, and D-2/D-3 only matter for a success.
  - Would change: a need to report skipped failures too.
- **TR-1 fix shape.**
  - Chosen: a rate-limit pattern before `UNAVAILABLE`, plus `blocked` ranked above `unavailable`/`age_restricted`. Rejected: "terminal only when both mechanisms agree".
  - Why: the primary may also say "Video unavailable" under a rate limit (unproven), so agreement would not save the video.
  - Would change: live evidence of the primary's `reason`.
- **Scope.**
  - Chosen: keep six phases.
  - Why: each phase is one code path with its own harness and fits one fresh agent.
  - Would change: phase 2 or 4 exceeding one agent's context during `/10x-plan` sizing. Splitting phase 2 (TR-1/T-5 vs. T-4/T-7/degraded/cap) would then be the first cut.
