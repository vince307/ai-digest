# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-tdd` Phase 2 step of run `2026-11-09-f02-f03`. Phases 1 (`f97dfd7`) and 2 (`7ea69e6`, `ad-ops-root` proxy file, exit 3, lock) are committed
with their automated rows ticked; Phase 3 (image smoke through a fake proxy, Driver `impl`) is next. The next agent must not get wrong: the Phase 1 pinned
CONNECT-403 cause string is `fetch failed: Request was cancelled.` and Phase 3 reuses it as the positive proof; the proxy env is exactly the five lines
`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY=localhost,127.0.0.1`, `NODE_USE_ENV_PROXY=1`, `NODE_OPTIONS=--disable-warning=UNDICI-EHPA`, in that order, and no real proxy address is ever written anywhere.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 4 docs commits + `f97dfd7` (P1 code) + a P1 docs commit + `7ea69e6` (P2 code) + one docs commit with this handoff and the ticked rows |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged by this step (`plan_reviewed`) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` after this step: 23 (Phase 1: 1.5, 1.6 reviewer; Phase 2: 2.7, 2.8 reviewer; Phases 3-4) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/ops/ad-ops-root` | `read_proxy_file` (strict validation, fixed reasons), `image_check` (yes/no/unknown), `cleanup` called from the one EXIT trap, `cmd_probe_transcripts` (proxy file, tag, image, `flock` on `.probe.lock` never removed, stale `.probe-env.*`/`.probe-out.*` removal, `docker rm -f`, root-only `--env-file` via bash builtins, `tee` stdout copy, exit 0/1/3), `cmd_status` with `proxy_file=`, help lists exit codes |
| `deploy/ops/ad-ops.test.ts` | stubs extended (docker env-file copy, stderr, run stdout; `flock`); 28 new/changed cases in `describe("probe-transcripts")` and `ad-ops-root` status/help |
| `deploy/ops/install-ops.test.sh` | probe check now expects 3; new PASS lines `installer creates no transcript-proxy file` and `probe-transcripts proxy file: root-owned accepted, foreign owner and symlink refused with exit 3, value never printed` |
| `context/changes/transcript-home-proxy/plan.md` | rows 2.1-2.6 ticked with `7ea69e6` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| RED (`vitest run deploy`, tests changed only) | 35 failed on assertions, e.g. `expected 'ad-ops commands:\n  help …' to contain 'exit codes: 0 '`, `expected +0 to be 3` (invalid proxy file accepted), `expected 1 to be 3` (no APP_TAG), `expected false to be true` (`.probe.lock` missing); the other 2 files passed |
| GREEN `vitest run deploy` | 3 files, 108 tests passed |
| `node_modules/.bin/vitest run --passWithNoTests` | 23 files, 441 tests passed (baseline 22 / 395; after P1 23 / 413; P2 delta +28 tests, +0 files) |
| installer container test | all PASS lines incl. both new ones, `ALL PASSED` |
| shellcheck (AGENTS.md command) | clean after dropping an unused `extra` variable (`read -r _`); `bash -n` clean |
| `pnpm lint`; `next typegen && tsc --noEmit`; `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no` |
| Break (a): add `-e HTTPS_PROXY=<value>` | red: the 3 valid-file cases (argv/stdout contract). Restored. Meta-check: also proves the argv assertion and the DRY pin, not only the env-file content |
| Break (b): drop the owner check | unit tests stay GREEN (dry-run owner is the invoking uid, a foreign owner cannot be built unprivileged); the Ubuntu container test went RED on `proxy file: foreign owner message`. Restored. Meta-check: the owner guarantee is proven only by the container test |
| Break (c): second `trap cleanup EXIT` | first GREEN (a gap), so a case was added asserting `AUDIT: result exit=0 probe-transcripts` with the env-file cleanup; re-broken: red on the 3 valid-file cases. Restored |
| Break (d): exit 1 without summaries returns 1 | red: `container exit 1 without both summary lines is exit 3`. Restored |
| Server contact / real YouTube / real proxy value | none; fake values in tests are `100.64.0.x`, `proxy.example.com` and throwaway credentials |

## 4. Next command

`/10x-implement transcript-home-proxy phase 3`

## 5. Open

- Reviewer rows: 1.5, 1.6, 2.7 (read `cmd_probe_transcripts`), 2.8 (ops-check log shows `exits 3 before docker` PASS line at ship).
- Manual-only rows (human checklist, plan Phase 4): 4.7 Pi tinyproxy + ACL; 4.8 server file `/opt/ai-digest/transcript-proxy` root:root 0600 (+ no `proxies` in `/root/.docker/config.json`); 4.9 bridge to tailnet reachability; 4.10 ops re-install; 4.11 new image via `Deploy` or § 6; 4.12 re-probe + § 12 row; 4.13 close OQ2 and F-03; 4.14 confirm decisions.
- Risks: bridge egress inferred; `NODE_USE_ENV_PROXY` experimental; proxy host:port may show in a yt-dlp row; Docker CLI `proxies` injection. A DNS-name proxy is accepted (any lowercase name with an alphabetic TLD), so a name resolving to a non-tailnet address passes (decision 4.14).
- The env-file value check in `ad-ops.test.ts` covers argv/stdout/log; root ownership is covered only by `install-ops.test.sh` (ops-check job).
- Archive rule: F-03 `in-progress`, S-03 stays `proposed`. Follow-ups written in Phase 4. Profile change: none. Migration: none.

## 6. Autonomous decisions

- TDD skill's manual gate / commit message / next-phase prompts: decided in place: commit only the planned set with a Polish message, stop after Phase 2. Would change: unrelated dirty paths (none existed).
- Commit title: `ad-ops-root przekazuje plik proxy tylko kontenerowi probe, kod wyjścia 3`. Would change: a maintainer wording preference.
- Hostname rule: lowercase DNS name, at least 2 labels, TLD `[a-z]{2,63}`; octets without leading zeros. Rejected: allowing single-label hosts (MagicDNS short names are not guaranteed inside a bridge container). Would change: the maintainer wanting a short tailnet name.
- Added a stdout-copy temp file `.probe-out.*` (same cleanup and stale removal as `.probe-env.*`) to count `summary mechanism=` lines. Rejected: parsing the live stream (would alter pass-through).
- Added the AUDIT-line assertion after break (c) showed the second-trap break was undetected. Would change: nothing; it is a test gap closed.
