# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-implement` Phase 2 step of run `2026-11-08-pending-f01`: Phase 2 is committed (`e0286a5`), rows 2.1–2.6 ticked, 2.7 `[reviewer]` left. The container run below is a Mac (residential IP) result inside the image, NOT a server result; nobody may claim one.

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 4 docs + `6ae268a` (P1) + docs `78ef18a` + `e0286a5` (P2) + a docs commit for this handoff and sha suffixes |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`); not edited by this step |
| `## Progress` rows remaining | 17 (`grep -c '^- \[ \]' plan.md`): 1.9, 2.7 `[reviewer]`; Phase 3 rows |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/image-smoke.sh` | header line plus three checks (`hard` flag array): youtube-transcript loads, yt-dlp starts under the hardening flags, probe-transcripts offline (8 error rows, 2 summaries, exit 1) |
| `context/changes/server-transcript-probe/plan.md`, `handoff.md` | Progress rows 2.1-2.6, this file |
| `Dockerfile` | unchanged (no change needed) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| `docker build --platform linux/amd64 -t ai-digest:local .` | OK (the tag already existed locally; rebuilt) |
| `scripts/image-smoke.sh ai-digest:local` | the three new PASS lines (`youtube-transcript loads`, `yt-dlp starts under the probe hardening flags`, `probe-transcripts offline: 8 error rows, exit 1`) then `ALL PASSED` |
| Container run from the Mac (the plan's hardened `docker run`, `--pull never`, read-only, exec tmpfs, caps dropped, 1g, pids 256), exit 0 | 8 rows ok, 2 summaries `ok=4 of=4` each. youtube-transcript: `eifcDbiHfFw` chars=104668, `Vce4cD_5XW0` 12920, `TFCDWrEBaFM` 48420, `jNQXAC9IVRw` 212. yt-dlp: `eifcDbiHfFw` chars=322464 bytes=963805, `Vce4cD_5XW0` 39506/116569, `TFCDWrEBaFM` 149157/463596, `jNQXAC9IVRw` 217/440 (about 5-6 s each). Proves the code path in the image, NOT the server |
| yt-dlp exit-code note (handoff of P1) | CONFIRMED in the image: `yt-dlp --ignore-no-formats-error --skip-download --write-auto-subs` on the nonexistent id `aaaaaaaaaaa` prints `WARNING: [youtube] This video is unavailable`, `No video formats found!`, `[info] There are no subtitles…` and exits 0. The flag does not stop subtitle download on real videos (8 ok) |
| Break (a): drop `exec` from the smoke tmpfs | red: `yt-dlp: error while loading shared libraries: libz.so.1: failed to map segment` then `FAIL: yt-dlp does not start…`, rc 1. Restored. Meta-check: it proves the exec tmpfs flag matters to yt-dlp (PyInstaller unpacks into /tmp); equality of the smoke flags with `ad-ops-root` is proven only by the Phase 3 seam sweep |
| Break (b): `cli.ts` rejects `probe-transcripts` (image rebuilt as `ad-probe-break:tmp`, then removed) | red: `FAIL: probe-transcripts offline exit code 2, expected 1`. Restored (git diff of `cli.ts` empty). Meta-check: the first two new checks stayed green, so the red is the dispatch check alone, as intended |
| Full gate: `pnpm lint` / `next typegen && tsc --noEmit` / vitest / `pnpm build` | all OK; vitest 19 files, 329 tests (baseline 16 / 301, delta +3 files, +28 tests; unchanged from P1: this phase adds no unit tests) |
| `validate-rule-files.sh` | PASS (missing: 0) |
| Scope | only `scripts/image-smoke.sh` changed in the code commit; `Dockerfile` untouched |
| Full e2e | skipped: phase says `Full e2e in phase gate: no`, no UI, no E2E in the repo |
| Leftovers | no `ad-*` containers, `ad-probe-break:tmp` removed; `ai-digest:local` kept (pre-existing tag) |

## 4. Next command

`/10x-tdd server-transcript-probe phase 3`

## 5. Open

- 1.9 and 2.7 `[reviewer]` open (2.7: the three PASS lines in the `image` job log at ship).
- Human checklist (Phase 3, maintainer only): 3.11 dispatch `Image` on merged main; 3.12 server pull image + `APP_TAG`; 3.13 re-install ops; 3.14 `ssh ad-ops probe-transcripts` and record in `deploy/README.md` § 12; 3.15 resolve PRD Open Question 2 and roadmap through their skills.
- Phase 3 must keep the `ad-ops-root` hardening flags identical to `hard` in `scripts/image-smoke.sh` (`--network none` is smoke-only; the real run needs network).
- Mac results above come from a residential IP; the server (datacenter IP) may be `blocked`. No server result exists.
- Follow-ups: Phase 3 writes `follow-ups/review-fixes.md`. Archive keeps F-01 `in-progress` (`plan.md` `## Archive handling (roadmap)`).

## 6. Autonomous decisions

- **Manual row 2.7**: `[reviewer]`, left unticked. Commit message proposed by me: Polish, `(p2)`. Stopped after Phase 2.
- **Zero-exit check in the smoke**: `docker run` with `|| fail` on yt-dlp start rather than plan's literal "exit 127" wording; same effect. Would change: nothing.
- **Smoke greps** use `grep -c … || true` then compare counts so `set -e` does not mask the failure message.
- **Kept `ai-digest:local`** (pre-existing tag, allowed by the step) rather than removing it; removed only my `ad-probe-break:tmp`. Would change: a request to leave no local image.
- **yt-dlp unavailable check** ran with the exact probe flags minus `--write-subs`/`-P`; it is a probe of the flag's exit-code effect, not part of the committed code.
