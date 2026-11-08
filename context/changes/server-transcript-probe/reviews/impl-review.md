<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Server transcript probe (F-01)

- **Plan**: context/changes/server-transcript-probe/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-09
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 4 observations
- **Reviewed at**: `0752727` (code as of `9bf5920`); fix `7c5936a`

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review (not inherited)

| Check | Result |
|---|---|
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 19 files / 336 tests passed = baseline 16 / 301 (main `9b34a36`) + 3 files / +35 tests (primary 11 + fallback 10 + runner 7 = 28; `deploy/ops/ad-ops.test.ts` 25 → 32 = +7) |
| `pnpm build` | OK |
| Installer container test (ubuntu:24.04) | `PASS: probe-transcripts without APP_TAG exits 1 before docker`, `ALL PASSED` |
| shellcheck v0.11.0 (AGENTS.md file list) | no output, rc 0 |
| `scripts/ci-local.sh --no-status 07527275b77f97544e8bab4dc4418284f7b3c0cb` (real, Docker) | exit 0; summary `gate success 28`, `ops-check success 23`, `image success 36`; `ad-ci: all green: gate ops-check image`. Gate log in the CI container (bash 5): `Test Files 19 passed`, `Tests 336 passed` — resolves the handoff's bash 3.2 vs 5 `printf %q` note |
| `image` job log | `PASS: youtube-transcript loads`, `PASS: yt-dlp starts under the probe hardening flags`, `PASS: probe-transcripts offline: 8 error rows, exit 1`, then `ALL PASSED` |
| `ops-check` job log | `PASS: probe-transcripts without APP_TAG exits 1 before docker` before `ALL PASSED` |
| Break (a): `classify` in `primary.ts` without `login`/`reasoned` | red: `LOGIN_REQUIRED player then a watch page without tracks -> blocked, not no_captions` — `expected 'no_captions' to be 'blocked'`; restored. Meta: the red value is exactly the research § 1 trap (block read as "no captions"), so the test proves the observation precedence, which is the TDD RED assertion of Phase 1 |
| Break (b): `-e X=1` added to the `docker run` in `cmd_probe_transcripts` | red: `runs the pinned hardened container for a valid tag with the image present` (1 failed, 31 passed); restored, 43/43 green on both files. Meta: the exact-argv assertion catches any env/mount addition |
| Mac probe (container `ai-digest:local` rebuilt from HEAD, the `ad-ops-root` hardening flags + `--memory 1g --pids-limit 256`) | 8 rows `result=ok` (youtube-transcript chars 104668/12920/48420/212; yt-dlp chars 322464/39506/149157/217), both summaries `ok=4 … of=4`, exit 0. **Mac (residential IP) result, NOT a server result; no server result exists** |
| Probe ids live (oEmbed, read-only) | `eifcDbiHfFw` 200, `Vce4cD_5XW0` 200, `TFCDWrEBaFM` 200, `jNQXAC9IVRw` 200; the Mac probe also fetched a transcript of each |
| `youtube-transcript` dependency | `"1.3.1"` exact in `package.json`; lock entry `youtube-transcript@1.3.1: {}` (no deps); package `scripts` = `{"build":"tshy"}` only — no install/postinstall |
| Hook bypass | none: `.claude/settings.json` and `.claude/hooks/*` mtimes predate the branch; no `--no-verify` evidence |

## Security review of `deploy/ops/ad-ops-root` (`cmd_probe_transcripts`)

- Caller input: the argument `case` rejects any argument (`probe-transcripts takes no arguments`, exit 2) before dispatch; nothing from the caller reaches `docker`.
- Image ref: `$IMAGE` is a constant; tag from `read_tag APP_TAG` (`^[0-9a-f]{40}$`, else `none`/`invalid` → exit 1 before docker). `--pull never`.
- Container: no `-v`, no `--env-file`/`-e`, no `--privileged`, no `--cap-add`, no `--network host`; `--read-only`, `--tmpfs /tmp:rw,exec,nosuid,nodev,size=256m`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--memory 1g`, `--pids-limit 256`, wrapped in `timeout --kill-after=10 900`. Image runs as `USER node`.
- Cleanup: only `docker rm -f ad-ops-probe` (fixed name), only on 124/137; a concurrent second call fails with 125 on the name and removes nothing.
- Audit: unchanged EXIT trap logs `result exit=<rc> probe-transcripts`; every path ends in `exit` so the real code is audited.
- `deploy/ops/ad-ops`: only the `MAX_WORDS` comment changed (value 6), as planned.

## Reviewer rows

- 1.9 PASS: `classify` (`primary.ts`) returns `blocked` for `LOGIN_REQUIRED`/block reason/429/403/captcha before any library error class; `no_captions` details carry `suspect`; `detail` is built from playability reasons, HTTP status/path, host and error messages — never segment text (segments are only summed into `chars`). Ticked.
- 3.9 PASS: `cmd_probe_transcripts`, `usage` ("transcript probe: fixed videos, both mechanisms"), the argument `case`, README § 8 and § 12 agree (exit 0 all ok; 1 some pair not ok / no `APP_TAG` / no image / timeout / other rc; 2 arguments). Ticked.
- 2.7 `[reviewer] (CI at ship)`: names job `image` and the lines `^PASS: youtube-transcript loads$`, `^PASS: yt-dlp starts under the probe hardening flags$`, `^PASS: probe-transcripts offline: 8 error rows, exit 1$` before `ALL PASSED`; all present in this review's `--no-status` run. Left open for ship (PR head sha).
- 3.10 `[reviewer] (CI at ship)`: names job `ops-check` and `PASS: probe-transcripts without APP_TAG exits 1 before docker`; present in this review's run. Left open for ship.

## Archive handling (roadmap)

Plan § "Archive handling (roadmap)" is unambiguous: F-01 `in-progress` in `## At a glance` and the `### F-01` body, no F-01 entry under `## Done`, `## Backlog Handoff` F-01 Notes = „kod sondy scalony; czeka na uruchomienie na serwerze i zapis wyniku ([human])”, S-03 `blocked` in both places (currently `blocked`), check by `grep -n "F-01" context/foundation/roadmap.md`. Rows 3.11–3.15 stay unchecked.

## Findings

### F1 — Runbook § 12 lacked the plan's hint for reading suspect/empty rows

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 12
- **Detail**: Plan "Known risks" says the § 12 note tells the maintainer that `suspect` (and `empty transcript`) on these captioned videos means a likely block and to compare with the Mac rows; § 12 only said "dla tych filmów podejrzane" and gave no Mac reference.
- **Fix**: One sentence in § 12 naming both signals and the Mac reference run (8× ok, exit 0, labelled as Mac, not server).
- **Decision**: FIXED — `7c5936a`

### F2 — `scripts/image-smoke.sh` touched in Phase 3 outside its scope list

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: scripts/image-smoke.sh (`hard=` array)
- **Detail**: Phase 3 added only `# shellcheck disable=SC2054` above `hard=` (Phase 2 code that shellcheck v0.11.0 flagged). Comment-only, no behaviour change, keeps the seam-sweep grep on the exact unquoted flag string; `image` job green.
- **Fix**: none needed; recorded.
- **Decision**: ACCEPTED

### F3 — `BLOCK_REASON` also matches age gates

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/transcripts/primary.ts (`BLOCK_REASON`, `classify`)
- **Detail**: `/sign in/i` turns "Sign in to confirm your age" into `blocked`. None of the four probe videos is age-restricted and the detail prints the reason, so the probe's verdict is unaffected; S-03's classifier must separate the two.
- **Fix**: follow-up 4 in `follow-ups/review-fixes.md` (Trigger: S-03).
- **Decision**: DEFERRED (follow-up)

### F4 — Progress row 3.5 had no sha suffix

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Progress` 3.5
- **Detail**: The break evidence is in the Phase 3 handoff and the work landed in `9bf5920`; the row lacked ` — 9bf5920`.
- **Fix**: appended ` — 9bf5920`.
- **Decision**: FIXED (docs commit)

### F5 — Backlog Handoff "Ready for /10x-plan" column not covered by the archive rule

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/foundation/roadmap.md `## Backlog Handoff` F-01 row
- **Detail**: The archive rule sets only the Notes cell; "Ready for `/10x-plan`" stays `yes`. Harmless (Notes carries the state); the archive step may leave it.
- **Fix**: none; recorded.
- **Decision**: ACCEPTED

MERGE: CLEAR — all suites green (336 = 301 + 35, ci-local exit 0), no CRITICAL, every automated criterion met; the only WARNING is fixed and `[human]`/CI-at-ship rows are by design open.
