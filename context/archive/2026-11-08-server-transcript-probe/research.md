---
date: 2026-11-08T23:36:39+01:00
researcher: Claude (autonomous run 2026-11-08-pending-f01, /10x-research step)
git_commit: 4a597a576237d5b2ad372a029bcf65851b4fca54
branch: feat/server-transcript-probe
repository: ai-digest
topic: "F-01 server-transcript-probe: mechanisms, server execution, output, result record, probe videos, ops/test changes, phase shape"
tags: [research, transcripts, youtube-transcript, yt-dlp, ad-ops, docker, image-smoke, runbook]
status: complete
last_updated: 2026-11-08
last_updated_by: Claude (autonomous run 2026-11-08-pending-f01)
---

# Research: server transcript probe (F-01)

**Date**: 2026-11-08T23:36:39+01:00
**Researcher**: Claude (autonomous run `2026-11-08-pending-f01`)
**Git Commit**: `4a597a5`
**Branch**: `feat/server-transcript-probe`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (roadmap corrections 1–9, follow-up `2026-11-08-vps-agent-ops` #2) and the run contract (Run-specific notes § Change 2), since the step runs unattended:

1. Primary mechanism: is `youtube-transcript` (plan § 2) usable today, or is a maintained alternative better; current version, how it fetches, known behaviour from server IPs.
2. Fallback: yt-dlp subtitles-only flags, auto vs manual subs, pl/en, whether ffmpeg is needed, `--js-runtimes node`.
3. How the probe runs on the server: `docker run --rm` of the `APP_TAG` image through `ad-ops-root`, minimal surface, timeouts, no secrets.
4. Probe output and exit codes, per mechanism per video (ok / blocked / no captions / error).
5. Where the maintainer records the result.
6. Which real public videos to probe (verified live, read-only); offline tests on recorded fixtures.
7. Local proof from the Mac of both mechanisms.
8. What changes in `ad-ops-root`, its tests, `install-ops.test.sh` and `scripts/image-smoke.sh`.
9. Phase shape for `/10x-plan`.

Out of scope (contract): any server contact beyond `ssh ad-ops help|status`, image push, ops re-install; the answer to "what if both fail on the server" (author's call, roadmap F-01 Unknowns).

## Summary

- **Primary: keep `youtube-transcript`, pin `1.3.1`** (latest on the registry, published 2026-04-25, MIT, zero dependencies, `engines.node >=18`). It first POSTs to the InnerTube `player` endpoint as the `ANDROID` client, then downloads the listed caption track from `/api/timedtext`; only if the InnerTube step yields nothing does it scrape the watch page. It accepts an injected `fetch` (`TranscriptConfig.fetch`), which makes offline tests and request-level observation possible. **Local proof (Mac, residential IP, 2026-11-08): 3/3 videos OK** (pl auto 104 668 chars, en auto 48 420, en manual 212), each in < 1 s, through the InnerTube path.
- **Classification trap:** `YoutubeTranscript.fetchViaInnerTube` swallows every failure (`catch { return undefined; }`, also on `!resp.ok`) and falls through to `fetchViaWebPage`, which throws `YoutubeTranscriptDisabledError` ("Transcript is disabled") when the page has no caption tracks. Third-party reports say a datacenter-IP block arrives as HTTP 200 with `playabilityStatus.status = LOGIN_REQUIRED` ("Sign in to confirm you're not a bot"). So on a blocked server the library's own error would likely read "no captions". **The probe must classify from the raw responses it sees through the injected `fetch`, not from the library's error class.**
- **Fallback: yt-dlp `2026.10.26` already in the image works subtitle-only without ffmpeg.** Local proof in the `linux/amd64` image (`ai-digest:local`): pl auto (`pl`, `pl-orig`, 963 805 B VTT), en manual (`en`, 440 B) and en auto (`en`, `en-orig`, 463 596 B) written; yt-dlp prints `WARNING: ffmpeg not found…` about format selection and still exits 0 with the files. `--js-runtimes node` from `/etc/yt-dlp.conf` is used (`[jsc:node] Solving JS challenges using node`). yt-dlp **exits 0** when the requested languages have no subtitles (`[info] There are no subtitles for the requested languages`), so success = a `.vtt` file exists; an unavailable video exits 1 with `ERROR: [youtube] <id>: This video is unavailable`.
- **Server execution:** a new engine command `probe-transcripts` in the existing image; `cmd_probe_transcripts` in `deploy/ops/ad-ops-root` runs a fixed `docker run --rm` of `$IMAGE:$APP_TAG` with no volume, no env file, `--read-only` + exec-able `/tmp` tmpfs, dropped capabilities, memory/pids limits and a fixed container name; the caller passes no arguments. Proven locally: yt-dlp and the tsx engine both start under `--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges`; a non-exec or 64 MB tmpfs breaks yt-dlp (PyInstaller unpacks shared libraries into `/tmp/_MEI*`).
- **Output:** one `key=value` line per (video, mechanism) with `result=ok|blocked|no_captions|unavailable|error`, plus a per-mechanism summary; exit 0 every expected pair ok, 1 the probe ran and at least one pair is not ok, 2 nothing ran — same contract as `fetch`/`add-source`.
- **Result record (recommended):** a new runbook section `deploy/README.md` § 12 "Sonda transkryptów (F-01)" with the steps and a results table the maintainer fills with date, `APP_TAG` and the pasted output; PRD Open Question 2 and roadmap F-01 are then updated by their skills pointing at it.
- **Probe videos (verified live from the Mac, 2026-11-08):** `eifcDbiHfFw` (pl, auto), `Vce4cD_5XW0` (pl, auto), `TFCDWrEBaFM` (en, auto), `jNQXAC9IVRw` (en, manual). No public video *without* captions was found among the 7 checked; that class is covered by fixtures only.
- **Phases:** 4 coarse phases — P1 probe core + CLI (tdd), P2 image + smoke + local container proof (impl), P3 `ad-ops-root` body + tests (tdd), P4 runbook + `[human]` rows (impl).

## Detailed Findings

### 1. Primary mechanism — `youtube-transcript`

**Registry facts** (`https://registry.npmjs.org/<pkg>`, read 2026-11-08, `dist-tags.latest`):

| Package | Latest | Published | Deps | engines | Notes |
|---|---|---|---|---|---|
| `youtube-transcript` | 1.3.1 | 2026-04-25 | none | node >=18 | plan § 2 choice; repo `Kakulukian/youtube-transcript` |
| `youtube-transcript-plus` | 2.0.3 | 2026-09-26 | none | node >=20 | fork of the above (its README says so); separate `videoFetch`/`playerFetch`/`transcriptFetch` hooks, caches |
| `youtube-caption-extractor` | 1.10.3 | 2026-10-18 | `he`, `striptags` | node >=18 | not inspected beyond metadata |
| `youtubei.js` | 18.3.0 | 2026-10-23 | 3 | — | full InnerTube client, 16 MB unpacked; oversized for a probe |

**How 1.3.1 fetches** (source read from the registry tarball, `dist/esm/index.js`):
- `YoutubeTranscript.fetchTranscript` → `fetchViaInnerTube`: `POST https://www.youtube.com/youtubei/v1/player?prettyPrint=false`, body `{context:{client:{clientName:'ANDROID', clientVersion:'20.10.38'}}, videoId}`, Android user agent. Reads `captions.playerCaptionsTracklistRenderer.captionTracks`.
- On any failure there (`!resp.ok`, no tracks, thrown error) it returns `undefined` (`catch { return undefined; }`) and `fetchViaWebPage` scrapes `https://www.youtube.com/watch?v=<id>`: throws `YoutubeTranscriptTooManyRequestError` on `class="g-recaptcha"`, `YoutubeTranscriptVideoUnavailableError` when `"playabilityStatus":` is absent, `YoutubeTranscriptDisabledError` when `ytInitialPlayerResponse` has no caption tracks.
- `fetchTranscriptFromTracks`: with `config.lang` it requires a track with that `languageCode` (else `YoutubeTranscriptNotAvailableLanguageError`, listing available codes); without `lang` it takes `captionTracks[0]`. It refuses a `baseUrl` whose host does not end with `.youtube.com` (SSRF guard), then GETs it and parses srv3 `<p t d>` or classic `<text start dur>` XML into `{text, duration, offset, lang}`.
- `TranscriptConfig.fetch?: typeof globalThis.fetch` (`dist/esm/index.d.ts`) is the single injection point; every request in the paths above uses it.
- README: "This package use unofficial YTB API so it can be broken over the time if no update appears."

**Recommendation:** pin `youtube-transcript@1.3.1` exactly as a production dependency (the Dockerfile `deps` stage installs `--prod`, so it lands in the image without Dockerfile edits). The injected `fetch` wrapper does three jobs: (a) per-request timeout (`AbortSignal.timeout`), (b) records `method host+path status` per request, (c) for the `player` response, reads `playabilityStatus.status`/`reason` and the caption-track language codes from a `clone()` of the body. `youtube-transcript-plus` is the fallback choice if 1.3.1 breaks (same lineage, newer); `youtubei.js` is rejected for size. Rejected: an in-house InnerTube client — the library is 1 file, MIT, with no dependencies, and the probe needs it as the S-03 primary anyway.

**Server-IP behaviour (reported, not observed here):** the `youtube-transcript-api` (Python) maintainer's README section "Working around IP bans" and its issue #303 report that most cloud-provider IPs are blocked; the npm package's issue #38 "Doesn't work in production" reports the same for this package (summarised with links in `github.com/hxckya/youtube-transcript-ip-blocked-guide`, read 2026-11-08 via web search). Reported shapes: HTTP 200 on the player call with `LOGIN_REQUIRED` / "Sign in to confirm you're not a bot"; HTTP 429 or a reCAPTCHA watch page; once, HTTP 403 on the Android player call (lurkapi.com and the guide above, 2026-09/10, self-described as unverified run logs); some datacenter IPs reportedly get a normal player answer with the caption list missing, indistinguishable from a captionless video. Hetzner, DigitalOcean, AWS, GCP, Azure are among the providers named. None of this was observed from the target server — that is exactly the F-01 question.

**Consequence for classification** (inference from the code path above + reports): from a blocked IP, `fetchViaInnerTube` gets 200 + `LOGIN_REQUIRED` + no tracks → `undefined` → `fetchViaWebPage` → likely `YoutubeTranscriptDisabledError`. The probe therefore derives `blocked` from what the wrapper saw (`LOGIN_REQUIRED`, status 429/403, captcha marker, "confirm you" text), and reports `no_captions` only when the player said `OK` with no tracks for a video the list expects to have captions — and flags that as `suspect` in the detail, because the expected-caption videos all have captions from a residential IP.

### 2. Fallback — yt-dlp subtitles only

**Facts (yt-dlp README / options.py / wiki EJS via context7 `/yt-dlp/yt-dlp`):**
- `--write-subs`, `--write-auto-subs`, `--sub-langs LANGS` (regex list, `-` prefix excludes), `--sub-format FORMAT`, `--skip-download` ("Do not download the video but write all related files"), `--list-subs`.
- `--convert-subs` is the post-processor that converts formats; the probe does not need it (VTT is requested natively).
- `--js-runtimes RUNTIME[:PATH]`: only `deno` is enabled by default; node must be enabled explicitly (`docker/yt-dlp.conf` does: `--js-runtimes node`). The official `yt-dlp_linux` PyInstaller executable bundles `yt-dlp-ejs` ("No additional action required").

**Image facts** (`Dockerfile`, runtime stage): `yt-dlp_linux` `2026.10.26` pinned by sha256, `/etc/yt-dlp.conf` from `docker/yt-dlp.conf`; no ffmpeg (`command -v ffmpeg ffprobe` → none, observed in `ai-digest:local`, built 2026-11-08 08:18 UTC); user `node` uid 1000; Node v22.22.3.

**Local proof** (Mac → Docker Desktop, image `ai-digest:local`, amd64 under emulation, 2026-11-08):

| Video | Command shape | Observed |
|---|---|---|
| `eifcDbiHfFw` pl | `--skip-download --write-subs --write-auto-subs --sub-langs 'pl,pl-orig' --sub-format vtt --no-progress -o '%(id)s.%(ext)s'` | `Downloading subtitles: pl, pl-orig`; two VTT files, 963 805 B each; ffmpeg warning; exit 0; ~6 s |
| `jNQXAC9IVRw` en | same with `en,en-orig` | manual `en` chosen (`Downloading subtitles: en`), 440 B; exit 0 |
| `TFCDWrEBaFM` en | same, inside `--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --memory 512m --pids-limit 128` | `en-orig`, `en` VTT, 463 596 B; exit 0 |
| first run with `$2` empty (shell bug on my side) | `--sub-langs ','` | `[info] There are no subtitles for the requested languages`, **exit 0**, no file |
| `xxxxxxxxxx0` (non-existent) | `--skip-download` | `ERROR: [youtube] xxxxxxxxxx0: This video is unavailable`, exit 1 |
| hardened with `--tmpfs /tmp:…size=64m` | | `[PYI-7:ERROR] Failed to extract libcrypto.so.3` |
| hardened with default (`noexec`) tmpfs | | `yt-dlp: error while loading shared libraries: libz.so.1: failed to map segment`, exit 127 |

Every run printed `[youtube] [jsc:node] Solving JS challenges using node` — the node runtime path works in the image.

**Recommendation for the fallback call:** `yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs '<lang>,<lang>-orig' --sub-format vtt --no-progress --no-playlist --socket-timeout 15 -P <fresh dir under /tmp> -o '%(id)s.%(ext)s' https://www.youtube.com/watch?v=<id>`, spawned with `execFile`/`spawn` (argv array, no shell), killed after a per-video bound. Classification: a `.vtt` file with non-empty cue text → `ok` (report bytes and stripped-text chars); exit 0 + "There are no subtitles for the requested languages" → `no_captions`; stderr matching "Sign in to confirm", "not a bot", "HTTP Error 429", "HTTP Error 403" → `blocked`; "This video is unavailable" / "Private video" → `unavailable`; anything else / timeout → `error` with the last `ERROR:` line. The auto-caption VTT carries inline `<00:00:28.800><c>` timing tags and rolling duplicate lines (seen in `eifcDbiHfFw.pl.vtt`); the probe only needs "non-empty text after stripping tags", full de-duplication is S-03's parser.
- Unverified option: yt-dlp still selected a media format (`Downloading 1 format(s): 18`) under `--skip-download`. If a server answer has no playable formats, `--ignore-no-formats-error` may be needed for the subtitle step to continue. Not observed; the plan may add it and say why.
- Keep `/etc/yt-dlp.conf` in effect (no `--ignore-config`): one source of truth for `--js-runtimes node`, already asserted by `scripts/image-smoke.sh`.

### 3. Engine side — where the probe lives

- `src/core/cli.ts` `main` accepts `fetch` and `add-source`, anything else → usage + exit 2; it resolves the root (`resolveRoot`, `src/core/paths.ts`) and tolerates a missing `.env` (`ENOENT`). A third command `probe-transcripts` fits this dispatcher; it must not require `sources.yaml`, `data/` or any env var (contract: no secrets).
- Pattern to mirror: `runFetch(deps: RunFetchDeps)` in `src/core/run-fetch.ts` — injected `fetch`, `now`, `out`, `err`; exit codes documented on the function (0/1/2). The probe adds a `spawn`-like dependency for yt-dlp and a `mkdtemp`/cleanup for its output dir.
- The fixed video list lives in a module in `src/core/` (e.g. `src/core/transcripts/probe-videos.ts`) → it ships in the image (`COPY src/core ./src/core`), so the server needs no argument. Video ids must match `^[A-Za-z0-9_-]{11}$`.
- No migration, no DB, no file under `data/` (change.md, Migration). Output is operator text; keys in English (code rule), runbook in Polish.
- Observed: the tsx engine starts under the hardened flags (`docker run … --read-only --tmpfs /tmp:rw,exec,… --network none ai-digest:local fetch` → `ENOENT … sources.yaml`, exit 2 — i.e. it got as far as config loading).

### 4. Output contract and exit codes (proposal)

```
probe-transcripts: 4 videos x 2 mechanisms, image <no sha inside; ad-ops-root prints app_tag first>
video=eifcDbiHfFw lang=pl mechanism=youtube-transcript result=ok chars=104668 ms=608
video=eifcDbiHfFw lang=pl mechanism=yt-dlp result=ok chars=… bytes=963805 ms=6000
video=TFCDWrEBaFM lang=en mechanism=youtube-transcript result=blocked detail="player 200 LOGIN_REQUIRED: Sign in to confirm…"
…
summary mechanism=youtube-transcript ok=3 blocked=1 no_captions=0 unavailable=0 error=0 of=4
summary mechanism=yt-dlp ok=4 … of=4
```

- Classes: `ok`, `blocked`, `no_captions`, `unavailable`, `error` (per §§ 1–2). `detail` is one line, quoted, length-capped (e.g. 200 chars), never transcript text.
- Exit: `0` every (video, mechanism) pair `ok`; `1` the probe ran and at least one pair is not `ok`; `2` nothing ran (usage). Consistent with `runFetch`/`runAddSource`.
- Sequential, with a small pause between videos, so the probe itself does not trigger a 429. Per-request timeout ~15 s (primary), per-video kill ~90 s (yt-dlp, which took ~5–6 s locally under emulation). Upper bound for 4 videos well under 10 min.
- `ad-ops-root` prints `app_tag=<sha>` before the container output so a pasted result says which image produced it.

### 5. Server execution through `ad-ops`

Current code:
- `deploy/ops/ad-ops` (forced command): filters characters (`allowed='^[A-Za-z0-9._:/ -]+$'`), `MAX_WORDS=6` with the comment "A command plus up to five video ids (F-01)", then `exec sudo -n "$ROOT_CMD" "${words[@]}"`.
- `deploy/ops/ad-ops-root`: `cmd_probe_transcripts` is the stub (stderr "not available until F-01", exit 1); the argument check rejects any argument for `probe-transcripts` with `fail_usage "probe-transcripts arguments are defined in F-01"` (exit 2); `usage` lists "transcript probe (available from F-01)"; `run` executes and in dry-run prints `DRY: …` to fd 3; `read_tag APP_TAG` returns a sha, `none` or `invalid`; `cmd_status` shows the pattern for `docker image inspect`; `audit` logs command and `result exit=<rc>` via the EXIT trap.

Recommended body of `cmd_probe_transcripts` (decisions for the plan):
1. `tag="$(read_tag APP_TAG)"`; `none`/`invalid` → stderr message, exit 1, no docker call.
2. `run docker image inspect "$IMAGE:$tag"` fails → "image not present, pull it (deploy/README.md § 6)", exit 1.
3. `echo "app_tag=$tag"`, then `run timeout --kill-after=10 600 docker run --rm --name ad-ops-probe --pull never --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --memory 1g --pids-limit 256 "$IMAGE:$tag" probe-transcripts` and pass its exit code through.
   - No `-v`, no `--env-file`, no `-e`: the image's own `ENV` has no secret (`scripts/image-smoke.sh` asserts no `ANTHROPIC_API_KEY`), and the probe reads no file.
   - Default bridge network (needs egress to YouTube); no published ports.
   - `--pull never`: never contact GHCR (no credentials on the server, runbook § 6).
   - Fixed `--name`: a second concurrent probe fails instead of doubling YouTube traffic. A `timeout` kill of the `docker` client leaves the container running; the plan should either `docker rm -f ad-ops-probe` in the timeout branch (via `run`) or rely on the in-engine bounds and document it.
   - `timeout` is coreutils on Ubuntu 24.04 (server and the installer test container); `SAFE_PATH` includes `/usr/bin`.
4. `usage` line becomes e.g. "probe-transcripts    transcript probe: fixed videos, both mechanisms (F-01)"; the arg-check message drops "defined in F-01" (any argument stays exit 2).
5. `deploy/ops/ad-ops` `MAX_WORDS=6` comment refers to video ids that will not exist; at minimum fix the comment. Lowering `MAX_WORDS` is optional tightening (root already rejects arguments); plan decides.
6. The run never calls `ssh ad-ops probe-transcripts` (contract).

### 6. Tests and checks that must change

- `deploy/ops/ad-ops.test.ts`, case "probe-transcripts is unavailable (1) without args and rejects args (2)": replace with dry-run cases — valid tag + image present → stdout `app_tag=<sha>` and a `DRY:` line on stderr whose argv equals the fixed `docker run` (assert every hardening flag and the absence of `-v`/`--env-file`/`-e`); `STUB_DOCKER_EXIT` makes the stub's exit code pass through (the existing `docker` stub returns one code for every call, so the plan needs either a per-subcommand stub variable for `image inspect` vs `run`, or accept that one code drives both); `deploy.env` absent / invalid → exit 1, no `DRY: … run`; any argument → exit 2. Shim: still hands `probe-transcripts` to sudo.
- `deploy/ops/install-ops.test.sh`: today greps `help` for "probe-transcripts". Add `as_ops probe-transcripts` in the fresh container (no `deploy.env`) → exit 1 with the "no APP_TAG" message and no docker call — proves the sudo/forced-command path reaches the new body without Docker in the test container.
- Shellcheck (CI `ops-check`, `koalaman/shellcheck:v0.11.0`) covers `deploy/ops/ad-ops-root` already.
- `scripts/image-smoke.sh` (used by `image.yml` and `ci-local.sh` job `image`): add (a) `youtube-transcript` resolves in `/app` (`node -e "import('youtube-transcript')"` with `--entrypoint node -w /app`); (b) `docker run --rm --network none <hardened flags> "$img" probe-transcripts` exits 1 and prints one `result=error` line per (video, mechanism) and both `summary` lines — offline, deterministic, proves wiring, flags and the tmpfs requirement; (c) its output contains no `KEY=` secret names. Smoke must never reach YouTube (CI determinism).
- Engine unit tests (Vitest, offline): fixtures under `src/core/transcripts/recordings/` recorded from the Mac (player JSON reduced to the fields read, a `timedtext` XML with caption text scrubbed, a VTT with text scrubbed, yt-dlp stderr transcripts for ok / no subtitles / unavailable). The blocked shapes (`LOGIN_REQUIRED`, 429, captcha page) cannot be recorded from a residential IP; they are doc-shaped samples marked as such, built from the reported strings above (profile § 7: fixtures in `recordings/` are real responses, third-party text scrubbed; `doc-shaped-samples.ts` is the existing precedent for builders).

### 7. Probe videos (verified live, read-only, 2026-11-08, from the Mac)

`yt-dlp --list-subs` in the image + `youtube-transcript` 1.3.1 on the host (`NODE_USE_ENV_PROXY=1` was needed so Node's fetch used the sandbox proxy):

| Id | Channel / title (from local DB, read-only) | Lang | Captions seen | youtube-transcript | yt-dlp |
|---|---|---|---|---|---|
| `eifcDbiHfFw` | Przeprogramowani — "AI w terminalu – Claude Code Deep Dive" | pl | auto `pl-orig` (+ translations), no manual | OK, 2 929 segments, 104 668 chars, 608 ms; player `OK`, tracks `pl:asr` | OK, VTT 963 805 B |
| `Vce4cD_5XW0` | Przeprogramowani — "MVP w Claude Code - Context Engineering…" | pl | auto `pl-orig`, no manual | not fetched | listed only |
| `TFCDWrEBaFM` | t3dotgg — "How Claude Fixes It's Own Code" | en | auto `en-orig` | OK, 1 308 segments, 48 420 chars, 233 ms; tracks `en:asr` | OK (hardened), VTT 463 596 B |
| `jNQXAC9IVRw` | "Me at the zoo" (jawed) | en | manual `en` (+ `de`), auto | OK, 6 segments, 212 chars; tracks `en,de` | OK, manual `en` 440 B |
| `y5TEATUDDfc` | t3dotgg — "Anthropic can't stop winning" | en | auto `en-orig` | — | listed only (spare) |
| `J---aiyznGQ` | Keyboard Cat | — | auto `en-orig` (music video still has ASR) | — | rejected as "no captions" candidate |
| `Z1saoyb_98M` | mattpocockuk short | — | multi-language dubbed auto tracks (`ar-orig`, `en-orig`, …) | — | rejected: ambiguous original language |

Recommended fixed list: `eifcDbiHfFw` (pl), `Vce4cD_5XW0` (pl), `TFCDWrEBaFM` (en), `jNQXAC9IVRw` (en, manual; also the id a third-party troubleshooting page, transcriptfetch.com, uses as its server check). All four expect captions in their language; the probe passes `lang` per video. Note: InnerTube `ANDROID` listed only the original-language track (`pl:asr`, `en:asr`), so asking `youtube-transcript` for a translation language would fail with `YoutubeTranscriptNotAvailableLanguageError` — the list must carry the original language.

Gap: no public video without captions was found among the 7 checked; a live `no_captions` row cannot be shown, so that class is proven by fixtures only. Videos can be removed later; `unavailable` is a separate class so a removed video is not misread as a block.

### 8. Where the result is recorded

| Option | Verdict |
|---|---|
| **`deploy/README.md` new § 12 "Sonda transkryptów (F-01)"**: steps (Image dispatch, pull + `APP_TAG`, re-install ops, `ssh ad-ops probe-transcripts`) and a "Wyniki" table (date, `app_tag`, exit code, pasted output in a code block, verdict primary/fallback) | **Recommended.** Tracked, survives `/10x-archive`, already the maintainer's surface for server steps; S-03 and F-02 research read it |
| `context/changes/server-transcript-probe/probe-result.md` | Rejected: the folder moves to `context/archive/` at archive and becomes read-only, while the maintainer records after merge |
| PRD Open Question 2 / roadmap F-01 directly | Not by hand: foundation docs are skill-owned (`AGENTS.md` Hard Rules). They get a one-line resolution through `/10x-prd` / `/10x-roadmap` pointing at § 12 |
| A new `context/evidence/` dir | Rejected: a new top-level convention for one table |

### 9. Runbook changes

- `deploy/README.md` § 8 "Dowód": the line `ssh ad-ops probe-transcripts    # kod wyjścia 1 i komunikat „not available until F-01”` becomes the new expectation (exit 1 without `APP_TAG`, or a pointer to § 12).
- Header paragraph (scope "dostęp tylko do odczytu (`status`, `probe-transcripts`)") stays true: the probe is read-only on the server (no mount).
- § 1 table: `ad-ops-root` row text unchanged (allowlist unchanged).
- New § 12 as in § 8 above, with `[human]` steps matching the handoff checklist.

## Code References

- `deploy/ops/ad-ops-root` — `cmd_probe_transcripts` (stub), `usage`, `run`, `read_tag`, `cmd_status`, `audit`, the argument `case` for `probe-transcripts`.
- `deploy/ops/ad-ops` — `MAX_WORDS` and its comment, `allowed` regex, `reject`.
- `deploy/ops/ad-ops.test.ts` — `describe("ad-ops-root")` case "probe-transcripts is unavailable (1) without args and rejects args (2)"; stub `docker` (`STUB_DOCKER_EXIT`); shim case "seven words".
- `deploy/ops/install-ops.test.sh` — `as_ops`, `help_out` grep for `probe-transcripts`.
- `Dockerfile` — `deps` stage `pnpm install --prod --frozen-lockfile`; runtime `ADD --checksum … yt-dlp_linux`, `COPY docker/yt-dlp.conf`, `USER node`, `ENTRYPOINT tsx src/core/cli.ts`.
- `docker/yt-dlp.conf` — `--js-runtimes node`.
- `scripts/image-smoke.sh` — yt-dlp version/conf checks, `fetch` exit-2 check, env checks.
- `src/core/cli.ts` — `main` command dispatch; `src/core/run-fetch.ts` — `RunFetchDeps`, `runFetch` exit-code contract; `src/core/paths.ts` — `resolveRoot`.
- `youtube-transcript@1.3.1` `dist/esm/index.js` — `YoutubeTranscript.fetchViaInnerTube`, `fetchViaWebPage`, `fetchTranscriptFromTracks`, `parseTranscriptXml`; `dist/esm/index.d.ts` — `TranscriptConfig`.

## Architecture Insights

- The probe is the first slice of S-03's `transcript.ts` (plan § 2): the two adapters (InnerTube via the library, yt-dlp subtitles) and their error classification are reusable; storage, `transcript_status` and VTT de-duplication stay with S-03.
- Inject everything that touches the network or a process (`fetch`, `spawn`, clock, temp dir) the way `RunFetchDeps` does, so the classifier is unit-tested on recordings and the image smoke proves wiring offline.
- Security surface stays at zero caller input: the list is in the image, `ad-ops-root` takes no arguments, the container gets no mount and no secret.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` #2 — "Real body of `probe-transcripts`… with validated video ids as argv; confirm ffmpeg; `--js-runtimes node` from the server": ffmpeg answered (not needed, observed locally); argv ids superseded by the contract (fixed list, no caller args) — partial; `--js-runtimes node` from the server stays open (only the maintainer's run answers it).
- `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "YouTube terms for `yt-dlp` and page access" (Trigger: S-03) — still open; the probe reads captions only, no media; the terms decision remains S-03's.
- `ai-digest-2-PLAN.md` § 6 "`yt-dlp` installed on the VPS via pip" — contradicted by the repo: yt-dlp ships in the image as the pinned PyInstaller binary (`Dockerfile`). "Keep it updated monthly" still applies (bump `YTDLP_VERSION` + checksum + smoke).
- `change.md` correction 1 ("both mechanisms built from scratch") — supported: `grep -i transcript src/core` empty at `4a597a5`; `youtube-transcript` not in `package.json`.

## Related Research

- `context/archive/2026-11-08-vps-agent-ops/research.md` — ad-ops design, image contents.
- `context/archive/2026-11-08-ci-local/research.md` — the `image` job that runs `scripts/image-smoke.sh`.

## Proposed phase shape (for `/10x-plan`)

| Phase | Content | Driver | Proof |
|---|---|---|---|
| P1 Probe core + CLI command | `youtube-transcript@1.3.1` dep; fixed video list; primary adapter with observing `fetch`; yt-dlp adapter via injected spawn; classifier; report + exit codes; `probe-transcripts` in `cli.ts` (+ `pnpm run probe-transcripts`); recorded + doc-shaped fixtures | tdd | Vitest offline; local real run on the Mac host for the primary (yt-dlp is not on the Mac — container in P2) |
| P2 Image + smoke | image builds with the new dep (no Dockerfile change expected); `image-smoke.sh` checks (module resolves, `--network none` probe exits 1 with 8 `error` rows + 2 summaries, hardened flags); local `docker build --platform linux/amd64` + one real probe run in the container from the Mac | impl | `scripts/image-smoke.sh ai-digest:local`; quoted local container output (never a server claim) |
| P3 `ad-ops-root` body | `cmd_probe_transcripts` as in § 5, usage text, shim comment; `ad-ops.test.ts` dry-run cases; `install-ops.test.sh` no-tag case; shellcheck | tdd (Vitest dry-run leads) | Vitest; installer container test; shellcheck |
| P4 Runbook + human rows | `deploy/README.md` § 12 with results table, § 8 expectation; `[human]` Progress rows (Image dispatch, pull + `APP_TAG`, re-install ops, run probe, record, resolve OQ2 via skills) | impl | doc review; `validate-rule-files.sh` if paths are asserted |

## Open Questions

1. **Server verdict** — only the maintainer's `ssh ad-ops probe-transcripts` answers it (incl. whether `--js-runtimes node` passes YouTube's challenge from the server IP).
2. **Both mechanisms blocked on the server** — author's call (roadmap F-01 Unknowns); options seen in the reports: residential proxy, running the transcript step from a residential machine, a hosted transcript API. Not this change.
3. `--ignore-no-formats-error` for the yt-dlp call — unverified need (§ 2).
4. Timeout cleanup of a killed `docker run` client (named container left running) — plan decides `docker rm -f` vs in-engine bounds only (§ 5).
5. `MAX_WORDS` in `deploy/ops/ad-ops` — fix comment only, or lower (§ 5).
