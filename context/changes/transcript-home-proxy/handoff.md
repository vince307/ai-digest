# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-09-f02-f03`. Phase 1 (engine honours and reports the proxy) is committed
`f97dfd7` and its automated rows 1.1-1.4 are ticked; Phase 2 (`ad-ops-root`, Driver `tdd`) is next. The next agent must not get
wrong: the proxy value reaches the probe container only through `ad-ops-root`'s root-only temp `--env-file` written with bash builtins;
`.probe.lock` is never deleted; the pinned CONNECT-403 cause string is `fetch failed: Request was cancelled.` (observed, Node 22 under
`tsx`) and Phase 3's smoke reuses it as the positive proof.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 4 docs commits + `f97dfd7` (Phase 1 code) + one docs commit with this handoff and the ticked rows |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing`-equivalent not set by this step (stays `plan_reviewed`; orchestrator/next step may flip it) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` after this step: 29 (2 Phase-1 `[reviewer]` rows + Phases 2-4) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/transcripts/proxy.test.ts` | new: fake CONNECT-403 proxy, guard child first, `tsx` child of the real CLI, stub `yt-dlp` on PATH |
| `src/core/transcripts/fallback.test.ts` / `fallback.ts` | P1: stderr classes before timeout, timeout kept in detail; proxy-tunnel 403 is `error` |
| `src/core/transcripts/primary.test.ts` / `primary.ts` | `errorDetail` appends `cause.code ?? cause.message`; P2 `innertubeFailure` annotation on `ok` via watch page |
| `src/core/transcripts/types.ts` | `sanitizeDetail` scrubs `scheme://userinfo@` |
| `src/core/run-probe-transcripts.test.ts` / `.ts` | exported `proxyReportFromEnv`, `ProxyReport`, `RunProbeDeps.proxy`, header `proxy=<none\|set>`, stderr warning |
| `context/changes/transcript-home-proxy/plan.md` | Progress rows 1.1-1.4 ticked with `f97dfd7` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| RED (vitest, only tests changed) | 17 new/changed cases failed on assertions, e.g. `proxy.test.ts`: `expected 'probe-transcripts: 4 videos x 2 mecha…' to match /proxy=set$/` (received the header without `proxy=`); `fallback.test.ts`: `expected 'error' to be 'blocked'`; `primary.test.ts`: `expected 'fetch failed' to be 'fetch failed: ECONNREFUSED'`; `proxyReportFromEnv is not a function` (new export). Other files passed. |
| GREEN `vitest run src/core/transcripts src/core/run-probe-transcripts.test.ts` | 4 files, 46 tests passed; `proxy.test.ts` observed 8 `CONNECT www.youtube.com:443` (>= 4), every one with proxy credentials |
| `--disable-warning=UNDICI-EHPA` under `tsx` | works: the `tsx` CLI child printed no `UNDICI-EHPA` line (asserted in `proxy.test.ts`; also tried by hand); the line stays in the five-line env |
| Break (a): drop `NODE_USE_ENV_PROXY` from child env | red in 48 ms on `guard fetch did not reach the fake proxy; probe child not spawned`; restored. Meta-check: proves the proof depends on Node's switch and a broken switch cannot spawn a probe toward a real host |
| Break (b): timeout-first order in `probeFallback` | red: `a plain timeout…` and `a timed out run whose stderr says HTTP Error 429…`; restored. Meta-check: the 429 case alone pins the order; the plain-timeout case also fails because the timeout note path was removed in the break |
| Break (c): remove the userinfo scrub | red: `sanitizeDetail scrubs userinfo…`; restored. Meta-check: the case asserts both `***@host:port` and absence of `u:p`, so it fails for a missing scrub, not a changed format |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK (after fixing `NodeJS.ProcessEnv` typing in `proxy.test.ts`) |
| `node_modules/.bin/vitest run --passWithNoTests` | 23 files passed, 413 tests (baseline 22 files / 395 tests; +1 file, +18 tests) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`; impl-review/CI run the whole suite |
| Server contact / real YouTube | none; the suite spawns only the fake proxy (internal 127.0.0.1) and the stub `yt-dlp` |

## 4. Next command

`/10x-tdd transcript-home-proxy phase 2`

## 5. Open

- Reviewer rows: 1.5 (read `proxy.test.ts`), 1.6 (gate log `Test Files … passed` at ship).
- Manual-only rows (human checklist, plan Phase 4): 4.7 Pi tinyproxy + ACL; 4.8 server file `/opt/ai-digest/transcript-proxy`
  root:root 0600 (+ no `proxies` in `/root/.docker/config.json`); 4.9 bridge to tailnet reachability; 4.10 ops re-install; 4.11 new
  image via `Deploy` or § 6; 4.12 re-probe + § 12 row; 4.13 close OQ2 and F-03; 4.14 confirm decisions.
- Risks: bridge egress inferred; `NODE_USE_ENV_PROXY` experimental (guard + smoke catch a change); proxy host:port may show in a
  yt-dlp row; Docker CLI `proxies` injection.
- `proxy.test.ts` takes ~7 s (3 x 2 s probe pauses); needs the sandbox disabled for `tsx` IPC.
- Archive rule: F-03 `in-progress`, S-03 stays `proposed`. Follow-ups written in Phase 4. Profile change: none. Migration: none.

## 6. Autonomous decisions

- TDD skill's manual gate / commit message / next-phase prompts: decided in place: commit only the planned set with the
  proposed Polish message, stop after Phase 1. Would change: unrelated dirty paths (none existed).
- Guard fetch targets `https://proxy-guard.invalid/` (CONNECT `proxy-guard.invalid:443`) instead of the plan's `http://…:80`: an
  `https` URL is what the probe's real requests use, so the guard exercises the same tunnel path. Rejected: plain `http`
  (would test a different code path). Would change: Node routing http targets through CONNECT as well, then either works.
- Added a second, negative guard case (switch off: the guard must see no tunnel) so the guard itself is proven. Rejected: only the
  positive case.
- `RunProbeDeps.proxy` is a required field (`{state, warning?}`); the existing harness got `proxy: {state: "none"}`. Rejected: optional
  field (a missing state must not silently print `proxy=none`).
- The plain-timeout test replaced `a timed out run -> error 'timeout'` as the plan specifies.
