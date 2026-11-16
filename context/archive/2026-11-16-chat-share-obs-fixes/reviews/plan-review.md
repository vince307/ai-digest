<!-- PLAN-REVIEW-REPORT -->
# Plan Review: chat-share-obs-fixes Implementation Plan

- **Plan**: context/changes/chat-share-obs-fixes/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent — the risky claims were a handful of greps)
- **Date**: 2026-11-16
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 2 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | FAIL → fixed |

## Grounding

Grounding: 13/13 paths ✓ (`agent.ts`, `turn.ts`, `share.ts`, `share/operations.ts`, `db/share.ts`, `portal/log.ts`,
`portal/readiness.ts`, `chat/guards.ts`, `chat-props.ts`, `status/sources.ts`, `ai-digest-run.sh`,
`readiness-fixtures.ts`, `image-smoke.sh`), 10/10 symbols ✓ (`describeDbError`, `seenSize`, `transportTags`,
`parseResetsAt`, `rcptReject`, `settleStaleShares`, `finishGeneration`, `recentRecipients`, `withDeadline`, `dedupKey`),
brief↔plan ✓ (brief's e2e markers updated with F1/F2). Progress↔Phase: 6/6 phases, criteria map one-to-one, 37 rows,
no checkboxes in phase bodies. No lessons file in `context/foundation/`.

### Rollback safety (step-prompt check) — verified, safe both ways

- **New image, old wrapper / old `ad-ops-root`** (before the maintainer's reinstall): both `portal_ready` parsers use
  `case "$l" in … db=*)` — a whole-line pattern, so `chat_db=…`/`share_db=…` never match `db=*`; `chat=` is parsed by
  neither. `ready` (`readiness.ts` `checkReadiness`: `configOk && db.ok && smtp.ok`) is untouched by the plan, so
  `portal_ready`/`portal_problems` from `ad-ops-root` — the only input of `scripts/prod-verify.sh` — cannot gain a new
  token. prod-verify cannot classify the new lines as an image fault. ✓
- **Old image 8603f6f, new wrapper**: the new lines are absent → `unknown` → no alarm (fixture „old body” in Phase 4). ✓
- **Partial row read by the old image**: `status='sent'`, free-text `reason` column, no migration. ✓
- `check_fail` tokens `chat-db`, `share-db`, `chat-config` fit `record-run`'s `^(?!sk-)[a-z0-9-]{1,40}$`. ✓

### Driver / e2e lines

Drivers right: 1–3 `tdd` (nothing implemented, failing Vitest cases can lead), 4–5 `impl` (deploy glue + image proof;
client copy over built results), 6 `e2e` after the seam sweep in 5, contract `E2E=on`. E2E lines: 1 and 3 were wrong
(F1, F2), fixed.

### Follow-ups whose Trigger names this slice

All in `change.md`'s table checked against the archive. Additional fired triggers found: Markdown chat answers
(team-summary-share „S-04 row 5.7 or a chat UI slice”, item-chat „S-05”) — deferral justified by the owner's
2026-11-16 plain-text decision; share visual observations (Trigger owner row 5.7) — owner accepted the copy/layout on
2026-11-16; item-chat „Revisit the usage API” — its premise becomes stale, now noted in Phase 5's seam sweep. Recorded
in plan `## Known risks` (F8).

### Product decisions vs PRD

OB-111 (`allowed_warning` never pauses) contradicts `prd-v2.md`/roadmap „bliski wyczerpania” — owner decision
2026-11-16, not overturned; `[human]` row 1.6 names the PRD amendment. Partial send = `sent` + `reason='partial'`,
informational readiness + Friday alarms, no auth escalation: consistent with earlier owner rows; G2/G3/G5/G7 wording
has `[human]` row 5.7.

## Findings

### F1 — Phase 1 says `Full e2e in phase gate: no` but edits rendered UI

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1
- **Detail**: Phase 1 changes `share-composer.tsx` and `types.ts` (fallback for the new `partial` result) and the
  `sendShare` result the `team-summary-share.spec.ts` flow drives.
- **Fix**: `Full e2e in phase gate: yes` with a `Full e2e why:` line; criteria and row 1.3 now require the full E2E.
- **Decision**: FIXED

### F2 — Phase 3 says `Full e2e in phase gate: no` but edits Server Actions and page loaders

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3
- **Detail**: `src/app/items/[id]/share/actions.ts`, `src/app/sources/actions.ts` (route-level POST endpoints) change
  their results, `sendShare` reorders `beginSend`, and the new sources loader sits behind `/`, `/items`, `/sources`.
- **Fix**: `yes` + why line; criteria, row 3.3, the Autonomous-decisions bullet and the brief updated.
- **Decision**: FIXED

### F3 — New `chat_request=`/`share_request=` heads are invisible in `ssh ad-ops runs`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §4
- **Detail**: `deploy/ops/ad-ops-root` `cmd_runs` keeps only listed `portal:` heads (`chat_turn=`, `share_generate=`, …);
  the plan keeps `ad-ops-root` unchanged, so the new heads would be dropped.
- **Fix**: log under the existing heads: `chat_turn=refused reason=bad_request cause=<too_large|bad_type|bad_body>`
  (`share_generate=` for share); criteria and the Phase 5 AGENTS.md word list follow.
- **Decision**: FIXED

### F4 — Phase 4 blast radius: two E2E specs and two callers not listed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 §§1–2
- **Detail**: `tests/e2e/item-chat.spec.ts` and `team-summary-share.spec.ts` assert `/^chat=fake$/m`, which
  `chat=fake bin=<b>` breaks; `src/app/items/[id]/chat/actions.ts` compares `chatMode(process.env) === "disabled"` (breaks
  on the object return) and `src/app/items/[id]/share-props.ts` also calls `chatAvailability`.
- **Fix**: all four named in the phase's File lines, the specs relaxed to `/^chat=fake( |$)/m`.
- **Decision**: FIXED

### F5 — „opened and closed per call” contradicts `probeReadOnly`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 §2
- **Detail**: `readiness.ts` `probeReadOnly` goes through `readOnlyHandle`, which caches one handle per path for the
  process (`read-only.ts` `handles`), so it is never closed; the chat/share stores already hold a read-write handle.
- **Fix**: probe through the uncached `openReadOnly` (track dir per store), closed in `finally`, after `existsSync`.
- **Decision**: FIXED

### F6 — Phase 6 new chat cases would run under the chat-wide limit pause

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 §1
- **Detail**: `item-chat.spec.ts` is `serial` and its limit case „runs last” because the pause is chat-wide; warning,
  auth and session cases added after it would be refused `paused`.
- **Fix**: new cases before the limit case; G1 extends the existing limit case.
- **Decision**: FIXED

### F7 — Phases 2, 3 and 5 are wide

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phases 2, 3, 5
- **Detail**: each spans 4–5 sub-changes across modules; splitting would add phases against the 5–6 coarse shape. The
  plan already names the Phase 3 split fallback.
- **Fix**: recorded in `## Known risks` (NEEDS_CONTINUATION at a sub-change boundary).
- **Decision**: ACCEPTED

### F8 — Fired follow-up triggers missing from change.md's table

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: change.md § Open follow-ups
- **Detail**: Markdown answers, share visual observations, item-chat „Revisit the usage API” (see above).
- **Fix**: deferrals with reasons in `## Known risks`; Phase 5 seam sweep notes the stale usage-API follow-up; visual row
  5.6 also covers the share page's disabled state.
- **Decision**: FIXED

### F9 — `absent` vs `runs_db=missing`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 §2
- **Detail**: the new lines say `absent` where `runs_db=` says `missing` for the same condition.
- **Fix**: kept (fixtures and Friday arm name it); recorded in `## Known risks`, runbook names both.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach is sound and rollback-safe both ways (whole-line `db=*` parser arms, `ready` untouched); two wrong e2e-gate lines and four scoping gaps fixed in plan.md
