# Handoff — `video-verdict-summary` (slice S-04)

Written by the plan-review step (`/10x-plan-review video-verdict-summary`, run `2026-11-10-s03-s04`). Verdict PROCEED; `change.md` is `plan_reviewed`; plan.md was edited for 5 findings. The next agent must not get this wrong: the adapter refuses `apiKeySource` values that name an **API-key source** (denylist), not "anything but `none`"; and `cli.ts` imports `run-summarise` **lazily**, so no other command loads the SDK.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | 4 after this step: `eed9e72` identity, `0ec6bf6` research, `81b9eed` plan, then `docs(video-verdict-summary): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/video-verdict-summary/reviews/plan-review.md` | plan review report: verdicts, grounding, the two orchestrator risk verdicts, findings F1–F6 with decisions, `VERDICT: PROCEED` |
| `context/changes/video-verdict-summary/plan.md` | edited: Critical Implementation Details "Auth" (denylist), Phase 1 migrations case (`summaries` empty), Phase 3 adapter/batch cases and `cli.ts` lazy import, What We're NOT Doing (S-03 #6 reason), Known risks (token path, platform binary), Phase 5 follow-up wording, Autonomous decisions (review triage) |
| `context/changes/video-verdict-summary/plan-brief.md` | Auth row and the `apiKeySource` risk line aligned with F1 |
| `context/changes/video-verdict-summary/change.md` | `status: planned` → `plan_reviewed` |
| `context/changes/video-verdict-summary/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| `grep -c '^Driver: '` / `'^Full e2e in phase gate: no'` / `'^## Progress'` in plan.md | 5 / 5 / 1; drivers tdd, tdd, tdd, impl, impl |
| Success Criteria ↔ Progress | one-to-one, 5/5/6/7/11 rows, no checkbox outside Progress |
| `sdk.d.ts` 0.3.322 (`/private/tmp/claude-501/sdktry`) | `ApiKeySource` = `ANTHROPIC_API_KEY \| apiKeyHelper \| /login managed key \| none \| user \| project \| org \| temporary \| oauth`; every planned option name present; optional deps include `linux-x64` and `linux-x64-musl` |
| Bundled CLI 2.1.322 strings (`EP`, `jln`, schema description) | token-only environment → `source: "none"`; current CLIs never emit the legacy members |
| `git grep -i claude -- Dockerfile scripts deploy .github docker src/core` | global CLI referenced only by `Dockerfile`, `scripts/image-smoke.sh`, `deploy/README.md` — all in Phase 4 |
| Gate (lint/typecheck/vitest/build) | not run: docs-only step. Baseline inherited, unverified: `d7feb42` lint OK; typecheck OK; unit 28 files / 527 tests; build OK |
| E2E | off (contract) |

## 4. Next command

`/10x-tdd video-verdict-summary phase 1`

## 5. Open

- Migration: `src/core/db/migrations/0003_summaries.sql` (new table `summaries`); populated-v2 proof in Phase 1 now also asserts `summaries` empty.
- Image change (Phase 4): `Dockerfile` drops `CLAUDE_CODE_VERSION` and the global `@anthropic-ai/claude-code`; `scripts/image-smoke.sh` checks the bundled `2.1.322`, `summarise` loads and refuses `ANTHROPIC_API_KEY`; `deploy/README.md` table row and § 10 bullet. PR body owner section must name it.
- Known risks (plan "Known risks"): pnpm release-age on a same-day SDK; linux-x64 platform package; structured-output schema keywords; `apiKeySource` live unobserved (statically `none`); SDK runtime binary choice proven only by S-07's first call (review F6).
- `[human]` checklist (Progress 5.8–5.11): verdict quality on `tuning.md`; `CLAUDE_CODE_OAUTH_TOKEN` real call or carry to S-07; retention position; working-plan deviations (prompt path, pinned model, `--force` without history).
- Follow-ups to be written in Phase 5: `context/changes/video-verdict-summary/follow-ups/review-fixes.md` (6 `Trigger:` lines); `2026-11-08-vps-agent-ops` #1 closed by Phase 4.

## 6. Autonomous decisions

- **Triage without the user.** Chosen: WARNINGs F1–F3 and OBSERVATIONs F4–F5 fixed in plan.md, F6 recorded in Known risks. Rejected: AskUserQuestion (contract rule 1). Would change: an interactive session.
- **F1 denylist of API-key sources** (`ANTHROPIC_API_KEY`, `apiKeyHelper`, `/login managed key`, legacy `user|project|org|temporary`), `none`/`oauth` pass. Rejected: keeping "only `none`" (safe today per CLI 2.1.322, but blocks S-07 on a relabel). Why: orchestrator preference plus static evidence. Would change: a CLI emitting a new key-source label (add it to the denylist).
- **F3 lazy import of `run-summarise` in `cli.ts`.** Rejected: the static-import pattern of other commands. Why: server `fetch`/`probe` must not depend on the SDK. Would change: the SDK proving side-effect-free and the maintainer preferring uniform imports.
- **F5 batch auth exit code**: 2 only if no row was saved, else 1. Why: exit 2 means "nothing ran" (S-03 #10 lesson). Would change: S-08 redefining run-level exit codes.
- **No subagent for codebase verification**; claims checked inline (paths, symbols, SDK types, CLI strings). Would change: a larger blast radius than the 7 files read.
- **No CRITICAL**: drivers and E2E lines were already right. Would change: n/a.
