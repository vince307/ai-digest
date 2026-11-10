# Follow-ups — `video-transcripts` (S-03)

1. Attempt limit over `transcripts.attempts`: nothing stops retrying a `blocked`/`error` row forever.
   Trigger: S-08 (scheduling and retries).
2. Engine container env-file and a server-side transcript run (`ad-ops-root`): S-03 never ran on the server.
   Trigger: S-07 (server run of the engine).
3. Audit P5, P7, P9 (transcript-proxy and probe hardening, deliberately out of S-03).
   Trigger: S-07.
4. Age-gate wording is unobserved: `classify` matches doc-shaped samples only.
   Trigger: first live `age_restricted` row, or an age-gated video added to `sources.yaml`.
5. `.*-orig` for an unknown language: live (2026-11-10, image) with `lang=null`, `TFCDWrEBaFM` gave `ok`, `lang=en`, 60191 chars, equal to primary. Still unobserved for a `no_captions` outcome.
   Trigger: first `no_captions` from the fallback with `lang=-`.
6. `items.audio_language` is NULL for items collected before S-03 (the whole copied database). Live proof of the effect: with NULL the primary stored `lang=ar` for 4 and `lang=bn` for 1 English-titled videos (`pickTrack` falls to the `asr` track, then `tracks[0]`); with `audio_language=en` set by hand the same video gave `lang=en`, English text. Backfill or re-collect before transcripts are summarised.
   Trigger: S-05 / S-04 (digest uses `language`), and before the first real `transcripts` run on `data/`.
7. `youtube-transcript-plus` 1.3.1 breaks; the pinned library stays.
   Trigger: a library upgrade, or the first primary failure that is not a YouTube change.
8. Probe `vttText` is still not de-duplicated, by design (the probe's `chars` comparison in § 12 stays comparable).
   Trigger: a change of the § 12 `chars` comparison.
