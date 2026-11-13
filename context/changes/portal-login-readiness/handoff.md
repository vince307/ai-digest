# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-tdd` step, Phase 4 (last), of run `2026-11-13-obsfix2`. All four phases are committed (526ede3, c195dd8, ebdd92f, 062567c) and `change.md` is `implemented`. The one thing the next agent must not get wrong: `prod-verify` exits **1 only for image-attributable readiness faults** and **3 for external ones** (config names, `db=not_configured|busy|SQLITE_*`); `autonomous-run.md` § 5 was NOT edited (a `[human]` row, see §5).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | Phase 1 `526ede3`, Phase 2 `c195dd8`, Phase 3 `ebdd92f`, Phase 4 `062567c`, epilogue, handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 15 non-automated: `[reviewer]` 1.5, 1.6, 2.7, 2.8, 3.8-3.10, 4.7, 4.8; `[human]` 3.11, 4.9-4.12 |
| Working tree | clean after the handoff commit |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops-root` | `portal_state` adds `portal_ready=` and `portal_problems=` (new `portal_ready`: `timeout 15 docker exec ai-digest-portal node -e <fetch /api/health/ready>`, only when a container exists, filtered words only); `cmd_runs` adds the `journalctl -t ai-digest-portal` read (regex, cut at ` \|`, last 20) |
| `scripts/prod-verify.sh` | readiness rule and the exit 1 / 3 split; `EXTERNAL:` line on stdout for 3; notice when `portal_ready` is missing |
| `scripts/prod-deploy.sh` | header comment only (3 passed through) |
| `deploy/ops/ad-ops.test.ts`, `install-ops.test.sh`, `scripts/prod-verify.test.ts`, `prod-deploy.test.ts` | 24 new tests; docker stub gained `exec`, `timeout` stub handles `timeout N cmd`; installer key loop has the two keys |
| `deploy/README.md`, `AGENTS.md` | § 16 "Gotowość logowania", OB-47 `docker stop` claim corrected, verify exit 3 (§ 10 text); AGENTS.md readiness route, status/runs keys, verify rule, `portal-stopped` |
| `context/changes/portal-login-readiness/follow-ups/review-fixes.md` | every deferred finding with a `Trigger:`, db-offsite-backup #4, the two-parsers note |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| RED (26 failed before the change) | `AssertionError: expected '' to contain 'prod-verify: portal_ready missing'`; `expected +0 to be 1` (unknown, MIGRATION_GAP, DB_TOO_NEW); `expected +0 to be 3` (external cases); `expected [] to deeply equal [ 'portal_ready=yes', …(1) ]` (ad-ops) |
| GREEN | ad-ops + prod-verify + prod-deploy: 137 passed; `deploy/ops` + `scripts`: 548 passed |
| Break 1: `portal_ready != yes` made unmatchable (verify accepts `no`) | 13 failed in prod-verify.test.ts; restored (re-run 39 passed) |
| Break 2: `db=MIGRATION_GAP` classified external | 3 failed (single, mixed both orders); restored (cmp identical). Meta-check: proves image-attributable wins, not only that 3 exists |
| Break 3: ` \|` cut dropped from `cmd_runs` | `prints the portal: lines … cut at \` \|\`` red; restored (cmp identical). Meta-check: the planted free text is a plain string, so the case proves the cut, not the regex |
| `prod-deploy` exit 3 pass-through cases | already green before the change: `verify()` passes any code (documented, not a red). They guard the contract, no break |
| `install-ops.test.sh` (container `ad-plr4-install`) | `ALL PASSED`; shellcheck (AGENTS.md command) exit 0 |
| `validate-rule-files.sh` | PASS, 0 missing |
| lint, `format:check`, typegen + `tsc` | OK |
| `vitest run --passWithNoTests` | 65 files / 1511 tests = Phase 3 (65/1487) + 0 files / + 24 tests |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, `portal-local: ok`; 3100 free after |
| E2E | skipped: plan says `Full e2e in phase gate: no`; seam sweep edited no `src/app`, `src/proxy.ts` or `tests/e2e` |
| Seam sweep | every `portal:` literal in `src` (config, db=, login_confirm, login_link, logout, session_check, start) and the wrapper (start, stopped, health-kill) matches the `cmd_runs` regex; the readiness vocabulary is parsed in two places (wrapper `portal_ready`, `ad-ops-root` `portal_ready`) plus the E2E spec: written to follow-ups; no secret-bearing value printed (planted-value tests); dedup is keyed per event and does not swallow `start`; stale `--rm`/old alert text: only the runbook `docker stop` mail claim (fixed) |

## 4. Next command

`/10x-impl-review portal-login-readiness`

## 5. Open

- Manual rows: `[human]` 3.11, 4.9, 4.10, 4.11, 4.12; `[reviewer]` 1.5, 1.6, 2.7, 2.8, 3.8-3.10, 4.7, 4.8 (4.7, 4.8 at ship).
- `context/foundation/autonomous-run.md` § 5 `PROD_VERIFY_CMD` lists exits 0/1/4 only; verify can now exit 3 and `prod-deploy.sh wait` passes it through (a 3 makes ship report BLOCKED without a rollback). Not edited by this run; the maintainer refreshes it at the next `--setup` (part of row 4.12).
- Carried unproven: `OnFailure=` merge into a running alert; server log driver relaying the health-kill line (4.11).
- The two `portal_ready` parsers (wrapper with `smtp=`, `ad-ops-root` without) are kept in step by hand (follow-ups).
- `ad-ops status` runs the readiness `docker exec` whenever a portal container exists (also a stopped one: then `unknown`).
- Plan Open Risks F6-F8 stand.

## 6. Autonomous decisions

- **TDD gate / mixed phase.** None of the keys, lines or the exit 3 existed; `Driver: tdd` kept. Inline (not TDD): runbook, AGENTS.md, follow-ups, header comments.
- **Manual-confirmation gate, commit-message, unrelated-paths and next-phase prompts** decided: commit the planned set only, proposed Polish message, stop after the phase; epilogue commit for plan + change.md.
- **`exec` only with a container**: the exec runs when `portal_tag != none` (a container exists), not for an absent one, so a not-installed portal costs no docker call. Would change: a wish for `unknown` to distinguish absent from silent.
- **`db=not_configured`, `db=busy`, `db=SQLITE_*` external** per the plan; an unrecognised token or empty problems with `ready=no` (`unknown`) is image-attributable.
- **Verify notice text** `prod-verify: portal_ready missing (ad-ops-root not reinstalled yet); readiness not checked`.
- **OB-47** corrected in the "Nadzór portalu" bullets (no mail on `docker stop`, exit 143 is logged as `portal: stopped exit=143`).
- **No `lessons.md`** exists; none applied.
