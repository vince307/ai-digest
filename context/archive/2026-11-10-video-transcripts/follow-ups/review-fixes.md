# Follow-ups — `video-transcripts` (S-03)

1. Attempt limit over `transcripts.attempts`: nothing stops retrying a `blocked`/`error` row forever.
   Trigger: S-08 (scheduling and retries).
   Closed by failed-item-retries (S-08), phase 4: attempt limit `ATTEMPT_LIMIT` = 3 over `transcripts.attempts` (phase 1) and the digest listing (phase 4).
2. Engine container env-file and a server-side transcript run (`ad-ops-root`): S-03 never ran on the server.
   Trigger: S-07 (server run of the engine).
3. Audit P5, P7, P9 (transcript-proxy and probe hardening, deliberately out of S-03).
   Trigger: S-07.
4. Age-gate wording is unobserved: `classify` matches doc-shaped samples only.
   Trigger: first live `age_restricted` row, or an age-gated video added to `sources.yaml`.
5. `.*-orig` for an unknown language: live (2026-11-10, image) with `lang=null`, `TFCDWrEBaFM` gave `ok`, `lang=en`, 60191 chars, equal to primary. Still unobserved for a `no_captions` outcome.
   Trigger: first `no_captions` from the fallback with `lang=-`.
6. `items.audio_language` is NULL for items collected before S-03 (all of the author's 350 rows). Phase 5 live check: with NULL the primary stored `ar`/`bn` for 5 English videos. Cause (impl review, live read-only InnerTube answer, 2026-11-10): those videos are auto-dubbed; the player lists one `asr` track per dub (19-21 tracks, sorted by name, `bn`/`ar` first), so "the asr track" was the first dub. **Fixed in the impl review** (`fix(video-transcripts)`): `captionTracks` in `primary.ts` flags the first caption of `audioTracks[defaultAudioTrackIndex]` (the original audio, `en-US.4`) as `defaultAudio`, and `pickTrack` prefers it after the audio language. Live rerun on a copy: 15/15 `ok`, 14 `en` + 1 `pl`, the five former `ar`/`bn` now `en`. Still open: no backfill of the column (the fallback needs it, see 9); `defaultAudioTrackIndex` observed from one Polish home IP only.
   Trigger: S-05 / S-04 (digest uses `language`), or a stored `language` that differs from the video's spoken language.
7. `youtube-transcript-plus` 1.3.1 breaks; the pinned library stays.
   Trigger: a library upgrade, or the first primary failure that is not a YouTube change.
8. Probe `vttText` is still not de-duplicated, by design (the probe's `chars` comparison in § 12 stays comparable).
   Trigger: a change of the § 12 `chars` comparison.
9. Fallback with an unknown language on an auto-dubbed video picks a dub: `.*-orig` makes yt-dlp write one `xx-orig.vtt` per dub (19 files for the live video, yt-dlp's own `language` said `bn`), and `fetchFallback` keeps the longest (live: `lang=ml`). Reached only when `audio_language` is NULL and primary failed before it saw the track list, i.e. legacy rows on the server, where primary is blocked. Fix options: backfill `audio_language` for NULL accepted items in `fetch` (`lookupVideos`, 1 quota unit per 50 ids), or pass primary's observed default-audio track to the fallback even when primary fails.
   Trigger: S-07 (server run of the engine), before its first transcripts run on a database with NULL `audio_language`.
10. `runTranscripts` batch: an exception inside the loop (e.g. `SQLITE_BUSY` from `recordAttempt` while `fetch` writes) escapes to `cli.ts` and exits 2 ("nothing ran") after rows were written, without the summary line; a run of `error` results (yt-dlp missing, network down) has no streak stop, and there is no per-run cap on videos.
   Trigger: S-08 (scheduling and retries) or S-07 (cron on the server).
   Closed by failed-item-retries (S-08), phase 4: streak half: the batch `catch` records an `error` row and counts it in the `blocked`/`error` streak; the per-run cap stays with S-07.
11. `scrubUserinfo` hides `scheme://user:pass@` only; a proxy printed without a scheme (`user:pass@host:port`) would reach `detail`, the DB and stdout.
   Trigger: S-07 (server proxy env for the engine), or the first proxy error text seen in a `detail`.
12. `runChain` detail `primary: …; fallback: …` passes the 200-character `sanitizeDetail` cap as a whole, so a long primary detail can cut off the fallback half.
   Trigger: S-08, or the first stored `detail` that ends in `…` before `fallback:`.

Closed by automatic-friday-run, phase 3: the server validator of `transcript-proxy` forces `http://`

Closed by automatic-friday-run, phase 3: the wrapper runs the engine container with the env-file, read-only root and tmpfs home

Closed here (observability-fixes): #12 by Phase 2 (per-half cap in `runChain`); #10 closed in part by Phase 1 (the exception-in-batch half; the streak-of-`error` and per-run cap half stays open under its trigger).

13. Decyzja właściciela 2026-11-11 (wiersz 5.10): ryzyko warunków YouTube przyjęte jako użytek osobisty, niekomercyjny. Zapis w PRD należy do `/10x-prd` (PRD nie jest edytowany ręcznie).
   Trigger: następne uruchomienie /10x-prd
