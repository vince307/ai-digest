# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-tdd` Phase 2 step of run `2026-11-15-obsfix4-s04-s06-s05`: Phase 2 (`share.db` track, store, budget, backup)
is committed as `24fba59`, rows 2.1–2.4 ticked. Do not get this wrong: `share.db` is created only by `createShare` (a
writer); every reader and `settleStaleShares` go through an existence-gated handle, so Phase 3's `createShare` must come after
`chatAvailability` and the thread/item/complete-answer checks.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | Phase 1 `803996d`, Phase 2 `24fba59`; this handoff in the next commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`); Phase 2 left: 2.5, 2.6 ([reviewer]), 2.7 ([human]) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/share-migrations/0001_shares.sql` | one table `shares`, one index, one transaction |
| `src/core/db/share.ts` (+ `share.test.ts`) | store: `shareDbPath`, `closeShareDbs`, `createShare`, `updateGenerating`, `finishGeneration`, `latestShare`, `readShare`, `saveDraft`, `beginSend(env,id,fields,now,allowUncertain,sendsPerDay,dayStart?)` (cap + transition in one `BEGIN IMMEDIATE`; the count includes `sending`, `sent`, `uncertain`; Phase 4 must pass Warsaw midnight as `dayStart`, the default is a rolling 24 h), `finishSend`, `countGenerationsSince`, `countSendsSince`, `recentRecipients`, `settleStaleShares` |
| `src/core/chat/guards.ts` (+ test) | `budget` = `countTurnsSince + countGenerationsSince` >= `CHAT_DAILY_TURNS` |
| `src/core/run-backup.ts` (+ test) | `data/share.db` snapshotted only when present; meta `share_user_version=`/`share_shares=` or `share_db=absent` |
| `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh` (+ tests) | both regexes accept `data/share.db` |
| `next.config.ts` | `share-migrations/*.sql` in `outputFileTracingIncludes` |
| `scripts/image-smoke.sh` | `PASS: portal image carries the share track`, `PASS: backup in the image: share.db snapshotted when present` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| RED (stub first) | `share.test.ts` against a throwing stub: `AssertionError: expected [Function] to throw error matching /newer than the code/ but got 'not implemented'` (the other cases failed on the missing store functions); `guards.test.ts`: `AssertionError: expected 'ok' to be 'budget'` (guard reverted); `run-backup.test.ts`: `expected 'name=ai-digest-20261113T023000Z…' to match /^share_db=absent$/m` and `expected [ 'SHA256SUMS', …(5) ] to include 'data/share.db'`; pull and wrapper harness: `expected 1 to be +0` / `expected 3 to be +0` |
| `vitest run` | baseline 99 files / 2210 + 1 file / 19 tests = 100 files / 2229, all green (re-run of `scripts` + `deploy` after the image-smoke edit: 23 files / 888) |
| Deliberate breaks (each red, restored) | runBackup always creating `data/share.db`: 4 backup cases red incl. `without share.db the file set and sums names are exactly today's` (old-script compatibility); `countGenerationsSince` dropped from the guard: `sums chat turns and share generations` red; `settleStaleShares` over `writeHandle`: `readers and settle answer empty on an absent file and never create it` red (meta-check: proves settle creates nothing while chat is disabled); every reader without the existence check: that case plus guards `works without share.db and does not create it` red |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit`, `pnpm build` | clean |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| E2E | skipped: `Full e2e in phase gate: no` |
| shellcheck (AGENTS.md command, and `scripts/image-smoke.sh`) | clean |
| `install-ops.test.sh` in Docker | `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | both new PASS lines and `ALL PASSED` |
| Ports 3100–3103 | free after |

## 4. Next command

`/10x-tdd team-summary-share phase 3` (Phase 3, `Driver: tdd`)

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` from this merge or later + copy `ai-digest-pull.sh` before
  the chat token; 4.5 product values; 5.7 DESIGN-GAP copy, route, auto-start, layout (also DESIGN-GAP 10); 5.8 live generation + send.
- [reviewer] rows: 1.5, 1.6, 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5 (seam sweep), 6.3. [visual]: 5.6.
- Phase 3 `chatAvailability` already sums share generations and throws on a newer `share.db` (Phase 1 degrade covers it).
- Phase 3 must keep `createShare` after every refusal; `settleStaleShares` is safe before the guard.
- Risk: token added before the reinstall → installed publisher refuses snapshots with `data/share.db` (loud alarm).
- Follow-ups for the Phase 5 seam sweep: `runBackup` newer optional db fails the whole snapshot; chat-answer Markdown; FR-009.

## 6. Autonomous decisions

- **Phase 2 driver stayed `tdd`**: no implementation existed; skill prompts skipped, commit message the proposed one in Polish.
- **`countSendsSince` and the cap count include `sending`** (chosen over the plan's `sent`/`uncertain` only): an in-flight send must count, or two concurrent sends could both pass the cap. Would change: a product decision to count only finished sends.
- **`beginSend` takes an optional `dayStart`** (default rolling 24 h) so Phase 4 can pass Warsaw midnight without a second signature.
- **Image-smoke share lines run the track check with `--entrypoint node -w /app`** and compare the last output line (the amd64-on-arm platform warning pollutes stderr).
- No AskUserQuestion; earlier decisions remain in `plan.md` `## Autonomous decisions`.
