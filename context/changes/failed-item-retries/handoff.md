# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-plan` step of autonomous run `2026-11-11-s05-s08-s06`. `plan.md` (4 phases, all `tdd`) and
`plan-brief.md` are on disk; no code yet. The next agent must not let a `limit`/`auth` summarise outcome reach
`recordFailure` (6.14), and must read the limit only from `ATTEMPT_LIMIT` (`src/core/db/attempts.ts`, created in
Phase 1).

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | 3 on the branch: change identity, `docs(failed-item-retries): research`, `docs(failed-item-retries): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 28 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/failed-item-retries/plan.md` | Plan: 4 phases (transcript limit + batch policy; migration 0005 + summary failure store; summarise batch policy; digest + docs + live check + seam sweep), `## Autonomous decisions`, `## Progress` |
| `context/changes/failed-item-retries/plan-brief.md` | Two-page brief with the key decisions table |
| `context/changes/failed-item-retries/change.md` | Frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-08 status `proposed → planning` (At a glance row + slice body) |
| `context/changes/failed-item-retries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/failed-item-retries` |
| awk count of Success Criteria bullets per phase body vs `- [ ]` rows per Progress phase | 5/5, 5/5, 5/5, 13/13 — one-to-one |
| `grep -n '^Driver\|^Full e2e' plan.md` | each `## Phase N:` body starts with `Driver: tdd`, `Driver why: …`, `Full e2e in phase gate: no` |
| `metadata-guard.mjs inspect` then `mark-planned --expected-sha256 …` | `{"changed":true}` |
| `.ci-local/9de431985b68f6e330552607dbc052288fd4fe3d/gate.log` | contains `Test Files  38 passed (38)` (ANSI-coloured) — cited by row 4.10 |
| Lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main in the agent contract) |

## 4. Next command

`/10x-plan-review failed-item-retries`

## 5. Open

- `[human]` rows (plan Progress): 4.11 limit 3 per item per stage (`src/core/db/attempts.ts` `ATTEMPT_LIMIT`);
  4.12 6.14 keep the 429 stop, never counted (`src/core/run-summarise.ts` `runSummarise`) — decided against the PRD
  guardrail's literal text; 4.13 digest wording „— nie udało się streścić” under „⚠️ Bez transkryptu”
  (`src/core/digest/render.ts` `renderDigest`).
- Risks carried: a 429 thrown as an exception counts (`src/core/summarise/agent.ts` `attempt` catch, not edited);
  the server database's exhausted count is unobserved; S-07 cadence decides how fast 3 attempts pass; a T-6
  mislabelled 403 now spends attempts.
- Changed log lines: `runTranscripts` `stopped:` text becomes `stopped: 3 videos failed in a row (blocked=B error=E)`;
  headers gain `exhausted=`.
- S-06 overlap: `render.ts` (one line) and `digests.ts` (`DigestEntry.summaryFailed`).
- Phase 4 closes triggered follow-ups in their archived `follow-ups/review-fixes.md` files and opens
  `context/changes/failed-item-retries/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Limit 3 per item and per stage, 429/auth never count.** Rejected: 1, 2, ≥ 5, a time window. Would change: S-07
   daily cadence, logs showing failures clearing on the 4th+ try, the maintainer (`[human]` 4.11).
2. **Record an `error` row when the transcript batch `catch` fires** (best effort, `record=failed` if that write
   throws). Rejected: leave throws uncounted. Would change: throws turning out to be environment-wide
   `SQLITE_BUSY` — then streak only.
3. **One combined `blocked|error` streak of 3.** Rejected: two streaks (an alternating outage never stops). Would
   change: a real run where the combined stop hides a recovering proxy.
4. **Summary failures reuse „Bez transkryptu” with a suffix.** Rejected: new section (table rebuild, heading not in
   PRD). Would change: the maintainer (`[human]` 4.13).
5. **6.14 kept against the PRD guardrail's literal text** (account-wide, not per item). Would change: the maintainer
   reversing it (`[human]` 4.12) or evidence a 429 clears in seconds.
6. **Four coarse phases, all `tdd`**; docs, follow-ups, live check and seam sweep folded into Phase 4. Would change:
   Phase 4 nearing the context limit.
7. **`save` → `ON CONFLICT DO UPDATE`** (verdict-summary #8 `save` half); rest of #8 open. Would change: a reviewer
   preferring no change.
8. **No interview, no subagents** (contract: no human in the loop; research answered the codebase questions).
   Skill steps "complexity/budget/structure confirmation" decided in place (complexity MEDIUM).
9. **Roadmap edit committed with the plan** (step prompt overrides the skill's "leave uncommitted").
