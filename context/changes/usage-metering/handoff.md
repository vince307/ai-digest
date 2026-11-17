# Handoff — `usage-metering` (slice fix:usage-metering)

Written by the `/10x-research usage-metering` step. `research.md` grounds every question (a)–(f) with symbol and line
anchors at `18feda2`. Nothing is implemented. The next agent must not make the image put `usage.db` into the backup
unless the installed wrapper opts in with `AI_DIGEST_BACKUP_USAGE=1`. The nightly engine creates the file without any
owner action, so a plain "include when present" rule would make the old installed `SNAP_FILE_RE` refuse the whole
snapshot, `ai-digest.db` included, on the first night after the deploy.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | 2 on top of `77468c8`: `docs(usage-metering): change identity (autonomous run)`, `docs(usage-metering): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/usage-metering/research.md` | Research covering (a) capture seams per adapter, (b) the `usage.db` store, row shape, two writers and the backup comparison (i)/(ii)/(ii′), (c) pool gate placement and refusal mapping, (d) pool keys and bounds, (e) reports, (f) six phases with drivers, E2E flags and breaks, plus the deploy/reinstall order |
| `context/changes/usage-metering/change.md` | frontmatter only: `status: new → preparing`, `updated` (through the guard script) |
| `context/changes/usage-metering/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/usage-metering` |
| `node .claude/skills/10x-research/scripts/metadata-guard.mjs inspect` / `mark-researched` | `changed: true`, status `preparing` |
| `grep` of `deploy/` and `scripts/` for `summarise: ` outside tests | no parser of the `summarise:` summary line (only `src/core/run-summarise.test.ts`) |
| `sed` of `deploy/systemd/ai-digest-run.sh` `mode_backup`, `step`, `SNAP_FILE_RE`; `grep` of the timers | backup at 03:30, daily at 05:00; `SNAP_FILE_RE` = `data/(ai-digest\|chat\|share\|settings)\.db…`; `step` builds `envargs` locally from the secrets flag only |
| lint / typecheck / unit / build / smoke / e2e | not run: this was a docs-only step and no code changed. The baseline is unchanged from the contract line |

No deliberate break: nothing executable changed. No live Claude call was made.

## 4. Next command

`/10x-plan usage-metering`

## 5. Open

- `ARTIFACT GAP` (minor; the plan reads these before cutting the phases):
  - `src/app/items/[id]/chat/use-chat-stream.ts`: how the `done` frame is handled.
  - `src/core/settings/preview.ts` `finishPreview`.
- Open from research: whether SDK error results carry real or zeroed `modelUsage`. Rows keep `is_error`/`subtype`, so
  the first metered week answers it.
- `[human]` rows the plan must carry:
  - Reinstall `deploy/` and copy `deploy/home/ai-digest-pull.sh` to the Pi in the same sitting, after the verified
    deploy. There is no deadline under (ii′). The next backup's meta then shows `usage_db=…` and the Pi acks it.
  - Retune the pool in `/settings` after the first metered week.
  - DESIGN-GAP refusal and usage copy (change.md decision 10).
- `[human]` candidates that are not built: mail footer cost, per-item cost, Friday cost alarm, utilisation gauge.
- Follow-ups to write into `context/changes/usage-metering/follow-ups/review-fixes.md` (plan or impl step):
  - Re-defer filters-prompts-model #1–#5 (summarise adapter), the team-summary-share shared runner, and "a newer
    optional db fails the whole snapshot" (it now also covers `usage.db`).
  - Taken as constraints: filters-prompts-model #9 (fail-closed in `guards.ts` `restRefusal`) and part of #10
    (guard-order cases with `pool_*`).

## 6. Autonomous decisions

1. **Backup: (ii′), in the backup when present and only when the wrapper passes `AI_DIGEST_BACKUP_USAGE=1`.** This
   reverses change.md decision 4.
   - Rejected (i), out of the backup: it loses the data the owner says the improvements rest on ("musimy mieć dane").
   - Rejected plain (ii): the engine creates the file at 05:00 after an auto-deploy, so the old installed regex refuses
     every snapshot from the next 03:30 run.
   - Rejected a regex-only PR shipped first: that is two PRs plus a reinstall gate before the writer.
   - Would change: the maintainer reinstalling `deploy/` before this change deploys. Then plain (ii) is enough.
2. **Capture: an optional recorder callback.** It is called at the top of each adapter's `result` branch, before
   classification, and once more from the exit path when no result was seen (`partial` for chat from `stream_event`
   usage, `none` elsewhere).
   - It writes synchronously and is wrapped so a fault never changes the outcome.
   - Rejected: adding usage to each outcome type. Summarise retries inside the adapter, so only per-attempt callbacks see
     every call, and a late result after `withDeadline` would be lost.
   - Would change: the SDK reporting usage in a way other than one `result` per `query()`.
3. **Pool placement: `pool_day` in `restRefusal` after `budget`; `pool_thread` as a separate `threadPoolRefusal`.** The
   thread check runs after `readThread` in `turn.ts` and in `chat-props.ts`. Both words are mapped to `paused` frames in
   the three `refuse()` sets.
   - Rejected: a thread check inside `restRefusal`, because share and preview have no thread pool (decision 7).
   - Would change: the owner counting share against the thread.
4. **Pool keys and bounds: `chat_pool_thread_tokens` 200 000 (10 000–5 000 000) and `chat_pool_day_tokens` 1 000 000
   (50 000–50 000 000).** A thread size above the day size is refused.
   - Why: the change.md start values, with bounds wide enough to retune without a deploy.
   - Would change: the first metered week.
5. **Reports: dashboard card (today / last night / ISO week / 7 days), pane meter with totals in the `done` frame, CLI
   `usage`, ` tokens=` journal fields and a readiness `usage_db=` line.** The week's history comes from
   `summaries` × `digest_items` with no migration.
   - Rejected: the per-item top cost (`[human]` candidate).
   - Would change: an owner request.
6. **E2E without leaks.**
   - `[e2e:heavy]` sits below the day pool.
   - The day-pool spec restores the size it lowered.
   - `engine-seed.ts` deletes `usage.db`.
   - The pool specs run in the last project, `settings`.
   - Would change: a per-spec data root.
7. **Phases: 1 tdd store + extractor, 2 tdd capture, 3 tdd pool + settings, 4 impl surfaces (e2e yes), 5 impl backup +
   `deploy/` + docs (e2e yes, it changes the seed), 6 e2e.** Why: each of phases 1–3 has a failing unit test that can
   lead. Would change: plan-review merging phases 4–5.
8. **A worker's claim that the pool needs 0002 migrations on the chat, share and settings tracks is rejected.** Tokens
   live in `usage.db`. Would change: none.
