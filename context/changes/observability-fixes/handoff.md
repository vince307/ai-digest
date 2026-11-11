# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 2` step of run `2026-11-10-s03-s04`. Phase 2 is committed (`040b249`, driver `tdd`, no redirect). The next agent must not get wrong: `chain.ts` caps each half of the stored detail (150) and does NOT cap the joined string, and `sanitizeDetail(text, max = 200)` now has a `max` parameter; Phase 3 keeps reusing `causeChain`/`describeError` from `fatal.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | Phase 2 `040b249` on top of the Phase 1 handoff `fa58d29`, plus this handoff/sha docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | 36 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/transcripts/fallback.ts` | `RATE_LIMITED` (tested with `BLOCKED`, before `UNAVAILABLE`), `firstMatchingLine`; blocked/age detail is the first matching ERROR or WARNING line |
| `src/core/transcripts/chain.ts` | `RANK` blocked(4) above unavailable/age_restricted(3); `describe` caps each half at `HALF_MAX` 150; joined detail uncapped |
| `src/core/transcripts/primary.ts` | `errorDetail` uses `causeChain`, appends the deepest message with `proxy:` prefix for tunnel failures; `Observation.timeout` gives `timeout after <ms> ms on <paths>` |
| `src/core/transcripts/types.ts` | `sanitizeDetail(text, max = 200)` |
| `src/core/run-transcripts.ts` | summary line ends ` degraded=<n>` (ok rows whose detail starts `innertube `) |
| `scripts/image-smoke.sh` | CONNECT-403 check also requires `403` on the 4 youtube-transcript rows |
| tests | `fallback.test.ts` (rate limit, WARNING-only), `primary.test.ts` (3-level proxy chain, timeout path), `proxy.test.ts` (403 in rows), `run-transcripts.test.ts` (merge rows, waiting again, per-half cap, `degraded=`), sample `STDERR_RATE_LIMITED` in `doc-shaped-samples.ts` |
| `context/changes/observability-fixes/plan.md` | rows 2.1-2.5 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (tests + sample only) | 11 failed in 4 files; first: `AssertionError: expected 'unavailable' to be 'blocked'` (rate-limit and merge rows); also `expected 'fetch failed: Request was cancelled.' to contain 'proxy:'`, `expected 'timeout: request exceeded the per-req…' to contain '/youtubei/v1/player'`, `expected 'ERROR: unable to download video data' to contain 'HTTP Error 403: Forbidden'`, and the `degraded=` summary mismatch |
| GREEN: `src/core/transcripts` + `run-transcripts.test.ts` (sandbox disabled) | 5 files, 88 tests pass |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 33 files (baseline 33, +0); 600 tests (Phase 1 handoff 592, +8; main 577) |
| `docker build --platform linux/amd64 -t ai-digest:of-p2 .` + `scripts/image-smoke.sh ai-digest:of-p2` | `ALL PASSED`, incl. the fake-proxy PASS line with the new 403 check |
| Break (a) `UNAVAILABLE` tested before `RATE_LIMITED` | red: only the rate-limit case; `STDERR_SIGN_IN` stayed green (the order is what is pinned); restored |
| Break (b) old `RANK` | red: both merge rows + "waiting again"; restored |
| Break (c) one cause level only | red: 3-level proxy case and `proxy.test.ts` 403 case; restored |
| Break (d) cap the joined string | FIRST STAYED GREEN (joined detail stayed under 200 chars with a short fallback half); test strengthened (fallback half ~190 chars, joined must exceed 200), rerun: red; restored. Meta-check: the strengthened test proves the joined string is uncapped, not only that the fallback half survives |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd observability-fixes phase 3`

## 5. Open

- **`[reviewer]` rows 1.5, 2.6, 2.7** unticked (2.6 is CI at ship; 2.7: `deploy/README.md` § 12 vs probe detail not checked by this step).
- **`[human]` rows** (plan Progress): 5.8 reinstall `deploy/ops/`; 6.11 first live `scripts/prod-drift.sh`; 6.12 C3 threshold; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- Local image tag `ai-digest:of-p2` can be removed (`docker rmi ai-digest:of-p2`).
- Docs owed to Phase 6: `AGENTS.md` `fetch` line (`truncated=`), `transcripts` line (`degraded=`, a rate limit is now `blocked`).
- The timeout detail lists every path that timed out, in order (`on /youtubei/v1/player, /watch`), because the library retries via the watch page.

## 6. Autonomous decisions

- **No stub for RED**: the touched symbols already existed, so tests failed on assertions directly. Would change: nothing.
- **Mixed phase**: TDD for classification; image rebuild + smoke and the `image-smoke.sh` assertion done inline; driver stays `tdd`.
- **Timeout detail names all timed-out paths**, not only one (real runs time out on `player` then `watch`). Would change: a consumer wanting one path.
- **`errorDetail` shape**: `fetch failed: <first cause code|message>; [proxy: ]<deepest message>`; a one-level proxy cause becomes `fetch failed: proxy: <msg>`. Would change: Phase 6 docs needing another shape.
- **Break (d) test strengthened** after it stayed green (see §3).
- **Manual gate, commit message, unrelated dirty paths**: decided in place (planned set only, proposed message, stop after the phase).
