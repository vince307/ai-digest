# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-tdd portal-sources phase 3` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 3 (SSRF guard, the two Server Actions, the `sources_channels=` readiness line, ops filter, `portal-local.sh` key unset) is implemented test-first and committed (`107ad55`); rows 3.1-3.3 ticked. The one thing the next agent must not get wrong: **the Phase 4 page must drive `addSourceAction`/`removeSourceAction` (form field `input`, `useActionState` with `SourceFormState`) and never import `src/core` into a client file; the actions already call `requireSession()` first.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, p1 `5bd3414`, p2 `f2abd2a`, p3 `107ad55` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (3.4, 3.5 [reviewer]; 3.6-3.8 [human]; Phases 4-5; 1.5, 1.6, 2.4 [reviewer]) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/net/address.ts` | `isBlockedAddress(ip)`: v4 ranges, v6 loopback/ULA/link-local/multicast, mapped (dotted and hex), compatible, NAT64, 6to4; unparsable = blocked |
| `src/core/blogs/guarded-fetch.ts` | `createGuardedFetch({isBlocked, lookup, maxRedirects})`, `BlockedAddressError`; node `http(s).request`, per-request agent, `lookup` hook with `options.all`, manual redirects, literal IPs checked before dialing |
| `src/core/blogs/feed-check.ts` | `checkFeed` rethrows `BlockedAddressError` unchanged |
| `src/core/sources/operations.ts` | `feedFetch` optional, default `createGuardedFetch()`; `BlockedAddressError` -> `refused/blocked_address` (fixed detail, no URL) |
| `src/core/run-add-source.ts` | `RunAddSourceDeps.feedFetch?`; the CLI default deps carry the guarded fetch |
| `src/app/sources/actions.ts`, `types.ts` | `addSourceAction`, `removeSourceAction` (`requireSession` first, `engineRoot`, shared operations, `revalidatePath("/sources")` and `"/"` on success only, one `portal: source_add result=… kind=…` / `source_remove result=…` line), `SourceFormState` |
| `src/core/portal/readiness.ts` | `sources_channels=enabled|disabled` last line, informational |
| `deploy/readiness-fixtures.ts`, `deploy/ops/ad-ops-root`, `scripts/portal-local.sh` | two fixture rows; `runs` filter keeps `source_add|source_remove`; `serve` and `smoke` drop `YOUTUBE_API_KEY` |
| tests | `net/address.test.ts`, `blogs/guarded-fetch.test.ts`, `blogs/feed-check.test.ts`, `sources/operations.test.ts`, `app/sources/actions.test.ts`, `portal/readiness.test.ts`, `deploy/ops/ad-ops.test.ts`, `scripts/portal-local.test.ts`, `tests/e2e/portal-readiness.anon.spec.ts` |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs) | address: 53 red (`expected false to be true`); guarded fetch: `AssertionError: expected 'stub' to be '<feed/>'`; checkFeed: `expected Error: feed request failed (BlockedAddres… to be BlockedAddressError`; actions: 22 red (stub returned `failed`, no session check); readiness: `expected [ 'ready=yes', 'config=ok', …(5) ] to deeply equal [ … (6) ]`; portal-local `expected 'AIzaSyNOT-REAL' to be undefined`; ad-ops filter `expected [ …(9) ] to deeply equal [ …(12) ]` (observed) |
| GREEN | full Vitest 96 files / 2186 tests (observed) |
| Break: `requireSession` removed from `removeSourceAction` | 1 red (`promise resolved "{ tone: 'ok', code: 'removed' }" instead of rejecting`). Meta-check: the test is under `src/app`, so it runs under the widened `include` (observed, restored) |
| Break: lookup hook skipped on redirect hops | 3 red (second-hop case: the hop dialed real DNS, `ENOTFOUND`, not `BlockedAddressError`; relative redirect and max-redirect cases too). Meta-check: proves the per-hop check, not only the first URL (observed, restored) |
| Break: `sources_channels=disabled` put into `problems` | 11 red incl. the `ready` unchanged cases (observed, restored) |
| `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh deploy/ops/ad-backup` | exit 0 |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | baseline 93 files / 2060 + 3 files / + 126 tests = 96 / 2186 (observed) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` | 33 passed (baseline 33; readiness spec expects the new line; no new spec in this phase) |
| shellcheck (repo set), `install-ops.test.sh` in Docker | clean, `ALL PASSED` |
| Ports 3100-3103 | free after the run |
| Lessons file | absent |

## 4. Next command

`/10x-implement portal-sources phase 4` (Phase 4, `Driver: impl`)

## 5. Open

- Phase 4 (impl, e2e yes) and Phase 5 (e2e) as in the plan; rows 3.4, 3.5 [reviewer], 3.6-3.8 [human] not mine.
- `SourceFormState.code` words and tones for the UI: added ok (warning with `warnings` words), refused reasons warning, `no_key`/`temporary`/`busy`/`failed`/`unavailable` error.
- Phase 5 contract (plan-review F2): the spec requires `sources_channels=disabled` from `/api/health/ready` and the seed removes `data/sources.yaml` and its lock.
- The blocked-address CLI line still echoes the typed input (`Refused <input>: the address is not a public destination`); the portal state and logs carry no input.
- Follow-ups still to record in `follow-ups/review-fixes.md` (plan "out of scope"): channels.json not pruned on remove, feed autodiscovery re-deferred, no SSRF guard on collector fetches (the daily `fetch` still uses plain `fetch`).

## 6. Autonomous decisions

- **Manual gate, unrelated-dirty-paths, commit-message prompts**: planned set only, proposed Polish subject, stop after the phase (split point not needed; the whole phase fit). Would change: none.
- **`feedFetch` optional in `SourceOpsDeps`, default guarded** (plan: "default feedFetch"); the CLI's default deps pass the guarded fetch explicitly, tests that inject `fetch` only fall back to it. Rejected: guard inside `checkFeed`. Would change: a collector needing the guard too.
- **`SourceFormState` carries optional `warnings` words** beyond the planned `{tone, code}` so the page can show the three add warnings; fixed words only.
- **Action log words**: `refused` with reason `blocked_address` logs `result=blocked`; an unconfigured root logs `unavailable` (add) or `failed` (remove); every result is one line (unique dedup key, not the 60 s dedup). An exception from an operation is `failed`, no message kept.
- **Guard details**: any blocked answer among several refuses the hop; a lookup that returns no answer is refused; `64:ff9b:1::/48` and the deprecated v4-compatible forms are blocked; the Response is built from the node stream (no decompression is requested).
- **Existing readiness tests** that read `lines.at(-1)` as the chat line now read `at(-2)` (the new line is last).
