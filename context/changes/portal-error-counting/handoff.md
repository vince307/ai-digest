# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-plan portal-error-counting` (run `2026-11-24-audit-fixes-3`). The slice has `plan.md` (6 phases,
43 Progress rows, 12 `[human]`) and `plan-brief.md`; nothing is implemented. The next agent must not get wrong: all new
counts go onto the END of the existing `run: mode=daily portal_errors=` line under the existing advisory reason
`portal-errors` (no new reason, no new mail sentence, thresholds 3 / 5 / 3 / 1 untouched), and the two new
`prod-verify.sh` keys must stay OUT of the all-or-nothing `keys=(…)` array.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, cut from `main` at `02bd102` |
| Commits | 3 (`89601c0` identity, `01bd73d` research, this step's `docs(portal-error-counting): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`, `changed: true`) |
| `## Progress` rows remaining | 43 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-counting/plan.md` | full plan: 6 phases (P1–P5 `tdd`, P6 `impl`), Critical Implementation Details, Autonomous decisions, `## Progress` |
| `context/changes/portal-error-counting/plan-brief.md` | two-page brief with Key Decisions and Phases at a Glance |
| `context/changes/portal-error-counting/change.md` | frontmatter `status: planned`, `updated` |
| `context/changes/portal-error-counting/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-counting` |
| Success Criteria ↔ Progress mapping (python count per phase) | one-to-one in all 6 phases: automated 6/4/4/4/4/3, manual 1/1/6/3/3/4; 43 rows, 12 `[human]` |
| Driver lines | every `## Phase N:` body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate:` (P1, P2, P4, P5 yes — routes; P3, P6 no) |
| `metadata-guard.mjs inspect` / `mark-planned` | roadmap has no item `portal-error-counting` (grep 0); `changed: true` |
| Source re-reads by symbol | `log.ts` `portalLog`, `client-error.ts` `rollWindow`/`acceptClientError`, `client-error/route.ts` `POST`, `instrumentation.ts`, `request-error.ts`, `usage/record.ts` `bindUsage`, `guards.ts` `restRefusal`/`StoreFault`, `readiness.ts` `optionalStoreLines`, wrapper `portal_errors_line`/`portal_ready`, `prod-verify.sh` `keys`, `config.ts` `sessionCookieName` |
| Gate suites | not run: docs-only step. Baseline from the contract, unverified here: `02bd102` unit 202 files / 3751 tests, e2e 113 passed |
| Deliberate break | none (no test written) |

## 4. Next command

`/10x-plan-review portal-error-counting`

## 5. Open

- `[human]` rows (owner checklist, `plan.md` Progress): 1.7 cookie-presence caller; 2.5 new contents of `portal_errors=`;
  3.5 `faults=` 3; 3.6 `anon_errors=` 5; 3.7 `refused=` 3; 3.8 `restarts=`/`oom=` 1; 3.9 `starts=`/`dropped=`
  informational; 3.10 repeats fold into accepted counters; 4.6 breaker 3 faults / 15 min; 4.7 reuse of `unavailable`
  copy (DESIGN-GAP 10 text, no new sentence); 5.6 `settings-db` alarm; 5.7 `usage-db` alarm + `write_fault` external.
- `[reviewer]` rows: 4.5, 5.5, 6.4, 6.5 (image build + `scripts/image-smoke.sh` at impl-review), 6.6 (CI at ship,
  `ops-check`), 6.7 (after deploy, `ssh ad-ops runs|status`).
- Assumption to check in Phase 2: `process.on("exit")` fires on the container's SIGTERM path (Next exits via
  `process.exit`); if not, only counts pending at a stop are lost.
- Follow-ups to write in Phase 6 (`follow-ups/review-fixes.md`): Next `handleUnrecognizedAction` `console.warn` with the
  raw action id; unproven merge of `OnFailure=` triggers into one running `ai-digest-alert@`. Closed there:
  `portal-error-alarms` F4/F5, `daily-guardian` OB-258 counting half and OOM read, `portal-login-readiness` F3 and „two
  readiness parsers”.
- No DESIGN-GAP added (the write-fault refusal reuses existing copy).

## 6. Autonomous decisions

- **Complexity / questions**: no `AskUserQuestion` (contract); research + change.md settled the approach, the open
  product questions (thresholds, classes, breaker numbers, copy) are decided with research's recommendations and recorded
  as `[human]` rows. Would change: owner answers on those rows.
- **Six phases instead of research's five**: Phase 5 (readiness through three parsers + verify + fixtures) would not
  also fit the runbook, `AGENTS.md`, follow-ups and the sweep. Rejected: docs per phase. Would change: plan-review folding
  P6 into P5.
- **`portal_errors=` = all `request_error` lines minus `caller=anon`** (process and pre-change lines keep counting);
  anon gets `anon_errors=` at 5 rather than being dropped (a broken `/login` render must stay visible).
- **`repeats=<n>` flush word** distinct from `suppressed=<n>`, so the wrapper sum is exact; no timers (sweep on each
  `portalLog` call + exit flush).
- **Caller by session-cookie presence**, one helper `src/core/portal/caller.ts` for the route and the hook;
  `hasSession` leaves `/api/client-error`. Would change: scanners seen sending a session-named cookie.
- **OB-259**: count `restarts=` (exit ∉ {0,130,143}), `oom=`, informational `starts=`; unit untouched (audit premise
  contradicted by measurement).
- **OB-178 breaker in process memory**, N = 3, half-open 15 min, guard throws `StoreFault("usage")` so all callers'
  existing `unavailable` path applies. Rejected: a readiness write probe. Would change: owner numbers, or a need to
  survive restarts (→ persisted counter, follow-up).
- **No `e2e` phase** (the only visible effect reuses an E2E-covered refusal); full E2E in the gates of the four
  route-touching phases. Would change: a new copy for the write fault.
- **No roadmap edit**: non-roadmap change, roadmap grep finds no `Change ID` `portal-error-counting`.
- No decision goes against the PRD's literal text; the only audit premise overruled is OB-259's `OnFailure=` claim
  (research measurement), recorded in plan Current State Analysis.
