---
date: 2026-11-14T01:44:23+01:00
researcher: Claude (10x-research, autonomous run 2026-11-13-obsfix3-s02)
git_commit: a5fd92e0032731d405d80e4a511ff3928056e644
branch: feat/manual-run-with-log
repository: ai-digest
topic: "S-08 manual-run-with-log: how a portal request starts fetch/build-digest on the server, under the timers' lock, with a log the portal can read"
tags: [research, deploy, systemd, wrapper, portal, runs-db, build-digest, design-kit]
status: complete
last_updated: 2026-11-14
last_updated_by: Claude (10x-research)
---

# Research: S-08 `manual-run-with-log`

**Date**: 2026-11-14T01:44:23+01:00
**Researcher**: Claude (10x-research, autonomous run 2026-11-13-obsfix3-s02)
**Git Commit**: a5fd92e0032731d405d80e4a511ff3928056e644
**Branch**: feat/manual-run-with-log
**Repository**: ai-digest

Anchors are file + symbol (agent contract: never line numbers). No lessons file exists in `context/foundation/`.

## Research Question

Derived from `change.md` (roadmap corrections #2–#7, `## Feasibility`, `## Risks`, DESIGN-GAPs, triggered follow-ups)
and the step prompt:

- (a) The trigger mechanism from the portal container (engine root read-only, no Docker socket, no secrets) to a
  root systemd unit, and what a compromised portal could make root do.
- (b) Mutual exclusion with the timers under the wrapper's lock: wait vs refuse, and how the portal learns why.
- (c) The log the portal can read: where, bounded size, secret redaction.
- (d) `runs.db` migration 0002 vs. a portal-readable state for manual history (rollback safety).
- (e) Does a manual `build-digest` change digest membership (the kit's „podgląd” claim)?
- (f) What is provable in this run (container tests, `systemd-analyze verify`, the installer container test) and what
  stays `[human]`.
- Design binding, existing components, kit copy vs. gaps; a 5–6 phase shape for `/10x-plan`.

## Summary

1. **Trigger (recommended): a root-owned spool with a uid-1000 `requests/` subdirectory, picked up by a root
   `ai-digest-manual.path` (`DirectoryNotEmpty=`) → `ai-digest-manual.service` → `ai-digest-run manual`.** The portal
   expresses the request **in the file name only** (`<kind>.<epoch>-<hex>`, kind `fetch|build-digest`); root lists
   names, validates them against one regex, unlinks every entry, and **never opens a file the portal wrote**. State and
   log are written by root into a root-owned directory mounted **read-only** into the portal. Placing the request dir
   inside today's `portal-state` (uid 1000 owns the parent, `mode_portal` in `deploy/systemd/ai-digest-run.sh`) is
   rejected: uid 1000 could swap the directory itself for a symlink, the class of F-02 follow-up #6
   (`context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` #6).
   What a compromised portal can then make root do: start `fetch` or `build-digest` (the same engine commands the
   timers run), at times it picks, bounded by the refusal rules below, a cooldown and the path unit's trigger limit;
   make root unlink entries inside `requests/` only. It cannot choose arguments, environment, image or paths.
2. **Exclusion: refuse, never wait.** `manual` takes the same `flock` on `$APP_DIR/.run.lock` (`lock` in the wrapper)
   with `-n`; busy → `refused reason=scheduled-run-active`. A start window is also required, not optional: the
   `backup` mode waits only 600 s and `check` 300 s for the lock (`mode_backup`, `mode_check`), while a manual `fetch`
   can hold it up to 900 s + 30 s kill-after (`step fetch yes no 900 fetch` in `mode_daily`). Without a window a manual
   fetch started before 03:30 would make the nightly backup die `lock busy` (exit 3, alert mail). The portal learns the
   reason from the root-written state file (fixed tokens, Polish copy in the portal: DESIGN-GAP 1).
3. **Log:** the wrapper's `step` already captures each step's output to `OUT_FILE` (`mktemp "$APP_DIR/.run-out.XXXXXX"`,
   mode 600) for the daily classifier. For `manual`, root copies that capture, bounded (recommend 64 KiB / 400 lines,
   then a fixed `log: truncated` line), filtered to printable characters, into the root-owned state directory. Secrets:
   the engine already redacts the YouTube key from Data API errors (`src/core/youtube/client.ts`, `YouTubeError` /
   `redact`); `build-digest` reads no secret. The same text already reaches the journal through `tee`. Defense in
   depth (recommended): the wrapper also masks the literal values of `secrets.env` lines before writing the log.
4. **No `runs.db` 0002 in this slice.** Manual runs live in the root-owned state directory (newest N kept), `runs.db`
   stays scheduled-only. A 0002 would make the shipped S-02/S-03 portal show the runs panel „unavailable” after any
   rollback (exact-length check, `openReadOnly` / `versionFailure` in `src/core/db/read-only.ts`) **and** make every
   scheduled `record-run` of the rolled-back image fail with `DB_TOO_NEW` (`openDatabase` in `src/core/db/open.ts`),
   i.e. `record=failed` lines on each run until roll-forward. PRD FR-012 asks for the action and its log, not a
   history (`context/foundation/prd-v2.md` FR-012).
5. **A manual `build-digest` does not change membership** (each item is still claimed once, into the ISO week of the
   claim, which is the same week the Friday build would use, and a sent or send-started week is closed:
   `runBuildDigest` in `src/core/run-build-digest.ts`, `upsertDigest` / `claim` in `src/core/db/digests.ts`). It is,
   however, **not a preview**: it writes the real `digest/<week>.md` and the `digests` row the Friday `send` mails (after
   Friday's build appends). „Wysyłka wymaga osobnej akcji” holds; „Budowanie tworzy podgląd” is misleading (DESIGN-GAP 4,
   owner question).
6. **Provable in run:** wrapper `manual` mode in dry-run (Vitest, stubbed `flock`/`docker`/`systemctl`, the
   `deploy/systemd/ai-digest-run.test.ts` pattern); **real** `flock -n` contention and hostile `requests/` contents
   (symlink, FIFO, directory, bad names) in a Linux container (macOS has no `flock`: `which flock` → not found);
   the two new units with `systemd-analyze verify` in `deploy/ops/install-ops.test.sh`; the portal side with Vitest and
   Playwright against a fake engine root plus a test-side fake pickup. **`[human]`:** installing and enabling the path
   unit, a path unit actually firing, the lock against a live timer, the engine container started by root, the log
   reaching the live portal, the `systemctl --timestamp=unix` read on the server's systemd, and the ordering after
   runbook § 17 steps 1–10. `PROVABLE IN RUN: no` (change.md) stands.

## Detailed Findings

### Today's boundaries (what the portal can and cannot do)

- The portal container: `mode_portal` in `deploy/systemd/ai-digest-run.sh` runs it with `PORTAL_FLAGS` (`--read-only`,
  `--cap-drop ALL`, `--memory 512m`, no Docker socket), `--env-file portal.env` (never `secrets.env`), mounts
  `$APP_DIR/portal-state:/srv/ai-digest/data/portal` (rw, created `install -d -o 1000 -g 1000 -m 0700`),
  `$APP_DIR/root:/srv/engine:ro` and `$APP_DIR/root/data:/srv/engine/data` (rw). It takes no lock. The image runs as
  `USER node` with `AI_DIGEST_ROOT=/srv/ai-digest` (`Dockerfile`).
- Runbook § 16 step 5 (`deploy/README.md`, „Plik `portal.env` i katalog stanu”) still says the portal does not see
  `/opt/ai-digest/root`; that sentence is stale since S-02 (same file, „Silnik w portalu (run-and-source-status, S-02)”
  describes the mount). Not a blocker; the plan's runbook edit can correct it.
- Host uid 1000 is in group `docker` (root-equivalent; db-offsite-backup follow-up #6 cites runbook § 7), so the threat
  that matters for S-08 is a compromised **portal process inside its container**, not a host uid-1000 login.
- Engine runs: root units `ai-digest-{daily,friday,check,backup}.service` call `/usr/local/sbin/ai-digest-run <mode>`;
  the wrapper's `usage` lists exactly `daily | friday | check | portal | portal-stopped | backup | alert`. There is no
  manual mode and no unit that a portal action could start.

### (a) Trigger mechanism and security posture

Candidates, checked against the boundaries above:

| Option | Verdict | Why |
|---|---|---|
| Docker socket in the portal | rejected | root-equivalent for any portal compromise |
| Engine in-process in the portal | rejected | no `YOUTUBE_API_KEY` (portal.env only), makes the portal a writer of `ai-digest.db`, cannot take the root-side `.run.lock` (outside every mount); violates FR-015's "same operation" path through the wrapper |
| Minute timer polling a spool | rejected | latency, journal noise, a unit that runs 1440×/day |
| Socket-activated root service | rejected | a root process parsing bytes from the portal; larger surface than a directory listing |
| `systemctl start` via polkit/D-Bus from the container | rejected | needs the system bus in the container |
| **Path unit on a spool directory** | **recommended** | systemd watches the directory with inotify; the service is a oneshot through the wrapper; no root process reads portal bytes |

Recommended layout (names are proposals for the plan):

```
/opt/ai-digest/manual/            root:root 0755   (root-owned parent: uid 1000 cannot rename or replace requests/)
/opt/ai-digest/manual/requests/   1000:1000 0700   (portal writes here; mounted rw)
/opt/ai-digest/manual/state/      root:root 0755   (wrapper writes state + log; files 0644; mounted ro)
```

Portal mounts (same nesting pattern as the engine root in `mode_portal`): `-v $APP_DIR/manual:/srv/manual:ro
-v $APP_DIR/manual/requests:/srv/manual/requests`.

- **Request encoding:** the portal (Server Action behind `requireSession`) creates `requests/.tmp-<id>` and renames it
  to `requests/<kind>.<epoch>-<hex32>`. The content is empty and never read. Root uses only the name.
- **Pickup:** `ai-digest-manual.path` with `DirectoryNotEmpty=/opt/ai-digest/manual/requests` and
  `Unit=ai-digest-manual.service`; the service is `Type=oneshot`, `ExecStart=/usr/local/sbin/ai-digest-run manual`,
  `SyslogIdentifier=ai-digest-run` (mirrors `ai-digest-daily.service`). systemd re-triggers the service while the
  directory stays non-empty, so the wrapper must remove **every** entry, valid or not, or the unit loops until the
  path unit's trigger limit (`TriggerLimitIntervalSec=` / `TriggerLimitBurst=` on path units; availability on the
  server's systemd is to be confirmed by `systemd-analyze verify` on `ubuntu:24.04` in `install-ops.test.sh`).
- **Intake in the wrapper (proposal for `mode_manual`):** check `manual/` and `manual/requests` are real directories
  owned as above (the `[[ ! -L … ]]` checks in `mode_portal` and `publish_backup` are the local pattern); list with
  `find -P "$req" -mindepth 1 -maxdepth 1 -printf '%f\n'` (names only, no content read); accept exactly
  `^(fetch|build-digest)\.[0-9]{10}-[0-9a-f]{32}$` and a **regular** file type; `rm -f --` each entry (on a symlink
  `rm` unlinks the link, never the target; a directory entry is refused and left for an alarm via the trigger limit, or
  removed with `rm -rf --one-file-system`, plan decides). Process the oldest valid name; any other valid name in the
  same pass gets `refused reason=duplicate`.
- **Root-side writes** go only to the root-owned `state/` (temp + `mv`, like the daily stamp in `mode_daily`), so no
  write ever lands in a uid-1000 directory.
- **What a compromised portal could make root do (blast radius delta):**
  1. start `fetch` (consumes YouTube Data API quota; writes `ai-digest.db` items and `source_health`) or
     `build-digest` (early claim of the current week, see (e)); never `transcripts`, `summarise` (Claude quota) or
     `send` — the wrapper maps only these two kinds to fixed `step` calls;
  2. make root unlink names inside `requests/` (already uid-1000 writable);
  3. churn the journal and the unit (bounded by a cooldown, e.g. refuse when the last manual run ended under 10 min ago
     → `refused reason=cooldown`, and the trigger limit).
  It cannot pass arguments, environment, image, week labels or `--force` (the wrapper's existing rule "No step ever gets
  --force or a week label", header of `ai-digest-run.sh`). The portal process can already corrupt `ai-digest.db`
  through the rw `root/data` mount (S-02 follow-up #6), so the delta is "start two engine commands", not "write data".

### (b) Mutual exclusion and precedence

- The lock: `lock()` in the wrapper opens fd 9 on `$APP_DIR/.run.lock` and `flock -w <wait>`; waits are daily 1800 s,
  friday 4800 s, backup 600 s, check 300 s (`mode_daily`, `mode_friday`, `mode_backup`, `mode_check`). `portal` and
  `alert` take no lock.
- Step bounds for the manual kinds: `fetch` 900 s and `build-digest` 300 s, each with `timeout --kill-after=30`
  (`step`, called from `mode_daily` / `mode_friday`). Worst-case hold for a manual fetch ≈ 930 s plus container
  start/`rm` and the state/log copy.
- **Refuse (`flock -n`)**, as change.md decision 4 chose and PRD Business Logic Changes permits („czeka albo odmawia z
  widocznym powodem”). Waiting would hold a request across a scheduled run with the owner seeing nothing.
- **Start window (required):** refuse when any of the four timers elapses within the manual kind's worst-case hold
  plus margin (recommend 20 min for `fetch`, 10 min for `build-digest`). Reason: backup's 600 s and check's 300 s lock
  waits are shorter than a manual fetch's hold; daily (1800 s) and friday (4800 s) would only be delayed, which PRD's
  precedence rule still forbids. Timer schedule (`deploy/systemd/*.timer`, all `Persistent=true`): backup daily 03:30,
  daily 05:00, friday Fri 06:00 and 07:30, check Fri 09:15 (Europe/Warsaw).
- **Reading the next start:** `deploy/ops/ad-ops-root` `cmd_runs` already reads `NextElapseUSecRealtime` per timer with
  `systemctl show`; the wrapper can read the same property with `--timestamp=unix` (to be confirmed on the server's
  systemd, `[human]`) — empty value = timer not enabled → no constraint; unparsable → refuse `reason=schedule-unknown`.
  Alternative: hard-code the windows from the timer files (duplicates the schedule a third time after the `.timer`
  files and `src/core/status/schedule.ts` `SCHEDULE`); rejected unless the systemctl read fails in the container proof.
- **Residual race:** a `Persistent=true` timer catching up after boot, or a scheduled unit started by hand, can still
  meet a running manual run; it then waits on the lock within its budget, and backup/check could die `lock busy`.
  Rare; recorded as a risk.
- **Scheduled run in progress (S-02 follow-up #3, DESIGN-GAP 5):** cheap to add in the same slice — `lock()` succeeds
  only in the four scheduled modes, so right after it the wrapper can write `state/scheduled` (`mode=<m> started=<epoch>`)
  and remove it in `finish`/`die`. The portal shows „W toku” for the scheduled run and disables both buttons. Stale on
  SIGKILL; the portal treats it as stale after that unit's `TimeoutStartSec` (3h daily, 2h friday, 20min backup, 10min
  check, from the `.service` files), and the next lock holder overwrites it.
- **How the portal learns why:** one state file per request id in `state/`, fixed grammar written only by the wrapper,
  e.g. `id=<id> kind=fetch state=queued|running|done|partial|failed|refused reason=<token> started=<epoch>
  ended=<epoch> exit=<n>`; reasons from a closed set (`scheduled-run-active`, `schedule-soon`, `schedule-unknown`,
  `cooldown`, `duplicate`, `wrapper`). Before the wrapper writes anything the portal sees only its own pending request
  file → „queued”; a request still pending after e.g. 60 s → „nie podjęto” (the manual mechanism is not installed or not
  enabled: DESIGN-GAP 2). A `running` state older than the worst-case hold → „przerwany / stan nieznany”.

### (c) The log

- Today engine output reaches only the journal: `step` pipes `docker run … 2>&1 | tee "$OUT_FILE"`, so stdout of the
  unit (tag `ai-digest-run`) carries every engine line; `OUT_FILE` is mode 600 under `$APP_DIR`, removed at the end of
  `step` and swept under the lock (`lock` deletes `.run-out.*`). `runs.db` holds fixed tokens only (header comment of
  `src/core/db/runs-migrations/0001_runs.sql`, grammar in `src/core/run-record-run.ts` `parse`: `TOKEN`, no free text).
- **Proposal:** in `manual` mode, before `rm -f "$OUT_FILE"`, root writes `state/<id>.log` from it: `tr -cd
  '[:print:]\n\t'`, first 400 lines / 64 KiB, then one `log: truncated lines=<n>` line; temp + `mv`; mode 0644 in a
  root-owned dir. The wrapper prefixes start/end lines (`run: mode=manual kind=… id=… start|exit=…`) so the log reads
  as the kit's „07:00 rozpoczęto …” sketch.
- **Secrets:** `fetch` gets the whole `secrets.env` (`step fetch yes …`); its only outbound secret is
  `YOUTUBE_API_KEY`, and `src/core/youtube/client.ts` redacts it from `YouTubeError` messages and causes (`redact`,
  "Carries no `cause` and no raw error text"). `build-digest` gets no env file (`step build-digest no no 300`). The
  engine's mail redactor (`src/core/mail/smtp.ts`) is not on these paths. The log is the same text the journal already
  holds, but it now reaches an internet-facing page, so the plan should add a wrapper-side mask of the literal
  `secrets.env` values (read as `KEY=value` lines, never sourced — the header rule "Nothing in $APP_DIR is sourced")
  plus URL userinfo, with a test that plants a fake value in a fake engine output.
- **Retention:** keep the newest 10 `<id>` state/log pairs; prune under the lock.
- **CLI fallback (FR-015, S-02 follow-up #8):** `cmd_runs` greps `^run: mode=(daily|friday|check|backup|alert) ` and
  keeps 30 lines; add `manual` to the regex and either raise the count or drop `record=` lines, and the `ssh ad-ops
  runs` view then shows manual runs too.

### (d) `runs.db` 0002 vs. state files

- `runs.mode` has `CHECK (mode IN ('daily','friday','check','backup'))` (`0001_runs.sql`), `RunMode` in
  `src/core/db/runs.ts` and `MODES` in `src/core/run-record-run.ts` are the same four; `record_run` in the wrapper
  returns early for any other `MODE`. A manual mode needs a table rebuild (SQLite cannot alter a CHECK).
- Rollback cost of a 0002: (1) the S-02/S-03 portal opens `runs.db` through `readOnlyHandle` with the exact track
  length (`versionFailure` → `DB_TOO_NEW`), so its runs panel shows „unavailable”; (2) the older image's `record-run`
  opens with `openDatabase`, which throws `DB_TOO_NEW` for a newer file (`src/core/db/open.ts`), so every scheduled run
  prints `record=failed` until roll-forward. Both are non-fatal but (2) degrades the history for every run.
- The header claim of `src/core/db/read-only.ts` ("`portal.db` and `runs.db` are separate tracks the previous image
  never opens") is no longer true for `runs.db` since S-02 shipped `readRunStatus`; the plan should correct the comment
  whatever it decides.
- **Recommendation: no 0002.** Manual history = the newest 10 state files; the dashboard's „Ostatni przebieg” for manual
  runs reads them. `runs.db` remains the scheduled-only record (`RUNS_KEEP` 100 per mode). Would change: the owner
  wanting manual runs in the same history list or in `runs.db`-based reports.
- `portal.db` needs no migration either: the request is a file, not a row.

### (e) `build-digest` membership vs. „podgląd”

- `runBuildDigest`: one `immediate` transaction; for the current ISO week (`isoWeek(now)`), a week with `sentAt` or
  `sendStartedAt` returns early ("already sent; nothing added" / "send started … not confirmed"); otherwise
  `saveDigest` (upsert: `ON CONFLICT(week) DO UPDATE SET built_at`), `claim(week, eligible.ready)` and a full re-render
  of `digest/<week>.md` from all entries of the week.
- Consequences of an early manual build on Mon–Fri before the Friday run: the items ready now are claimed into the
  current week; the Friday build appends the rest and rewrites the file; `send` mails that file. Each item is still in
  exactly one digest (PRD Business Logic Changes, "trafia do dokładnie jednego tygodniowego digestu"). After the Friday
  send (Sat/Sun), a manual build is a no-op for that week. **Membership is unchanged** on these paths.
- Side effects that are visible but not membership: `built_at` moves (dashboard `lastDigest` in
  `src/core/status/dashboard.ts` shows the week as built, not sent); `latestDigestBuiltAt` (`src/core/db/items.ts`)
  moves forward, which narrows the first-fetch window of a **newly added** blog feed (`collect-blogs.ts`, `first` /
  `sinceDigest`); `previousBuiltAt` for the next week's „Źródła z błędami” window is reset by Friday's rebuild anyway.
- So the kit line „Budowanie tworzy podgląd. Wysyłka wymaga osobnej akcji.” is half true: no send (true), but not a
  throwaway preview (the file is the real week's digest so far). DESIGN-GAP 4: keep the kit line with a `DESIGN-GAP`
  comment, or a neutral replacement such as „Budowanie zapisuje digest bieżącego tygodnia; wysyłka wymaga osobnej
  akcji.” — owner question.

### (f) Provable in this run vs. `[human]`

| Claim | How | In run? |
|---|---|---|
| `manual` mode: intake by name, refusals (`lock busy` via stub, window, cooldown, duplicate), state/log writing, bounded log, masking, retention, scheduled marker | `deploy/systemd/ai-digest-run.test.ts` pattern: `AI_DIGEST_RUN_DRY_RUN=1`, stubs on `AI_DIGEST_RUN_TEST_PATH` (`stub("flock", … STUB_FLOCK_EXIT)`, `systemctl`, `docker`, `date`) | yes |
| Real `flock -n` refusal against a held lock; hostile `requests/` (symlink, FIFO, dir, newline/odd names) leaves no root write outside `state/` | Linux container (`ubuntu:24.04`, real util-linux `flock`), extending `deploy/ops/install-ops.test.sh` or a sibling container test; macOS has no `flock` | yes (Docker, sandbox disabled) |
| New units valid; installer installs, never enables; dirs created with the right owners | `systemd-analyze verify` block in `install-ops.test.sh`, `deploy/systemd/units.test.ts` (its "exactly the ten units" list grows to 12) | yes |
| Portal request writer, state/log reader, outcome mapping, staleness | Vitest with temp dirs | yes |
| Dashboard actions, states, refusal copy, log disclosure, refresh reconnect, 401 without session | Playwright against the seeded engine root + a test-side fake pickup that consumes the request and writes state like the wrapper | yes |
| Path unit firing on the server; lock vs a live timer; root starting the engine container; log reaching the live portal; `systemctl show --timestamp=unix` on the server's systemd; trigger limit behaviour | maintainer installs and enables units, runs one manual fetch and one build from the portal | **no — `[human]`** |
| Ordering after runbook § 17 steps 1–10 (backups live + restore drill) | runbook step order; owner confirmation | **no — `[human]`** |

Optional, owner-accepted stronger proof (change.md decision 3): a booted-systemd container (systemd as PID 1) that
fires the path unit locally. Fragile on Docker Desktop for Mac (cgroup v2, `--privileged`); not recommended for the
gate.

### Design binding

- Bound view: `designs/docs/SCREENS.md` § „Dashboard `/`” (two distinct actions; manual build never silently sends;
  idle → queued → running → success / partial success / failed; conflicting actions disabled while active; existing
  run shown instead of a duplicate; refresh reconnects by run ID; no progress percentages; log disclosure open after a
  manual start, max-height 256 px, mono 13 px, copyable; secrets redacted server-side; announce state transitions only;
  failures keep „Zobacz dziennik”; logs not cleared when another screen opens).
- Sketch: `Dashboard` in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`: `Button variant="outline"`
  „Pobierz teraz”, `Button` „Zbuduj digest teraz” (both `disabled` while a run is active), helper „Budowanie tworzy
  podgląd. Wysyłka wymaga osobnej akcji.”, `<details open>` „Dziennik przebiegu” with `<pre className="mt-3 max-h-64
  overflow-auto rounded-md border bg-surface p-4">`, `role="status"` result text „W toku”, „Zakończono · <date>”.
- Existing shared code to reuse: `src/components/ui/button.tsx`; `src/components/reading-desk/primitives.tsx`
  (`LoadingState`, `EmptyState`), `engine-state.tsx` (`EngineState` for busy/unavailable); `src/app/dashboard/run-summary.tsx`
  (`RunSummary`, `OUTCOME` words „Zakończono / Częściowo / Błąd” already chosen as a DESIGN-GAP in S-02 — reuse them for
  manual outcomes); `src/app/page.tsx` `Dashboard` (request-time, `requireSession`, `connection()`); client components
  exist only as leaf forms (`src/app/login/login-form.tsx`, `src/app/login/verify/confirm-form.tsx`) — the new action +
  polling block is the second kind of client leaf.
- Route gate: `src/proxy.ts` sends every `/api/*` path other than the health routes a 401 without a session, so a
  polling Route Handler (e.g. `GET /api/manual-run`) is covered; it still calls `requireSession` like every Server
  Action (AGENTS.md).
- Exact kit copy available: „Pobierz teraz”, „Zbuduj digest teraz”, „Dziennik przebiegu”, „W toku”, „Zakończono”,
  „Zobacz dziennik”, „Wysyłka wymaga osobnej akcji.”. Gaps (no kit copy): refusal reasons (1), queued / not picked up
  (2), partial/failed wording and truncation marker (3), „podgląd” (4), scheduled run in progress (5) — as listed in
  change.md.

### Proposed phase shape for `/10x-plan` (coarse, vertical)

| # | Phase | Natural driver | Rendered UI / routes? |
|---|---|---|---|
| 1 | Wrapper `manual` mode: name-only intake, `flock -n`, start window, cooldown, `step` reuse for `fetch` / `build-digest`, state + bounded masked log in `state/`, retention, `state/scheduled` marker for the four scheduled modes; `run: mode=manual …` journal lines | tdd (dry-run Vitest in `ai-digest-run.test.ts`) | no |
| 2 | Server wiring: `ai-digest-manual.{path,service}`, installer (units installed never enabled, `manual/` + `requests/` + `state/` with owners), `mode_portal` mounts (`requests` rw, `manual` ro), `cmd_runs` manual lines (follow-up #8), container proof (real `flock`, hostile `requests/`, `systemd-analyze verify`), runbook section ordered after § 17 steps 1–10 | impl (container tests, `units.test.ts`) | no |
| 3 | Portal core `src/core/manual/`: request writer (atomic rename, one pending, `requireSession` at the caller), state/log reader (fixed grammar, refuses anything else), outcome mapping and staleness, scheduled-marker read; correct the `read-only.ts` header comment | tdd (Vitest, temp dirs) | no |
| 4 | Dashboard actions: Server Actions „Pobierz teraz” / „Zbuduj digest teraz”, a session-checked polling Route Handler, a client leaf with states, disabled conflicting actions, „Dziennik przebiegu” disclosure, refusal and gap copy with `DESIGN-GAP` comments | impl | **yes** (dashboard `/`, new `/api/…` route) |
| 5 | E2E: seeded engine root with a `manual/` tree and a test-side fake pickup; idle → queued → running → done/partial/failed, each refusal reason, not picked up, refresh reconnect, anon 401 on the route | e2e | **yes** |

Phases 1–2 can be reviewed without the portal; 3–5 without a server. A sixth phase is not needed: docs (AGENTS.md,
runbook) travel with phases 2 and 4.

## Code References

- `deploy/systemd/ai-digest-run.sh` — `lock`, `step`, `record_run`, `die`, `finish`, `mode_daily`, `mode_friday`,
  `mode_backup`, `publish_backup` (untrusted uid-1000 tree pattern), `mode_portal` (mounts, `portal-state`),
  `PORTAL_FLAGS`, `HARDEN`, the mode `case` and `usage`.
- `deploy/systemd/*.timer`, `*.service` — schedule, `TimeoutStartSec`, `OnFailure=ai-digest-alert@%n.service`,
  `SuccessExitStatus=1` (daily).
- `deploy/systemd/units.test.ts` — `UNITS`, "exactly the ten units"; `deploy/ops/install-ops.sh` `UNITS`;
  `deploy/ops/install-ops.test.sh` schedule block (`systemd-analyze verify`, `systemd-analyze calendar`).
- `deploy/systemd/ai-digest-run.test.ts` — stub harness (`stub("flock", …)`, `systemctl`), `lock busy` cases.
- `deploy/ops/ad-ops-root` — `cmd_runs` (timer `NextElapseUSecRealtime`, journal regex, `tail -n 30`).
- `src/core/db/runs-migrations/0001_runs.sql`, `src/core/db/runs.ts` (`RunMode`, `RUNS_KEEP`, `createRunStore`),
  `src/core/run-record-run.ts` (`MODES`, `TOKEN`, `parse`), `src/core/status/runs.ts` (`readRunStatus`, `runOutcome`).
- `src/core/db/read-only.ts` — header tolerance comment, `openReadOnly`, `versionFailure`, `readOnlyHandle`;
  `src/core/db/open.ts` — `openDatabase` `DB_TOO_NEW`.
- `src/core/run-build-digest.ts` `runBuildDigest`; `src/core/db/digests.ts` `upsertDigest`, `claim`, `previousBuilt`;
  `src/core/db/items.ts` `latestDigestBuiltAt`; `src/core/collect-blogs.ts` first-fetch cutoff.
- `src/core/youtube/client.ts` — `YouTubeError`, `redact`.
- `src/app/page.tsx` `Dashboard`; `src/app/dashboard/run-summary.tsx` `RunSummary`, `OUTCOME`, `KINDS`;
  `src/app/session.ts` `requireSession`; `src/proxy.ts`.
- `Dockerfile` — `USER node`, `AI_DIGEST_ROOT=/srv/ai-digest`.

## Architecture Insights

- The server already has one pattern for "root consumes what uid 1000 produced": `publish_backup` (fixed names, regular
  files only, re-check after copy into a root-owned partial). S-08's recommended intake is stricter: root reads only
  names and never content, and writes only into root-owned directories.
- Every engine invocation goes through `step` (hardened container, captured output, bounded timeout). Reusing `step`
  for `manual` is what satisfies FR-015 ("te same operacje silnika co wiersz poleceń") without any portal-side engine code.
- Portal reads of root-written files follow the S-02 rule "names and fixed words only"; the log is the one free-text
  surface and is bounded and filtered by root before it is visible.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md` #3 (no `started` row; Trigger S-08) —
  supported; addressed by the `state/scheduled` marker proposal. #8 (`cmd_runs` 30 lines; Trigger S-08's run log) —
  supported; addressed in (c). #6 (rw `root/data`, code-level read-only) — still true; frames the blast radius in (a).
- `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` #6 (root resolves a uid-1000 tree by path;
  swap to symlink) — supported; the reason the request dir must have a root-owned parent.
- Runbook § 17 (`deploy/README.md`): „Do kroku 8 kopia jest nieaktywna … kolejne etapy portalu zapisujące do bazy (S-04,
  S-06) nie startują przed zakończeniem kroków 1–10.” S-08 is not named there; change.md `## Risks` counts it as a
  portal-caused write. PRD-v2 Constraints ties the backup rule to "wątki i podsumowania" (threads and summaries), which
  S-08 does not write — the PRD is narrower than change.md's reading; recommendation: keep change.md's stricter reading
  (enable the manual path only after § 17 steps 1–10), owner may relax it.

## Related Research

- `context/archive/2026-11-13-run-and-source-status/research.md` — `runs.db` design, read-only opener, dashboard reads.
- `context/archive/2026-11-12-db-offsite-backup/` — untrusted staging handling.

## Open Questions

1. **„podgląd” copy** for „Zbuduj digest teraz” (DESIGN-GAP 4): keep the kit sentence or the neutral replacement? Owner.
2. **Backup ordering:** enable the manual path only after runbook § 17 steps 1–10 (recommended), or treat manual
   fetch/build as not covered by the PRD's backup rule (threads/summaries only)? Owner.
3. **Manual failure mail:** should a manual run's engine failure (exit 1/2) mail through `OnFailure=` like scheduled
   runs, or only a wrapper failure (exit 3)? Recommendation: `SuccessExitStatus=1 2` and refusals exit 0, so only a
   wrapper failure mails (the owner is looking at the portal when it fails). Owner.
4. **Window and cooldown values** (20 / 10 min window, 10 min cooldown): plan-level defaults, owner may tune.
5. To verify in the plan's container proof, not decidable from the repo: `TriggerLimit*` on path units and
   `systemctl show --timestamp=unix` on `ubuntu:24.04`'s systemd (the server's version is unrecorded in the repo).
