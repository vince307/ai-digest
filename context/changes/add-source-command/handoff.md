# Handoff — `add-source-command` (slice S-02)

Written by the `/10x-tdd` Phase 2 step. Phase 2 is committed (see `git log`, `test(add-source-command): … (p2)`). Phase 3 (`checkFeed`) is independent; Phase 4 reuses `classifySource`, `lookupChannel`, `addSourceEntry`.

## 1. State

| | |
|---|---|
| Branch | `feat/add-source-command`, cut from `main` at `8f88e7f` |
| Commits | change identity, research, plan, plan review, `7124636` Phase 1, handoff p1, Phase 2 commit (handoff included) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT set (plan stays `plan_reviewed`; `change.md` not edited by this step) |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`): Phases 1-2 ticked (2.1-2.7) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/source-url.ts` | `classifySource(input): SourceTarget` (handle / id / username / blog / rejected; YouTube hosts never blog) |
| `src/core/source-url.test.ts` | 23 tests (table incl. rejected forms, blog) |
| `src/core/youtube/client.ts` | `lookupChannel(by)`, `ChannelLookup`, `ChannelInfo`; `toIds` shared with `resolveHandle`; `secrets` gains the `URLSearchParams` form |
| `src/core/youtube/client.test.ts` | +4 `lookupChannel` tests (3 filters via `it.each`) and 1 redaction test (key with space and `~`) |
| `src/core/youtube/doc-shaped-samples.ts` | `channelsBody(…, extra?)` |
| `src/core/youtube/recordings/channels.json` | re-recorded live: `snippet.customUrl` `@przeprogramowani`, `publishedAt`, `country`; `statistics` incl. `videoCount` `"414"`; no title/description/thumbnails |
| `src/core/youtube/client.recorded.test.ts` | +2 tests (`lookupChannel` on recording, `channelsBody` with extra) |

## 3. Verification

| Command | Result |
|---|---|
| RED | `source-url.test.ts` against a stub (always `rejected`): 8 failed, e.g. `AssertionError: expected { kind: 'rejected', …(1) } to deeply equal { kind: 'youtube', …(1) }`; `client.test.ts` against a stub `lookupChannel`: `AssertionError: expected { Object (channelId, uploadsPlaylistId) } to deeply equal { channelId: 'UC1', …(3) }` and redaction `AssertionError: expected 'playlistItems request failed: fetch f…' not to contain 'AIza+key%7Ewith+space'` |
| GREEN / REFACTOR | all pass; `secrets` deduped; item-to-ids mapping shared |
| Live recording | Data API `channels.list` id=`UCb2Y3vMeD6N4WDt5Acw7Arw` through `allowed_domains: ["www.googleapis.com"]` + `NODE_USE_ENV_PROXY=1` worked (sandbox kept); 1 item; customUrl `@przeprogramowani` confirms the id; key absent from `recordings/` (node check: 0 files contain the value; no `AIza`; no title/description/localized/thumbnails in `channels.json`); script deleted from `$TMPDIR` |
| `pnpm lint` / typecheck / `pnpm build` | OK |
| `vitest run` (full, unsandboxed) | 159 tests in 11 files = baseline 127 (after p1) + 32 (23 classifier, 6 lookupChannel, 1 redaction, 2 recorded; no EPERM when run unsandboxed). Versus main baseline 113: +46 |
| Deliberate break | `URLSearchParams` form removed from `secrets` + `/channel/` mapped to `{ handle }`: 2 red (`channel id from /channel/UC...`, `a key with a space and ~ is redacted in both encoded forms`); restored, green. Meta-check: the redaction key has a space and `~`, where `URLSearchParams` gives `+`/`%7E` and `encodeURIComponent` gives `%20`/`~`; the test asserts the two differ and that the fake leaks the URL form, so a missing form is visible |
| Isolation | `git status`: `sources.yaml`, `.env`, `data/` untouched |
| E2E | skipped: `Full e2e in phase gate: no` |
| Local DB reset | not applicable |

## 4. Next command

`/10x-tdd add-source-command phase 3`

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
