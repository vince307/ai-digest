# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-plan-review` step of run `2026-11-08-pending-f01`: verdict PROCEED, one CRITICAL and two WARNINGs fixed in `plan.md`, `change.md` is `plan_reviewed`. The next agent drives Phase 1 test-first and must classify `unavailable` only from an OBSERVED player status — never from `YoutubeTranscriptVideoUnavailableError` alone (plan-review F1) — and must never claim a server result.

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 4 on the branch after this step: identity, research, plan, `docs(server-transcript-probe): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`): 22 automated, 9 manual (2 `[reviewer]`, 2 `[reviewer] (CI at ship)`, 5 `[human]`) |
| Working tree | clean after the commit |
| Roadmap | F-01 `planning` (unchanged by this step); archive sets `in-progress`, never `done` — now spelled out in `plan.md` `## Archive handling (roadmap)`; S-03 stays `blocked` |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/server-transcript-probe/reviews/plan-review.md` | review report: 1 critical, 2 warnings, 5 observations, ends `VERDICT: PROCEED — …` |
| `context/changes/server-transcript-probe/plan.md` | fixes: primary precedence (`unavailable` only from observed player status; watch page without player response → `error`), +1 primary test (consent page) → Phase 1 +28 tests, Phase 3 gate delta +35; `ad-ops-root` exit 137 message; `## Archive handling (roadmap)`; empty-transcript detail; Known risks (empty transcript, orphaned container, no `--cpus`); row 3.15 asks the maintainer to confirm the probe videos and record place |
| `context/changes/server-transcript-probe/plan-brief.md` | Phase 1 test count +27 → +28 |
| `context/changes/server-transcript-probe/change.md` | `status: plan_reviewed` |
| `context/changes/server-transcript-probe/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| `npm pack youtube-transcript@1.3.1` (scratch dir, scratch cache) + read `dist/esm/index.js` | `TranscriptConfig.fetch` used for player, watch page and timedtext; InnerTube `catch { return undefined }`; `fetchViaWebPage` throws `YoutubeTranscriptVideoUnavailableError` on any page without `"playabilityStatus":` (source of F1); ESM+CJS exports |
| Read `deploy/ops/ad-ops-root`, `ad-ops`, `ad-ops.test.ts`, `install-ops.test.sh`, `Dockerfile`, `scripts/image-smoke.sh`, `src/core/cli.ts` | plan's current-state claims hold; `ad-ops.test.ts` one probe `it` → 25 − 1 + 8 = 32 ✓; installer test writes no `/opt/ai-digest/deploy.env` |
| `which yt-dlp timeout gtimeout` (Mac) | all not found — `timeout` stub needed, criterion 1.4's "yt-dlp not found" holds |
| `docker images ai-digest` (sandbox disabled) | `ai-digest:local` 15 h old — available for Phase 1's yt-dlp recordings |
| `.ci-local/a866c4793708b4d16f2a70f22a885861cae74f52/*.log` | contains `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `PASS: forced command reaches ad-ops-root through sudo; rejections hold`, `deploy/ops/ad-ops.test.ts (25 tests)`, `ALL PASSED` — `(CI at ship)` anchors real |
| Progress↔criteria count after edits | P1 8+1, P2 6+1, P3 8+7; 31 unchecked rows |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step; baseline 301 tests / 16 files inherited from the contract, unverified |

## 4. Next command

`/10x-tdd server-transcript-probe phase 1`

## 5. Open

For Phase 1 (`plan.md` Phase 1, `src/core/transcripts/primary.ts`):
- F1: the consent-page test (InnerTube `OK` without tracks, watch page from `consent.youtube.com` without `"playabilityStatus":`) must end `error`, not `unavailable`; the observing `fetch` records `response.url` host.
- Network needs: `registry.npmjs.org` for the pin (npm's home cache has root-owned files — use a scratch `npm_config_cache` or pnpm), `www.youtube.com` for recordings and the Mac run.
- Doc-shaped block fixtures are not recordings; `src/core/transcripts/doc-shaped-samples.ts` must say so.
- `--ignore-no-formats-error` still unverified against a server answer (Phase 2 local run).

Human checklist (Phase 3 `[human]` rows, maintainer only, after merge):
- [ ] 3.11 Dispatch `Image` on merged `main`, note the sha.
- [ ] 3.12 Server: pull the image, set `APP_TAG` (`deploy/README.md` § 6).
- [ ] 3.13 Server: re-install ops from merged `main` (`deploy/README.md` § 3).
- [ ] 3.14 Mac: `ssh ad-ops probe-transcripts`; record in `deploy/README.md` § 12 "Wyniki".
- [ ] 3.15 Resolve PRD Open Question 2 and roadmap F-01/S-03 through their skills; confirm the four probe videos and § 12 as the record place.

Follow-ups: Phase 3 writes `context/changes/server-transcript-probe/follow-ups/review-fixes.md` (three `Trigger:` entries). Archive: follow `plan.md` `## Archive handling (roadmap)` — the archive skill's default `done` is overridden.

## 6. Autonomous decisions

- **Triage without a human** (contract: CRITICAL → fix, WARNING → fix if obvious). F1, F2, F3, F4, F7 fixed in `plan.md`; F5, F6, F8 accepted and recorded. Would change: the maintainer reviewing the report and dismissing F1.
- **F1 classification: library `VideoUnavailableError` alone → `error`, not `blocked`.** Rejected: `blocked` (a consent wall is not proven a block). Why: honest class plus a detail naming status and host lets the maintainer judge. Would change: a server run showing consent pages are the datacenter block itself.
- **Phase 1 not split** (+28 tests). Why: small independent modules with exact fixture specs; one fresh agent can finish. Would change: the Phase 1 agent returning `NEEDS_CONTINUATION`.
- **No `--cpus` added** to the hardened argv. Why: sequential short probe; memory/pids already bound it; changing the pinned argv adds churn. Would change: a security review or the server owner asking for a CPU cap.
- **No sub-agent** for Step 3 of the skill: the risky claims (library flow, ad-ops-root, tests, CI anchors) were checked directly in a few reads. Would change: a larger blast radius.
- **Verdict PROCEED**, not RETHINK: the approach (observing fetch, fixed hardened container, `[human]` server rows) is right; the issues were local. Would change: evidence that `youtube-transcript` 1.3.1 cannot be observed through `fetch` (disproved by its source).
