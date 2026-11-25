# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-implement portal-error-counting phase 6` (run `2026-11-24-audit-fixes-3`). Phase 6 (docs, follow-ups, seam sweep) is committed (`7d4ef9f`); all six phases are implemented and `change.md` is `implemented`. The next agent must not get wrong: the Phase 6 diff is docs and one header comment only, no code, no `Dockerfile` change; impl-review must still build the engine image and run `scripts/image-smoke.sh`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phases 1–4 `d8c01d9`, `fd4bd8f`, `2ab3488`, `98d4880`; phase 5 `8ab1726`; phase 6 `7d4ef9f`; epilogue and handoff in follow-up docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`), all `[human]` or `[reviewer]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | § 16: twelve-field daily line with thresholds and classes, `caller=`, `route=process`, `repeats=`/`suppressed=`, OB-259 note, new bullet for store lines, `usage_db=write_fault` breaker, status keys, check reasons |
| `AGENTS.md` | one „Error counting” passage in the portal entry (English) |
| `deploy/systemd/ai-digest-run.sh` | `portal_errors_line` header comment rewritten (it still said `request_error` has no caller) |
| `context/changes/portal-error-counting/follow-ups/review-fixes.md` | closed, new (with `Trigger:`) and not-fired follow-ups |

## 3. Verification

| Command | Result |
|---|---|
| Plan 6.1 greps (`logged as anon`, `changes nothing else`, cookie split/parse in `src`) | no hits; one caller helper |
| Deliberate break | not applicable: no test added or changed in Phase 6 (docs and a comment only); nothing was broken |
| `install-ops.test.sh` (Docker) | ALL PASSED; shellcheck v0.11.0 over the AGENTS.md file list: rc 0 |
| lint, format:check, typegen + tsc | ok |
| Vitest (sandbox off) | baseline 206 files / 3874 tests → 206 / 3874 (+0; main baseline 202 / 3751) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E | skipped (`Full e2e in phase gate: no`) |
| Background processes | none left |

## 4. Next command

`/10x-impl-review portal-error-counting`

## 5. Open

- `[human]` rows: 1.7, 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7. `[reviewer]`: 4.5, 5.5, 6.4–6.7.
- Thresholds `faults` 3, `anon_errors` 5, `refused` 3, `restarts` 1, `oom` 1 and the breaker numbers (3 faults, 15 min) are proposals awaiting the owner.
- `usage_db=write_fault` outlives a fixed fault until one successful write.
- The server gets the new wrapper and `ad-ops-root` only through the `deploy/` reinstall after the deploy.
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit `docs(portal-error-counting): … (p6)` because only docs and a comment changed; no manual gate waited for; epilogue run with `[reviewer]`/`[human]` rows open as the step prompt says.
- **Runbook placement**: the plan said §§ 15–16; the daily-line and journal bullets live in § 16, so all edits went there (store-lines bullet after the prod-verify chat rule).
- **Deliberate break skipped** (no test change), recorded in §3.
- **Stale `portal_errors_line` comment** fixed in the Phase 6 commit rather than leaving it for review.
