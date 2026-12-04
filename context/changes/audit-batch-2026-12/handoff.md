# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-tdd` step for phase 4 (OB-416: the served-URL check `portal_url=`) is committed (sha in the plan rows 4.1-4.5); phase 3 is `9589a2a`, phase 2 `7c6b708`, phase 1 `f94858b`. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179), and phase 5 edits the doors, `run-notify-failure.ts` and the wrapper counters; the phases run strictly in order.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits + p1 `f94858b`, p2 `7c6b708`, p3 `9589a2a`, p4 (see plan rows) + docs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (left as the plan-review step wrote it) |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`): manual rows 1.10-1.13, 2.6, 2.7, 3.7, 4.6, 4.7 and phases 5-6 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `CADDY_SITE_FILE`/`CADDY_DROPIN` (dry-run overrides `AI_DIGEST_RUN_CADDY_SITE|DROPIN`), `portal_url_line` (after `portal_line` in `mode_check`; `portal_line` now sets `PORTAL_UNIT_EN`, `PORTAL_ACTIVE`), reason `portal-url` on `mismatch` only |
| `deploy/systemd/ai-digest-run.test.ts` | `describe("ai-digest-run check: served URL (OB-416)")`, 22 rows; stub docker `exec` answers `*PORTAL_PUBLIC_URL*` with `STUB_URL_OUT`/`STUB_URL_EXIT` (default `portal.example`) |
| `src/core/run-notify-failure.ts` (+ test) | `CHECK_SENTENCE["portal-url"]` (DESIGN-GAP) |
| `deploy/README.md` | budget 670 s, the check line and a § 16 bullet |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions) | `expected undefined to be 'run: mode=check portal_url=ok'` (all 21 wrapper rows, no line printed); `expected '… Powody: portal-url.' to be '… Powody: portal-url. undefined'` |
| Vitest (sandbox off) | 251 files / 5117 tests (phase 3 baseline 251 / 5094, +0 files, +23 tests). Note: `run-notify-failure.test.ts` "real entry point under tsx" fails inside the sandbox at baseline too; green with it disabled |
| lint + format:check, tsc, `pnpm build`, smoke 3100 | clean / OK |
| `install-ops.test.sh`, shellcheck | ALL PASSED / clean (SC2016 disabled on the regex line, `[:upper:]` classes) |
| E2E | skipped: `Full e2e in phase gate: no` |
| Break 1: served and portal hosts compared case-sensitively (two variants) | red: Variant B row and the `Portal.Example` list row; portal-side: the `PORTAL.Example:443` row. Meta: each side has its own row |
| Break 2: missing site file returns 1 (so `unknown` calls `check_fail`) | red: only the missing-site-file row (it asserts no reason and exit 0) |
| Break 3: print `host=$phost` into the line | red in 9 rows incl. the no-host row (the exact-line rows also catch it) |

## 4. Next command

`/10x-tdd audit-batch-2026-12 phase 5`

## 5. Open

**Phases**: 5 Doors and counters (e2e yes) · 6 Test, docs, seam sweep (impl).

**`[human]` rows (blocks: none)**: 1.10-1.13, 2.6, 2.7, 3.7, 4.6 (`[human-review]`: Caddy server paths unobserved), 4.7 (DESIGN-GAP); later rows 5.8-5.10, 6.9-6.11 as in the plan.

**Notes for later phases**: phase 5 still decides `reason=no_one_click_field`. `ad-ops` tails `check:60`, `newsletter:18`; the new `portal_url=` line adds one `run: mode=check` line (not yet checked against the `check:60` tail, phase 6 seam sweep).

**Carried risks**: Caddy paths unobserved (the `unknown cause=` words make a wrong path visible); `send --confirm` during an in-flight send; `newsletter-missing` when every subscriber went `gone` mid-run; the wrapper words reach the server only through `scripts/prod-reinstall-local.sh` after the deploy.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Mixed phase: none.** README edit is inline scaffolding; `Driver: tdd` kept.
2. **Enabled-state words**: portal unit state `unknown` (systemctl silent) prints no `portal_url=` line (like `portal=unknown`); not enabled prints `not-enabled`; enabled but not `active` prints `unknown cause=exec` with no exec. Would change: wanting a line for `unknown`.
3. **Order**: site file, drop-in, parse, then the one `docker exec`; so a parse miss costs no exec. A portal host with `:443` has it stripped like the served side.
4. **Commit message** taken as proposed; type `feat`. Manual gate skipped.
