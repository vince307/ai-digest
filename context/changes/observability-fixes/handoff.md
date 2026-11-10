# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-new observability-fixes` step of run `2026-11-10-s03-s04`. The change identity exists. `change.md` holds the review of all 90 findings from the five audits: 75 rows after merging duplicates, 8 fixed, 0 obsolete, 67 open. It also holds the scope (six proposed phases) and the deferrals. The next agent must not miss one thing: the newest audit (A5) is **not on this branch**. Read it with `git show docs/observability-audit-2026-11-10-s03-s04:context/audits/observability/2026-11-11_0029-video-transcripts-video-verdict-summary.md`.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | 1 on top of `8eea528`: `docs(observability-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/observability-fixes/change.md` | identity, source line, a table of every finding with its status now and its evidence (symbol or commit), the scope by phase, deferred items each with a `Trigger:`, `[human]` rows, design kit (none), migration (not expected), `## Autonomous decisions` |
| `context/changes/observability-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| Status of each finding | read from the code on this branch: `cli.ts`/`fatal.ts`, `feed-check.ts`, `youtube/client.ts`, `channel-cache.ts`, `run-add-source.ts`, `run-fetch.ts`, `transcripts/{primary,fallback,chain,types}.ts`, `run-probe-transcripts.ts`, `run-transcripts.ts`, `db/{transcripts,summaries}.ts`, `summarise/agent.ts`, `run-summarise.ts`, `scripts/ci-local.sh`, `scripts/ci-local/gate.sh`, `scripts/image-smoke.sh`, `deploy/ops/ad-ops-root`, `deploy/ops/ad-deploy-root`, `.github/workflows/deploy.yml`. Fix commits were found with `git log -S` (`4dafad3`, `5e7cd97`, `fc44f3d`, `f97dfd7`, `7ea69e6`, `9515408`) |
| Local gate (lint, typecheck, Vitest, build) | not run: this is a docs-only step with no product code. Baseline: inherited from the contract and not verified here (`8eea528`: lint OK, typecheck OK, 33 files / 577 tests, build OK) |
| Deliberate break | none: no code changed |

## 4. Next command

`/10x-research observability-fixes`

## 5. Open

- **Research must confirm the runtime shapes the audits only read statically.** The plan's tests should pin each one with a fake:
  - SDK `SDKResultMessage` with `is_error`, `api_error_status`, `errors[]` and `terminal_reason`, plus the `stderr` option (`node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`), for SU-1 and SU-2;
  - the undici CONNECT failure `cause` chain, for T-4;
  - the yt-dlp "Video unavailable … try again later" wording, for TR-1;
  - `github.sha` on `on: status`, for D-3.
- **Deploy workflow edits must stay additive** (`.github/workflows/deploy.yml`). Rollback (`scripts/prod-deploy.sh rollback`) dispatches the same file from `main`. Prove the edits with `scripts/deploy-workflow.test.ts` and actionlint. This slice's own ship exercises them live.
- **Test-plan Risk #7: the API key must never appear in output.** Phase 1's shared error describer must pass `createYouTubeClient` `redact` and `scrubUserinfo`. It must never print `err.cause` whole or the Data API URL.
- **Changes in `deploy/ops/` take effect only after the `[human]` reinstall.** The `[human]` checklist is in `change.md` § Scope:
  1. reinstall `deploy/ops/` with `install-ops.sh`;
  2. run `scripts/prod-drift.sh` live and decide on adding it to profile § 5;
  3. C3, the `ci-status.sh` age threshold (skill owner);
  4. the T-3 egress proof at S-07.
- **Deferred CRITICAL/HIGH:**
  - T-1+P-7+P-8+PL-1, T-2 and D-7: deferred to S-07;
  - the persistence half of SU-3, and SU-4: deferred to S-08;
  - the T-3 proof: `[human]`.

  The plan should copy these into `follow-ups/review-fixes.md` with their `Trigger:` lines. The archive step is where later slices grep for them.
- **No follow-ups file exists yet** in this change.

## 6. Autonomous decisions

- **Next step.**
  - Chosen: `/10x-research`. Rejected: `/10x-plan` and `/10x-frame`.
  - Why: the step prompt fixed it, and several runtime shapes are unproven.
  - Would change: nothing in this run.
- **Merging duplicate findings.**
  - Chosen: 10 merged groups (15 ids absorbed). Rejected: one row per id.
  - Why: each group shares one root cause and one fix site.
  - Would change: a merged id whose fix lands in a different place.
- **Partial fixes stay open.**
  - Chosen: count a finding as fixed only when its failure shape is gone (8). Partial fixes stay open, with the fixed part named. Rejected: counting partial fixes as fixed.
  - Why: a partial fix still leaves the reported failure possible.
  - Would change: proof that the remainder is harmless.
- **Scope.**
  - Chosen: six phases.
    1. engine errors;
    2. transcript classification;
    3. summarise SDK boundary;
    4. local CI;
    5. `ad-deploy-root`;
    6. `deploy.yml` plus a drift check.

    Together they cover both CRITICALs (D-1, TR-1) and 13 of the 18 open HIGH rows.
  - Rejected: S-07's journald, alerts and proxy env-file work, and S-08's failure table.
  - Why: both need the server, or belong to another slice's design.
  - Would change: S-07 slipping past the first unattended run, or the maintainer asking for S-08's limits now.
- **Migration.**
  - Chosen: none expected.
  - Why: only the deferred SU-3/SU-4 persistence needs one.
  - Would change: the plan persisting summary failures here. That would need `0004_*.sql`, plus a proof test on a populated table if it alters `summaries`.
- **The A5 report.**
  - Chosen: cite it by branch and `git show`. Rejected: copying it into this change.
  - Why: PR #29 owns the report.
  - Would change: PR #29 merging.
