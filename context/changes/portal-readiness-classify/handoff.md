# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-plan` step of run `2026-11-13-obsfix3-s02`. `plan.md` has 2 `tdd` phases (P1 probe + `db=` words,
full E2E in its gate; P2 parsers + `prod-verify` + fixtures + docs + seam sweep, no E2E) and 20 unchecked Progress rows.
The next agent must not let the probe write anything that survives: the only write is `PRAGMA user_version` inside
`BEGIN IMMEDIATE … ROLLBACK`, and `BEGIN IMMEDIATE; ROLLBACK` alone proves nothing (research § 2).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | 4 on the branch after this step: `4b94a9d` identity, `c1b24b2` handoff new, `f6bd00c` research, plus the plan commit (`docs(portal-readiness-classify): plan`) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`): P1 5 automated + 3 manual, P2 6 automated + 6 manual |
| Working tree | clean after the plan commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-readiness-classify/plan.md` | Plan: 2 phases with `Driver:`/`Driver why:`/`Full e2e in phase gate:` lines, success criteria as baseline + delta, deliberate breaks with meta-checks, `## Autonomous decisions` D1–D11, `## Progress` |
| `context/changes/portal-readiness-classify/plan-brief.md` | Two-page brief |
| `context/changes/portal-readiness-classify/change.md` | Frontmatter: `status: preparing` → `planned`, `updated` |
| `context/changes/portal-readiness-classify/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-readiness-classify` |
| `scripts/ci-local.sh --log 673076f714e0dd7ab83939c3c9fc73703112d04b image` (and `abd0aaa…`) | summary only: `673076f` reused `abd0aaa`, which reused `7435a4b1039c240f698d323ce2c022eb9ef18958`; the plan's `(CI at ship)` rows cite that sha |
| `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 image\|ops-check\|gate` | seen: `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `PASS: portal opens portal.db in the image (user_version 1)`, `ALL PASSED`; ops-check `PASS: status works; …`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs through the forced command: …`, `ALL PASSED`; gate `Test Files  65 passed (65)` |
| Phase-body bullets vs Progress rows | 20 = 20, same order |
| `grep -c portal-readiness-classify context/foundation/roadmap.md` | 0 — non-roadmap fix, roadmap untouched |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |
| Local gate | not run: docs-only step. Baseline on main at `673076f` (contract) inherited, unverified |

No deliberate break: nothing testable was added.

## 4. Next command

`/10x-plan-review portal-readiness-classify`

## 5. Open

- Manual rows (checklist): 1.6, 1.7, 2.7 `[reviewer]` (impl-review); 1.8, 2.8, 2.9 `[reviewer] (CI at ship)`; 2.10
  `[human]` Deploy build smoke on native amd64; 2.11 `[human]` reinstall `deploy/` (`ad-ops-root`, `ai-digest-run`)
  after the verified deploy; 2.12 `[human]` confirm the audit-literal deviations (D1, D2, D4, D5, D6). The profile § 5
  exit-3 text refresh stays the item of `context/archive/2026-11-13-portal-login-readiness/plan.md` row 4.12.
- P1 gate runs the full E2E (`portal-readiness.anon.spec.ts` keeps `db=ok version=1/1`); `scripts/image-smoke.sh` regex
  forbids a token after `version=` — keep the body format.
- CI runs as root and from a history-less tree: permission cases need `process.getuid?.() !== 0` guards plus injected
  errors (`probeDatabase` deps); `prod-verify`'s git check needs the `PROD_VERIFY_GIT` stub.
- Risks: `EROFS` inferred only; absent-file readiness cannot see a create failure; stale Mac checkout → verify exit 1.
- Follow-ups file `follow-ups/review-fixes.md` is created in P2 (open items with triggers listed in plan § What We're NOT Doing).
- No DESIGN-GAP, no migration (engine `user_version` 8, portal track 0001).

## 6. Autonomous decisions

- **No questions asked; complexity LOW-MEDIUM, 0 substantive questions** — the skill's settled-input exception: research
  answered every design question except two it left to the plan. Would change: a reviewer finding an unresolved choice.
- **`ready=unsupported` does not alarm the Friday check** (research recommendation). Rejected: weekly alarm. Why:
  matches the verify notice; the line still shows it. Would change: owner wanting a weekly nag after a rollback.
- **`<want>` unknown to the local repo → exit 1 with notice, no `git fetch`** (research recommendation). Rejected:
  fetch (new network step), exit 0 (hides a dead new image). Would change: rollback shas routinely missing locally.
- **Two phases, both `tdd`** (research proposal, step prompt). Rejected: a third docs phase. Would change: runbook text
  growing large.
- **New test file `src/core/db/probe.test.ts`; fixtures as non-test `deploy/readiness-fixtures.ts`.** Would change: a
  lint/typecheck rule refusing it.
- **No PRD-literal conflict** (`prd-v2.md` only requires forward-only migrations); audit-literal deviations get `[human]`
  row 2.12. Would change: a PRD sentence on readiness classes.
- **Plan-brief written** (skill Step 4.5); no clipboard copy (autonomous step, §4 carries the command).
