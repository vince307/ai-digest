# Handoff — `item-chat` (slice S-04)

Written by the `/10x-tdd item-chat phase 1` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 1 is committed (`102c6e9`, all five Automated rows ticked). The next agent must know that the store API takes `env` and a `now: Date` everywhere (no hidden clock) and that the wrapper marker is `mode=<m> started=<epoch>` in `<root>/data/run-active`, written only after `lock` succeeds.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | 6 on the branch: identity, research, plan, plan review, `test(item-chat): ścieżka chat.db, sklep i pokrycie kopii (p1)` (`102c6e9`), this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not yet written (the step left `change.md` as `plan_reviewed`; the orchestrator or Phase 2 sets it) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/chat-migrations/0001_chat.sql` | track: `threads`, `messages`, `chat_pause`; one file, one transaction |
| `src/core/db/chat.ts` | store: `chatMigrationsDir`, `TURN_MAX_MS` (5 min), `chatDbPath`, lazy readers `listThreads`, `readThread` (turns with versions, settles stale first), `readPause`, `countTurnsSince`, `settleStale`; writers `createThread`, `renameThread`, `setPinned(env, id, pinned)`, `appendUserMessage`, `startAssistantMessage`, `updateAssistantContent`, `finishAssistantMessage(env, id, status, reason, content|undefined, now)`, `setPause`; `closeChatDbs` for tests |
| `src/core/db/chat.test.ts` | 12 cases (new file) |
| `src/core/db/backup.ts` (+ test) | `snapshotDatabase(src, dst, hooks, track)` with optional `{ migrationsDir, countedTables }`; engine defaults unchanged |
| `src/core/run-backup.ts` (+ test) | adds `data/chat.db` only when it exists; meta `chat_user_version=`, `chat_threads=`, `chat_messages=` or `chat_db=absent` |
| `deploy/systemd/ai-digest-run.sh` (+ test) | `SNAP_FILE_RE`/`SUMS_LINE_RE` accept `data/chat.db`; `write_marker` after `lock`, `MARKER_WRITTEN` guards removal in `cleanup` |
| `deploy/home/ai-digest-pull.sh` (+ test) | `SUMS_LINE_RE` accepts `data/chat.db` |
| `deploy/README.md` | § 15 marker paragraph, § 16 stale sentence fixed and `chat.db` named as the portal-written file, § 17 restore step 3 |
| `next.config.ts` | `outputFileTracingIncludes` names `chat-migrations/*.sql` |
| `context/changes/item-chat/plan.md` | Progress rows 1.1–1.5 ticked with `102c6e9` |

## 3. Verification

| Command | Result |
|---|---|
| RED, `vitest run src/core/db/chat.test.ts` against a throwing stub | 12 failed; first assertion: `AssertionError: expected null to be '/r/data/chat.db' // Object.is equality` (`chatDbPath` stub returned null) |
| RED, `backup.test.ts` chat cases before the option | `AssertionError: expected {} to deeply equal { threads: 1, messages: +0 }` and `expected [Function] to throw an error` |
| RED, `run-backup.test.ts` before the code | `expected 'name=ai-digest-…' to match /^chat_db=absent$/m`; `expected [ 'SHA256SUMS', …(5) ] to include 'data/chat.db'` |
| RED, `ai-digest-run.test.ts` marker and chat.db cases | 6 failed (`expected 3 to be +0` for the chat.db publish; marker never written); pull tests were written beside the regex change (not observed red first), then proved by break D |
| Break A: `runBackup` writes a chat file even when `chat.db` is absent | red: "writes exactly the fixed file set", "without chat.db…", "with chat.db…" cases; restored. Meta-check: the existing fixed-file-set case also fails, so the break proves the old-script compatibility (file set / sums names), not only the copy |
| Break B: dropped marker removal from `cleanup` | red: daily, friday, check, backup "gone after the run", the `die` case and the wrapper-error case; restored |
| Break C: removed the `MARKER_WRITTEN` check (`if true`) | red: only "a lock-busy exit leaves the marker…"; restored. Meta-check: that case is vacuous before the marker exists, so it is the only test of the flag; it covers daily, check, backup |
| Break D: pull regex back to `data/ai-digest\.db` | red: "pulls a snapshot that carries data/chat.db"; restored |
| Shellcheck (AGENTS.md command, Docker) | exit 0 |
| `docker run … install-ops.test.sh` | `ALL PASSED` (row 1.7 is still the reviewer's CI row) |
| `pnpm lint && pnpm format:check` | OK (one `_now` unused warning fixed before the commit) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 82 files / 1842 tests passed (baseline 81 / 1811: +1 file, +31 tests: chat 12, backup 2, run-backup 3, wrapper 12, pull 2) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; smoke `portal-local: ok`, port 3100 free afterwards |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Hooks | no hook report left unfixed |

## 4. Next command

`/10x-tdd item-chat phase 2` (Phase 2, `Driver: tdd`)

## 5. Open

Manual-only Progress rows (human checklist after the merge, in this order):
- [ ] 1.8 [human] Reinstall `deploy/` (runbook § 15) and copy `deploy/home/ai-digest-pull.sh` to the home device before the token; next backup/pull ok.
- [ ] 3.8 [human] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env`.
- [ ] 3.9 [human] Add the token, restart the portal; `portal_ready=yes`.
- [ ] 3.10 [human] Measure portal memory during a live turn; set the smallest passing `--memory`.
- [ ] 5.6 [human] First live turn streams and stops; no `portal: request_error`.
- [ ] 5.7 [human] Owner confirms product defaults.

Reviewer rows pending: 1.6 (migration/reader review), 1.7 (CI at ship, ops-check). Carried risks as in `plan.md` `## Known risks`.
Notes for Phase 2: `readThread` returns `turns: {user, versions[]}`; `finishAssistantMessage` takes `content` (or `undefined` to keep the streamed text); `readPause` returns `{until, reason}` as ISO text; the reader on a file newer than the track throws a coded `DB_TOO_NEW`. `TURN_MAX_MS` already lives in `src/core/db/chat.ts` (Phase 2's guard/turn should import it, not redefine). The `ChatReason` type is exported there. The meta test counts `files=7` with `chat.db`.

## 6. Autonomous decisions

- Skill gates answered in place (no `AskUserQuestion`): commit only the planned set (stage by path), stop after Phase 1, commit message taken as proposed (Polish, `test(item-chat): … (p1)`). Mixed phase: the whole phase kept `Driver: tdd`; the inline (non-TDD) parts were the `next.config.ts` tracing entry, the migration SQL and the runbook text (`deploy/README.md`).
- `setPinned` does not touch `updated_at` so pinning does not reorder within a group; `renameThread` and message writes do. Rejected: bumping `updated_at` on pin. Would change: the owner wanting a pinned thread to jump after unpin.
- `settleStale` marks rows `interrupted` with reason `disconnected`. Would change: Phase 2 wanting another fixed word.
- `meta` gets `chat_db=absent` when there is no chat file (a new key; old restore tooling ignores unknown keys). Rejected: leaving meta unchanged (the plan's "or `chat_db=absent`").
- Marker write is best effort (missing or symlinked `root/data`, any write error: skipped, never fails the run) and is chowned to `root/data`'s owner only outside dry run. Rejected: failing the run. Would change: the owner wanting the chat guard fail-closed on a missing marker.
- Pull tests were written together with the regex change, not red first; the red was proven by break D. `lessons.md` absent, nothing applied.
