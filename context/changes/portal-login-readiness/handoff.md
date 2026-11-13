# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-plan` step of run `2026-11-13-obsfix2`. `plan.md` has 4 phases, all `Driver: tdd`; only Phase 2
(route + `src/proxy.ts`) runs the full E2E suite in its gate. The one thing the next agent must not get wrong: readiness
is **reported, never wired to `health_js`**, its SMTP verify runs only with `?smtp=1` from the Friday `portal_line`, and
Phase 2 must prove with the real Turbopack `pnpm build` that `/api/health/ready` is not prerendered.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | 3 on top of `72a0e4b`: change identity, research, `docs(portal-login-readiness): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`): 23 automated, 14 manual |
| Working tree | clean after the commit (four files staged by path) |
| Roadmap | none: non-roadmap fix change (`roadmap.md` has no row with this Change ID; untouched) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-login-readiness/plan.md` | Plan: 4 phases, success criteria, `## Autonomous decisions` D1–D12, `## Progress` (37 rows) |
| `context/changes/portal-login-readiness/plan-brief.md` | Two-page brief |
| `context/changes/portal-login-readiness/change.md` | Frontmatter `status: preparing → planned` |
| `context/changes/portal-login-readiness/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| `cat .ci-local/72a0e4bb…/summary`, `…/12727461…/summary` | 72a0e4b reused 1272746, which reused `7209939e2930cdbdbc8393077f2fad3abd982256` (gate 71 s, ops-check 47 s, image 214 s success) |
| `grep` in `.ci-local/7209939e…/{image,ops-check,gate}.log` | seen: `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`, `PASS: systemd units installed and verified`, `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH`, `PASS: ad-ops runs through the forced command: …`, `ALL PASSED`, `Test Files  62 passed (62)`, `Tests  1442 passed` — cited by the CI-at-ship rows |
| Progress ↔ success criteria | each phase's criteria map 1:1 to its Progress rows (P1 6, P2 8, P3 11, P4 12) |
| Gates (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline from the contract (62 files / 1442 tests, e2e 5), inherited, unverified |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-plan-review portal-login-readiness`

## 5. Open

- Manual rows (human checklist, Phase 3–4): 3.11 Deploy build smoke on native amd64 shows the health-kill PASS line;
  4.9 reinstall `deploy/` after the verified deploy (`ai-digest-run`, `ai-digest-portal.service`, `ad-ops-root`);
  4.10 after § 16 `portal_ready=yes` and a broken `portal.env` shows names; 4.11 health-kill / `docker stop` drill;
  4.12 confirm decisions taken against the audit's literal text (D2, D4, D5).
- `[reviewer]` rows: 1.5, 1.6, 2.7, 2.8, 3.8; CI at ship: 3.9 (image), 3.10 (ops-check), 4.7 (ops-check), 4.8 (gate).
- Unproven, carried: Turbopack prerender behaviour of `connection()` (Phase 2 rows 2.2/2.3 prove it); `OnFailure=` merge
  into a running alert instance; server Docker log driver relaying the attached stream (row 4.11).
- Follow-ups: in — owner-login-link #7 (`src/proxy.ts` `config.matcher`, boundary spec), portal-proc-lookup #1
  (`ai-digest-run.test.ts` `lookupfx-` cleanup), portal-backup-watch #4 (`ad-ops-root` `cmd_runs`). Stays open —
  db-offsite-backup #4 (`cmd_status` body not edited, D9). Phase 4 writes `follow-ups/review-fixes.md` with the deferred
  audit points 4–7 and their triggers.

## 6. Autonomous decisions

- **No questions asked; complexity HIGH, 0 interview questions.** Why: contract rule 1; research answered every
  technical unknown with a recommendation. Would change: nothing for this step.
- **Plan decisions D1–D12** are recorded in `plan.md` `## Autonomous decisions` (busy = not ready; OB-45 via Friday
  `?smtp=1`; no exit in `register`; no journal-count alarm; `prod-verify` fails on not ready with notice for a missing key;
  no SMTP in `ad-ops status`; drop `--rm` + `portal-stopped`; codes on plain `Error`; backup keys not taken; P3/P4 `tdd`;
  `busy` UI reason kept; `systemctl show` state line), each with its reversal condition. D2, D4, D5 go against the audit's
  literal text → `[human]` row 4.12.
- **All four phases `Driver: tdd`** (research proposed `impl` for P3/P4). Why: the wrapper/ad-ops/prod-verify logic is
  absent and dry-run tests can fail first (same as portal-backup-watch). Would change: an implementer finding nothing
  testable left (then `tdd → impl` recorded in the plan).
- **Deploy build smoke (native amd64) as a `[human]` row, not `[reviewer] (CI at ship)`.** Why: it is a GitHub Actions
  log, not a `ci-local` job, and no earlier log of it was read in this step. Would change: the ship step reading
  `gh run view --log` itself.
- **CI-at-ship citations use `7209939e…`**, the run 72a0e4b reused (its own `.ci-local` dir has only a `summary`).
