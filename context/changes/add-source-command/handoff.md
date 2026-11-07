# Handoff — `add-source-command` (slice S-02)

Written by the `/10x-tdd` Phase 1 step: Phase 1 is committed (`7124636`). The next agent must keep `classifySource` from treating any youtube.com / youtu.be URL as a blog (plan Phase 2 §1); `parseSources`, `normalizeBlogUrl`, `addSourceEntry` and `writeFileAtomic` now exist and are reused, not rewritten.

## 1. State

| | |
|---|---|
| Branch | `feat/add-source-command`, cut from `main` at `8f88e7f` |
| Commits | 5 on the branch: change identity, research, plan, plan review, `7124636` Phase 1 (handoff in a follow-up `docs` commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT set (plan stays `plan_reviewed`; `change.md` not edited by this step) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`): Phase 1 rows 1.1-1.5 ticked with `7124636` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/config/sources.ts` | `parseSources(text, label)`, `normalizeBlogUrl`, case-insensitive handle and blog duplicate rules; `loadSources` delegates |
| `src/core/config/write-sources.ts` | `SourceEntry`, `addSourceEntry` (comment-preserving, self-validating) |
| `src/core/fs-atomic.ts` | `writeFileAtomic` (temp cleanup on failure) |
| `src/core/youtube/channel-cache.ts` | `set` now uses `writeFileAtomic` |
| `src/core/config/write-sources.test.ts` | 14 tests: `addSourceEntry`, duplicates, `writeFileAtomic` |
| `context/changes/add-source-command/plan.md` | Phase 1 Progress rows ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `parseSources` w/o new rules, `addSourceEntry` returning text) | 12 of 22 failed on assertions, e.g. `AssertionError: expected [ '@a' ] to deeply equal [ '@a', '@b' ]`, `expected [Function] to throw an error` (duplicates); `writeFileAtomic` stub `Error: not implemented` |
| GREEN / REFACTOR | config suite 22/22 (`URL.canParse` guard added so an invalid blog url still reports `url`); `loadSources` and `channel-cache` collapsed onto the new helpers |
| `pnpm lint` | OK (one `require` in the test fixed) |
| typecheck (`next typegen` + `tsc --noEmit`) | OK |
| `vitest run` (full) | 127 tests in 10 files = baseline 113 + 14; 5 failures all in `run-fetch.test.ts` "real entry point under tsx" (`listen EPERM`): the sandbox, because the permission layer denied running Vitest with the sandbox off; the orchestrator must run the full suite unsandboxed at the gate. The 5 are those the contract names as sandbox-only; they exercise `loadSources` through the CLI and are UNVERIFIED here |
| `pnpm build` | OK |
| Deliberate break | blog branch forced to `addIn` + case-sensitive handles: 3 red (`creates blogs as a one-item sequence`, `throws the schema message…`, `rejects case-only handle duplicates`); restored, suite green. Meta-check: the missing-key test asserts parsed `blogs` equals `[{ url }]` and the text matches `blogs:\n\s+- url:`, so the map form fails it independent of `parseSources` |
| Isolation | repo `sources.yaml` `git status` empty, mtime unchanged (1794065108) before/after |
| E2E | skipped: `Full e2e in phase gate: no` |
| Local DB reset | not applicable |

## 4. Next command

`/10x-tdd add-source-command phase 2`

## 5. Open

- Manual rows (human checklist):
  - [ ] 4.9 `[reviewer]` live `add-source` on a temporary `AI_DIGEST_ROOT` (handle URL, `/channel/` URL, `@theo` alias, a Substack feed, HTML page) — impl-review.
  - [ ] 4.10 `[human]` confirm refused/rewritten URL forms, padding collapse, and operator choices (English messages, re-add refresh, zero-upload warn, skipped broken handle).
- Phase 2 live `channels.list` recording (`src/core/youtube/recordings/channels.json`): Bash `allowed_domains: ["www.googleapis.com"]`, `NODE_USE_ENV_PROXY=1`, key never printed or stored, only scrubbed JSON written; impossible → phase BLOCKED.
- Known risks in plan `## Known risks`: Substack feeds may 403 Node's default User-Agent (`checkFeed`); Phase 3 thin by design.
- Risk carried: an existing handle that fails to resolve is skipped in the id comparison (`runAddSource`), so an alias of it could be added.
- Follow-ups to file in Phase 4 (`context/changes/add-source-command/follow-ups/review-fixes.md`): cache expiry / `--refresh` / remove-source; feed autodiscovery (S-09); non-Latin handles; `/c/` URLs.

## 6. Autonomous decisions

- **No sub-agent for codebase verification.** Chosen: read the ~10 touched files directly. Rejected: the skill's one general-purpose sub-agent. Why: the whole affected surface fits in a few reads, so a delegate would only add a lossy handoff. Would change it: a plan touching many modules.
- **Triage without asking.** Every CRITICAL/WARNING got its single (or recommended) fix applied in `plan.md`; observations went to `## Known risks`. Would change it: an attended run.
- **F1 rejects all YouTube-host non-channel URLs** rather than adding more parsed forms (e.g. legacy `youtube.com/<name>`). Why: no exact Data API lookup for vanity names, same reason as `/c/`. Would change it: the maintainer wanting legacy vanity URLs.
- **F2: post-write cache failure exits 0 with a warning.** Rejected: exit 2 (file did change) or rolling back the file (a cache miss is harmless; `collect` resolves it). Would change it: a reason to treat the cache as authoritative.
- **F3: `allowed_domains` before sandbox-off** for the recording. Why: smallest grant; the step prompt asks for it. Would change it: the proxy refusing the host.
- **F4: `www.`/scheme-insensitive blog duplicates.** Would change it: two genuinely different feeds differing only by `www.` (none known).
- **Kept 4 phases.** Rejected: merging Phase 3 into 2 or 4. Why: see plan `## Known risks`. Would change it: Phase 4 overrunning one agent.
- **No `lessons.md` applied.** The foundation folder has none.
- **Phase 1 stayed `Driver: tdd`** (pure functions). Manual-confirmation gate, next-phase question and commit message decided in place: committed the planned set only, proposed message, stopped after this phase.
- **Stub with real parser for RED**: to get assertion failures rather than a missing module, `parseSources` was added as a rule-less copy of the old loader and `addSourceEntry` returned its input; GREEN then added the rules. Would change it: nothing.
- **Sandbox**: `git stash` and `git commit` need the sandbox off (commit run that way); the request to run Vitest unsandboxed was denied by the permission layer, so the full suite ran sandboxed (5 known EPERM failures above).
- `normalizeBlogUrl` returns the raw string for an unparsable URL so the schema's own `url` error is still the one reported.
