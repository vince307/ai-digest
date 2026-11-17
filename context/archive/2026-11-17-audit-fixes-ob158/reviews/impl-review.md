<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: audit-fixes-ob158 (OB-158, OB-147, OB-149)

- **Plan**: context/changes/audit-fixes-ob158/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-17
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 3 observations (1 fixed in 923e9cf)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (re-run in this step, branch `feat/audit-fixes-ob158`)

Baseline (contract, main `6b052c5`): unit 116 files / 2456 tests, e2e 55.

| Suite | Result | Reconciliation |
|---|---|---|
| `pnpm lint && pnpm format:check` | OK | |
| `next typegen && tsc --noEmit` | OK | |
| Vitest (sandbox disabled) | 117 files / 2560 tests, all pass | 116 + 1 (new `src/core/blogs/http.test.ts`) = 117; 2456 + 13 (p1) + 10 (p2) + 38 (p3) + 43 (p4) = 2560 |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK (4 PASS, `portal-local: ok`); port 3100 free after | |
| Full E2E `pnpm exec playwright test` | 55 passed | 55 + 0 (no UI/route change); ports 3102/3103 free before and after |
| shellcheck v0.11.0 (git ls-files list) | exit 0 | re-run on `ad-ops-root` after 923e9cf: exit 0 |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED`, exit 0 (status key loop includes the five chat keys) | |

Deliberate breaks re-executed (each restored with `git checkout`, tree clean after):

- **OB-158**: `transportTags` back to `levels.slice(1)` → 9 red (`http.test.ts` raw-Node/abort rows; `operations.test.ts` ENOTFOUND, EAI_AGAIN → `dns`, refused, reset, tls; `checkFeed` message row).
- **OB-147**: new `words.cause` line removed in `turn.ts` → 4 red (timer, run-active, disconnect, Stop rows); map applied over `deadline` in `share.ts` → 1 red (hung-generator row).
- **OB-149**: `chat=*` case disabled in `ad-ops-root` `portal_ready` → 12 red in `ad-ops.test.ts` while `ai-digest-run.test.ts` stays green (fixtures bind each parser separately); `no_token` classified as image in `prod-verify.sh` `chat_class` → 5 red (quiet production rows, „portal_ready=yes” row, readiness-external row).

TDD phases: each handoff's RED names a real assertion (e.g. `expected '' to be 'prod-verify: portal_chat keys missing…'`, `cause=other` rows); the breaks above show the tests fail without the production line.

Rollout (judged from code and tests, nothing run against production): a deploy of this branch with the OLD `ad-ops-root` prints no `portal_chat*` keys → test „a status without the keys (old ad-ops-root)” exits 0 with exactly the missing-keys notice (matches the orchestrator's observation on 6b052c5); after the reinstall, `enabled none found ok ok` → test „quiet: enabled none found ok ok” exits 0 with empty stderr.

Security: `transportTags` emits only `name`/`code`/`syscall` (`causeChain` keeps string codes only); `ad-ops-root` keeps `^[A-Za-z_]{1,32}$` or `none|other|unknown` (planted `$(id)`, `;rm` rows); the `EXTERNAL:` line carries only words that matched a fixed external list; `cmd_status`, `cmd_runs`, `deploy/systemd/ai-digest-run.sh`, `active-turn.ts`, `readiness.ts` untouched (empty diff). No hook bypass: no `.claude/` path in the diff, no `--no-verify`.

Seams: the two readiness parsers use identical regexes for `chat=`/`chat_db=`/`share_db=` (`ad-ops-root` `portal_ready` vs `ai-digest-run.sh` `portal_ready`); `prod-verify.sh` header, README § 13/§ 16, AGENTS.md Commands match `chat_class` and the exit table; Phase 4 keeps Phase 3's key names and order; the readiness `EXTERNAL:` line stays byte-identical when alone.

## Findings

### F1 — `portal_ready` comment in `ad-ops-root` named only the `problems` survivors

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/ops/ad-ops-root `portal_ready` header comment
- **Detail**: „only config names and `db=<code>` survive, any other text is dropped” predated the chat words the function now sets.
- **Fix**: comment names both survivor sets (problems; chat words `^[A-Za-z_]{1,32}$` else `none`/`other`/`unknown`).
- **Decision**: FIXED (923e9cf)

### F2 — AGENTS.md lists `portal_chat=<enabled|disabled|fake|other|unknown>`, the parser keeps any plain word

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: AGENTS.md Commands, the `ssh ad-ops status` sentence; `ad-ops-root` `portal_ready` `chat=*`
- **Detail**: a future readiness mode word would pass through as itself (and `prod-verify.sh` gives it a notice), not `other`. Today the route emits only the three listed modes, so the doc is accurate in practice.
- **Fix**: none now; widen the doc list when the readiness vocabulary grows.
- **Decision**: ACCEPTED (recorded)

### F3 — `END_CAUSE` constant duplicated in `turn.ts` and `share.ts`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/chat/turn.ts `END_CAUSE`, src/core/chat/share.ts `END_CAUSE`
- **Detail**: allowed by the plan („one constant per file … implementer's choice”); part of the existing execute-shape duplication.
- **Fix**: covered by follow-up „`turn.ts` / `share.ts` duplicate the execute/log shape” (Trigger: the next feature slice that edits either execute).
- **Decision**: ACCEPTED (existing follow-up)

## Rows

- Ticked (`[reviewer]`, performed here): 1.5, 2.5, 3.6, 4.6.
- Open `[reviewer] (CI at ship)`: 3.7 — `scripts/ci-local.sh --log <ship sha> ops-check`: section `::: installer test` ends `ALL PASSED`, section `::: shellcheck (<n> files)` with no finding; 4.7 — `--log <ship sha> gate`: the Vitest step green with `scripts/prod-verify.test.ts` and `deploy/ops/ad-ops.test.ts`, plus the same `::: shellcheck` section of `ops-check`.
- Open `[human]`: 4.8, 4.9.

MERGE: CLEAR — all suites green (unit 116/2456 → 117/2560, e2e 55/55), every automated criterion met, no CRITICAL or WARNING open; one observation fixed in 923e9cf
