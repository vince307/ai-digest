# Handoff — `add-source-command` (slice S-02)

Written by the `/10x-tdd` Phase 4 step (last phase). All four phases are committed; `change.md` is `implemented`. Rows 4.9 (`[reviewer]` live run) and 4.10 (`[human]`) stay open: the next step is impl-review, which owns the live run against a temporary `AI_DIGEST_ROOT`, never the repo's `sources.yaml`/`data/`/`.env`.

## 1. State

| | |
|---|---|
| Branch | `feat/add-source-command`, cut from `main` at `8f88e7f` |
| Commits | change identity, research, plan, plan review, Phase 1 `7124636`, Phase 2 `6b9a3ca`, Phase 3 `a391973`, Phase 4 `4a360a7`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 2 (`grep -c '^- \[ \]' plan.md`): 4.9 `[reviewer]`, 4.10 `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-add-source.ts` | `runAddSource(deps, input)` / `defaultRunAddSourceDeps(root)`; exit 0 added, 1 refused, 2 nothing ran; `findAlias` compares channel ids of existing handles (cache first, then `resolveHandle` + `set`) |
| `src/core/run-add-source.test.ts` | 24 tests: 14 YouTube, 6 blog/input, 3 spawned `tsx` (usage, both commands named, `/c/` refused offline), plus the refused-run invariant helper `expectSourcesUntouched` |
| `src/core/cli.ts` | dispatches `fetch` and `add-source` (URL = argv[3]); usage `Unknown command: <x>. Usage: fetch \| add-source <url>` |
| `package.json` | script `add-source` |
| `AGENTS.md` | command line with exit codes; `src/core/` list gains `run-add-source.ts`, `source-url.ts`, `blogs/` |
| `context/changes/add-source-command/follow-ups/review-fixes.md` | 4 entries with `Trigger:` + `## Closed from earlier slices` |
| `plan.md`, `change.md` | rows 4.1-4.8 ticked with `4a360a7`; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| RED | stub `runAddSource` returning 0: 21 failed, first e.g. `AssertionError: expected '# top comment\nyoutube:\n  - handle: …' to contain '  - handle: "@newguy"'` and `AssertionError: expected +0 to be 1 // Object.is equality` |
| GREEN / REFACTOR | 24 pass; no refactor needed |
| `pnpm lint` / typecheck (typegen + tsc) / `pnpm build` | OK |
| `vitest run` (full, unsandboxed) | 191 tests in 13 files = baseline 167 (after p3) + 24; no EPERM (Vitest ran unsandboxed). Slice-start baseline on main was 113 tests |
| Deliberate break 1 | alias check replaced by `undefined` (handle strings only): 3 red (alias refusal, uncached-resolve cache, broken-existing warn); restored. Meta-check: `@theo` vs `@t3dotgg` differ in every case-insensitive comparison and share only the channel id, so only an id comparison passes the alias test |
| Deliberate break 2 | `safeSet(sameHandle.handle)` removed from the same-handle branch: 1 red (`refreshes the existing cache entry`); restored, 24 green. `AI_DIGEST_ROOT` resolution and the temp-root setup were not touched |
| Rule files | `validate-rule-files.sh` PASS |
| Seam sweep | `renameSync` only in `src/core/fs-atomic.ts`; one `normalizeBlogUrl`; channel mapping shared via `toIds` in `client.ts`; no `Usage: fetch"` left; `channel-cache` comment already says "persisted atomically"; no unused function export (type-only exports are the API shapes) |
| Isolation | no `defaultRunAddSourceDeps`/`loadEnvFile` in tests; `git status` shows repo `sources.yaml` untouched; no live call made |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-impl-review add-source-command`

## 5. Open

- Manual rows (human checklist):
  - [ ] 4.9 `[reviewer]` live `add-source` on a temporary `AI_DIGEST_ROOT` (new `@handle`, `/channel/UC…`, `@theo` alias vs `@t3dotgg`, a feed, `https://simonwillison.net/`); `pnpm run fetch` on the edited file; Substack feeds may 403 Node's default User-Agent (`checkFeed`).
  - [ ] 4.10 `[human]` confirm refused/rewritten URL forms, padding collapse, and operator choices (English messages, re-add refresh, zero-upload warn, skipped broken handle).
- Risk carried: an existing handle that fails to resolve is skipped (with a warning) in the id comparison in `runAddSource`/`findAlias`, so an alias of it could be added.
- Zero-upload warning goes to `err` (stderr) as `Warning: … reports no videos`; refusals print `Refused …` to stderr.
- Follow-ups filed in `follow-ups/review-fixes.md` (cache expiry/refresh/remove; feed autodiscovery S-09; non-Latin handles; `/c/` URLs).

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
- **Phase 2 stayed `Driver: tdd`** (mixed: the live re-recording was done inline, once, as the scratch script). Manual-confirmation gate, next-phase and commit-message prompts decided in place: planned set only, proposed message, stop after the phase.
- **RED via stubs**: `classifySource` and `lookupChannel` stubs returned wrong values so the first failure was an assertion, not a missing module.
- **Vitest unsandboxed** was allowed this time; full suite 159/159.
- `lookupChannel` not-found message names the input value (`no channel found for <value>`).
- **Phase 3 stayed `Driver: tdd`**; manual gate, next-phase and commit-message prompts decided in place (planned set only, proposed message, stop). RED via a stub `checkFeed`. Transport-failure message is `feed request failed (<error name>)`, never the cause text; a body read failure throws the same family. Non-2xx reason: `feed request answered HTTP <status>`.
- **Phase 4 stayed `Driver: tdd`** (mixed). TDD part: `runAddSource` and the spawned CLI tests. Inline part, no test lead: `cli.ts` wiring, `package.json` script, `AGENTS.md`, `follow-ups/review-fixes.md`. Manual-confirmation gate, next-phase and commit-message prompts decided in place: planned set only, proposed message, stop after the phase. Would change it: nothing.
- **RED via a stub** `runAddSource` returning 0 so the first failures were assertions. Test file with the three spawned tests was added after the stub run; they were green on first run because the CLI wiring is inline scaffolding.
- **Messages**: refusals `Refused <input>: <reason>` / `Refused: <x> is already in sources.yaml as <handle>`; all console output English (plan). The "no customUrl" refusal text names `customUrl`.
- **Alias message** reads `Refused: @theo is the same channel as @t3dotgg, already in sources.yaml as @t3dotgg` (names the existing handle).
- **Vitest unsandboxed** was permitted; commit unsandboxed.
