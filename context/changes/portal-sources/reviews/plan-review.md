<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-sources Implementation Plan

- **Plan**: context/changes/portal-sources/plan.md
- **Mode**: Deep (claims checked against the code directly, no sub-agent)
- **Date**: 2026-11-16
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F3, F4; fixed) |
| Plan Completeness | WARNING (F1; fixed) |

## Grounding

12/12 paths ✓ (`scripts/portal-local.test.ts`, `deploy/ops/ad-ops.test.ts`, `src/core/portal/readiness.test.ts`,
`src/core/portal/log.ts`, `src/app/dashboard/source-list.tsx`, `src/components/reading-desk/nav.ts`,
`src/core/config/write-sources.ts`, `src/core/source-url.ts`, `tests/e2e/portal-readiness.anon.spec.ts`,
`tests/e2e/support/items-expected.ts`, `deploy/home/ai-digest-pull.test.ts`, `src/app/items/[id]/chat/actions.test.ts`);
symbols ✓ (`addSourceEntry`, `normalizeBlogUrl`, `parseSources`, `writeFileAtomic`, `checkFeed`, `SNAP_FILE_RE`,
`SUMS_LINE_RE`, `publish_backup` presence check, `vitest.config.ts` `include` with `src/app/**/*.test.ts`, `ad-ops-root`
`cmd_runs` filter alternation); brief↔plan ✓ (5 phases, same drivers and decisions).

## Hard safety checks (against the code)

| Check | Result |
|---|---|
| Every `sources.yaml` reader through the resolver | `rg 'sources\.yaml' src deploy scripts tests`: hand-joined readers are exactly `run-fetch.ts` `runFetch`, `run-add-source.ts` `runAddSource`, `status/dashboard.ts` `readEngineStatus`, `status/items.ts` `yamlSources`, `run-backup.ts` `runBackup` — all five in Phase 1 §2/§3/§4. `deploy/systemd/ai-digest-run.sh` only checks the snapshot file name in `publish_backup`; `scripts/image-smoke.sh` mounts the repo file at `/srv/ai-digest/sources.yaml` (root fallback, `fetch` exits 2 on the key as today); fixtures `engine-seed.ts`, `items.fixture.ts` write the root file (fallback). No other reader (`build-digest`, `summarise`, `channel-label.ts` do not read it). ✓ |
| Cron engine with `data/sources.yaml` absent / present; corrupt file loud | Resolver picks the data file whenever it exists, error names it, no fallback (Phase 1 §2 + deliberate break 1.3); a corrupt data file makes `fetch` exit 2 (daily wrapper alerts), the dashboard `sources_invalid`. ✓ |
| Installed wrapper + home pull script before reinstall | Snapshot keeps the name `sources.yaml`; `SNAP_FILE_RE`/`SUMS_LINE_RE` accept it; neither script parses `meta` content (grep: names only), so `sources_store=` is inert; Phase 1 asserts both scripts byte-identical to `c538ca8` and feeds them a data-store snapshot. ✓ |
| Rollback | Previously stated only „edits reappear on roll-forward”; the previous image's backups snapshot the pre-switch list — F3, fixed (exact consequences now in Migration Notes). |
| SSRF guard | Connect-time `lookup`, per-hop redirects, IPv6, mapped IPv6, 0.0.0.0, link-local/metadata in scope; gaps in the contract (hex-form mapped, brackets, `options.all`, global agent/proxy) — F4, fixed. Error type lost in `checkFeed` — F1, fixed. |
| FR-015 | Portal actions call `addSource`/`removeSource` from `src/core/sources/operations.ts`, the CLI prints over the same functions. ✓ |
| `requireSession` first | Both actions and the page (Phase 3 §2, Phase 4 §1, deliberate break 3.2, reviewer row 4.4). ✓ |
| Readiness never flips `ready`, never a problem name | Informational `sources_channels=` after `chat=`; fixture rows in `deploy/readiness-fixtures.ts` (the `chat=` precedent proves `ad-ops-root`, wrapper parser, `prod-verify.sh` ignore an unknown line); deliberate break 3.2. ✓ |
| No test touches `data/` or the network | Temp roots (existing `run-add-source.test.ts` child env pattern: `AI_DIGEST_ROOT=dir`, key deleted); guard tests on `127.0.0.1` with injected lookup; E2E refusals all pre-network. Reused E2E dir / reused server with a key — F2, fixed. ✓ |
| Portal healthy without `YOUTUBE_API_KEY` | Key read as presence only; channel adds `unavailable` before network; readiness informational. ✓ |
| `[reviewer] (CI at ship)` rows | `scripts/ci-local.sh --log 8b4679d1690aa1fdb2cb8f34a8f92f418b09d522 image`: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message` (line 126), `ALL PASSED` (153); `… ops-check`: `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` (98), `ALL PASSED` (102); `--log c538ca8…` → `reused dbf7698… same tree`. ✓ (observed, sandbox disabled) |
| Phase lines | `Driver:` and `Full e2e in phase gate:` present on all 5 phases and right: P1 tdd/no (no UI change, root fallback byte-identical; full E2E first at P3), P2 tdd/no (CLI), P3 tdd/yes (readiness spec expectation changes), P4 impl/yes (UI), P5 e2e/yes (after the P4 seam sweep). ✓ |
| Progress ↔ phases | 5 `## Phase` ↔ 5 `### Phase`, names identical; success bullets 4+2, 3+1, 3+5, 3+7, 2+1 map 1:1 to rows 1.1–5.3; no checkboxes in phase bodies. ✓ |

## Follow-ups whose `Trigger:` names this slice

| Follow-up | Plan | Judgement |
|---|---|---|
| observability-fixes 7 (AS-4, AS-10), 8 (AS-5) | In, Phase 2 (tests + deliberate breaks, row 2.4 closes them) | ✓ |
| db-offsite-backup 1 (`backup=not-enabled` alarm; Trigger: S-04 or S-06 planning) | Out: the backup set does not change | justified: the trigger asked for a decision at planning, and the reason that made it cheap (a wrapper edit for a new file) does not occur; stays open |
| add-source-command „cache expiry/refresh/removal” (Trigger: … or a remove request) | Out, re-recorded in Phase 4 follow-ups: `items.ts` `videoLabel` needs the cached handle of a removed channel | justified |
| blog-post-summaries 2 feed autodiscovery (Trigger: next edit of `run-add-source.ts`) | Re-deferred with a new trigger | justified (would add HTML fetch+parse behind a new guard) |
| failed-item-retries 7 (Trigger: S-06 touching `render.ts`) | Out — phase-1 S-06 name collision; `render.ts` untouched | justified |
| item-browse 9 (nav at 400 px; Trigger: next slice adding a nav link) | In: Phase 4 §3 + `[visual]` row 4.6 | ✓ |

## Product decisions vs PRD

Channel adds gated on the key (FR-010 literal: „kanał lub blog”), the one-time switch read as the first add/remove
(Constraints), removed sources' accepted items still reaching the digest (PRD silent) — none clearly wrong, each named
in a `[human]` row (3.6, 4.9, 4.8). Not overturned.

## Findings

### F1 — `checkFeed` swallows the guard's error type

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §1
- **Detail**: Plan: „A refusal throws `BlockedAddressError`, which `addSource` maps to `refused/blocked_address`” and
  „`checkFeed` keeps its signature”. Code: `src/core/blogs/feed-check.ts` `checkFeed` wraps every fetch throw in
  `new Error(\`feed request failed (${transportTags(err)})\`)`, so the operation would see a plain error and report
  `temporary` (CLI exit 2, portal „try again later”); the Phase 5 blocked-address E2E would fail late.
- **Fix**: `checkFeed` rethrows `BlockedAddressError` unchanged; file and test added to Phase 3 §1 and a success
  criterion („`addSource` returns `refused/blocked_address`, not `temporary`”).
- **Decision**: FIXED

### F2 — E2E state and key can leak in from a reused dir or server

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 §1/§2
- **Detail**: `tests/e2e/support/engine-seed.ts` `seedEngineRoot` rewrites `<root>/sources.yaml` but would never
  remove a `<root>/data/sources.yaml` written by the removal spec of an earlier run in a reused `AI_DIGEST_E2E_DIR`
  (`playwright.config.ts` `??=`): the store would shadow the seed and the removal spec would find no row (item-chat
  impl-review F9 class). `reuseExistingServer: !process.env.CI` reuses a server on 3102 that `portal-local.sh` did not
  start, which may carry `YOUTUBE_API_KEY`: the „channel unavailable” spec would then call YouTube (item-chat
  impl-review F3 class).
- **Fix**: seed removes `data/sources.yaml` and its lock first; `portal-sources.spec.ts` `beforeAll` requires
  `sources_channels=disabled` from `/api/health/ready` (contract added to Phase 5 §1).
- **Decision**: FIXED

### F3 — Rollback consequence incomplete: previous-image backups snapshot the stale list

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Migration Notes; Phase 4 §4 (§ 13 note)
- **Detail**: The previous image's `runBackup` copies `join(root, "sources.yaml")` unconditionally, so every nightly
  snapshot during a rollback carries the pre-switch list; a § 17 restore of one of them (which the new runbook puts at
  `root/data/sources.yaml`) would silently drop every portal edit. Also unstated: the previous image's `fetch` prunes
  `source_health` of portal-added sources. No data is lost by the rollback itself (`data/sources.yaml` untouched).
- **Fix**: Migration Notes now list the four exact consequences; § 13/§ 17 seam-sweep text says to restore a snapshot
  from outside the rollback window; § 7 says a hand edit of the root file after the switch is ignored; `Open Risks`
  entry added.
- **Decision**: FIXED

### F4 — Guard contract leaves bypasses to the implementer's knowledge

- **Severity**: 🔵 OBSERVATION (hard-safety item, so fixed in place)
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 §1
- **Detail**: (a) WHATWG `URL` turns `http://[::ffff:127.0.0.1]/` into hostname `[::ffff:7f00:1]` — hex form with
  brackets; a dotted-only mapped check and an unstripped `isIP("[…]")` would let it through to `lookup`, which for a
  literal is skipped. (b) Node 22.22 (image `node:22.22.3`) dials with `autoSelectFamily`, which calls `lookup` with
  `all: true`; a hook answering one address breaks every connection. (c) Using the global agent lets
  `NODE_USE_ENV_PROXY`/proxy env route the request through a proxy, where `lookup` resolves the proxy, not the target.
  (d) NAT64/6to4 embeddings of private IPv4 unlisted.
- **Fix**: contract now names both mapped spellings, bracket stripping, NAT64/6to4, unparsable = blocked,
  `options.all`, per-request agents; tests use URL forms (`[::1]`, `[::ffff:7f00:1]`, `[::ffff:a9fe:a9fe]`, `0.0.0.0`).
  - Strength: closes the known literal-host bypasses at plan time; cheap table rows.
  - Tradeoff: slightly larger address module.
  - Confidence: HIGH — URL normalisation and `autoSelectFamily` behaviour are Node/WHATWG facts.
  - Blind spot: IPv6 reachability of the portal container on the server not checked (Docker bridge default is v4-only).
- **Decision**: FIXED

### F5 — „leaves `data/` as it was” contradicts the handle cache write

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §3 Contract
- **Detail**: `runAddSource` today resolves uncached existing handles and writes `data/channels.json` even when the add
  is then refused (`run-add-source.test.ts` „resolves and caches an uncached existing handle during the comparison”);
  the plan's wording would make a faithful port fail its own „no file under data/” assertion.
- **Fix**: contract reworded: no store, lock or temp file; the existing `channels.json` cache may update.
- **Decision**: FIXED

### F6 — Phase 3 sizing

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phase 3
- **Detail**: Guard + actions + readiness + ops filter + `portal-local.sh` + full E2E gate. Unlike item-chat's
  overloaded Phase 3 there is no Docker/image-smoke loop here, and the ops filter and `portal-local.sh` edits are
  one-liners with existing harnesses; the guard is the only uncertain module. Kept as one phase (5 coarse phases is
  the intended shape); moving the guard into Phase 2 would only shift the load.
- **Fix**: split point named in `Open Risks & Assumptions` (§ 1 guard first; `NEEDS_CONTINUATION` without a partial
  commit if the agent runs short).
- **Decision**: FIXED

VERDICT: PROCEED — approach sound against the code (one resolver, unchanged snapshot name, connect-time guard, shared engine operations); three warnings and the guard-contract gaps fixed in plan.md.
