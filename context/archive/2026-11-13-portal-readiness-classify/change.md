---
change_id: portal-readiness-classify
title: Sonda gotowości portalu bez skutków ubocznych i poprawna klasa „kto naprawi” w prod-verify
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T19:55:09Z
---

## Notes

**Non-roadmap fix slice** (no roadmap row, no roadmap status edit). Run `2026-11-13-obsfix3-s02`, branch
`feat/portal-readiness-classify`, cut from `main` at `673076f` (production runs `673076f`; the portal unit is installed
but **not enabled**, runbook `deploy/README.md` § 16 is the maintainer's).

Source (verbatim): "audit 2026-11-13 (PR #67) OB-63, OB-64, OB-66; owner decisions PR #68".

The report is not on this branch: read it with
`git show origin/docs/observability-audit-2026-11-13-obsfix2:context/audits/observability/2026-11-13_1802-portal-login-readiness.md`
(PR #67, unmerged; audited commit `673076f`). The owner decisions are on branch `docs/human-decisions-2026-11-13`
(PR #68, unmerged): archived portal-walking-skeleton row 6.9 (engine rolls back with an unhealthy portal: one image,
one sha, **accepted**), portal-backup-watch row 4.8 (login readiness is checked **weekly** by the Friday check, no
daily alarm), portal-login-readiness row 4.12 (`prod-verify` exit 1 = image fault → rollback, exit 3 = external → no
rollback, **accepted**; "przypadki brzegowe OB-63/OB-64/OB-66 w następnym slice naprawczym" — this slice).

**Outcome:** the readiness probe measures without changing state, and every readiness answer lands in the right
"who fixes it" class: a broken migration in a new image is the image's (exit 1, rollback), a filesystem fault of the
state dir is external (exit 3, no rollback), and an image that predates the readiness route (rollback below
`673076f`) is "readiness not available" (notice, exit unchanged), not a failed rollback. Fixed words and codes only,
never values or paths (test-plan risk #7).

**Findings in scope (all HIGH):**

- **OB-63** `readiness.ts` `checkDb` → `portal-auth.ts` `openPortalDb` → `open.ts` `openDatabase` (`mkdirSync`,
  `migrate`): the probe creates the dir and migrates; a broken migration SQL reads `db=SQLITE_ERROR`, which
  `prod-verify.sh` calls EXTERNAL (exit 3, no rollback). `db=version_mismatch` is a dead branch.
- **OB-64** `log.ts` `describeDbError`, `readiness.ts` `dbWord` (`other`), `prod-verify.sh` (`db=other` = image): a
  filesystem error (`EACCES`/`EPERM`/`ENOSPC`/`EROFS`) of the state dir reads `db=other` → rollback that fixes nothing.
- **OB-66** `prod-verify.sh` (`p_ready == unknown` → `image_fault=1`), `ad-ops-root` `portal_ready`: an image without
  `/api/health/ready` answers 401 from `proxy` → `portal_ready=unknown` → exit 1, a rollback below `673076f` with an
  enabled portal "fails" although the image runs. Same mechanism as portal-login-readiness follow-up F2.

**No design-kit views.** No UI, no user-visible copy changes; the probe, the parsers and `prod-verify` have no
screen. `designs/` is not read.

**No migration expected** (profile § 4). The engine database stays at `user_version` 8 and is not touched. The
portal track `src/core/db/portal-migrations/` stays at `0001_portal_auth.sql` (forward-only): the fix changes how the
probe opens and reads `portal.db` and how `migrate` reports its own failure (code, not schema). A migration would
appear only if the plan stored probe state in `portal.db`, which it must justify.

### Audit claims (at `673076f`) vs repo now (checked 2026-11-13 on `feat/portal-readiness-classify` at `673076f`)

HEAD equals the audited commit, so no file changed since; each claim was still re-read in the code (and two error
codes were observed in Node on this Mac).

| # | Audit claim | Repo now | Correction |
|---|---|---|---|
| 1 | OB-63: `checkDb` opens `portal.db` through `openPortalDb` → `openDatabase`, which runs `mkdirSync` and `migrate` on every open | True: `readiness.ts` `checkDb` calls `(deps.openPortalDb ?? openPortalDb)(env)`; `portal-auth.ts` `openPortalDb` → `openDatabase(path, portalMigrationsDir)`; `open.ts` `openDatabase` does `mkdirSync(dirname(path), {recursive: true})`, sets WAL/busy_timeout/foreign_keys and calls `migrate` | None |
| 2 | OB-63: the probe runs from `ad-ops status` too, so a read changes server state | True: `deploy/ops/ad-ops-root` `portal_state` calls `portal_ready` (fetch `/api/health/ready`, no SMTP) whenever `tag != none`; the wrapper's `portal_ready` (Friday `portal_line`) does the same with `?smtp=1` | Detail: `checkDb` also takes `BEGIN IMMEDIATE`/`ROLLBACK` (a write lock, by design: it proves the file is writable). A read-only probe loses that proof; the plan must keep a writability signal or accept losing it |
| 3 | OB-63: a broken migration SQL gives `db=SQLITE_ERROR` | Plausible, not observed: `migrate` runs `db.exec(sql)` inside `db.transaction` with no wrapping, so the `SqliteError` code passes through; `dbWord` keeps any `SQLITE_*` code; the exact code of a bad SQL is `SQLITE_ERROR` in SQLite but depends on the statement (audit § 8 lists it as unproven) | Proof belongs in the plan: a Vitest case with a temporary track whose 0002 has bad SQL |
| 4 | OB-63: `prod-verify.sh` treats `db=SQLITE_*` as EXTERNAL (exit 3) | True: token loop `[[ "$t" =~ ^db=SQLITE_[A-Z_]+$ ]] && continue`; `scripts/prod-verify.test.ts` pins `db=SQLITE_CANTOPEN` and `SMTP_PASS,db=SQLITE_FULL` as exit 3 | None. Any new word (e.g. a `MIGRATION_FAILED` code) must not start with `SQLITE_` |
| 5 | OB-63: `version_mismatch` never fires | True: `openDatabase` either migrates to `files.length` or throws `DB_TOO_NEW`; `migrationCount` reads the same directory, so `version !== target` cannot hold after a successful open | It becomes live once the probe stops migrating (a not-yet-migrated `portal.db` after a deploy that ships 0002). The plan decides its class: today `prod-verify` calls it an image token |
| 6 | OB-63 fix direction: open read-only, compare `user_version` with `migrationCount` | — | **New constraint:** a read-only open of a `portal.db` that does not exist yet (fresh server, the portal never served a request) fails with `SQLITE_CANTOPEN` → EXTERNAL exit 3. The plan needs a "no file yet" word that is not a fault, or keeps creating the file |
| 7 | OB-64: `describeDbError` writes only the name for an error without a well-formed code, so `EACCES`/`ENOSPC` from `mkdirSync` log as `db=unavailable \| Error` | **Partly false.** Node `fs` errors carry `code` (observed: `mkdirSync` on an unwritable path → `Error EPERM`), and `CODE` = `^[A-Z][A-Z0-9_]{0,40}$` accepts `EACCES`/`EPERM`/`ENOSPC`/`EROFS`, so the log line already reads `db=unavailable \| Error EACCES` | The log side (`log.ts`) needs no change for fs errors; the misclassification is in `readiness.ts` `dbWord` (any non-`SQLITE_*`, non-`DB_CODES` code → `other`) and in `prod-verify.sh` (`db=other` = image) |
| 8 | OB-64: a native `better-sqlite3` binding that fails to load is `Error` / `db=other` and gets a rollback | Partly: `process.dlopen` failures carry `ERR_DLOPEN_FAILED` (observed), so the log has a code; a "bindings file not found" error may have none. Either way `dbWord` → `other` | **No correction to the class:** a binding that does not load is an image fault, so exit 1 (rollback) is right there. Only filesystem `E*` codes move to EXTERNAL; `ERR_*` stays the image's |
| 9 | OB-64: `dbWord` maps everything outside `SQLITE_*` and `DB_CODES` to `other` | True: `readiness.ts` `dbWord` (`DB_CODES` = `DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`) | None |
| 10 | OB-66: `prod-verify.sh` sets `image_fault=1` for `portal_ready=unknown` | True: `if [[ "$p_ready" == unknown ]]; then image_fault=1`; `scripts/prod-verify.test.ts` pins it ("portal_ready=unknown … is the image's fault: exit 1") | That test changes meaning in this slice |
| 11 | OB-66: an image older than `673076f` answers the readiness read with 401 | True by code: at `72a0e4b` `src/proxy.ts` `OPEN_PATHS` had no `/api/health/ready`, and the `/api/*` branch returns `new NextResponse(null, {status: 401})` (empty body); both parsers then see no `ready=` line and leave `ready=unknown problems=unknown` | Not observed on a running old image (audit § 8). Detail: `ad-ops-root` `portal_ready` discards the HTTP status (`r.text()` only), so "no route" and "route silent/timeout" are indistinguishable today (OB-74, low); telling them apart needs the status in the fetch script |
| 12 | OB-66: the same `unknown` hits the Friday check | True: wrapper `portal_line` alarms on `ready≠yes`; a rollback below `673076f` with an enabled portal would alarm every Friday | Not named by the audit for OB-66; in scope because both parsers must keep one vocabulary (follow-up "two readiness parsers") |
| 13 | Two parsers kept in step by hand (§ 2, OB-75) | True: `deploy/ops/ad-ops-root` `portal_ready` (10 s/15 s, no SMTP) and `deploy/systemd/ai-digest-run.sh` `portal_ready` (`?smtp=1`, 45 s/50 s, also `smtp=`); comment in `ad-ops-root` above `portal_state` says so | None |

13 claims checked; 2 corrected (#7 the fs error log already has its code; #8 the native binding stays an image fault),
3 sharpened with new constraints (#2 writability proof, #5 `version_mismatch` goes live, #6 no-file-yet case).

### Open follow-ups whose trigger names this change, a readiness/verify fix or the next fix slice

| Follow-up (archive file, entry) | Trigger | Take |
|---|---|---|
| portal-login-readiness, "impl-review F2: a readiness-unaware image reads as `portal_ready=unknown`" | a rollback below the portal-login-readiness merge with `portal=enabled` | **In** — it is OB-66; closed by this slice |
| portal-login-readiness, "Two readiness parsers kept in step by hand (seam sweep)" | any change to the readiness body format in `src/app/api/health/ready` | **In** — OB-63/OB-64/OB-66 change the vocabulary both parsers read; the slice edits both and adds one shared-fixture test feeding the same bodies to both (OB-75's test half only; timeouts and SMTP read stay as they are) |
| portal-login-readiness, "impl-review F3: `portalLog` dedup map never evicts" | S-02, or RSS growth in `ad-ops status` | **Out** — not fired; the claims check shows `log.ts` needs no edit for OB-64 (claim #7); S-02 is the next slice of this run and owns it |
| portal-login-readiness, "db-offsite-backup #4 still open" (backup keys in `cmd_status`) | the next change to `cmd_status` | **Out** — this slice edits `portal_ready`/`portal_state`, not `cmd_status`; stays open (re-check if the plan touches `cmd_status`) |
| owner-login-link #2, newer-database tolerance under the previous image | first engine migration after the portal is live | **Out** — not fired; the owner accepted a shared rollback (PR #68). Note for research: a read-only probe meets `DB_TOO_NEW` the same way |
| owner-login-link #6, one `portal.db` handle per process | S-02 | **Out** — `login.ts` `open` is the app path, not the probe; S-02 owns it |
| owner-login-link #7, `proxy.ts` matcher | next change to `src/proxy.ts` | **Out** unless the plan edits `src/proxy.ts` (OB-66 is fixed on the reader side, not by `proxy`) |
| portal-walking-skeleton #6, `portal_restart` skips a `failed` portal (= OB-67) | a deploy/rollback whose verify failed on `portal_active=failed` | **Out** — not fired; OB-67 is medium and outside the three findings |
| portal-walking-skeleton #3, no "Verify portal" line in `deploy.yml` | a deploy whose portal failure was seen only by verify | **Out** — not fired |
| portal-backup-watch #4 / OB-20, `run: mode=portal` line in `runs` | the next edit of `cmd_runs` | **Out** — `cmd_runs` is not edited (OB-68/OB-69 stay deferred) |
| portal-login-readiness OB-48, OB-50, OB-46 | next portal-supervision fix slice | **Out** — this is a readiness-classification slice, not portal supervision (health, `cmd_runs` window); scope fixed by the source line |

### Hard constraints that bind the plan

- Fixed words, codes and variable NAMES only in the readiness body, `ad-ops` keys, log lines and `prod-verify`
  output; never values, paths or messages (test-plan risk #7).
- Owner decisions (PR #68): exit 1 = the image can cause or fix it → rollback of engine + portal together (accepted);
  exit 3 = external → no rollback; readiness stays weekly (no daily alarm added here).
- The liveness kill (`health_js`) stays on `/api/health`; readiness is reported, never acted on by killing.
- `deploy/` changes (`ad-ops-root`, the wrapper) reach the server only when the maintainer re-runs `install-ops.sh`
  after the verified deploy (runbook § 15–17): the plan adds `[human]` rows. A new `ad-ops-root` meets old and new
  images; a new image meets an old `ad-ops-root` (both directions must stay sane).
- Every new path stays silent while the portal is `not-enabled` (it is).
- Proof is static plus local: Vitest (`src/core/portal/readiness.test.ts`, `src/core/db/db.test.ts`/`portal-auth.test.ts`,
  `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `scripts/prod-verify.test.ts`), shellcheck and
  the container test for the shell edits; never the server, `data/` or `.env`.

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research. Rejected: plan (skill default),
  frame. Why: the step prompt fixes it, and three questions need sources first: how to open `portal.db` read-only in
  `better-sqlite3` without creating the file and what codes a missing file / unwritable dir / bad migration give
  (claims #3, #6); how to keep a writability signal without migrating (claim #2); how the parsers can tell "no route"
  (old image) from "route silent" without trusting body text (claim #11). Frame is not needed: the audit separates
  symptom and direction, and the owner fixed the exit-1/3 policy. Would change: an orchestrator prompt naming another
  step.
- **Scope = OB-63, OB-64, OB-66 plus two triggered follow-ups (F2 = OB-66, the two-parser seam).** Rejected: pulling
  in OB-67 (unit `failed` → exit 3), OB-68/OB-69 (`cmd_runs`), OB-74 (fixed words for every `unknown` cause) and F3
  (dedup map). Why: the step prompt asks for the three HIGH findings plus only follow-ups on the same code; OB-67 and
  `cmd_runs` are different code paths (`ad-deploy-root`, `cmd_runs`), and F3's code (`log.ts`) needs no edit (claim
  #7). Would change: research showing OB-66 cannot be fixed without the HTTP status words of OB-74 (then only the
  `no_route` word is pulled in and recorded as a scope note), or the plan editing `cmd_status`/`log.ts` anyway (then
  db-offsite-backup #4 / F3 are re-checked).
- **Native-binding failure stays an image fault.** Chosen: only filesystem `E*` codes become external; `ERR_*` and
  code-less errors stay `other` = image. Rejected: the audit's broader "errors without a code" reclassification. Why:
  a binding that does not load is fixed by a rollback (claim #8). Would change: evidence of a code-less error that a
  rollback cannot fix.
- **No migration.** Why: the probe's open mode and error words are code; no state is stored. Would change: a plan
  storing probe state in `portal.db`.
- **No design-kit work.** Why: no screen or copy is touched. Would change: the plan changing a login-page state for an
  unavailable database (OB-73, deferred).
