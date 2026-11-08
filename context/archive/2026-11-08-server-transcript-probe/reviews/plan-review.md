<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Server transcript probe (F-01) Implementation Plan

- **Plan**: context/changes/server-transcript-probe/plan.md
- **Mode**: Deep (codebase and library source checked directly; no sub-agent — the risky claims fit in a handful of reads)
- **Date**: 2026-11-08
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 2 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F3 fixed in plan |
| Plan Completeness | WARNING → PASS after F2 fixed in plan |

## Grounding

Grounding: 7/7 paths ✓ (`deploy/ops/ad-ops-root`, `deploy/ops/ad-ops`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`, `scripts/image-smoke.sh`, `src/core/cli.ts`, `Dockerfile`), 9/9 symbols ✓ (`cmd_probe_transcripts`, `run`, `read_tag`, `usage`, `MAX_WORDS`, `as_ops`, `STUB_DOCKER_EXIT`, `main`, `TranscriptConfig.fetch`), brief↔plan ✓ (test count synced to +28).

Checked against code and artifacts, not the plan's word:
- `youtube-transcript@1.3.1` (npm pack into a scratch dir): `TranscriptConfig.fetch` is used for all three requests (InnerTube player, watch page, timedtext); InnerTube swallows every failure (`catch { return undefined }`), `fetchViaWebPage` throws `YoutubeTranscriptDisabledError` on no tracks and `YoutubeTranscriptVideoUnavailableError` on any page without `"playabilityStatus":`; `fetchTranscriptFromTracks` is returned un-awaited inside the InnerTube `try`, so a language error from InnerTube tracks propagates (the plan's `de`-only test holds). ESM+CJS exports, so the smoke's `import()` from `/app` works.
- `ad-ops-root`: `read_tag` accepts only `^[0-9a-f]{40}$`, `IMAGE` is a constant, PATH is fixed to `SAFE_PATH` outside dry-run, the argument `case` rejects every probe argument, `run` executes in dry-run with `AD_OPS_TEST_PATH` stubs (the exact-argv test is feasible); `trap … EXIT` audits the real `rc`.
- Server-path security of the planned body: no caller input (fixed name, fixed image ref from validated `APP_TAG`, fixed argv), no `-v`/`--env-file`/`-e`/`--privileged`/`--network host` (asserted by exact argv + negative checks), `--read-only`, exec tmpfs, `--cap-drop ALL`, `no-new-privileges`, `--memory 1g --pids-limit 256`, `--pull never`, `timeout --kill-after=10 900`, `docker rm -f` only of `ad-ops-probe`, no secrets. Install test and shellcheck cover it (Phase 3 criteria 3.3, 3.4).
- `install-ops.test.sh` creates no `deploy.env` for `/opt/ai-digest` (status test expects `app_tag=none`), so the new `as_ops probe-transcripts` → exit 1 before docker is reachable.
- `ad-ops.test.ts` has 25 tests and one probe test (`it`, line ~129); +8 −1 = 32 ✓. macOS has no `timeout` (`which timeout gtimeout` → not found), so the planned `timeout` stub is required ✓. `yt-dlp` is not on the Mac (criterion 1.4 expectation ✓). `ai-digest:local` exists locally (15 h old) for Phase 1's yt-dlp recordings.
- `[reviewer] (CI at ship)` anchors seen in `.ci-local/a866c4793708b4d16f2a70f22a885861cae74f52/`: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `PASS: forced command reaches ad-ops-root through sudo; rejections hold`, `deploy/ops/ad-ops.test.ts (25 tests)`, `ALL PASSED` ✓.
- Follow-ups with a `Trigger:` naming F-01: only `2026-11-08-vps-agent-ops` #2 — included as Phase 3's core; its "video ids as argv" is overridden by the contract (fixed list, no caller input), justified. `Trigger: S-03` (YouTube terms) stays S-03's — correct.
- Drivers: P1 `tdd` (no transcript code: `grep -ri transcript src/core` empty) ✓; P2 `impl` (smoke script, no unit seam) ✓; P3 `tdd` (stub answers "not available until F-01"; dry-run tests can lead) ✓. Every phase has `Full e2e in phase gate: no` ✓.
- Progress↔Phase: P1 8+1, P2 6+1, P3 8+7 criteria ↔ rows ✓; one `## Progress`, no checkboxes in phase bodies ✓.
- PRD: FR-004's Socrates note ("sprawdzane na docelowym serwerze na samym początku") and Open Question 2 (Block: yes) are kept and routed to `[human]` rows; no product decision against the PRD.

## Findings

### F1 — `unavailable` still comes from the library's error class

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (primary precedence); Phase 1 § 6 tests
- **Detail**: The plan derives `unavailable` from `YoutubeTranscriptVideoUnavailableError` as well as from the observed player status. In 1.3.1 (`fetchViaWebPage`) that error is thrown for ANY watch page lacking `"playabilityStatus":` — a consent interstitial (redirect to `consent.youtube.com`, plausible from an EU datacenter) or a bot wall without `g-recaptcha`. With the plan's precedence (`unavailable` above `no_captions`), a server-specific wall reads as "video unavailable" — exactly the library-error-mapping fake the classification is meant to avoid; the maintainer could conclude "videos removed" from the one server run.
- **Fix**: `unavailable` only from an OBSERVED player status `ERROR`/`UNPLAYABLE` (InnerTube or the watch page's inline player response); the library error alone → `error` with detail `watch page without player response (status=<n>, host=<final url host>)`; +1 primary test (doc-shaped consent page) → Phase 1 +28 tests, Phase 3 gate delta +35.
- **Decision**: FIXED (plan.md Critical Implementation Details, Phase 1 § 6 primary (11), criteria 1.2/gate deltas, Progress 1.2; plan-brief +28)

### F2 — Archive handling of roadmap F-01 not spelled out

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Overview / missing section
- **Detail**: The plan says only "at archive F-01 becomes `in-progress`, never `done`". `/10x-archive` (SKILL.md, intro) sets the matching roadmap item to `done` AND adds a `## Done` entry; the contract also fixes the Backlog Handoff note text. An archive agent following the skill would violate the contract.
- **Fix**: New `## Archive handling (roadmap)` section: after the skill, in the same archive commit, F-01 `in-progress` in both places, no `## Done` entry, Backlog Handoff Notes = „kod sondy scalony; czeka na uruchomienie na serwerze i zapis wyniku ([human])”, S-03 `blocked`, `[human]` rows stay unchecked; grep check.
- **Decision**: FIXED

### F3 — Exit 137 reported as a timeout

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2 Probe body
- **Detail**: `timeout` returns 137 when it had to SIGKILL, but `docker run` also returns 137 when the container is OOM-killed under `--memory 1g`. The plan prints "timed out after 900 s" for both, misleading the one server run.
- **Fix**: 124 → "timed out after 900 s"; 137 → "killed (exit 137: timeout kill after 900 s or the 1g memory limit)"; both still `docker rm -f ad-ops-probe`, exit 1. Test (5) (rc 124) unchanged.
- **Decision**: FIXED

### F4 — Empty transcript has no named outcome

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details
- **Detail**: Tracks listed but timedtext 200 with an empty body (a known PoToken-era answer) parses to `[]`; the plan's `ok` needs a non-empty transcript, so it fell to a bare `error`.
- **Fix**: detail `empty transcript`; Known risks line. Not pinned by a new test.
- **Decision**: FIXED (text only)

### F5 — Phase 1 is large but finishable

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1
- **Detail**: +28 tests, four modules, live scrubbed recordings, a real Mac run and three deliberate breaks. Heavy, but the modules are small and independent, fixtures are specified exactly and `ai-digest:local` already exists for the yt-dlp recordings; a fresh agent can finish it. Not split.
- **Decision**: ACCEPTED

### F6 — No CPU limit on the shared VPS

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2
- **Detail**: `--memory`/`--pids-limit` but no `--cpus`; the probe is sequential and short. Recorded in Known risks; argv unchanged.
- **Decision**: ACCEPTED

### F7 — Run's own product choices need a human confirmation

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 3 `[human]` row 3.15
- **Detail**: The four probe videos and `deploy/README.md` § 12 as the record place are agent choices (sound vs. PRD/roadmap "kilku prawdziwych filmów"), but no `[human]` row named them.
- **Fix**: Row 3.15 (bullet and Progress title) now asks the maintainer to confirm or change them.
- **Decision**: FIXED

### F8 — Orphaned container on client disconnect

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2
- **Detail**: Without a tty, an ssh disconnect does not signal the root script; the container runs on, bounded by the probe's own limits (~10 min) and removed by `--rm`; a concurrent second call fails on the fixed name (125). Recorded in Known risks.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach sound and server path tightly bounded; one classification leak (library error → `unavailable`) and two completeness gaps fixed in plan.md.
