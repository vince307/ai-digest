# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-tdd manual-run-with-log phase 3` (run 2026-11-17-landing-obs-s07-s08). Phases 1–3 are committed; phases 4–5 are untouched. Phase 3 is the portal core only (no UI, no route); the next agent must not give the dashboard any path that creates a directory or removes a file under `manual/`.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | phase 1 `0f3ff80`, phase 2 `e303d23`, phase 3 `5889aec` (`feat(manual-run-with-log): … (p3)`), plus docs commits with sha suffixes and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 25 (`grep -c '^- \[ \]' plan.md`); phase 3 rows 3.1–3.6 ticked, 3.7 is `[reviewer]` |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/status/run-active.ts` (+ `.test.ts`) | `runActiveMarker` moved from `chat/guards.ts`, now returns `{ mode, started: Date }`; exports `STALE_AGE_MS`, `UNKNOWN_STALE_AGE_MS` |
| `src/core/chat/guards.ts` | imports and re-exports `runActiveMarker`; stale map and function removed; unused imports dropped |
| `src/core/manual/config.ts` | `MANUAL_KINDS`, `NOT_PICKED_UP_MS` 60 s, `RUNNING_STALE_MS` (fetch 1200 s, build-digest 600 s), `manualDir(env)` |
| `src/core/manual/request.ts` | `requestManualRun(env, kind, now, deps?)`: not_installed / busy / scheduled / io / ok; `wx` create, one EEXIST retry; logs `portal: manual_request kind=<k> result=<w>` |
| `src/core/manual/status.ts` | `parseStateLine` (strict, 512 B, one trailing newline), `listRuns` (newest 10 by id), `runningIsStale`, `readManualStatus` (outcomes pending / not_picked_up / running / unknown / done / partial / failed / refused, log 64 KiB, control bytes dropped) |
| `src/core/manual/manual.test.ts`, `pickup-parity.test.ts`, `deploy/manual-fixtures.test.ts` | the new tests (77 cases in all with run-active) |
| `tests/e2e/support/manual-pickup.ts` | TEST-ONLY fake pickup: `stateLine`, `pickup`, `writeRunActive`, `clearRunActive`, `resetSpool` |
| `src/core/db/read-only.ts` | header comment: `runs.db` is opened read-only by the previous image since S-02 |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs returning wrong values) | 48 cases failed on assertions, e.g. `AssertionError: expected { ok: false, reason: 'io' } to deeply equal { ok: false, reason: 'busy' }` and `expected { installed: false, scheduled: null } to deeply equal { installed: true, latest: null, scheduled: null }`; the stubs exist because a missing module would not be an assertion |
| GREEN | `vitest run src/core/manual src/core/status src/core/chat src/core/settings deploy/manual-fixtures.test.ts`: 37 files, 487 passed; also the pickup parity file |
| Full suite (sandbox off) | 154 files, 3010 passed (P2 150 / 2933: +4 files, +77) |
| lint / format / typecheck / build / smoke 3100 | all OK; port 3100 free afterwards |
| `grep -rnE "mkdir\|rmSync\|unlink" src/core/manual` (non-test) / `grep 'from "next'` | no hits (`git grep` skips untracked files, so `grep -r` was used) |
| E2E | skipped: the phase says `Full e2e in phase gate: no` |
| Break 1 (pending-request check dropped in `requestManualRun`) | red: `is busy while a request is pending`; restored |
| Break 2 (`parseStateLine` accepts an unknown reason) | red in `deploy/manual-fixtures.test.ts`: `refuses an unknown reason`. Meta-check: that negative case is built by replacing `reason=-` in the `STATE_FIXTURES` line of `deploy/manual-fixtures.ts`, so it fails only because the shared fixture is read; restored |
| Break 3 (running stale bound removed in `view`) | red: `reads running, and a running state past the kind's bound is unknown`; restored. Meta-check: `requestManualRun` uses `runningIsStale` separately, so its own stale case is a second proof |
| Hooks | no output to fix at the commit |

## 4. Next command

`/10x-implement manual-run-with-log phase 4`

## 5. Open

- **`[reviewer]` 3.7** (not mine): the portal creates no directory, removes no file, writes only into `requests/`, reads only `<id>.state`, `<id>.log`, `data/run-active` and request names.
- A request never picked up (path unit disabled) stays in `requests/`, so `requestManualRun` answers `busy` until the wrapper clears it (plan rule: a pending request is busy). P4's dashboard shows „Serwer nie podjął żądania.” with the buttons disabled; the owner may want a way out.
- P4 must wire `readManualStatus`/`requestManualRun` (never import them in a client file) and keep `pickup` to `tests/e2e/support/`.
- Rows 1.7, 2.6–2.9, 4.10, 4.12, 5.x unchanged; follow-ups in `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Commit / manual gate / next phase:** committed the planned set and stopped after phase 3. Would change: a second dirty path.
2. **Driver stays `tdd`:** no portal manual code existed (no `src/core/manual/`). The `runActiveMarker` move was done as the refactor step under its new `started` test; no inline scaffolding outside TDD except the test-only pickup, which has its own parity test.
3. **RED via stubs** returning wrong values (not throws) so the quoted failures are assertions.
4. **`listRuns`/`runningIsStale`** are exported from `status.ts` for the writer's busy check (the plan names no such helper); a state whose embedded id differs from its file name is treated as unparsable. Would change: the reviewer wanting them in a separate module.
5. **Unreadable spool log line** is `portal: manual_request kind=- result=io` so it passes the `ssh ad-ops runs` allowlist of phase 2 (a new head would need a reinstall). Would change: a dedicated `manual_status` head.
6. **`deps.write`/`deps.randomHex`** on `requestManualRun` exist to test the EEXIST retry; no production caller passes them.
7. **Pending requests are `busy` forever** (see §5), following the plan text.
