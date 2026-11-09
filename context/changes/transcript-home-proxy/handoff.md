# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-implement` Phase 4 step of run `2026-11-09-f02-f03`. All four phases are committed (P1 `f97dfd7`, P2 `7ea69e6`, P3 `34b6c43`, P4 `442107e`, docs only); `change.md` is `implemented`. The next agent must not get wrong: F-03 is archived as `in-progress` (never `done`), S-03 stays `proposed`, and no real proxy address or password is in the repo.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | docs commits + `f97dfd7` (P1) + `7ea69e6` (P2) + `34b6c43` (P3) + `442107e` (P4) + docs/epilogue commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`: 14 (reviewer 1.5, 1.6, 2.7, 2.8, 3.5, 4.6; human 4.7-4.14) |
| Working tree | clean after the closing docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/README.md` | § 1 row for `/opt/ai-digest/transcript-proxy`; § 12 header `proxy=`, `proxy_file=`, exit codes 0/1/2/3, `Pośrednik` column (`brak` for 2026-11-09), pointer to § 14; new § 14 "Pośrednik domowy dla transkryptów (F-03)": how it works, line format, order after § 13, seven steps (Pi tinyproxy + Tailscale ACL, server file root:root 0600 + no docker `proxies`, bridge-to-tailnet one-liner, ops re-install, new image, re-probe + § 12 row, close OQ2/F-03), paid-proxy fallback through the same file; placeholders only |
| `AGENTS.md` | `probe-transcripts` entry: proxy env, `proxy=`, `ssh ad-ops` exit 3 and the server file |
| `scripts/image-smoke.sh` | header comment updated (fake proxy) |
| `context/changes/transcript-home-proxy/follow-ups/review-fixes.md` | 5 follow-ups, each with `Trigger:` |
| `context/changes/transcript-home-proxy/plan.md`, `change.md`, `handoff.md` | rows 4.1-4.5 ticked `442107e`; status; this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| `pnpm lint`; `next typegen && tsc --noEmit`; `pnpm build` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 23 files, 441 tests (baseline 22 / 395; P1-P3 deltas, P4 +0: docs only) |
| shellcheck (AGENTS.md command) | clean (exit 0) |
| `validate-rule-files.sh` | PASS |
| Seam sweep | `exits 1 before docker` only in `deploy/ops/ad-deploy.test.ts` (ad-deploy login case, unrelated, kept); `albo kontener nie zadziałał` gone; `transcript-proxy` in ad-ops-root (4), install-ops.test.sh (3), README (3); hardening one-liner in ad-ops-root and image-smoke.sh (ad-deploy-root's quoted variant: 1); no proxy var in Dockerfile, docker/, install-ops.sh; 5 `Trigger:` lines. The literal `NODE_USE_ENV_PROXY=1` appears in ad-ops-root, image-smoke.sh, README but NOT in `proxy.test.ts` (it sets `NODE_USE_ENV_PROXY = "1"` and the five-line equality is asserted in ad-ops.test.ts): plan check wording only, name consistent, no change. Stale comment fixed in image-smoke.sh header. Helpers duplicated across ad-ops-root/ad-deploy-root (`image inspect`, hardening flags) differ on purpose (ad-ops needs No-such-image classification); left |
| Break: `proxy_file=` renamed to `proxy-file=` in § 14 only | `rg -c "proxy_file=" deploy/README.md` fell 5 to 1 (the § 12 mention). Restored (5). Meta-check: the grep catches a drifted key, not file existence |
| Docs-only phase | no Vitest delta; E2E skipped: `Full e2e in phase gate: no` |
| Server / Pi / real YouTube | none touched |

## 4. Next command

`/10x-impl-review transcript-home-proxy`

## 5. Open

- Reviewer rows: 1.5, 1.6, 2.7, 2.8, 3.5, 4.6 (README § 12 and § 14 read as the maintainer).
- Human checklist in order, after F-02's § 13 steps (`deploy/README.md` § 14): 4.7 Pi tinyproxy + ACL; 4.8 server file; 4.9 reachability one-liner prints `ok`; 4.10 ops re-install; 4.11 new image via `Deploy` or § 6; 4.12 `ssh ad-ops probe-transcripts` + § 12 row; 4.13 close OQ2 and F-03; 4.14 confirm decisions.
- Follow-ups: `context/changes/transcript-home-proxy/follow-ups/review-fixes.md`.
- Archive rule (plan "Archive handling (roadmap)"): F-03 `in-progress`, S-03 `proposed`, Backlog note text fixed there. Profile change: none. Migration: none.
- Risks unchanged: bridge egress inferred; `NODE_USE_ENV_PROXY` experimental; DNS-name proxy accepted.

## 6. Autonomous decisions

- Skill prompts (exec mode, commit message, manual gate, epilogue): implemented in context, approved proposed messages, stopped after the last phase and ran the epilogue with `implemented` despite open reviewer/human rows. Would change: a maintainer preference.
- Phase commit typed `docs(...)` (only docs and one comment changed). Would change: none.
- § 14 allows a DNS name or tailnet IPv4 and says `%` in credentials is refused, mirroring `read_proxy_file`. Would change: validator edits.
- Seam check on `proxy.test.ts` literal not forced to match; rewording a test only to satisfy a grep rejected.
- Earlier phases' decisions: see git history of this file.
