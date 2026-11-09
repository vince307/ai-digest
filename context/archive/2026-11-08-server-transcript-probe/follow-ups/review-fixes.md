# Follow-ups — server-transcript-probe

1. Both mechanisms blocked on the server: options from `research.md` Open Question 2 (cookies, proxy, another mechanism).
   Trigger: the `deploy/README.md` § 12 result shows `blocked` for both mechanisms.
   Closed 2026-11-09 by change `transcript-home-proxy` (`context/archive/2026-11-09-transcript-home-proxy/`): proxy chosen (PRD Open Question 2); both mechanisms honour the proxy env-file that `ad-ops-root` builds from `/opt/ai-digest/transcript-proxy`. The green re-probe through the proxy is a `[human]` step (`deploy/README.md` § 14, plan row 4.12).
2. VTT de-duplication, transcript storage, `youtube-transcript-plus` as a replacement if 1.3.1 breaks.
   Trigger: S-03.
3. `vps-agent-ops` follow-up #2: ffmpeg answered (not needed); `--js-runtimes node` from the server is answered only by the § 12 run.
   Trigger: the `deploy/README.md` § 12 result.
   Still open after `transcript-home-proxy`: answered by the re-probe through the proxy (`deploy/README.md` § 14 step 6, `context/archive/2026-11-09-transcript-home-proxy/plan.md` row 4.12, its follow-up #5).
4. (impl-review O3) `BLOCK_REASON` in `src/core/transcripts/primary.ts` (`classify`) matches `/sign in/i`, so an
   age-restricted video ("Sign in to confirm your age") reads as `blocked`. Harmless for the four fixed probe videos
   (none is age-restricted; the detail carries the reason), but S-03's real classifier must tell age gates from bot walls.
   Trigger: S-03.
