# Follow-ups — transcript-home-proxy

1. Audit items P5-P7, P9 (probe-transcripts observability audit, PR #17) were left out of F-03.
   Trigger: S-03

2. `NODE_USE_ENV_PROXY` is experimental in Node (Stability 1.1): re-run `src/core/transcripts/proxy.test.ts` and `scripts/image-smoke.sh` on any Node change.
   Trigger: a change of the Node version in `Dockerfile` or `.nvmrc`

3. The S-03/S-07 engine container must get the same five-line env-file and only it (no Docker-wide proxy, no `proxies` in `/root/.docker/config.json`); reuse `read_proxy_file` in `deploy/ops/ad-ops-root`.
   Trigger: S-03, S-07

Closed by automatic-friday-run, phase 3: the wrapper reuses `read_proxy_file` and gives only the transcripts container the env-file

4. Percent-encoded credentials are refused by the validator in `read_proxy_file`; a paid proxy whose credentials need `%` needs a validator and test extension.
   Trigger: switching to a paid proxy whose credentials need `%`

5. Whether yt-dlp's `--js-runtimes node` solves challenges is still unobserved; record it in `deploy/README.md` § 12 and close `2026-11-08-vps-agent-ops` #2 / `2026-11-08-server-transcript-probe` #3.
   Trigger: the re-probe row (plan Phase 4 row 4.12)

6. (impl-review F3) `src/core/cli.ts` `main().then(…, err => console.error(err.message))` prints an unexpected top-level error without the userinfo scrub of `sanitizeDetail` (`src/core/transcripts/types.ts`). The probe never reaches it today (both mechanisms catch and sanitize per row), but the S-03/S-07 engine container that gets the proxy env-file runs `fetch`/transcript code whose errors may. Scrub `<scheme>://<userinfo>@` there too (without the 200-char cap) and add a case.
   Trigger: S-03, S-07 (the engine container receives the proxy env-file)

## Closed from earlier slices

- `2026-11-08-server-transcript-probe` #1 (both mechanisms blocked: cookies, proxy or another mechanism): closed 2026-11-09 by this change (proxy chosen; a `Closed` line there).
- `2026-11-08-server-transcript-probe` #3 and `2026-11-08-vps-agent-ops` #2 (`--js-runtimes node` from the server): still open, pointed at the re-probe row 4.12 and #5 above.

Closed here (observability-fixes, Phase 1): #6 — every fatal line now goes through `describeError` + `scrubUserinfo` in `src/core/fatal.ts`.
