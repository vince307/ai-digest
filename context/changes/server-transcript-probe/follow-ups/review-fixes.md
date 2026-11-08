# Follow-ups — server-transcript-probe

1. Both mechanisms blocked on the server: options from `research.md` Open Question 2 (cookies, proxy, another mechanism).
   Trigger: the `deploy/README.md` § 12 result shows `blocked` for both mechanisms.
2. VTT de-duplication, transcript storage, `youtube-transcript-plus` as a replacement if 1.3.1 breaks.
   Trigger: S-03.
3. `vps-agent-ops` follow-up #2: ffmpeg answered (not needed); `--js-runtimes node` from the server is answered only by the § 12 run.
   Trigger: the `deploy/README.md` § 12 result.
4. (impl-review O3) `BLOCK_REASON` in `src/core/transcripts/primary.ts` (`classify`) matches `/sign in/i`, so an
   age-restricted video ("Sign in to confirm your age") reads as `blocked`. Harmless for the four fixed probe videos
   (none is age-restricted; the detail carries the reason), but S-03's real classifier must tell age gates from bot walls.
   Trigger: S-03.
