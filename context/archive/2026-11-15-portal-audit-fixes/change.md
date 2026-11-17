---
change_id: portal-audit-fixes
title: Poprawki z audytów portalu i piątkowy alarm, gdy produkcja stoi na starszym obrazie
status: archived
created: 2026-11-15
updated: 2026-11-15
archived_at: 2026-11-15T22:20:25Z
---

## Notes

**Non-roadmap fix slice** (no roadmap row, no roadmap status edit). Run `2026-11-15-obsfix4-s04-s06-s05`, first of
four slices (`fix:portal-audit-fixes → S-04 → S-06 → S-05`), branch `feat/portal-audit-fixes`, cut from `main` at
`682c8ce`. Production runs `f78356f` (memory of the last run; not re-read here: no server contact in this step), the
portal unit is enabled and public since 2026-11-14 (runbook `deploy/README.md` § 16), the backup timer is enabled (§ 17).

Source (verbatim): audits 2026-11-13_1603 (#65), 2026-11-13_1802 (#67), 2026-11-14_0206 (#73) + the Friday
older-image alarm follow-up.

- `context/audits/observability/2026-11-13_1603-portal-supervision-owner-login-link.md` (PR #65, audited `72a0e4b`, OB-39–OB-62)
- `context/audits/observability/2026-11-13_1802-portal-login-readiness.md` (PR #67, audited `673076f`, OB-63–OB-80)
- `context/audits/observability/2026-11-14_0206-portal-readiness-dashboard-items.md` (PR #73, audited `f78356f`, OB-81–OB-110)
- Owner follow-up, verbatim from `context/archive/2026-11-13-portal-readiness-classify/follow-ups/review-fixes.md`
  § "Added by the owner session (2026-11-14)": "**Friday alarm while production runs an older image.** Owner decision
  on row 2.12 reverses D5: a rollback sends no mail (`deploy.yml`, `scripts/prod-deploy.sh`), so `ready=unsupported`
  without an alarm can leave production on an older image for weeks unnoticed. The Friday check must alarm when the
  portal (or engine) image is older than the head of `main`, or reports `ready=unsupported`, and say which sha runs.
  Trigger: the next fix slice (`fix:` batch of the audit findings, PR #73), before S-04." Plan row:
  `context/archive/2026-11-13-portal-readiness-classify/plan.md` row 2.12.

**Outcome:** a responder with only `ssh ad-ops` and the alarm mail sees (1) production stuck on an older image after a
rollback, (2) a portal that was set up and then switched off, (3) engine-database reads that fail in the portal
(dashboard, `/items`) with their cause, (4) a code bug as a bug (not as "database unavailable") and every unhandled
request error as one `portal:` line, (5) a run history that stopped being written, and (6) the cause after ` |` in
`ad-ops runs`. Fixed words, codes and variable NAMES only, never values, paths or messages (test-plan risk #7).

### What changed in the repo since each audit

`f78356f..682c8ce` (after the newest audit) touches code only through PR #75 `portal-theme-refresh` (views, tokens,
`AppShell`, `src/core/status/items.ts` "Usunięte źródło", `format.ts` `formatWarsawShortDay`, `proxy.ts` matcher). It
closes S-03 UI follow-ups 9–12 (`context/archive/2026-11-14-portal-theme-refresh/plan.md` Phase 5 §§ 3–5). No change to
`deploy/`, `scripts/prod-*.sh`, `.github/workflows/`, `src/core/db/read-only.ts`, `src/core/portal/`, `src/instrumentation.ts`.
Findings fixed by #66 (OB-40, OB-41, OB-42, OB-43, OB-44, OB-51, OB-53, OB-25) and #69 (OB-63, OB-64 mostly, OB-66)
are recorded as closed in the later audits' § 7 and are not re-listed.

### Finding inventory (checked in the code on `feat/portal-audit-fixes` at `682c8ce`, 2026-11-15)

| Finding | Audit | Still open? (evidence: file + symbol) | In scope / deferred (why) |
|---|---|---|---|
| **FU-older-image** owner follow-up (row 2.12, D5 reversed) | #73 follow-up | Open: `deploy/systemd/ai-digest-run.sh` `portal_line` accepts `ready=unsupported` as ok (`[[ … ( "$ready" == yes \|\| "$ready" == unsupported ) ]]`); `mode_check` never compares the running `TAG` (`resolve_tag` → `deploy.env` `APP_TAG`) with anything newer | **In** (owner decision, Trigger names this slice) |
| OB-85 regression of the readiness route reads `unsupported` every week (medium) | #73 | Open: same `portal_line` acceptance | **In** — closed by the same alarm |
| OB-48 / OB-88 disabled portal is not an alarm (medium) | #65, #73 | Open: `portal_line` `if [[ "$en" != enabled ]]; then echo "…portal=not-enabled"; return 0` | **In** — follow-up Trigger "next portal-supervision fix slice" fired; same function as the image alarm |
| OB-33 check-alarm mail intro speaks only of the digest (medium, `portal-backup-watch` #1) | #65 § 7 | Open: `src/core/run-notify-failure.ts` `INTRO["ai-digest-check.service"]` | **In** — this slice adds check alarm reasons; Trigger "next edit of notify-failure" |
| OB-95 engine-read failure leaves one log line, invisible in `ad-ops runs` (high) | #73 | Open: `src/core/status/dashboard.ts` and `items.ts` `report` with module `lastLogged` (no window, reset only on success); `src/core/status/runs.ts` `readRunStatus` logs nothing; `deploy/ops/ad-ops-root` `cmd_runs` filter has no `engine_db=` | **In** |
| OB-96 `withReadPass` turns code bugs into `unavailable code=UNKNOWN` (high) | #73 | Open: `src/core/db/read-only.ts` `withReadPass` `catch (e)` → `classifyDbError` (no code → `UNKNOWN`) and `drop(handle)` | **In** |
| OB-100 missing `runs.db` / bad root read as "no runs yet" (medium) | #73 | Open: `runs.ts` `readRunStatus` `!existsSync(path)` → `none`, no log | **In** — cheap, same files as OB-95 |
| OB-97 + item-browse #8 sources read failures collapse to `sources` / `[]` silently (medium) | #73 | Open: `dashboard.ts` `readEngineStatus` `catch {}` → `code=sources`; `items.ts` `yamlSources` `catch { return [] }` | **In** — cheap; item-browse follow-up #8 Trigger "next change to `src/core/status/items.ts`" fires |
| OB-83 readiness ignores `ai-digest.db` / `runs.db` (high) | #73 | Open: `src/core/portal/readiness.ts` `checkReadiness` checks config, `portal.db`, SMTP only | **In** |
| OB-23 no `error.tsx` / `global-error.tsx` / `onRequestError`; render error is a 200 "Application error" (high) | #67, #73 | Open: no `src/app/**/error.tsx` or `global-error.tsx`; `src/instrumentation.ts` exports only `register` | **In** (UI: profile § 6, copy is a DESIGN-GAP — `designs/docs/SCREENS.md` has no error page) |
| OB-104 `formatWarsaw*` throw `RangeError` on a bad date (low) | #73 | Open: `src/core/status/format.ts` `formatWarsaw`/`formatWarsawDate` (`formatToParts(new Date(value))`) | **In** — cheap, closes the trigger of OB-23's worst case |
| OB-93 a run that dies before `RUN_STARTED` or in `cleanup` writes no row; dashboard shows the old run as fresh (high) | #73 | Open: `ai-digest-run.sh` `lock` → `die "lock busy"` before `RUN_STARTED=` (`record_run` returns on empty `RUN_STARTED`); `cleanup` "wrapper error" never calls `record_run`; `src/app/dashboard/run-summary.tsx` and `runs.ts` have no age rule | **In** |
| OB-94 `record-run` output to `/dev/null`, `record=failed` not an alarm (high) | #73 | Open: `record_run` `"${args[@]}" >/dev/null 2>&1`; `mode_check` does not read it | **In** |
| OB-68 `cmd_runs` cuts everything after ` \|` (medium) | #67 | Open: `ad-ops-root` `cmd_runs` `sed 's/ \|.*$//'` | **In** |
| OB-69 + OB-20 (`portal-backup-watch` #4) `run: mode=portal`, `docker:`, ` ⨯` not in `runs` (medium) | #67, #65 | Open: `cmd_runs` filter `^portal: (start\|stopped\|…)` only | **In** — Trigger "next edit of `cmd_runs`" |
| OB-50 + run-and-source-status #8 `runs` 30-line window over all modes (medium) | #65 | Open: `cmd_runs` `grep -E '^run: mode=(daily\|…) ' \| tail -n 30` | **In** — follow-up Trigger "next portal-supervision fix slice" |
| OB-82 + portal-walking-skeleton #3 Deploy `Verify` ignores the portal (high) | #73 | Open: `.github/workflows/deploy.yml` step `Verify` greps only `app_tag=` and `image_present=yes`; `deploy/ops/ad-deploy-root` `portal_restart` prints `portal=restarted health=<x>` and only audits `portal_unhealthy` | **In** — health half only (see decisions) |
| OB-39 rest, OB-45 rest: readiness / portal SMTP only on Friday (high / partly) | #67, #73 | Open: `portal_ready` is called only from `portal_line` in `mode_check` | **Deferred** — owner decisions: `portal-backup-watch` row 4.8 ("gotowość logowania tylko w piątkowej kontroli") and `portal-login-readiness` row 4.12 (D2 weekly SMTP, D4 readiness instead of journal counting) |
| OB-81 "who fixes it" computed from the token, not from the change (high) | #73 | Open: `scripts/prod-verify.sh` external allowlist, no pre-deploy snapshot | **Deferred** — needs state carried across `prod-deploy.sh wait` (pre-deploy readiness) and an owner call on rollback after a maintainer merge (audit § 6.4 notes it); exit 3 already stops the run (BLOCKED) and names the tokens, so the cost is a human look, not a silent failure |
| OB-67 + portal-walking-skeleton #6 `failed` unit → exit 1 / `portal_restart` skips it (medium) | #67 | Open: `prod-verify.sh` `p_active != active` → exit 1; `ad-deploy-root` `portal_restart` restarts only an active unit | **Deferred** — a crash loop of a new image also ends `failed` (image's fault), so exit 3 would hide real image faults; needs evidence of which case occurs |
| OB-46 health not armed before the first success; 4 s abort vs 5 s timeout (medium) | #65 | Open: `mode_portal` `health_js` `catch{process.exit(1)}` before the first success; `AbortSignal.timeout(4000)` | **Deferred** — changes kill semantics of a public portal; only the after-success path is proven natively (Deploy smoke); maintainer drill row 4.11 still open |
| OB-49 rest, OB-70, OB-71, OB-72, OB-73, OB-74, OB-76, OB-77, OB-78 (medium/low) | #67 | Open per audit #73 § 7 (`f78356f..682c8ce` does not touch `deploy/`, `log.ts`, `readiness.ts`, `login.ts`) | **Deferred** — next portal-supervision batch; OB-70 partly eased by OB-50's per-source tails |
| OB-84, OB-87, OB-101 (medium, latent until a second migration) | #73 | Open; triggers not fired (`src/core/db/portal-migrations/` has only `0001`, `runs-migrations/` one file) | **Deferred** — Trigger "before `portal-migrations/0002`" |
| OB-86, OB-89, OB-90, OB-91, OB-92 (medium/low) | #73 | Open | **Deferred** — no incident; OB-91 may ride along if research shows `checkReadiness` gets a log line for OB-83 anyway |
| OB-98, OB-99, OB-102, OB-103 (dashboard freshness/copy, medium/low) | #73 | Open | **Deferred** — UI copy decisions (DESIGN-GAP) beyond the run-freshness rule; S-08/S-06 touch the same views |
| OB-106–OB-110 (item browse, medium/low) | #73 | Open | **Deferred** — next `/items` change ("Materiały" cards follow-up of theme-refresh) |
| OB-52 rest, OB-54, OB-55, OB-56, OB-57, OB-58–OB-62 | #65 | Open (OB-57 partly closed here by OB-23 + OB-69) | **Deferred** — Triggers "S-02"/"next edit of the named file" not acted on by S-02; no incident |

**Count:** 17 inventory rows in scope (19 finding ids) (HIGH: OB-82, OB-83, OB-23, OB-93, OB-94, OB-95, OB-96 + the owner follow-up; MEDIUM/LOW:
OB-48/88, OB-85, OB-33, OB-97, OB-100, OB-104, OB-68, OB-69/20, OB-50); deferred: HIGH OB-39 rest, OB-45 rest (owner),
OB-81, plus ~35 medium/low.

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Friday check: older-image alarm (names the running sha), `ready=unsupported` alarm, `portal=not-enabled after-setup`,
   check-alarm mail intro (FU-older-image, OB-85, OB-48/88, OB-33).
2. Engine reads visible and honest: windowed `report` via `portalLog`, `runs_db=`/`not_configured` lines, `sources=`
   words, `withReadPass` classifies only coded errors (OB-95, OB-96, OB-100, OB-97 + item-browse #8).
3. Readiness covers the engine: `engine=`/`runs=` words, both parsers and `prod-verify` (OB-83).
4. Unhandled errors: `onRequestError` line, Polish `error.tsx`/`global-error.tsx`, total `formatWarsaw*` (OB-23, OB-104).
5. Run record: `record_run` on every exit path, cause kept, Friday alarm on a stalled record, freshness mark on the
   dashboard run line (OB-93, OB-94).
6. `ad-ops runs` and Deploy: cause after ` |`, `run: mode=portal`/`docker:`/` ⨯` lines, per-source tails, `engine_db=`,
   Deploy fails on an unhealthy portal restart (OB-68, OB-69/20, OB-50, OB-95 filter, OB-82).

### Product decisions this slice needs (decided here; plan may refine with evidence)

- **P1 "older image" rule.** Alarm on Friday (and in the Mon–Thu catch-up check) while the running `APP_TAG` is older
  than the newest image production has run, or the portal answers `ready=unsupported`; the check line names the running
  sha and the newer one (12 hex each). Alarm repeats every check until production is back at or past that sha. Applies
  to the engine image even with the portal not enabled (one image, one sha). The server has no GitHub access, so
  "head of `main`" is approximated by "newest sha ever deployed here" (a high-water mark written by `ad-deploy` on each
  deploy, or the image's commit time) — research picks the mechanism.
- **P2 "after setup" for the portal.** `portal=not-enabled` alarms once the portal was set up (its state dir
  `portal.db` or a `portal: start` stamp exists), like `backup=not-enabled after-setup`; a never-set-up portal stays silent.
- **P3 freshness thresholds.** Dashboard run line marked stale and Friday alarm on the run record: daily row older than
  26 h, friday/check rows older than 8 days; `record=failed` in the last 7 days is a check alarm reason.
- **P4 engine readiness words.** `engine=DB_TOO_OLD` (portal newer than the engine database, until the next `fetch`) is
  transitional: a `prod-verify` notice, no rollback; on Friday it is an alarm (a daily run should have migrated it).
  Every other engine/runs token follows the existing exit 1 / exit 3 split (owner row 4.12).
- **P5 Deploy gate.** The `deploy` job fails when `ad-deploy` prints `portal=restarted health=` other than `healthy`
  (GitHub mails the failed workflow); readiness stays out of the workflow (owner: readiness weekly).

**Migration:** none expected (profile § 4). Engine track stays at `0008`, `portal-migrations/` at `0001`, `runs-migrations/`
at its one file. The run-record cause is a log line, the high-water mark and portal setup marker are files under
`/opt/ai-digest/`, not tables. A migration appears only if the plan stores check state in `runs.db`, which it must justify.

**UI:** phase 4 adds `error.tsx`/`global-error.tsx` and phase 5 a stale mark on the "Ostatnie przebiegi" run line —
design contract profile § 6 (tokens in `src/app/globals.css`, components from `src/components/reading-desk/`,
`scripts/ui-literals.test.ts`); `designs/docs/SCREENS.md` has no error page and no stale-run copy, so both are
`DESIGN-GAP` comments plus a note here; visual gate on both themes.

### Open follow-ups whose Trigger names this slice, an observability/fix slice, or audit ids in scope

| Follow-up (file → heading) | Trigger | Take |
|---|---|---|
| `2026-11-13-portal-readiness-classify` → "Friday alarm while production runs an older image" | next fix slice, before S-04 | **In** (phase 1) |
| `2026-11-13-portal-readiness-classify` → "OB-67: `portal_restart` skips a `failed` portal" | next portal-supervision fix slice | **Deferred** (OB-67 row above) |
| `2026-11-13-portal-readiness-classify` → "OB-74 beyond the single `unsupported` word" | next portal-supervision fix slice, or a second status word | **Deferred** unless phase 1/3 edits `portal_ready` word set (then `exec_failed`/`timeout` ride along) |
| `2026-11-13-portal-readiness-classify` → "Old test word `db=version_mismatch`" | next edit of that `it.each` list | **Conditional** — phase 3 edits `scripts/prod-verify.test.ts`; drop or rename the word there |
| `2026-11-13-portal-readiness-classify` → "Transaction-control statements in a migration file" | first `portal-migrations/0002` | Out (not fired) |
| `2026-11-13-portal-readiness-classify` → "db-offsite-backup #4 (`cmd_status` body)" / `2026-11-13-portal-login-readiness` same | next edit of `cmd_status` | **Conditional** — if phase 1 or 3 adds a `cmd_status` key, add `backup_timer=`/`backup_ok_age=`/`pull_ok_age=` too |
| `2026-11-13-portal-login-readiness` → "OB-48", "OB-50", "OB-46" | next portal-supervision fix slice | OB-48, OB-50 **In**; OB-46 **Deferred** (row above) |
| `2026-11-13-portal-login-readiness` → "Two readiness parsers kept in step by hand" | change to the readiness body format | **In** as a constraint of phase 3 (`deploy/readiness-fixtures.ts` feeds both parsers) |
| `2026-11-13-portal-login-readiness` → "OB-54", "OB-55", "OB-56", "OB-57" | S-02 (passed, not acted on) | **Deferred**; OB-57 partly closed by phases 4 and 6 |
| `2026-11-13-portal-backup-watch` → #1 (OB-33 intro), #4 (OB-20 `run: mode=portal`) | first portal alarm mail / next edit of notify-failure; next edit of `cmd_runs` | **In** (phases 1 and 6) |
| `2026-11-13-run-and-source-status` → #8 (`cmd_runs` record lines) | next change to `cmd_runs` | **In** (phase 6, per-mode tails) |
| `2026-11-13-item-browse-and-page` → #8 (`yamlSources` silent `[]`) | next change to `src/core/status/items.ts` | **In** (phase 2) |
| `2026-11-13-item-browse-and-page` → #9–#12 (UI) | S-04 or the audit fix slice touching UI | Already closed by `portal-theme-refresh` (plan Phase 5) |
| `2026-11-12-portal-walking-skeleton` → #3 (no portal line in Deploy verify), #6 (= OB-67) | a deploy whose portal failure was seen only by verify; verify failing on `portal_active=failed` | #3 **In** (phase 6, OB-82); #6 **Deferred** |
| `2026-11-11-*` "the batched audit-fix slice" items | batched audit-fix slice | All closed by `2026-11-11-audit-fixes-batch` / later slices (re-read) — none open |

### Hard constraints that bind the plan

- Fixed words, codes and NAMES only in log lines, `ad-ops` keys, the check line, readiness body and `prod-verify`
  output; never values, paths or messages (test-plan risk #7). Every new `cmd_runs` pass-through keeps that grammar.
- Owner decisions stand: readiness and portal SMTP checked weekly (rows 4.8, 4.12); exit 1 = image (rollback of engine
  and portal together), exit 3 = external (no rollback); the run never installs, enables or starts units.
- `deploy/` changes reach the server only after the maintainer re-runs `install-ops.sh` after the verified deploy
  (runbook § 15–17): `[human]` rows. New `ad-ops-root`/wrapper meet old and new images, and vice versa.
- A readiness body change touches both parsers and `deploy/readiness-fixtures.ts`, `scripts/image-smoke.sh` and
  `prod-verify` together.
- Proof is static plus local: Vitest, shellcheck, the installer container test, Playwright for the new error page and
  the run line; never the server, `data/` or `.env`.

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research. Rejected: plan (skill default),
  frame. Why: the step prompt fixes it, and open technical questions need sources first — how the server can tell its
  image is older than `main` without GitHub access (high-water mark in `ad-deploy-root` vs image commit-time label);
  what `onRequestError` and `error.tsx` look like under Next 16 Cache Components (`node_modules/next/dist/docs/`);
  how `withReadPass` can separate coded DB/FS errors from bugs without breaking the "never throws" store contract.
  Would change: an orchestrator prompt naming another step.
- **Scope = 17 rows (19 ids) in six phases (table above); OB-39 rest and OB-45 rest deferred.** Rejected: a daily readiness
  alarm. Why: the owner decided readiness is weekly (rows 4.8 and 4.12); re-opening it needs the owner. Would change:
  an owner reversal, or an incident of dead login found days late.
- **OB-81 deferred.** Rejected: a pre-deploy readiness snapshot in `prod-deploy.sh`. Why: cross-step state plus an
  owner call on maintainer-merge rollbacks; today exit 3 BLOCKs the run with the tokens named, so a human looks.
  Would change: an image-caused `EXTERNAL:` seen in a real deploy.
- **OB-82 health half only.** Chosen: the Deploy job fails on `portal=restarted health≠healthy`. Rejected: readiness in
  the workflow. Why: health is already printed by `ad-deploy` (cheap), readiness is weekly by owner decision. Would
  change: owner asking for readiness at deploy time.
- **OB-67 and OB-46 deferred** although their follow-up Trigger ("next portal-supervision fix slice") fires. Why: both
  change who acts on a failure (exit class / kill), and evidence is missing (a crash-looping new image also ends
  `failed`; the before-first-success kill path is unproven natively). Would change: the maintainer's § 16 drill (row
  4.11) or a real `failed`/hung-at-start incident.
- **"Head of `main`" approximated by "newest sha this server has run".** Why: the server has no GitHub access by design
  (`ad-ops`/`ad-deploy` are forced commands; no token on the box), and a rollback is exactly "running something older
  than what ran before". Rejected: the Friday check calling the GitHub API. Would change: a server-side GitHub read
  being allowed, or research showing the image label carries a reliable commit time and order.
- **Thresholds (P1–P5 above) decided here.** 26 h daily / 8 d weekly mirror the existing 48 h daily stamp and the
  weekly check cadence with slack; `DB_TOO_OLD` transitional matches the engine-migrates-first design. Would change:
  owner thresholds, or a false alarm after a normal deploy.
- **No migration; UI with DESIGN-GAP.** Why: all new state is a log line or a file; copy for the error page and the
  stale mark is not in `designs/`. Would change: a plan that stores check state in `runs.db`, or owner copy.

### DESIGN-GAP rows

| id | gap | decision | where |
|---|---|---|---|
| 8 | `designs/docs/SCREENS.md` has no error page (Phase 1, OB-23) | title „Coś poszło nie tak”, body „Portal nie mógł wyświetlić tej strony. Błąd został zapisany w dzienniku serwera.”, button „Spróbuj ponownie”, link „Przegląd”; shell-free card, tokens only | `src/app/error.tsx`, `src/app/global-error.tsx` |
| 9 | `designs/docs/SCREENS.md` has no stale-run line (Phase 4, OB-94) | detail line „Brak nowszego przebiegu — zapis przebiegów mógł się zatrzymać” with the existing warning icon and muted text, under a run line whose record stopped (daily 30 h, friday and check 8 days) | `src/app/dashboard/run-summary.tsx` `detailLines` |
