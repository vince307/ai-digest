# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-plan-review` step of run `2026-11-13-obsfix3-s02`. Verdict PROCEED; plan.md revised (F1–F3) and
ready for Phase 1 (`tdd`). The next agent must not let the probe write anything that survives — on a **WAL** file too
(production `portal.db` is WAL, plan-review F2) — and `BEGIN IMMEDIATE; ROLLBACK` alone proves nothing (research § 2).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | 6 after this step: `4b94a9d` identity, `c1b24b2` handoff new, `f6bd00c` research, `16524ae` plan, plus `docs(portal-readiness-classify): plan review` (review, plan, brief, change.md, this handoff) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`): P1 6 automated + 3 manual (1.1–1.9), P2 6 automated + 6 manual (2.1–2.12) |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-readiness-classify/reviews/plan-review.md` | Review report: 1 critical, 2 warnings, 3 observations; answers (a)–(d); `VERDICT: PROCEED` |
| `context/changes/portal-readiness-classify/plan.md` | Revised: `prod-verify` exit 5 for an unknown `<want>` (D6 overturned), WAL never-writes cases in 1.1, image-smoke regex pinned to `db=ok version=0/1` (P1 change § 4, new row 1.6, manual rows renumbered 1.7–1.9), `prod-deploy.sh` header + test case, Open Risks F4–F6 |
| `context/changes/portal-readiness-classify/plan-brief.md` | D6 row and the stale-checkout risk line updated to exit 5 |
| `context/changes/portal-readiness-classify/change.md` | `status: planned` → `plan_reviewed` |
| `context/changes/portal-readiness-classify/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-readiness-classify` |
| `git rev-parse 7435a4b` | `7435a4b1039c240f698d323ce2c022eb9ef18958` |
| `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 image` (sandbox off) | seen `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `PASS: portal opens portal.db in the image (user_version 1)`, `ALL PASSED` |
| same, `ops-check` | seen `PASS: status works; sudo env_reset drops …`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs through the forced command: …`, `ALL PASSED` |
| same, `gate` | seen `Test Files  65 passed (65)` |
| `git cat-file -e <sha>:src/app/api/health/ready/route.ts` | `673076f` present, `72a0e4b` absent (the plan's git rule holds) |
| Path grounding (`ls`) | 9/9 test/source paths the plan names exist |
| Progress ↔ phase bullets | P1 9 = 9, P2 12 = 12; no checkboxes in phase bodies |
| Local gate | not run: docs-only step. Baseline on main at `673076f` (contract) inherited, unverified |

No deliberate break: nothing testable was added.

## 4. Next command

`/10x-tdd portal-readiness-classify phase 1`

## 5. Open

- Manual rows (checklist): 1.7, 1.8, 2.7 `[reviewer]` (impl-review); 1.9, 2.8, 2.9 `[reviewer] (CI at ship)`; 2.10
  `[human]` Deploy build smoke on native amd64; 2.11 `[human]` reinstall `deploy/` after the verified deploy, plus the
  profile § 5 `--setup` refresh naming verify exit 5; 2.12 `[human]` confirm D1, D2, D4, D5, D6 (D6 now exit 5).
- P1 now includes a local image build + `scripts/image-smoke.sh` (row 1.6, Docker: sandbox disabled); the smoke's
  readiness regex is pinned to `db=ok version=0/1` because the client asks readiness before the proxy creates
  `portal.db` (`client_js` order in `scripts/image-smoke.sh`).
- P1 gate runs the full E2E (`portal-readiness.anon.spec.ts` keeps `db=ok version=1/1`).
- CI runs as root from a history-less tree: permission cases need `process.getuid?.() !== 0` guards plus injected
  errors (`probeDatabase` deps); `prod-verify`'s git check needs the `PROD_VERIFY_GIT` stub (git failing → exit 5).
- Risks (plan Open Risks): `EROFS` inferred only; absent file cannot show a create failure until the first login (F4);
  `673076f` as rollback target keeps `db=other` for `EACCES` (F5); crashed-WAL checkpoint (F6).
- Follow-ups file `follow-ups/review-fixes.md` is created in P2 (OB-67 = walking-skeleton #6 deferred: portal not
  enabled yet, its trigger has not fired).
- No DESIGN-GAP, no migration (engine `user_version` 8, portal track 0001).

## 6. Autonomous decisions

- **D6 overturned: unknown `<want>` → exit 5, not 1.** Rejected: exit 1 (ship step rolls back on a local-checkout
  fault), exit 2 (valid sha is not usage; `prod-deploy` documents 2 as usage), exit 4 (means unreachable). Why: the ship
  contract maps any code but 0/1/3 to BLOCKED without rollback. Would change: the owner preferring the conservative
  rollback (row 2.12).
- **Image-smoke regex edit added to P1** although the plan had excluded the file. Why: its PASS line accepted any db
  word, so rows 1.9/2.10 proved nothing about the probe in the read-only image. Would change: a reason the readiness
  request could follow the proxy's first open (then pin `version=1/1`).
- **WAL cases added to 1.1** (production file shape). Would change: nothing foreseen.
- **Absent `portal.db` = ready kept** (F4 accepted for a weekly check). Would change: the owner wanting readiness to
  require the file.
- **Two phases kept** (P2 is the larger; parsers and `prod-verify` share fixtures and vocabulary). Would change: P2
  exceeding one agent's context — then split docs/seam sweep into a P3.
- **Deep review done inline, no sub-agent** (risky claims sat in six files read directly). Would change: a wider blast
  radius than `openDatabase`'s callers (engine `run-*` only see a new fatal-line code `MIGRATION_FAILED`).
