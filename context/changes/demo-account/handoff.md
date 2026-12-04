# Handoff — `demo-account` (slice S-10)

Written by the `/10x-plan demo-account` step of run `2026-12-04-audit-batch`. `plan.md` holds six phases (store tdd;
third role tdd; door tdd; read-only views impl; sample + owner + sweep impl; e2e) with `## Progress`. Do not get wrong:
**phase 2 keeps demo exactly where a guest is (`demoRedirect` = `guestRedirect`, landing `/items`); the five owner pages
open to demo only in phase 4, in the same commit as their redacted props** — and `requireOwner`/`routeSession` are
never edited.

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` (merge of #163) |
| Commits | 3 on the branch after `ce38697`: change identity, research, `docs(demo-account): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| Progress rows remaining | 54 (`grep -c '^- \[ \]' plan.md`), none ticked |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/demo-account/plan.md` | the plan: 6 phases, Driver lines, criteria, rollback table, 13 autonomous decisions, `## Progress` |
| `context/changes/demo-account/plan-brief.md` | two-page brief |
| `context/changes/demo-account/change.md` | status `planned`; new section „Design gaps” (DESIGN-GAP 1–12 with proposals) |
| `context/foundation/roadmap.md` | S-10 → `planning` (At-a-glance row and block `- **Status:**`) |
| `context/changes/demo-account/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/demo-account` (observed) |
| `scripts/ci-local.sh --log` (sandbox off) | `ce38697`'s status reused `6ef0c75…`, which reused `2277b2ac72f20bcd950388f67e18f746a9b5a397`; its logs show gate `Test Files  251 passed (251)`, ops-check `ALL PASSED`, image `PASS: guests track in the image`, e2e `142 passed (3.1m)` — cited in the `(CI at ship)` rows |
| Code spot-checks (grep, observed) | `session.ts` `Role`, `requireOwner` → `/items`, dead `readSessionCookie`; `role-guard-scan.test.ts` lists and floors (24/5/4); `public-form.ts` `WindowKind`; `readiness.ts` `optionalStoreLines` ends at `editions_db`; `guests.ts` second `LOGIN_TOKEN_TTL_MIN` and `GUEST_LINK_LIMITS`; `compose.ts` `composeDigestMail` has `footer?`; `list-mail.ts` `stripOwnerSections`; wrapper `step newsletter-prune` and `only_advisory_reasons` |
| Plan structure check (python) | Success Criteria ↔ Progress 1:1 per phase (P1 6+2, P2 7+1, P3 8+1, P4 7+2, P5 7+8, P6 3+2); every phase body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate:` |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md sha matched; `changed: true` |
| Gate (lint/typecheck/vitest/build/smoke/e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review demo-account`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (ARIOM, purpose, 12 months from the last entry, removal on request; PRD v4 OQ6) and then sets `PORTAL_DEMO=1` in `portal.env` — `src/lib/demo-request.ts` consent constant (plan phase 3), Progress row 5.14 — blocks: none
- QUESTION: Keep `data/demo.db` out of the people backup (D16 default „w tej samej kopii osób”), or take the follow-up with its own flag and a new pull-script copy — `src/core/run-backup.ts` optional stores, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE`, Progress row 5.15 — blocks: none
- Owner/human rows: 5.9 (DESIGN-GAP 1–12 copy + `[human-review]` decisions 2, 3, 4, 6, 7), 5.13 (post-ship reinstall + first `demo-prune` journal line), 5.14 (consent + switch), 5.15 (backup). Visual rows 3.9, 4.8, 5.8. Reviewer rows 1.7, 1.8, 2.8, 4.9, 5.10, 5.11, 5.12, 6.4, 6.5.
- DESIGN-GAPs 1–12 listed with proposals in `change.md` § Design gaps (12 = tile placement, decided as its own row under `MetricStrip`).
- Follow-ups: taken in plan — `guest-access` #5 (phase 2 scan), #6 (phase 2 unions/dead code, phase 1 TTL); carried — `audit-s09-fixes` #1 (`readBoundedBody`, no route edited), `guest-access` #4, #7. Phase 5 writes `follow-ups/review-fixes.md` (S-03 forward note on the third role; backup follow-up with its trigger).
- Carried risks: per-address „full” answer is an enumeration signal (decision 7); rollback to `ce38697` with the new wrapper gives a daily advisory `demo-prune`; E2E global link limit 10 bounds demo logins per run (phase 6 reuses one session per spec file).

## 6. Autonomous decisions

1. **Skill interview decided in place**: complexity HIGH, zero questions (H-341, change.md and research settle the
   product choices; the open ones are tagged below), phase structure approved as research's six phases. Rejected:
   asking (contract rule 1). Changes if: plan-review finds a phase too large (phase 4 sits at the three-new-component
   threshold).
2. **No intermediate leak**: phase 2 treats demo like a guest; phase 4 opens pages with redaction in one commit.
   Rejected: guard switch in phase 2. Changes if: never — a safety ordering.
3. **Retention from the last entry** `[human-review]` (plan decision 2). Changes if: the owner reads FR-033 as from
   first consent.
4. **Backup out of this slice** `[human-review]` (plan decision 3, against D16's default wording). Changes if: the owner
   asks for it.
5. **Door closed behind `PORTAL_DEMO=1`, landing block shown by a client fetch of `GET /api/demo/request`**
   `[human-review]` (plan decision 4). Rejected: build-time flag; live CTA before consent acceptance. Changes if: the
   owner accepts the text earlier.
6. **Switch gates entries only; live sessions run out** `[human-review]` (plan decision 6). Changes if: the owner
   wants an emergency close.
7. **429 „full” for per-address and global limits** `[human-review]` (plan decision 7, FR-030 literal). Changes if:
   the owner prefers no enumeration signal.
8. **Readiness lines `demo_db=` and `demo=` only; no status key or alarm** (plan decision 11). Changes if: a demo-store
   fault needs an alarm beyond `faults=`.
9. **CI evidence cited from `2277b2a…` logs** (the logs the `ce38697` status reused). Changes if: the orchestrator
   re-runs CI on `ce38697` with fresh logs.
