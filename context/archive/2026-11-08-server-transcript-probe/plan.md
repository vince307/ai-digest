# Server transcript probe (F-01) Implementation Plan

## Overview

Roadmap foundation F-01 asks whether the primary (`youtube-transcript`) and the fallback (`yt-dlp` subtitles) transcript
mechanisms fetch transcripts of a few real videos **from the target server**, with the result recorded (PRD FR-004,
Open Question 2). The run cannot reach the server result itself (contract, Run-specific notes § Change 2): it builds a
runnable probe — an engine command `probe-transcripts` in the existing image, the real body of the allow-listed
`ssh ad-ops probe-transcripts`, the image smoke for it — and the runbook section where the maintainer records the
result. Pulling the new image, re-installing ops, running the probe and recording its output are `[human]` rows. At
archive F-01 becomes `in-progress`, never `done`; S-03 stays `blocked`.

## Current State Analysis

- No transcript code in `src/core/`; `youtube-transcript` is not a dependency; no migration column (research § 3,
  change.md correction 1).
- `src/core/cli.ts` `main` accepts `fetch` and `add-source`; anything else → usage, exit 2. It resolves the root and
  loads `.env` before dispatching. `runFetch(deps: RunFetchDeps)` (`src/core/run-fetch.ts`) is the pattern: injected
  `fetch`, `now`, `out`, `err`, documented exit codes 0/1/2.
- Image (`Dockerfile`): `deps` stage `pnpm install --prod --frozen-lockfile`, so a new prod dependency lands without a
  Dockerfile edit; `yt-dlp_linux` `2026.10.26` pinned by sha256, `/etc/yt-dlp.conf` = `--js-runtimes node`, no
  ffmpeg, `USER node`, entrypoint `tsx src/core/cli.ts`, `COPY src/core` (so a video list in `src/core` ships).
- `scripts/image-smoke.sh` (CI job `image`, workflow `Image`) checks sqlite, yt-dlp version/conf, claude, `fetch`
  exit 2, no secrets/data in the image.
- `deploy/ops/ad-ops-root`: `cmd_probe_transcripts` is a stub (stderr "not available until F-01", exit 1); the
  argument `case` rejects any argument for it with "probe-transcripts arguments are defined in F-01" (exit 2);
  `usage` says "(available from F-01)"; `run` is the single executor (dry-run prints `DRY:` to fd 3); `read_tag`
  returns a sha, `none` or `invalid`; the EXIT trap audits `result exit=<rc>`; `set -euf -o pipefail`.
- `deploy/ops/ad-ops`: `MAX_WORDS=6` with the comment "A command plus up to five video ids (F-01)".
- `deploy/ops/ad-ops.test.ts`: dry-run tests with stubs; the `docker` stub returns `STUB_DOCKER_EXIT` for every
  subcommand; case "probe-transcripts is unavailable (1) without args and rejects args (2)"; no `timeout` stub (macOS
  has no `timeout` in `/usr/bin`).
- `deploy/ops/install-ops.test.sh` (CI job `ops-check`): greps `help` for `probe-transcripts`; no probe call.
- `deploy/README.md` § 8 expects `ssh ad-ops probe-transcripts` → exit 1 "not available until F-01"; § 11 is the last
  section.
- Research (Mac, residential IP, 2026-11-08): `youtube-transcript@1.3.1` 3/3 OK through InnerTube `ANDROID`; yt-dlp in
  `ai-digest:local` writes VTT subtitle-only without ffmpeg, exits 0 also when no subtitles exist; the hardened
  container (`--read-only`, exec-able 256 MB `/tmp` tmpfs, `--cap-drop ALL`, `no-new-privileges`) runs both; a
  non-exec or 64 MB tmpfs breaks yt-dlp.
- Classification trap (research § 1): `YoutubeTranscript.fetchViaInnerTube` swallows every failure and
  `fetchViaWebPage` then throws `YoutubeTranscriptDisabledError` — a datacenter block (`LOGIN_REQUIRED`, 429, captcha)
  would read as "no captions" if classified from the library's error class.
- Baseline (contract): 16 test files / 301 tests at `9b34a36`; this branch adds docs only so far. `deploy/ops/ad-ops.test.ts`
  has 25 tests (`scripts/ci-local.sh --log a866c4793708b4d16f2a70f22a885861cae74f52 gate`).
- No `context/foundation/lessons.md`, so no lesson applies.

## Desired End State

- `pnpm run probe-transcripts` (and `docker run … <image> probe-transcripts`) probes 4 fixed public videos with both
  mechanisms, sequentially, and prints one line per (video, mechanism) plus one summary per mechanism; exit 0 all 8
  pairs `ok`, 1 the probe ran and some pair is not `ok`, 2 usage (an argument was passed). It reads no file, needs no
  secret, writes nothing outside a temp dir it removes.
- `ssh ad-ops probe-transcripts` runs a fixed, hardened `docker run --rm` of `$IMAGE:$APP_TAG` (no mount, no env, no
  caller argument), prints `app_tag=<sha>` first, bounded by `timeout`, and removes the named container on timeout.
- The image smoke proves the module loads, yt-dlp starts under the probe's hardening flags, and the probe runs offline
  (`--network none`) to 8 `result=error` rows and exit 1.
- `deploy/README.md` § 12 "Sonda transkryptów (F-01)" holds the maintainer's steps and an empty results table; § 8 has
  the new expectation. The server result exists only after the `[human]` rows.

### Key Discoveries:

- `youtube-transcript@1.3.1` `TranscriptConfig.fetch` is the single injection point for every request (research § 1);
  `fetchTranscriptFromTracks` refuses a `baseUrl` whose host does not end with `.youtube.com` and, with `lang`,
  requires a track of that `languageCode` (InnerTube `ANDROID` lists only the original-language track).
- yt-dlp exit 0 + `[info] There are no subtitles for the requested languages` means no file; success = a `.vtt` with
  cue text; `ERROR: [youtube] <id>: This video is unavailable` exits 1 (research § 2).
- `ad-ops-root` `run` executes even in dry-run (with stubs on `AD_OPS_TEST_PATH`), so the new body is unit-testable
  exactly like `cmd_status`.

## What We're NOT Doing

- Running `ssh ad-ops probe-transcripts`, re-installing ops, pulling or pushing an image, dispatching `Image`, any
  server contact beyond `ssh ad-ops help|status` (contract; `[human]` rows instead). Never claiming a server result.
- Transcript storage, `transcript_status`, a migration, VTT de-duplication, retries/backoff — S-03's.
- Deciding what happens if both mechanisms fail on the server (author's call; roadmap F-01 Unknowns) — follow-up.
- Caller-chosen video ids (contract: fixed list in the repo, no free-form arguments).
- Lowering `MAX_WORDS` in `deploy/ops/ad-ops` (comment fix only; `ad-ops-root` rejects every argument).
- Editing the PRD or roadmap content beyond the F-01 status this skill sets (`planning`); Open Question 2 and F-01's
  outcome are resolved later through `/10x-prd` and `/10x-roadmap` (`[human]` row).
- UI, E2E, ffmpeg in the image, a Dockerfile change (none expected; if the build proves one necessary, Phase 2 records
  why).

## Implementation Approach

Three vertical phases, each green on its own: (1) the engine probe and its command, test-first on recorded and
doc-shaped fixtures with every network/process seam injected; (2) the image side — smoke checks and a local container
proof from the Mac, driven by the smoke script; (3) the `ad-ops-root` body test-first with dry-run stubs, the
installer container test, the runbook § 8/§ 12, the seam sweep and the `[human]` server checklist. Research proposed 4
phases; its P4 (runbook + human rows) is docs only and changes the truth of § 8 only together with P3's body, so it
is merged into Phase 3.

## Critical Implementation Details

- **Classify from what the injected `fetch` saw, not from the library's error class.** The observing `fetch` wrapper
  records, per request, `status`, the request path, a captcha marker (`g-recaptcha`) on HTML, and for the
  `/youtubei/v1/player` response `playabilityStatus.status`/`reason` and the caption `languageCode`s (read from a
  `clone()`; the library still gets the original body). Precedence: `ok` (non-empty transcript) → `blocked` (any 429
  or 403, captcha, `LOGIN_REQUIRED`, or a reason matching `/confirm you|not a bot|sign in/i`) → `unavailable` (only an
  OBSERVED player status `ERROR`/`UNPLAYABLE` with an "unavailable"/"private" reason, from InnerTube or the watch
  page's inline player response; `YoutubeTranscriptVideoUnavailableError` alone never yields `unavailable`, because
  the library throws it for any watch page without `"playabilityStatus":` — a consent interstitial or a bot wall
  without `g-recaptcha` — so such a page becomes `error` with detail `watch page without player response
  (status=<n>, host=<final response.url host>)`; plan-review F1) →
  `no_captions` (player `OK` with no track in the requested language, `YoutubeTranscriptDisabledError`,
  `YoutubeTranscriptNotAvailableLanguageError`; detail names the languages seen and the word `suspect`, because every
  listed video has captions from a residential IP) → `error` (anything else, incl. network failures and timeouts; a
  resolved but empty transcript with tracks listed gets detail `empty transcript`, plan-review F4).
- **yt-dlp argv, no shell:** `yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs <lang>,<lang>-orig
  --sub-format vtt --no-progress --no-playlist --ignore-no-formats-error --socket-timeout 15 -P <fresh temp dir> -o
  %(id)s.%(ext)s https://www.youtube.com/watch?v=<id>` through `spawn` with an argv array; `/etc/yt-dlp.conf` stays in
  effect (no `--ignore-config`). Precedence: `ok` (a `.vtt` whose text after stripping tags/timings is non-empty) →
  `blocked` (stderr `/Sign in to confirm|not a bot|HTTP Error 429|HTTP Error 403/i`) → `unavailable`
  (`/This video is unavailable|Video unavailable|Private video/`) → `no_captions` (exit 0 with "There are no subtitles
  for the requested languages", or a VTT with no cue text) → `error` (timeout, spawn failure such as ENOENT, any other
  exit; detail = last `ERROR:` line or `exit <code>`). The temp dir is removed in `finally`.
- **Bounds:** per-request timeout 15 s for the primary (`AbortSignal.timeout`, merged with any signal the library
  passes), per-video kill 90 s for yt-dlp (SIGKILL), pause 2 s between videos (not after the last). Worst case stays
  well under the 900 s `timeout` in `ad-ops-root`.
- **Output line contract** (Phase 3's runbook and Phase 2's smoke depend on it): header
  `probe-transcripts: 4 videos x 2 mechanisms`; rows
  `video=<id> lang=<pl|en> mechanism=<youtube-transcript|yt-dlp> result=<ok|blocked|no_captions|unavailable|error> ms=<n>[ chars=<n>][ bytes=<n>][ detail="<…>"]`;
  summaries `summary mechanism=<m> ok=<n> blocked=<n> no_captions=<n> unavailable=<n> error=<n> of=4`. `detail` is one
  line, `"` and control characters replaced, capped at 200 chars, never transcript text.
- **`ad-ops-root` under `set -e`:** capture the container's code as `run timeout … || rc=$?` and finish with
  `exit "$rc"` so the EXIT trap audits the real code. The hardening flags are written in one fixed order on one line in
  both `ad-ops-root` and `scripts/image-smoke.sh`: `--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop
  ALL --security-opt no-new-privileges` (the seam sweep greps for this exact string).

## Phase 1: Engine probe and `probe-transcripts` command, test-first

Driver: tdd
Driver why: no transcript code exists, and every classification rule has an offline fixture test that fails today.
Full e2e in phase gate: no

### Overview

Add `youtube-transcript@1.3.1`, the fixed video list, both mechanism adapters with their classifiers, the report and
exit-code runner, the CLI command and its pnpm script — all with injected network/process seams and recorded fixtures.

### Changes Required:

#### 1. Dependency and script

**File**: `package.json`, `pnpm-lock.yaml`

**Intent**: The primary mechanism is a pinned production dependency (it must land in the image's `--prod` install).

**Contract**: `dependencies."youtube-transcript": "1.3.1"` (exact, no range) via `pnpm add youtube-transcript@1.3.1
--save-exact` (sandbox disabled, `allowed_domains` `registry.npmjs.org`); script
`"probe-transcripts": "tsx src/core/cli.ts probe-transcripts"`.

#### 2. Fixtures (recorded + doc-shaped)

**File**: `src/core/transcripts/recordings/` (new), `src/core/transcripts/doc-shaped-samples.ts` (new)

**Intent**: Offline tests on real response shapes; blocked shapes, which a residential IP cannot record, as builders
marked doc-shaped.

**Contract**: Recorded from the Mac on 2026-11-08-or-later, read-only (`allowed_domains` `www.youtube.com`): the
`player` JSON for `eifcDbiHfFw` (pl, auto) and `jNQXAC9IVRw` (en, manual) reduced to `playabilityStatus.status` and
`captions.playerCaptionsTracklistRenderer.captionTracks[]` (`baseUrl` host kept as `www.youtube.com`, query reduced to
non-identifying params, `languageCode`, `kind`); one `timedtext` XML per video with every text node replaced by
`[scrubbed]`, structure and timings kept. From `ai-digest:local` (sandbox disabled): yt-dlp stderr for ok, "no
subtitles for the requested languages" and an unavailable id; one VTT with cue text scrubbed, inline `<00:00:…><c>`
tags kept. `doc-shaped-samples.ts` header states the recording date, the scrub rule and that its builders
(`LOGIN_REQUIRED` player, 429 response, `g-recaptcha` watch page, yt-dlp "Sign in to confirm you're not a bot" and
"HTTP Error 429" stderr) come from the reports cited in `research.md` § 1, not from recordings.

#### 3. Probe videos

**File**: `src/core/transcripts/probe-videos.ts` (new)

**Intent**: The one place the fixed list lives; ships in the image, so the server passes no argument.

**Contract**: `export const PROBE_VIDEOS: readonly { id: string; lang: "pl" | "en" }[]` =
`eifcDbiHfFw` pl, `Vce4cD_5XW0` pl, `TFCDWrEBaFM` en, `jNQXAC9IVRw` en (original language per video, research § 7).

#### 4. Mechanism adapters

**File**: `src/core/transcripts/primary.ts`, `src/core/transcripts/fallback.ts` (new)

**Intent**: Each adapter turns one (video, lang) into a `ProbeResult`, classifying per Critical Implementation Details.

**Contract**: `type ProbeClass = "ok" | "blocked" | "no_captions" | "unavailable" | "error"`;
`interface ProbeResult { result: ProbeClass; ms: number; chars?: number; bytes?: number; detail?: string }`.
`probePrimary(video, deps: { fetch: typeof fetch; now: () => number; timeoutMs?: number }): Promise<ProbeResult>` —
calls `YoutubeTranscript.fetchTranscript(id, { lang, fetch: observingFetch })`; `chars` = summed segment text length.
`probeFallback(video, deps: { runYtDlp: (args: string[], opts: { timeoutMs: number }) => Promise<{ code: number | null; stderr: string; timedOut: boolean; spawnError?: string }>; mkdtemp: () => Promise<string>; rm: (dir: string) => Promise<void>; readDir/readFile; now })`
— builds the argv above, reads the newest `.vtt` in the temp dir; exported pure helper `vttText(vtt: string): string`
strips the header, cue timings and inline tags. `defaultRunYtDlp` uses `child_process.spawn("yt-dlp", args)` with no
shell and kills with SIGKILL at `timeoutMs`.

#### 5. Runner and CLI

**File**: `src/core/run-probe-transcripts.ts` (new), `src/core/cli.ts`

**Intent**: Sequential probe of the list with the output and exit-code contract; the CLI dispatches it before
resolving the root or loading `.env`, so it reads no file and needs no secret.

**Contract**: `runProbeTranscripts(deps: { videos; primary; fallback; sleep: (ms: number) => Promise<void>; out; err }, args: string[]): Promise<number>`
— any argument → usage on `err`, exit 2; per video: primary then fallback; an adapter that throws becomes an `error`
row and the run continues; 0/1 per the contract above. `defaultRunProbeTranscriptsDeps()` wires the real adapters.
`cli.ts`: `probe-transcripts` accepted (usage text `fetch | add-source <url> | probe-transcripts`), handled first with
`process.argv.slice(3)`.

#### 6. Tests (red first)

**File**: `src/core/transcripts/primary.test.ts`, `src/core/transcripts/fallback.test.ts`,
`src/core/run-probe-transcripts.test.ts` (new)

**Intent**: Pin each class and the trap before the code exists.

**Contract** (+28 tests, +3 files):
- primary (11): recorded pl auto → `ok` with `chars` = fixture text length; recorded en manual → `ok`; doc-shaped
  player 200 `LOGIN_REQUIRED` then a watch page without tracks → `blocked` (not `no_captions`), detail names
  `LOGIN_REQUIRED`; 429 on player and watch page → `blocked`; `g-recaptcha` watch page → `blocked`; player `OK` with
  no tracks → `no_captions`, detail contains `suspect`; tracks only `de` for `lang` en → `no_captions`, detail lists
  `de`; player `ERROR` "This video is unavailable" → `unavailable`; fetch rejects → `error`, detail one line ≤ 200;
  never-resolving fetch with `timeoutMs` 50 → `error` naming the timeout; InnerTube 200 `OK` without tracks, then a
  doc-shaped consent page (final URL host `consent.youtube.com`, no `"playabilityStatus":`, library throws
  `YoutubeTranscriptVideoUnavailableError`) → `error` (not `unavailable`), detail names the status and that host
  (plan-review F1).
- fallback (10): recorded VTT written by a fake runner, exit 0 → `ok` with `chars` > 0 and `bytes` = file size, and
  the exact argv; recorded no-subs stderr → `no_captions`; recorded unavailable stderr → `unavailable`; doc-shaped
  "Sign in to confirm you're not a bot" → `blocked`; "HTTP Error 429" → `blocked`; `timedOut` → `error` "timeout";
  `spawnError` ENOENT → `error` naming yt-dlp; VTT without cue text → `no_captions`; temp dir removed also when the
  runner throws; `vttText` strips `<00:00:28.800><c>` tags and timings.
- runner (7): all ok → exit 0, header, 8 rows in list order (primary before fallback), summaries `ok=4 … of=4`; one
  blocked pair → exit 1 and counts; detail with `"` and a newline is sanitised to one quoted line; `sleep` called 3
  times with 2000; a throwing adapter → `error` row, run continues, exit 1; `PROBE_VIDEOS` has 4 unique ids matching
  `^[A-Za-z0-9_-]{11}$`, langs pl/en; any argument → exit 2, nothing probed.

#### 7. Agent docs

**File**: `AGENTS.md`

**Intent**: The new command and folder are discoverable.

**Contract**: Commands: `pnpm run probe-transcripts`: probe both transcript mechanisms on the fixed videos (exit 0 all
ok, 1 some pair not ok, 2 usage); no secret, no `sources.yaml`. Project Structure `src/core/` list gains
`run-probe-transcripts.ts`, `transcripts/` (probe).

### Success Criteria:

#### Automated Verification:

- Red first: with only the fixtures and tests in place, `node_modules/.bin/vitest run src/core/transcripts src/core/run-probe-transcripts.test.ts` (sandbox disabled) fails on the missing modules/behaviour; every other test file passes
- Green: the same command passes 28 tests in 3 files
- Dependency pinned: `node -e "const p=require('./package.json');process.exit(p.dependencies['youtube-transcript']==='1.3.1'?0:1)"` exits 0 and `pnpm install --frozen-lockfile --offline` (sandbox disabled) succeeds
- Local real run on the Mac host (sandbox disabled or `allowed_domains` `www.youtube.com`, `NODE_USE_ENV_PROXY=1` inside the sandbox): `pnpm run probe-transcripts` prints the header, 8 rows and 2 summaries; the 4 `youtube-transcript` rows are `ok`; the 4 `yt-dlp` rows are `error` naming yt-dlp not found (not installed on the Mac); exit 1. Quoted in the handoff as Mac evidence, never as a server result
- Deliberate break + meta-check: (a) classify the primary from the library's error class only (drop the observation precedence) → the `LOGIN_REQUIRED` test goes red while the 429 test may stay green; (b) treat yt-dlp exit 0 as `ok` without a `.vtt` → the no-subs test goes red; (c) let `detail` carry a raw newline → the sanitising test goes red. Each restored; handoff records that (a) proves the trap fix, not merely a `blocked` mapping
- `rule files`: `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS (AGENTS.md paths exist)
- Scope: `git diff main --stat` lists only `package.json`, `pnpm-lock.yaml`, `AGENTS.md`, `src/core/cli.ts`, `src/core/run-probe-transcripts*.ts`, `src/core/transcripts/**` and `context/changes/server-transcript-probe/` (plus the roadmap status from planning)
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 301 tests in 16 files + delta +28 tests, +3 files); `pnpm build`

#### Manual Verification:

- [reviewer] Read `primary.ts` classification against `research.md` § 1: a `LOGIN_REQUIRED`/429/403/captcha observation outranks the library's "disabled" error, `no_captions` carries `suspect`, and no transcript text can reach `detail`

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. No server contact.

---

## Phase 2: Image smoke and local container proof

Driver: impl
Driver why: the image already carries the dependency through the `--prod` install; the work is smoke checks, and the smoke script itself (not a unit test) is what fails first.
Full e2e in phase gate: no

### Overview

Prove in the built `linux/amd64` image that the probe loads, that yt-dlp starts under the exact hardening flags
`ad-ops-root` will use, and that the probe runs offline to a deterministic result; then run it once for real from the
Mac.

### Changes Required:

#### 1. Smoke checks

**File**: `scripts/image-smoke.sh`

**Intent**: CI (`image` job, workflow `Image`) catches a missing module, a broken command dispatch or hardening flags
that break yt-dlp — without ever reaching YouTube.

**Contract**: three new checks before `ALL PASSED`, each printing one `PASS:` line:
- `PASS: youtube-transcript loads` — `docker run --rm --entrypoint node -w /app "$img" -e "import('youtube-transcript').then(m=>{if(!m.YoutubeTranscript)process.exit(1)})"`.
- `PASS: yt-dlp starts under the probe hardening flags` — `docker run --rm --network none --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --entrypoint yt-dlp "$img" --version` prints `2026.10.26`.
- `PASS: probe-transcripts offline: 8 error rows, exit 1` — the same flags without `--entrypoint`, command
  `probe-transcripts`: exit 1, exactly 8 lines matching `^video=[A-Za-z0-9_-]{11} lang=(pl|en) mechanism=(youtube-transcript|yt-dlp) result=error `, and both lines `summary mechanism=… ok=0 blocked=0 no_captions=0 unavailable=0 error=4 of=4`.
The script header gains one line naming the probe checks.

#### 2. Image

**File**: `Dockerfile` (expected unchanged)

**Intent**: Confirm no change is needed; if the build or smoke proves one necessary, make the smallest change and
record why in the handoff.

**Contract**: `git diff main -- Dockerfile` empty unless justified.

### Success Criteria:

#### Automated Verification:

- Image builds: `docker build --platform linux/amd64 -t ai-digest:local .` (sandbox disabled) exits 0
- Smoke: `scripts/image-smoke.sh ai-digest:local` (sandbox disabled) prints the three new `PASS:` lines and `ALL PASSED`
- Local container proof from the Mac (sandbox disabled, read-only, never a server claim): `docker run --rm --name ad-ops-probe-local --pull never --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --memory 1g --pids-limit 256 ai-digest:local probe-transcripts` prints 8 rows and 2 summaries; expected 8 `ok` and exit 0; any non-`ok` row is quoted and explained in the handoff (this also verifies `--ignore-no-formats-error` does not stop subtitle download)
- Deliberate break + meta-check: (a) drop `exec` from the smoke's tmpfs options → the yt-dlp hardening check FAILs (exit 127, shared libraries), restore; (b) make `cli.ts` reject `probe-transcripts` → the offline probe check FAILs on exit 2, restore. Handoff records that (a) proves the flags matter to yt-dlp, while equality of the smoke's flags with `ad-ops-root`'s is proven only by the Phase 3 seam sweep
- Scope: `git diff main --stat` adds only `scripts/image-smoke.sh` (and `Dockerfile` only if justified) to Phase 1's list
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 301 tests in 16 files + delta +28 tests, +3 files); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has lines matching `^PASS: youtube-transcript loads$`, `^PASS: yt-dlp starts under the probe hardening flags$` and `^PASS: probe-transcripts offline: 8 error rows, exit 1$`, followed by `ALL PASSED` — the same line kind seen as `PASS: fetch exits 2 with the YOUTUBE_API_KEY message` in `scripts/ci-local.sh --log a866c4793708b4d16f2a70f22a885861cae74f52 image`

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. No GHCR push, no
`docker login`, no `gh workflow run`.

---

## Phase 3: `ad-ops-root` probe body, runbook § 12 and seam sweep, test-first

Driver: tdd
Driver why: the stub still answers "not available until F-01", and dry-run tests with a split docker stub and a `timeout` stub fail on every new behaviour today.
Full e2e in phase gate: no

### Overview

Replace the stub with the fixed hardened `docker run`, prove it in dry-run and in the installer container, document the
maintainer's steps and the results table, sweep the seams, and list the server steps as `[human]` rows.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-ops.test.ts`

**Intent**: Pin the exact argv and every exit path before changing the script.

**Contract**: `docker` stub: `run` subcommand exits `STUB_DOCKER_RUN_EXIT` (default 0), every other subcommand
`STUB_DOCKER_EXIT` (unchanged for `status`); new `timeout` stub logs `TIMEOUT $*`, exits `STUB_TIMEOUT_EXIT` when set,
otherwise drops its two options and `exec`s the rest. Replace "probe-transcripts is unavailable (1) without args and
rejects args (2)" with (+7 net, 25 → 32 tests): (1) valid tag, image present → exit 0, stdout starts `app_tag=<SHA>\n`,
stderr has `DRY: docker image inspect …` and exactly
`DRY: timeout --kill-after=10 900 docker run --rm --name ad-ops-probe --pull never --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --memory 1g --pids-limit 256 ghcr.io/vince307/ai-digest:<SHA> probe-transcripts`
after removing the `\` that `run`'s `printf %q` inserts (bash 3.2 prints `rw\,exec\,…`; the set of escaped characters
may differ in the CI container's bash 5, so compare unescaped), and no `-v`, `--env-file`, `-e`, `--privileged`, `--network host`; (2)
`STUB_DOCKER_RUN_EXIT=1` → exit 1, no "timed out"; (3) `it.each` no `deploy.env` / invalid tag → exit 1, stderr names
`APP_TAG` and `deploy/README.md § 6`, stub log has no `DOCKER`; (4) `STUB_DOCKER_EXIT=1` (inspect fails) → exit 1,
"not present", no `docker run`; (5) `STUB_TIMEOUT_EXIT=124` → exit 1, stderr "timed out after 900 s", `DRY: docker rm
-f ad-ops-probe`; (6) `STUB_DOCKER_RUN_EXIT=125` → exit 1, stderr names `125`; (7) `probe-transcripts abc` → exit 2,
message without "defined in F-01"; `help` no longer contains "available from F-01" (extend the help test). The (3)
`it.each` counts as two tests.

#### 2. Probe body

**File**: `deploy/ops/ad-ops-root` (`cmd_probe_transcripts`, `usage`, argument `case`)

**Intent**: The allow-listed command runs the fixed probe in the deployed image, read-only on the host, bounded in time.

**Contract**: `tag="$(read_tag APP_TAG)"`; `none`/`invalid` → `echo "probe-transcripts: no valid APP_TAG in
$APP_DIR/deploy.env (deploy/README.md § 6)" >&2; exit 1`. `run docker image inspect --format '{{.Id}}' "$IMAGE:$tag"
>/dev/null 2>&1` fails → "image $IMAGE:$tag not present; pull it (deploy/README.md § 6)", exit 1. `echo
"app_tag=$tag"`, then `run timeout --kill-after=10 900 docker run --rm --name ad-ops-probe --pull never <hardening
flags> --memory 1g --pids-limit 256 "$IMAGE:$tag" probe-transcripts || rc=$?`. rc 0/1 → `exit "$rc"`; rc 124 or 137 →
`run docker rm -f ad-ops-probe >/dev/null 2>&1 || true`, then for 124 "probe-transcripts: timed out after 900 s", for
137 "probe-transcripts: killed (exit 137: timeout kill after 900 s or the 1g memory limit)" — 137 is ambiguous
between `timeout`'s SIGKILL and an OOM kill of the container (plan-review F3) — exit 1; any other
rc → "probe-transcripts: container exited $rc", exit 1. `usage` line: `probe-transcripts    transcript probe: fixed
videos, both mechanisms`; argument rejection message: `probe-transcripts takes no arguments`.

#### 3. Shim comment

**File**: `deploy/ops/ad-ops`

**Intent**: The `MAX_WORDS` comment no longer promises video ids.

**Contract**: comment says it is an upper bound on words and that `ad-ops-root` rejects arguments; value stays 6.

#### 4. Installer container test

**File**: `deploy/ops/install-ops.test.sh`

**Intent**: Prove the forced command → sudo → new body path on a fresh install, without Docker in the container.

**Contract**: after the status checks, `as_ops probe-transcripts` (no `deploy.env`) → exit 1, output contains `no
valid APP_TAG`, no `DRY:`; then `pass "probe-transcripts without APP_TAG exits 1 before docker"`.

#### 5. Runbook

**File**: `deploy/README.md` (§ 8 probe line, new § 12; Polish, tool names English)

**Intent**: The maintainer's steps and the one tracked place where the server result is recorded.

**Contract**: § 8: `ssh ad-ops probe-transcripts    # sonda transkryptów, zob. § 12 (bez APP_TAG: kod 1)`. § 12
"Sonda transkryptów (F-01)": what it probes (4 fixed videos, both mechanisms, no mount, no secret, hardened container,
900 s limit), the output line contract and classes (`ok`, `blocked`, `no_captions`, `unavailable`, `error`) and exit
codes (0 all ok, 1 some pair not ok or the container failed, 2 rejected); steps: (1) `gh workflow run Image --ref
main` on the merged `main`; (2) pull + `APP_TAG` (§ 6); (3) re-install ops (§ 3); (4) `ssh ad-ops probe-transcripts`
from the Mac, then `echo "exit=$?"`; (5) record in the table, then resolve PRD Open Question 2 through `/10x-prd` and
roadmap F-01 through `/10x-roadmap`. Table "Wyniki" with columns Data | `app_tag` | Kod wyjścia | Podstawowy
(`youtube-transcript`) | Zapasowy (`yt-dlp`) | Wniosek, one placeholder row "— (czeka na pierwszy przebieg)", and
"paste the full output in a code block under the table". A note that a result from the Mac is not a server result.

#### 6. Follow-ups

**File**: `context/changes/server-transcript-probe/follow-ups/review-fixes.md` (new)

**Intent**: Carry what this change deliberately leaves open.

**Contract**: entries with `Trigger:` lines: (1) both mechanisms blocked on the server — options from `research.md`
Open Question 2 (Trigger: the § 12 result shows `blocked` for both); (2) VTT de-duplication, transcript storage,
`youtube-transcript-plus` as replacement if 1.3.1 breaks (Trigger: S-03); (3) `vps-agent-ops` #2 status: ffmpeg
answered (not needed), `--js-runtimes node` from the server answered only by the § 12 run (Trigger: § 12 result).

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changes, `node_modules/.bin/vitest run deploy/ops/ad-ops.test.ts` (sandbox disabled) fails the new probe tests and the extended help test; the shim and status tests pass
- Green: `node_modules/.bin/vitest run deploy/ops/ad-ops.test.ts` passes 32 tests
- Shell lint: `/bin/bash -n deploy/ops/ad-ops-root` exits 0 and `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (sandbox disabled) prints nothing
- Installer container test: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (sandbox disabled) prints `PASS: probe-transcripts without APP_TAG exits 1 before docker` and `ALL PASSED`
- Deliberate break + meta-check: (a) add `-v /opt/ai-digest/root:/srv/ai-digest` to the `docker run` → test (1) goes red (exact argv, not `toContain`); (b) drop the `docker rm -f` in the timeout branch → test (5) goes red; (c) remove the tag check → test (3) goes red and the installer test fails. Each restored; handoff records that (a) proves the argv is pinned in full, so a mount or env file cannot slip in unseen
- Seam sweep: `rg -n "not available until F-01|available from F-01|defined in F-01|five video ids" deploy scripts src AGENTS.md` prints nothing; `rg -c -F -- "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges" deploy/ops/ad-ops-root scripts/image-smoke.sh deploy/README.md` counts ≥ 1 in each of the first two; `rg -l "eifcDbiHfFw" src/core --glob '!**/*.test.ts' --glob '!**/recordings/**'` lists only `src/core/transcripts/probe-videos.ts`; every class name `ok|blocked|no_captions|unavailable|error` and both mechanism names appear in `deploy/README.md` § 12 and in `src/core/transcripts/`; `follow-ups/review-fixes.md` exists with three `Trigger:` lines
- Scope: `git diff main --stat` adds only `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`, `deploy/README.md` and the change dir to the Phase 1–2 list
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 301 tests in 16 files + delta +35 tests, +3 files); `pnpm build`

#### Manual Verification:

- [reviewer] Read `cmd_probe_transcripts`, the `usage`/argument `case`, `deploy/README.md` § 8 and § 12 together: no caller input reaches `docker`, no mount/env/secret, `--pull never`, the timeout branch removes the named container, exit codes match § 12
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> ops-check` has a line `PASS: probe-transcripts without APP_TAG exits 1 before docker` before `ALL PASSED` — the same line kind seen as `PASS: forced command reaches ad-ops-root through sudo; rejections hold` in `scripts/ci-local.sh --log a866c4793708b4d16f2a70f22a885861cae74f52 ops-check`
- [human] After merge: dispatch `Image` on merged `main` (`gh workflow run Image --ref main`) and note the pushed sha
- [human] Server, as root: pull `ghcr.io/vince307/ai-digest:<sha>` and set `APP_TAG` in `/opt/ai-digest/deploy.env` (`deploy/README.md` § 6)
- [human] Server: re-install ops from merged `main` (`deploy/README.md` § 3) so `ad-ops-root` carries the probe body
- [human] Mac: `ssh ad-ops probe-transcripts` and `echo "exit=$?"`; record date, `app_tag`, exit code, per-mechanism verdict and the full output in `deploy/README.md` § 12 "Wyniki" (docs PR)
- [human] Resolve PRD Open Question 2 through `/10x-prd` and roadmap F-01 (→ `done`) and S-03's unblock through `/10x-roadmap`, both pointing at § 12; act on follow-up (1) if both mechanisms are `blocked`; confirm or change the run's own choices (the four probe videos in `probe-videos.ts`, § 12 as the record place)

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. The run never calls
`ssh ad-ops probe-transcripts`; the `[human]` rows are the maintainer's checklist after the merge.

---

## Testing Strategy

### Unit Tests:

- `src/core/transcripts/primary.test.ts`, `fallback.test.ts`, `src/core/run-probe-transcripts.test.ts`: every class
  per mechanism on recorded (scrubbed) and doc-shaped fixtures, the `LOGIN_REQUIRED` trap, timeouts, spawn failure,
  temp-dir cleanup, output sanitising, exit codes, the fixed list.
- `deploy/ops/ad-ops.test.ts`: exact hardened argv, tag/image/timeout/other-rc paths, argument rejection, help text.

### Integration Tests:

- `scripts/image-smoke.sh` (CI `image`): module load, yt-dlp under the hardening flags, offline probe run.
- `deploy/ops/install-ops.test.sh` (CI `ops-check`): forced command → sudo → probe body on a fresh install.

### Manual Testing Steps:

1. Phase 1/2 agents: real runs from the Mac (host and container), quoted as Mac evidence.
2. Maintainer: the five `[human]` rows of Phase 3.

## Performance Considerations

Sequential probe with a 2 s pause: 4 videos × (primary < 1 s + yt-dlp ~5–10 s) ≈ under a minute normally; bounded by
15 s per primary request, 90 s per yt-dlp call and 900 s for the whole container. The image smoke adds three short
containers (offline probe fails fast on DNS).

## Migration Notes

None: no schema, no data. Rollback = revert the merge and re-install ops (the stub returns).

## Archive handling (roadmap)

Contract § Change 2 overrides `/10x-archive`'s default (its SKILL.md sets the matching roadmap item to `done` and adds
a `## Done` entry). After the archive skill runs, in the same `chore(archive): zamknij server-transcript-probe`
commit, `context/foundation/roadmap.md` must show: F-01 `Status: in-progress` in both the `## At a glance` row and
the `### F-01` body (never `done`); no F-01 entry under `## Done` (remove it if the skill added one); the
`## Backlog Handoff` F-01 row's Notes = „kod sondy scalony; czeka na uruchomienie na serwerze i zapis wyniku
([human])”; S-03 stays `blocked` in both places. Phase 3's `[human]` rows 3.11–3.15 stay unchecked at archive (the
skill only warns); F-01 becomes `done` only through row 3.15 (`/10x-roadmap`) after § 12 holds a server result.
Check: `grep -n "F-01" context/foundation/roadmap.md` shows `in-progress` and no `done` for F-01.

## References

- Change: `context/changes/server-transcript-probe/change.md`
- Research: `context/changes/server-transcript-probe/research.md` (§§ 1–9, Open Questions)
- Contract: `context/runs/2026-11-08-pending-f01/agent-contract.md` § Change 2
- Format examples: `context/archive/2026-11-08-ci-local-pending-recovery/plan.md`,
  `context/archive/2026-11-08-vps-agent-ops/plan.md`
- Follow-up source: `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` #2
- Code: `src/core/cli.ts` `main`; `src/core/run-fetch.ts` `RunFetchDeps`, `runFetch`;
  `src/core/youtube/doc-shaped-samples.ts` (fixture convention); `deploy/ops/ad-ops-root` `cmd_probe_transcripts`,
  `run`, `read_tag`, `usage`; `deploy/ops/ad-ops` `MAX_WORDS`; `deploy/ops/ad-ops.test.ts` `describe("ad-ops-root")`;
  `deploy/ops/install-ops.test.sh` `as_ops`; `scripts/image-smoke.sh`; `deploy/README.md` §§ 3, 6, 8

## Known risks

- **The library breaks before the maintainer runs the probe** (unofficial API): then the probe reports `error`/
  `no_captions` for the primary from the server and the Mac alike; the Mac comparison in Phase 1/2 distinguishes a
  library break from a server block. Replacement candidate in follow-up (2).
- **Silent datacenter answer** (player `OK`, captions omitted): reported for some IPs; reads as `no_captions` with
  `suspect` — the § 12 note tells the maintainer that `suspect` on captioned videos means a likely block.
- **Probe videos removed** later: `unavailable` keeps that apart from a block; the list is one file.
- **`--ignore-no-formats-error`** is unverified against a server answer with no formats; it only lets yt-dlp continue
  to subtitles, and the block patterns are matched before any format step.

- **InnerTube silently empty / timedtext empty** (PoToken-style answers): reported as `error` `empty transcript`
  or `no_captions` `suspect`, not as a block; the § 12 note tells the maintainer to compare with the Mac rows.
- **Orphaned probe container** if the ssh client disconnects mid-run (no tty, so no SIGHUP): `--rm` and the probe's
  own bounds (15 s per request, 90 s per yt-dlp call) end it within ~10 minutes; a second call meanwhile fails on the
  fixed name (docker exit 125 → "container exited 125").
- **No `--cpus` limit**: the probe is sequential and short; `--memory 1g --pids-limit 256` bound it on the shared VPS
  (plan-review F6).

## Autonomous decisions

- **Three phases, research's P3 and P4 merged.** Rejected: four phases (P4 docs-only would be thin and § 8's truth
  changes only with the new body). Would change it: plan review finding Phase 3 too large for one red→green loop.
- **Result record place: `deploy/README.md` § 12 "Wyniki" table** (research recommendation). Rejected: a file in the
  change dir (archived before the maintainer runs the probe), direct PRD/roadmap edits (skill-owned), a new
  `context/evidence/`. Would change it: the maintainer preferring another tracked location.
- **Classification from observed responses, precedence ok → blocked → unavailable → no_captions → error.** Why: the
  library's own error hides a block as "disabled" (research § 1). Would change it: a library version that surfaces
  `playabilityStatus` itself.
- **`--ignore-no-formats-error` added** to the yt-dlp call. Rejected: leaving it out until a server shows the need
  (the maintainer's only run would then be wasted). Why: harmless for subtitle-only and verified in Phase 2's local
  run. Would change it: Phase 2 showing it changes the subtitle outcome.
- **CLI dispatches `probe-transcripts` before root/`.env`.** Why: no file read, no secret in the process. Would change
  it: the probe needing configuration.
- **`ad-ops-root` exit mapping**: 0/1 passed through, timeout (124/137) → `docker rm -f ad-ops-probe` + exit 1, any
  other code → exit 1 with the code named; fixed container name, no pre-emptive `rm -f` (a running probe must not be
  killed by a second call). Would change it: the maintainer wanting distinct codes for infrastructure failures.
- **Limits**: 900 s total, 15 s per primary request, 90 s per yt-dlp call, 2 s pause, `--memory 1g --pids-limit 256`.
  Why: research measured < 10 s per video; headroom without letting a hang hold the server. Would change it: the server
  run timing out.
- **`MAX_WORDS` comment only.** Rejected: lowering it (changes shim tests and the § 8 rejection path; root already
  rejects arguments). Would change it: a security review asking for defence in depth at the shim.
- **Offline image smoke** (`--network none`, 8 `error` rows) plus a hardened `yt-dlp --version`. Why: CI must never
  reach YouTube; the separate yt-dlp check is what proves the tmpfs flags (offline rows are `error` either way). Would
  change it: nothing in this change.
- **Probe output keys in English** (operator text like the other CLI messages); runbook § 12 in Polish. Would change
  it: the output becoming user-facing.
- **Roadmap F-01 → `planning` committed with this plan** (contract override of the skill's "do not commit"); archive
  sets `in-progress`, never `done`; S-03 stays `blocked`.
- **No decision against the PRD's literal text**: FR-004's "checked on the target server" is kept and routed to the
  `[human]` rows.
- **No subagents, no questions**: research answered every codebase question; decisions above replace the interview
  (unattended run). Would change it: an interactive session.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine probe and probe-transcripts command, test-first

#### Automated

- [x] 1.1 Red first: new transcript and runner tests fail; every other test file passes — 6ae268a
- [x] 1.2 Green: transcript and runner tests pass (28 tests in 3 files) — 6ae268a
- [x] 1.3 Dependency pinned: youtube-transcript exactly 1.3.1, frozen offline install succeeds — 6ae268a
- [x] 1.4 Local real run on the Mac host: 4 youtube-transcript rows ok, 4 yt-dlp rows error (not installed), exit 1, quoted as Mac evidence — 6ae268a
- [x] 1.5 Deliberate break + meta-check: error-class-only classification, exit-0-as-ok, raw newline in detail each go red and are restored — 6ae268a
- [x] 1.6 Rule files: validate-rule-files.sh PASS — 6ae268a
- [x] 1.7 Scope: diff limited to package files, AGENTS.md, cli.ts, the probe modules and the change dir — 6ae268a
- [x] 1.8 Local gate green in contract order (baseline 301/16 + delta) — 6ae268a

#### Manual

- [x] 1.9 [reviewer] Primary classification puts observed blocks above the library's disabled error; no transcript text in detail — 7c5936a (impl-review)

### Phase 2: Image smoke and local container proof

#### Automated

- [x] 2.1 Image builds for linux/amd64 — e0286a5
- [x] 2.2 Smoke: three new PASS lines and ALL PASSED — e0286a5
- [x] 2.3 Local container proof from the Mac: 8 rows, 2 summaries, non-ok rows explained, never a server claim — e0286a5
- [x] 2.4 Deliberate break + meta-check: non-exec tmpfs and a broken dispatch each FAIL the smoke and are restored — e0286a5
- [x] 2.5 Scope: only image-smoke.sh (and a justified Dockerfile change) added — e0286a5
- [x] 2.6 Local gate green in contract order (baseline 301/16 + delta) — e0286a5

#### Manual

- [x] 2.7 [reviewer] (CI at ship) image job log shows the three new PASS lines before ALL PASSED — CI ci-local@de628ec

### Phase 3: ad-ops-root probe body, runbook § 12 and seam sweep, test-first

#### Automated

- [x] 3.1 Red first: new probe tests and the extended help test fail; shim and status tests pass — 9bf5920
- [x] 3.2 Green: deploy/ops/ad-ops.test.ts passes 32 tests — 9bf5920
- [x] 3.3 Shell lint: bash -n and shellcheck v0.11.0 clean — 9bf5920
- [x] 3.4 Installer container test prints the new probe PASS line and ALL PASSED — 9bf5920
- [x] 3.5 Deliberate break + meta-check: added mount, missing rm -f, missing tag check each go red and are restored — 9bf5920
- [x] 3.6 Seam sweep: no stale F-01 wording, identical hardening flags, one video list, classes in runbook and code, follow-ups with three Trigger lines — 9bf5920
- [x] 3.7 Scope: diff adds only the ops scripts, their tests, the runbook and the change dir — 9bf5920
- [x] 3.8 Local gate green in contract order (baseline 301/16 + delta) — 9bf5920

#### Manual

- [x] 3.9 [reviewer] cmd_probe_transcripts, usage and runbook § 8/§ 12 agree; no caller input, mount or secret reaches docker — 7c5936a (impl-review)
- [x] 3.10 [reviewer] (CI at ship) ops-check log shows the probe-transcripts without APP_TAG PASS line — CI ci-local@de628ec
- [x] 3.11 [human] Dispatch Image on merged main and note the sha — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-09 z serwera, app_tag 2853e38 = merge PR #16; PRD Open Question 2 rozstrzygnięte; F-01 done w roadmapie; PR #18), zamknięte 2026-11-11
- [x] 3.12 [human] Server: pull the new image and set APP_TAG — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-09 z serwera, app_tag 2853e38 = merge PR #16; PRD Open Question 2 rozstrzygnięte; F-01 done w roadmapie; PR #18), zamknięte 2026-11-11
- [x] 3.13 [human] Server: re-install ops from merged main — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-09 z serwera, app_tag 2853e38 = merge PR #16; PRD Open Question 2 rozstrzygnięte; F-01 done w roadmapie; PR #18), zamknięte 2026-11-11
- [x] 3.14 [human] Mac: run ssh ad-ops probe-transcripts and record the result in deploy/README.md § 12 — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-09 z serwera, app_tag 2853e38 = merge PR #16; PRD Open Question 2 rozstrzygnięte; F-01 done w roadmapie; PR #18), zamknięte 2026-11-11
- [x] 3.15 [human] Resolve PRD Open Question 2 and roadmap F-01 / S-03 through their skills, pointing at § 12; confirm the probe videos and record place — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-09 z serwera, app_tag 2853e38 = merge PR #16; PRD Open Question 2 rozstrzygnięte; F-01 done w roadmapie; PR #18), zamknięte 2026-11-11
