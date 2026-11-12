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
    Closed by audit-fixes-batch (p2: SE-7 exit 1 for an uncomposable older week).

9. Build identity: no SDK version in `summaries` and `deploy` verifies the `deploy.env` it just wrote, not the running process (observability-fixes #17 rest, #3).
   Trigger: S-05 reader of summaries, or a deploy whose run used the previous image

10. observability-fixes #3 remainder: egress proof through the Pi is intent (`proxy=set`), not route, until the first real daily run is read from the journal (`[human]` row 5.12).
    Trigger: the first real daily run showing `blocked` with the proxy set

## From impl-review (2026-11-11)

11. impl-review F6: `check` takes no lock and does not look at the sent fact before its weekday gate. A boot after Friday 09:15 (or on Saturday/Sunday) starts daily, friday and check together through `Persistent=true`: check runs at once, reports `not built`/`built, not sent` and mails an alarm, then the digest goes out. The reverse: a server down from Friday ~09:10 to Monday catches the check up on Monday and mails `missed` although the week was sent. Fix idea: `check` waits on the run lock (its `TimeoutStartSec` then needs the Friday wait added) and runs `check-sent` before the weekday gate, reporting `missed` only when the week is not sent (`deploy/systemd/ai-digest-run.sh` `mode_check`, `weekday_gate`).
    Trigger: a false alarm or false `missed` mail after server downtime around a Friday, or the owner's answer to [human] 5.15
    Closed by audit-fixes-batch (p5: check lock, After= ordering and the previous-week rule).

12. impl-review F7: the 06:00 Friday run that acquires the lock late (about 07:19, after a long daily catch-up) can still be active at 07:30, so systemd merges the 07:30 elapse into it; if that late attempt fails, there is no retry before the 09:15 check (which alarms). Fix idea: a third Friday elapse or `flock -w` short enough that build plus send end before 07:30.
    Trigger: a Friday whose 06:00 run started its steps after 07:15

13. impl-review F8: hardening hygiene. (a) The hardened docker flag set is written three times (`step`, `alert_container` in the wrapper, `wrap=` in `scripts/image-smoke.sh`) with no test pinning the alert copy against `step`; (b) `ad-ops-root` `cmd_runs` reads the whole `ai-digest-run` journal before `tail -n 30` (bound with `--since -14d` or `-n`); (c) `notify-failure` could also run `scrubUserinfo` (`fatal.ts`) over the journal as a second layer against a proxy credential the engine failed to scrub; (d) `fetch`, `summarise` and `send` each get every secret of `secrets.env` (per-step env files would narrow it).
    Trigger: the next change to `deploy/systemd/ai-digest-run.sh` or `deploy/ops/ad-ops-root`, or the batched audit-fix slice
    Closed by audit-fixes-batch (p4 (a, flag set pinned by a test), p3 (c, userinfo scrub), p5 (b, runs --since -14d); (d) carried to the new follow-ups).

## From the owner's decisions (Step 6, 2026-11-11)

14. SMTP readiness check (owner decision on [human] 5.14, audit 2026-11-11_2203 OB-1): the same-VPS check stays, but a broken SMTP configuration must surface before Friday. Each daily run verifies the mail transport (connect + auth, no mail sent) and fails loudly when it cannot; the failure is visible in the journal and `ad-ops runs` even when the alert mail itself cannot leave.
    Trigger: the batched audit-fix slice
    Closed by audit-fixes-batch (p3 and p4: `check-mail` step in the daily run).

15. Check also watches collection (owner decision, audit 2026-11-11_2203 OB-2): the Friday check alarms when the last successful daily run is older than about 2 days or the daily timer is not enabled/active, not only when the week was not sent.
    Trigger: the batched audit-fix slice
    Closed by audit-fixes-batch (p5: check liveness (stamp, timers)).

16. Alert only on real outages (owner decision, audit 2026-11-11_2203 OB-3): a daily run whose worst step code is 1 because single items failed (a channel, a `blocked` video, one summary) stays in the journal and the digest without a failure mail; the mail goes out for code 2/3 or a stopped batch (3 in a row, usage limit, auth). Friday and check keep alerting on any non-zero code.
    Trigger: the batched audit-fix slice
    Closed by audit-fixes-batch (p4: daily alert policy).

17. Misleading alert log line: a manual `systemctl start ai-digest-alert@….service.service` has no `MONITOR_INVOCATION_ID` because it was not started by `OnFailure=`, yet the wrapper prints `no MONITOR_INVOCATION_ID (systemd < 251)` on systemd 255 (seen in the 5.11 test). Say "not started by OnFailure= or systemd < 251" instead (`deploy/systemd/ai-digest-run.sh` `mode_alert`).
    Trigger: the batched audit-fix slice
    Closed by audit-fixes-batch (p4: no-MONITOR_INVOCATION_ID wording).
