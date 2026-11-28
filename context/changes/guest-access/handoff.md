# Handoff — `guest-access` (slice S-02)

Written by the `/10x-plan` step of run `2026-11-28-m3` (2026-11-28): `plan.md` (six phases, `## Progress` 46 rows, all open) and `plan-brief.md` are written, `change.md` is `planned`, roadmap S-02 is `planning`. The next agent must not let the owner's empty-field login drift from today (FR-029, `tests/e2e/auth.setup.ts`), must not add a `portal-migrations/0002` (guest state lives only in `<engineRoot>/data/guests.db`), and must keep every guest address out of journal lines.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` (merge of #135) |
| Commits | three: `docs(guest-access): change identity (autonomous run)`, `docs(guest-access): research`, `docs(guest-access): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 46 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/guest-access/plan.md` | implementation plan: 6 phases with `Driver` / `Driver why` / `Full e2e in phase gate` lines, `## Autonomous decisions`, `## Progress` |
| `context/changes/guest-access/plan-brief.md` | two-page brief with the key-decisions table |
| `context/changes/guest-access/change.md` | frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-02 `Status: ready → planning` (At a glance row and `### S-02` block) |
| `context/changes/guest-access/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/guest-access` |
| `metadata-guard.mjs inspect … --roadmap …` / `mark-planned` | change.md hash matched; `changed: true` |
| Success Criteria ↔ Progress count per phase | P1 7, P2 5, P3 6, P4 9, P5 11, P6 8 = 46 rows, 1:1, all `[ ]` |
| `scripts/ci-local.sh` logs of `bc78fb76fa88f51702b5951e198ab21715f42dc0` read from `.ci-local/<sha>/` | `image.log` has `PASS: plan track in the image`; `ops-check.log` `ALL PASSED`; `e2e.log` `115 passed (2.9m)`; `gate.log` 211 files / 4025 passed + 4 skipped — cited in the `[reviewer] (CI at ship)` rows |
| repo reads to anchor the plan | `src/core/portal/login.ts` (`requestLoginLink`, `confirmLoginLink`, `hasSession`, fault words), `src/proxy.ts`, `src/components/reading-desk/nav.ts`, `src/app/items/page.tsx`, `deploy/ops/ad-ops-root` `cmd_runs` alternation, `src/core/mail/recipients.ts` `parseRecipients`, `ConfirmDelete` in `src/components/reading-desk/confirm-delete.tsx` |
| local gate | not run: docs-only step, no code changed (baseline on main inherited from the contract, unverified here) |

## 4. Next command

/10x-plan-review guest-access

## 5. Open

- Migration expected: yes — Phase 1 `src/core/db/guests-migrations/0001_guests.sql` (new file, no table altered); the migration-on-data proof is the orchestrator's gate after Phase 1.
- `deploy/` changes in Phase 5 (`deploy/ops/ad-ops-root` `cmd_runs` gains `guest_admin=`) → the ship's `DEPLOY_CMD` reinstall carries it.
- Manual rows (human checklist): 4.8 login copy + guest nav `[human]`; 4.9 `[visual]`; 5.8 `/guests` + invite mail copy `[human]`; 5.9 `[visual]`; 5.10 seam sweep `[reviewer]`; 6.4 first real guest in production `[human]` — blocks: S-03; 6.5 numbers `[human]` — blocks: S-03; 6.6 neutral reply `[human]`; 6.7 backup deferral `[human]` — blocks: S-07; CI-at-ship rows 1.7, 5.11, 6.8 `[reviewer]`.
- DESIGN-GAPs 1–5 (`change.md` § Portal, design and copy) carry proposed copy named in plan Phases 2, 4, 5.
- Follow-ups that fire by the plan's edits: `2026-11-17-portal-landing-page` #4 (`src/core/portal/gate.ts` Prettier, Phase 4), `2026-11-22-signal-portal-settings` #6 (`ConfirmDelete` `triggerVariant`, Phase 5); `2026-11-24-landing-gates` F3 must stay unfired (`src/proxy.ts` `landingRewrite`). Phase 5 writes `follow-ups/review-fixes.md` with the `guests.db` backup, `Trigger: S-07`.
- Risk for plan-review: Phase 4 is the widest phase (guards across ~30 entries + login wiring + proxy + nav); the split line is named in `plan.md` § Autonomous decisions („Six phases”).

## 6. Autonomous decisions

1. **No questions asked; complexity HIGH, 0 substantive questions** — research and change.md settled every solution choice; the rest decided here and recorded in `plan.md` § Autonomous decisions. Would change: a plan-review finding an unresolved choice.
2. **Backup of `guests.db` deferred to S-07** `[human-review]` (against PRD § Kompatybilność danych literal text); `[human]` row 6.7 — blocks: S-07. Would change: the owner wanting guests backed up before S-07.
3. **Numbers** (7-day invite, 3/15 min + 10/24 h per guest, 30/24 h global, 10 guests) `[human-review]`; row 6.5 — blocks: S-03. Would change: the owner's numbers.
4. **Neutral „sent” for any typed address, work in `after()`** `[human-review]`; row 6.6. Would change: the owner preferring visible guest errors.
5. **`requireSession` removed in favour of `requireOwner` / `requireReader` / `routeSession`** — rejected keeping the old name as the owner guard (reads „any session”). Would change: plan-review judging the rename too wide.
6. **Phase order re-cut from research**: store alone (migration with only its readers), operations + CLI, login core, portal wiring + role gate (scan test leads), `/guests` + docs/ops sweep as the last impl phase, E2E last (step prompt rule; research had docs/ops after E2E). Would change: plan-review splitting Phase 4.
7. **CLI `guests list` prints addresses on operator stdout only** `[human-review]` (not a journal line). Would change: the owner wanting masked output.
8. **No `guests_db=` readiness line**; guest-store faults reuse `login_link|login_confirm|session_check|logout db error`. Would change: S-03 needing a visible guest-store state.
9. **Former handoff QUESTION lines (backup timing, invite lifetime) are decided** with `[human-review]` and `[human]` rows instead of staying open (contract 2a: decisions a human should confirm). Would change: nothing; the owner answers at Step 6.
