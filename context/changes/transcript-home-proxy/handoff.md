# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-plan-review` step of run `2026-11-09-f02-f03`. The plan is reviewed (VERDICT: PROCEED), triaged
into `plan.md`, and `change.md` is `plan_reviewed`; Phase 1 (Driver `tdd`) is next. The next agent must not get wrong:
the proxy value reaches the probe container only through `ad-ops-root`'s root-only temp `--env-file`, written with bash
builtins; `.probe.lock` is never deleted (plan-review F2); `proxy.test.ts` must pin the CONNECT-403 cause string
(`fetch failed: Request was cancelled.` or whatever Node really reports) because Phase 3's smoke reuses it as the
positive proof (F3); any Vitest child deletes BOTH cases of every inherited `*_proxy` variable and runs the guard first.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 4 on top of `main` (identity; research; plan; `docs(transcript-home-proxy): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 33 (`grep -c '^- \[ \]' plan.md`), of which 8 `[human]`; unchanged by the review (no criteria added or removed) |
| Working tree | clean after the commit (only the files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/transcript-home-proxy/reviews/plan-review.md` | review report: 1 critical, 4 warnings, 3 observations, all decided; ends `VERDICT: PROCEED — …` |
| `context/changes/transcript-home-proxy/plan.md` | triage edits: Critical Implementation Details (never-the-value precision, builtins-only env-file, lock never removed, stale `.probe-env.*` cleanup), Phase 1 `proxy.test.ts` pins the cause string, Phase 2 case (7) lock/stale-file asserts, Phase 3 positive `youtube-transcript` proof + meta-check (a), Phase 4 seam check fixed for `ad-deploy-root`, § 14 step 2 `/root/.docker/config.json` check, three Known risks |
| `context/changes/transcript-home-proxy/change.md` | frontmatter `status: plan_reviewed` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| Paths/symbols the plan names (`ad-ops-root` `cmd_probe_transcripts`/`cmd_status`/one EXIT trap; `fallback.ts` `timedOut` before `BLOCKED`, `spawn` without `env`; `primary.ts` `classify`; `run-probe-transcripts.ts` header + `summary mechanism=`; `install-ops.test.sh` `exits 1 before docker`; `image-smoke.sh` `hard`) | all present as described |
| `rg` of the hardening literal over `ad-deploy-root` | 0 matches (quoted `--tmpfs "/tmp:…"`, line break) → F1, check rewritten |
| `NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:9 NODE_OPTIONS=--disable-warning=UNDICI-EHPA node -e "fetch(...)"` (Node v22.22.3, inherited proxy vars unset) | no `[UNDICI-EHPA]` line, `fetch failed ECONNREFUSED`; without `NODE_OPTIONS` the warning prints. Under `tsx`: not run (sandbox `listen EPERM`) |
| `grep Trigger:` over `context/archive/*/follow-ups/` | every follow-up naming this slice/F-01 result is in scope or carried with a reason |
| Progress ↔ phases | 6/8/5/14, one `## Progress`; `Driver:` tdd/tdd/impl/impl, `Full e2e in phase gate: no` ×4 |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline in contract: 22 files / 395 tests) |
| Server contact | none |

## 4. Next command

`/10x-tdd transcript-home-proxy` (Phase 1: Engine honours and reports the container's proxy, test-first)

## 5. Open

- Manual-only Progress rows (human checklist, plan Phase 4): 4.7 Pi tinyproxy + ACL; 4.8 server file
  `/opt/ai-digest/transcript-proxy` root:root 0600 (+ no `proxies` in `/root/.docker/config.json`); 4.9 bridge →
  tailnet reachability; 4.10 ops re-install; 4.11 new image via `Deploy` (after F-02 § 13) or § 6; 4.12 re-probe + § 12
  row; 4.13 close OQ2 and F-03; 4.14 confirm decisions (credentials in the proxy file, `user:pass@hostname`, exit 3).
- Risks (plan `## Known risks`): bridge → tailnet egress inferred (row 4.9); `NODE_USE_ENV_PROXY` experimental; proxy
  host:port can appear in a yt-dlp row detail (F4, accepted); Docker CLI `proxies` injection (F5); `--disable-warning`
  under `tsx` still to confirm in Phase 1 (plain `node` verified).
- Archive rule: F-03 → `in-progress`, S-03 stays `proposed`, Backlog note per plan § Archive handling (roadmap).
- Follow-ups to be written in Phase 4 (`follow-ups/review-fixes.md`, 5 `Trigger:` lines) — unchanged.
- Profile change: none. Migration: none.

## 6. Autonomous decisions

- Triage done in place (no `AskUserQuestion`): F1 fixed by narrowing the literal check to `ad-ops-root` +
  `image-smoke.sh` and a separate `--tmpfs "/tmp:…"` check for `ad-deploy-root`. Rejected: editing `ad-deploy-root`
  (out of scope, would need its re-install). Would change: a slice that reworks `ad-deploy-root` `smoke`.
- F2: lock file kept forever (mirror `ad-deploy-root`). Rejected: removing it in cleanup. Would change: none.
- F3: positive cause-string assertion. Rejected: relying on ENOTFOUND (Docker-version dependent) or the shared CONNECT
  count. Would change: Node reporting a different cause — then pin the observed one in both places.
- F4: accepted host:port exposure in yt-dlp rows, wording fixed. Rejected: scrubbing `host='…', port=…` in
  `sanitizeDetail` (would also hide direct-connection hosts that matter for diagnosis). Would change: the maintainer
  treating the proxy host as secret.
- F5: Known risk + runbook check. Rejected: lowercase duplicate lines in the env-file (changes the five-line contract,
  does not stop injection into other containers). Would change: a server found with a `proxies` block.
- Verdict PROCEED, not RETHINK: approach (env switch + yt-dlp env inheritance + root-owned file → `--env-file`) is
  grounded in code and research observations. Would change: Phase 1 finding `NODE_USE_ENV_PROXY` ineffective under `tsx`.
- Next command `/10x-tdd` because Phase 1 is `Driver: tdd` and no implementation exists (verified in code).
