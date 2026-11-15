# Handoff — `item-chat` (slice S-04)

Written by the `/10x-plan-review item-chat` step of run `2026-11-15-obsfix4-s04-s06-s05`. Verdict PROCEED; plan.md
was revised in place (1 critical, 5 warnings fixed) and still has six phases (3 tdd, 2 impl, 1 e2e), no product code.
The Phase 1 agent must not miss that the **wrapper run-active marker moved into Phase 1** and that `cleanup` may remove
only a marker its own invocation wrote (`MARKER_WRITTEN`), never another run's after `lock busy`.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | 4 on the branch: identity, research, plan, `docs(item-chat): plan review` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 40 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat/reviews/plan-review.md` | review report: 10 findings with decisions, grounding, safety checks, CI evidence, verdict line |
| `context/changes/item-chat/plan.md` | revised: marker → Phase 1 item 4; query source + E2E fake → Phase 2 item 5; Vitest `include` + `@` alias in Phase 3; window skip for the accepted fake; `resolveClaudeExecutable` via `createRequire` from the SDK's real path; neutraliser exports; `## Known risks`; row 5.7 `[human]`; Progress rows re-mapped (still 40) |
| `context/changes/item-chat/plan-brief.md` | phase table updated to the rebalanced phases |
| `context/changes/item-chat/change.md` | `status: plan_reviewed` |
| `context/changes/item-chat/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat` |
| `scripts/ci-local.sh --log b18539c0143065dfd1846468c0176d27f7c7c31e` (sandbox disabled) | `reused 370a337… same tree`; `--log 370a337…` → `reused 348f19a… only context/ changed` |
| `--log 348f19aaf598b41564b222e343539fb583548d08 ops-check` | line 96 `PASS: systemd units installed and verified`, line 102 `ALL PASSED` (row 1.7 holds) |
| `--log 348f19a… image` | line 182 `PASS: portal healthy under the server flags`, line 189 `ALL PASSED` (row 3.7 holds) |
| `vitest.config.ts` `include` | `src/core/**`, `deploy/**`, `scripts/**` only → F1 (src/app tests never ran) |
| `deploy/systemd/ai-digest-run.sh` `lock` / `cleanup` / `trap cleanup EXIT` | `die "lock busy"` passes through `cleanup` → F2 |
| `ls node_modules/@anthropic-ai/`; `ls node_modules/.pnpm \| grep claude-agent-sdk` | only `claude-agent-sdk` hoisted; platform package under `.pnpm` → F4 |
| `grep -c` of 12 option/message names in `sdk.d.ts` | all present (0.3.322) |
| `.env` names (`cut -d= -f1`, no values) | `CLAUDE_CODE_OAUTH_TOKEN` present; `portal-local.sh` `prepare` removes `.next/standalone/.env` → served portals cannot read it |
| `deploy/ops/ad-ops-root` `portal_ready` | `case` arms ignore unknown lines → `chat=` safe for installed parsers |
| Progress ↔ criteria | 1:1 per phase after the edits; 40 rows; every phase has `Driver:` and `Full e2e in phase gate:` |
| Local gate | not run: docs-only step; baseline on main inherited, unverified (`b18539c`: unit 81 files / 1811 tests, e2e 26) |

No deliberate break: nothing testable changed.

## 4. Next command

`/10x-tdd item-chat` (Phase 1, `Driver: tdd`)

## 5. Open

Manual-only Progress rows (human checklist after the merge, in this order):
- [ ] 1.8 [human] Reinstall `deploy/` (runbook § 15) and copy `deploy/home/ai-digest-pull.sh` to the home device before the token; next backup/pull ok.
- [ ] 3.8 [human] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env`.
- [ ] 3.9 [human] Add the token, restart the portal; `portal_ready=yes`.
- [ ] 3.10 [human] Measure portal memory during a live turn; set the smallest passing `--memory` in `PORTAL_FLAGS` and `portal_flags`.
- [ ] 5.6 [human] First live turn streams and stops; no `portal: request_error` in `ssh ad-ops runs`.
- [ ] 5.7 [human] Owner confirms product defaults (budget 30, windows, `allowed_warning` pause, plain text, no delete, versions, model, DESIGN-GAP copy).

Reviewer rows: 9 (two `(CI at ship)`: 1.7 ops-check, 3.7 image). Visual rows: 2 (4.5, 5.5).

Carried risks (plan § Open Risks and § Known risks): CLI memory unmeasured (1g guess, `PORTAL_FLAGS`); `resetsAt` unit
(`src/core/chat/agent.ts` `createChatAgent`, fallback +5 h); `request.signal` on disconnect unproven (Stop also calls
`stopTurnAction`); `QUIET_WINDOWS` in `src/core/chat/guards.ts` mirror today's timers; `/tmp` exec decided by the
Phase 3 image-smoke check; chat failures invisible to `ssh ad-ops runs` (allowlist in `ad-ops-root`); home pull script
order; Phase 3 split point = its item 3 (packaging + image smoke) if its agent runs out of context.

DESIGN-GAPs to add in Phase 4/5 (`change.md` rows + code comments): pane visuals in the board theme, disabled/
run-active/window/limit/budget copy, „Poprzednie wersje (n)” disclosure. Follow-ups to write in Phase 5
(`follow-ups/review-fixes.md`): Markdown rendering + code copy (`Trigger: S-05`), usage API (`Trigger: SDK upgrade`).

## 6. Autonomous decisions

- **F1 fixed by widening Vitest `include` to `src/app/**/*.test.ts` (+ `@` alias)**, keeping the tests beside the route
  and actions. Rejected: moving the route logic into a `src/core/chat/http.ts` handler (more plan churn). Would change:
  the alias or Next mocks proving unworkable under Vitest (then a core handler with a thin route).
- **F5: rebalance, not a seventh phase.** Marker → Phase 1, query source + fake → Phase 2. Rejected: splitting Phase 3
  (the contract prefers 5–6 phases; a sonnet agent can finish the lighter Phase 3). Would change: Phase 3's agent
  returning NEEDS_CONTINUATION (split at its item 3).
- **F3: the accepted E2E fake skips quiet windows only.** Rejected: a clock-injection env var in the portal (another
  production-visible switch). Would change: the owner wanting the window state in the visual gate.
- **F6: product defaults kept, owner confirmation as row 5.7.** None contradicts the PRD (FR-006, Business Logic
  Changes), so none was overturned. Would change: the owner rejecting a default.
- **F10 accepted** (no ops script change in this slice). Would change: an ops slice adding a `portal: chat=` word.
- Skill's "how to proceed" question answered as "Triage findings" and every finding triaged in place (no
  `AskUserQuestion`). `lessons.md` absent, nothing applied.
