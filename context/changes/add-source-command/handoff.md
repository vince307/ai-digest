# Handoff — `add-source-command` (slice S-02)

Written by the `/10x-tdd` Phase 3 step. Phases 1-3 are committed (`git log`, `(p1)`..`(p3)`). Phase 4 reuses `classifySource`, `lookupChannel`, `addSourceEntry`, `checkFeed`.

## 1. State

| | |
|---|---|
| Branch | `feat/add-source-command`, cut from `main` at `8f88e7f` |
| Commits | change identity, research, plan, plan review, `7124636` Phase 1, handoff p1, Phase 2 `6b9a3ca`, Phase 3 commit (`(p3)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT set (plan stays `plan_reviewed`; `change.md` not edited by this step) |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`): Phases 1-3 ticked |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/blogs/feed-check.ts` | `checkFeed(fetch, url): {status:"feed"} \| {status:"refused", reason}`; 15 s timeout, reads max 64 KiB then cancels, strips BOM/PI/comments/DOCTYPE, root `rss`/`feed`/`rdf:RDF`; transport failure throws `feed request failed (<name>)` |
| `src/core/blogs/feed-check.test.ts` | 8 tests (RSS+PI, Atom+BOM+comment, RDF, HTML, empty/JSON, 404, bounded read + cancel, transport throw) |
| Earlier phases | see `git log` (source-url, lookupChannel, config writer, fs-atomic) |

## 3. Verification

| Command | Result |
|---|---|
| RED | `feed-check.test.ts` against a stub (always `refused: stub`): 8 failed, e.g. `AssertionError: expected { status: 'refused', reason: 'stub' } to deeply equal { status: 'feed' }` and `AssertionError: expected 'stub' to contain '404'` |
| GREEN / REFACTOR | 8 pass; no refactor needed |
| `pnpm lint` / typecheck / `pnpm build` | OK |
| `vitest run` (full, unsandboxed) | 167 tests in 12 files = 159 (after p2) + 8; no EPERM unsandboxed (sandboxed: 162 + 5 EPERM) |
| Deliberate break | comment-stripping line removed: 1 red (`accepts Atom with a BOM and a leading comment`); restored, 8 green. Meta-check: the comment sits before the root, so the sniff sees `!--` first; a comment after the root would stay green |
| Live feed check | none asked in Phase 3 (reviewer row 4.9 observes a Substack feed and the User-Agent risk) |
| Isolation | `sources.yaml`, `.env`, `data/` untouched |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd add-source-command phase 4`

## 5. Open

- Manual rows (human checklist):
  - [ ] 4.9 `[reviewer]` live `add-source` on a temporary `AI_DIGEST_ROOT` (handle URL, `/channel/` URL, `@theo` alias, a Substack feed, HTML page) — impl-review.
  - [ ] 4.10 `[human]` confirm refused/rewritten URL forms, padding collapse, and operator choices (English messages, re-add refresh, zero-upload warn, skipped broken handle).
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
- **Phase 2 stayed `Driver: tdd`** (mixed: the live re-recording was done inline, once, as the scratch script). Manual-confirmation gate, next-phase and commit-message prompts decided in place: planned set only, proposed message, stop after the phase.
- **RED via stubs**: `classifySource` and `lookupChannel` stubs returned wrong values so the first failure was an assertion, not a missing module.
- **Vitest unsandboxed** was allowed this time; full suite 159/159.
- `lookupChannel` not-found message names the input value (`no channel found for <value>`).
- **Phase 3 stayed `Driver: tdd`**; manual gate, next-phase and commit-message prompts decided in place (planned set only, proposed message, stop). RED via a stub `checkFeed`. Transport-failure message is `feed request failed (<error name>)`, never the cause text; a body read failure throws the same family. Non-2xx reason: `feed request answered HTTP <status>`.
