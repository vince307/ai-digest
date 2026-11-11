# Follow-ups — automatic-friday-run (S-07)

Deferred from the slice; each carries a `Trigger:` line.

1. Metadata refresh: titles, durations and live/premiere state of already collected videos are never refreshed (carried from first-video-fetch; YouTube policy asks for a refresh within 30 days).
   Trigger: before 2026-12-10

2. video-transcripts #9, fallback with a NULL audio language on an auto-dubbed video can pick a dub (`xx-orig.vtt` per dub). The daily run now makes this reachable on the server.
   Trigger: first server transcript of a NULL-language video picked a dub

3. Per-run cap: a daily run has step timeouts (900 s / 3600 s / 3600 s) but no cap on videos per run; a large backlog stops only at `TimeoutStartSec` (3 h).
   Trigger: a daily run hitting TimeoutStartSec

4. Pi health check: nothing probes tinyproxy before the transcripts step (`ad-ops status` only reports the proxy file); a dead Pi shows up as `blocked` rows.
   Trigger: a blocked-transcripts failure mail the Pi caused

5. Probe hardening (observability-fixes #16: P5, P7, P9, T-13): 137 ambiguity, no `suspect=` count, probe lines not in journald.
   Trigger: next probe change

6. Separate engine uid: `/opt/ai-digest/root` is owned by uid 1000, probably CoiledSpring's `deploy`.
   Trigger: CoiledSpring's deploy user leaving the docker group

7. Off-server check and check liveness: the Friday check runs on the same VPS, so it cannot alarm when the VPS or its outbound SMTP is down, and nothing watches the check timer itself (weaker than PRD FR-012's literal text; owner decision at run start, `[human]` row 5.14).
   Trigger: owner reversing [human] 5.14, or a Friday with neither digest nor alarm

8. Audit 2026-11-11_1908 SE-7: the weekly mail for an older week whose file is missing is skipped without a mail of its own.
   Trigger: the batched audit-fix slice

9. Build identity: no SDK version in `summaries` and `deploy` verifies the `deploy.env` it just wrote, not the running process (observability-fixes #17 rest, #3).
   Trigger: S-05 reader of summaries, or a deploy whose run used the previous image

10. observability-fixes #3 remainder: egress proof through the Pi is intent (`proxy=set`), not route, until the first real daily run is read from the journal (`[human]` row 5.12).
    Trigger: the first real daily run showing `blocked` with the proxy set
