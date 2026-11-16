# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-implement` step (Phase 4) of run `2026-11-16-chat-share-fixes`. Phase 4 is implemented and committed (`633c976`). Readiness facts are informational only: `ready=`, `problems=`, `prod-verify.sh` and `ad-ops-root` are unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + P1 `4217ecf` + P2 `d08fb9c` + P3 `17e88de` + P4 `633c976` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (rows 4.1-4.4 ticked with sha; 4.5-4.7 [reviewer], 4.8, 4.9 [human] left) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/guards.ts` | `chatMode` returns `{ mode, reason?, bin }` (reasons in order `api_key`, `no_token`, `no_binary`; `bin` resolved independently); `Availability` `disabled` carries `reason` |
| `src/core/portal/readiness.ts` | new lines `chat_db=` and `share_db=` (`absent`, `ok version=<v>/<t>`, db word) after `runs_db=`, one uncached `openReadOnly` after `existsSync`, closed in `finally`; `chat=<mode> [reason=<r>] bin=<b>`; test seams `probeChatDb`/`probeShareDb` |
| `src/app/items/[id]/chat-props.ts`, `chat/types.ts`, `chat/actions.ts` | `AvailabilityView` disabled carries `reason`; the action reads `.mode` (`share-props.ts` needs no change, it goes through `availabilityView`) |
| `deploy/systemd/ai-digest-run.sh` | `portal_ready` parses `chat_db=`, `share_db=`, `chat=`; check line `run: mode=check engine_db= runs_db= chat_db= share_db= chat_reason= chat_bin=`; reasons `chat-db`, `share-db` (not `ok\|absent\|unknown\|DB_TOO_OLD`), `chat-config` (`reason=api_key` or `bin=missing`) |
| `deploy/readiness-fixtures.ts` | seven new fixtures with an optional `checkReasons` field; `ai-digest-run.test.ts` asserts it |
| `scripts/image-smoke.sh` | one regex: `… runs_db=ok version=1/1 chat_db=absent share_db=absent chat=disabled reason=no_token bin=found sources_channels=disabled$` |
| `deploy/README.md` §§ 15, 16 | new words, alarm rules, reinstall-before-token order |
| E2E | `item-chat`, `team-summary-share` relaxed to `/^chat=fake( \|$)/m`; `portal-readiness.anon` expects the new lines |

## 3. Verification

| Command | Result |
|---|---|
| Break A: wrapper alarms on `share_db=absent` | 4 shared-fixture cases red (`share_db=absent: no alarm`, ...), restored |
| Break B: `bin=missing` unconditionally, image rebuilt | `image-smoke.sh` red (`FAIL: portal /api/health/ready does not answer 503 ready=no with names only`), restored; meta-check: the smoke runs the real image, so it proves the real binary resolves in the image, not a mocked resolver |
| Break C: `chat_db=` pushed into `problems` | 6 fixture cases red (`ready=yes problems=none` ones), restored; meta-check: only the wrapper parser is exercised, `ad-ops-root` is checked by the same fixtures and unchanged |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` (readiness line with the new body PASS) |
| installer container test | `ALL PASSED` |
| shellcheck (AGENTS.md command) | clean (exit 0) |
| Rollback compat | old image body (no new lines, bare `chat=disabled`) and every new body go through both parsers with the same `ready`/`problems` (fixtures through `ai-digest-run.test.ts` and `ad-ops.test.ts`); old body gives `unknown` words, no alarm |
| lint, format:check, typegen+tsc | OK |
| Vitest | 111 files / 2400 tests = Phase 3 111 / 2374 + 0 files / + 26 tests (main baseline 110 / 2320) |
| build, smoke 3100 | OK |
| Playwright (full) | 47 passed = baseline 47 + 0 |
| Ports 3100-3103, `docker ps` | free, no test containers |

## 4. Next command

`/10x-implement chat-share-obs-fixes phase 5`

## 5. Open

- Rows 4.5-4.7 [reviewer], 4.8, 4.9 [human] are not mine; 1.4-1.6, 2.4, 2.5, 3.4, 3.5 also still open.
- The `unavailable`/`error` client copy and the `reason` on `AvailabilityView` are not yet read by the client with their own wording (Phase 5).
- The readiness `chat=` fallback on an unexpected throw is `chat=disabled reason=no_token bin=unknown` (`unknown` is outside the documented found/missing; the wrapper treats it as quiet).
- No migration; `ad-ops-root` and `prod-verify.sh` untouched. Reinstall of `deploy/` is the maintainer's step (row 4.8).

## 6. Autonomous decisions

- Manual gate, commit-message approval and next-phase question decided in place: committed the planned set, stopped after Phase 4.
- The new words are appended to the existing `run: mode=check engine_db= runs_db=` line instead of a new line, so one line carries them; existing wrapper tests were updated for the longer line. Rejected a separate line (a second `run:` line per check). Would change: reviewer wants the old line byte-identical.
- `share-props.ts` left unchanged: it already goes through `availabilityView`, which now carries the reason.
- `chat_db`/`share_db` `ok` version reports `<v>/<v>` because `openReadOnly` already refuses a mismatch (`DB_TOO_OLD`/`DB_TOO_NEW`); a probe seam exists for tests.
- The break image tag `ai-digest:breakb` was removed after use (the only image deletion; nothing pruned).
