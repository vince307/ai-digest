# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-tdd phase 3` step: Phase 3 (OB-149, chat keys in `ssh ad-ops status`) is committed bff8573, rows 3.1-3.5 ticked. Do not tick 3.6/3.7 (`[reviewer]`); Phase 4 is untouched.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | Phase 1 `031472d`, Phase 2 `ae05e4d`, Phase 3 bff8573, plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/readiness-fixtures.ts` | `ChatWords`, `NO_CHAT`, `ReadinessFixture.chat?`; 11 fixtures state their chat words; new planted fixture (`chat_db=ok;rm`, `share_db=$(id) x`, `chat=ena;bled reason=$(id)`) |
| `deploy/ops/ad-ops-root` | `portal_state` prints `portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`, `portal_share_db` after `portal_problems`; `portal_ready` parses `chat=`/`chat_db=`/`share_db=` by the wrapper's regexes; all `unknown` when `ready=unknown` or no container |
| `deploy/ops/ad-ops.test.ts` | `shared fixture chat keys: %s` loop, planted-value test, ready-unknown forcing test; six-line `toEqual`s grown to eleven (`UNKNOWN_CHAT`) |
| `deploy/systemd/ai-digest-run.test.ts` | the shared-fixture loop also asserts `chat_db= share_db= chat_reason= chat_bin=` (green without any wrapper edit) |
| `deploy/ops/install-ops.test.sh` | status key loop gains the five keys |
| `AGENTS.md` | the `ssh ad-ops status` sentence lists the five keys |
| `context/changes/audit-fixes-ob158/plan.md` | Progress 3.1-3.5 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (before the fix) | 38 ad-ops rows red, e.g. `shared fixture chat keys: share_db=absent`: `AssertionError: expected [] to deeply equal [ 'portal_chat=enabled', ... ]` (keys absent); the wrapper loop with the same chat expectations was green already |
| GREEN | ad-ops 386 with the wrapper file all pass |
| Break a (`chat=` case removed) | 12 red in ad-ops, wrapper green; restored |
| Break b (word regex relaxed to `true`) | 2 red (planted fixture, planted-value test); restored |
| Break c (force-to-unknown skipped) | 1 red (the ready-unknown forcing test; the existing "no output"/"http=502" fixture rows carry no chat lines so stay green, hence the added test); restored |
| Meta-check | (a) red in one parser only: the fixtures bind each parser separately, no shared helper. (b) relaxing the regex in `portal_ready` also relaxes the reason/bin only through the mode/db branch, so only those two rows prove it |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| Vitest | 117 files / 2517 tests (baseline 117 / 2479, +0 files, +38 tests), all pass |
| shellcheck v0.11.0 (git ls-files list) | exit 0, no finding |
| `install-ops.test.sh` in ubuntu:24.04 | ALL PASSED |
| `pnpm build` / `smoke 3100` | OK; port 3100 free after |
| E2E | skipped (`Full e2e in phase gate: no`) |

Lessons: `context/foundation/lessons.md` absent. Vitest of `deploy/` needs the sandbox disabled (`mktemp`).

## 4. Next command

`/10x-tdd audit-fixes-ob158 phase 4`

## 5. Open

- `[reviewer]` rows 1.5, 2.5, 3.6; `[reviewer] (CI at ship)` rows 3.7, 4.7; `[reviewer]` row 4.6.
- `[human]` rows 4.8, 4.9 (reinstall of `deploy/` on the server, not the run's).
- `plan.md` `## Known risks` unchanged.
- Follow-ups for `follow-ups/review-fixes.md` are written in Phase 4.

## 6. Autonomous decisions

1. **Phase kept `Driver: tdd`**: implementation was absent; RED observed first. Would change: none.
2. **Extra test for break c**: added `ready=unknown forces all five chat keys to unknown` because no shared fixture has chat lines with an unknown ready. Would change: a shared fixture of that shape.
3. **Commit set**: `deploy/` files above, `AGENTS.md`, `plan.md`; no unrelated dirty paths. `cmd_status`, `cmd_runs` and `ai-digest-run.sh` untouched.
