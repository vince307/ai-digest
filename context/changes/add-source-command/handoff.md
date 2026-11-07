# Handoff — `add-source-command` (slice S-02)

Written by the `/10x-research` step. `research.md` answers the slice's open questions with live Data API and feed probes; no product code changed. The planner must not dedupe YouTube sources by handle string: `@t3dotgg` (already in `sources.yaml`) and `@theo` are the same channel, so duplicates are detected by channel id.

## 1. State

| | |
|---|---|
| Branch | `feat/add-source-command`, cut from `main` at `8f88e7f` |
| Commits | 2 on the branch: `docs(add-source-command): change identity (autonomous run)`, `docs(add-source-command): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by the research skill's `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit (checked with `git status --short`) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/add-source-command/research.md` | Research: URL forms and their Data API lookups, alias/case findings, `yaml` Document API write recipe and traps, blog feed root sniff, follow-up scope, 4-phase shape |
| `context/changes/add-source-command/change.md` | Frontmatter only: `status` `new` → `preparing` |
| `context/changes/add-source-command/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/add-source-command` |
| Live `channels.list` probes (scratch script, key from `.env`, never printed) | 12 calls: 9 answered with a channel (all with `snippet.customUrl`), 2 unknown handle/id answered 200 without `items`, 1 with two filters answered 400 `incompatibleParameters` |
| Blog feed GETs (3 feeds in `sources.yaml` + 1 home page) | feeds 200 with root `feed`/`rss`; home page 200 `text/html`, no feed root |
| `yaml` 2.9.1 `parseDocument`/`addIn` on a scratch copy of `sources.yaml` | comments and order kept; inline-comment padding collapses; missing `blogs` key becomes a map (trap) |
| lint / typecheck / Vitest / build | not run: research-only step, no code changed; baseline per agent contract (inherited, unverified) |

No deliberate break: nothing testable was written. Nothing was written to the repo's `sources.yaml`, `data/` or `.env`.

## 4. Next command

`/10x-plan add-source-command`

## 5. Open

- Plan decisions listed in `research.md` → `## Open Questions` (stored form of a `/@handle` input, bare `@handle`, redirected feed URL, `customUrl` absence fallback, non-Latin handles).
- Follow-ups in scope (research §7): re-record `channels.list` with `snippet,statistics` in `src/core/youtube/recordings/channels.json` (scrub third-party text) and extend `channelsBody`; add the `URLSearchParams` form to `secrets` in `createYouTubeClient` with a test; overwrite the `createChannelCache` entry on add/re-add; warn on `statistics.videoCount` `"0"`. To re-file in this slice's `follow-ups/review-fixes.md`: cache expiry / `--refresh` / remove-source; feed autodiscovery from a blog home page (S-09).
- Live checks in the implement step: `AI_DIGEST_ROOT` pointing at a temporary copy; Vitest and `git commit` with the Bash sandbox disabled; `NODE_USE_ENV_PROXY=1` for a live Node fetch (agent contract, run-specific notes).

## 6. Autonomous decisions

- **Blog feeds in scope.** Chosen: add blog URLs with a live GET and a root-element sniff (`rss`/`feed`/`rdf:RDF`), no new dependency. Rejected: YouTube-only (FR-002 says "źródło"; `sources.yaml` already validates blogs); full parsing (S-09 owns collection). Why: the probes showed the sniff separates feeds from HTML pages where Content-Type does not. Would change the answer: S-09 changing the blog entry shape before this slice ships, or a feed whose root the sniff misreads.
- **`/channel/UC…` and `/user/…` stored as `customUrl`, schema not widened.** Chosen: map to the handle via `channels.list`. Rejected: widening `youtube` entries to accept ids. Why: every probed answer carried `customUrl`; widening touches the S-01 contract of `loadSources`/`collect`. Would change the answer: a real channel answering without `customUrl` that the maintainer wants to follow.
- **`/c/<name>` rejected.** Chosen: refuse with a message asking for the `@handle` URL. Rejected: `search.list` (100 units, fuzzy) or guessing `forHandle=@name`. Would change the answer: a Data API filter for custom URLs.
- **Duplicates by channel id.** Chosen: resolve existing handles through the cache (uncached ones live) and compare ids; also lower-case compare in `superRefine`. Rejected: string compare only. Why: the `@t3dotgg`/`@theo` alias probe. Would change the answer: nothing within this run.
- **Document API over text splicing.** Chosen: `parseDocument` + `addIn`/`setIn` + `toString`, accepting the one-time inline-comment padding change. Rejected: inserting text at node ranges (the experiment put the new line under the following comment). Would change the answer: a `yaml` option that keeps source columns.
- **Four phases, not 5–6.** Chosen: config writer, YouTube lookup, blog feed check, command wiring + live check. Why: the slice is small; splitting further would separate pure functions from their only caller. Would change the answer: the plan adding remove-source or cache expiry.
- **No delegation to sub-agents.** Chosen: research done in the main context. Why: the code surface is six small files and the decisive evidence came from live probes, which are sequential. Would change the answer: a wider scope.
- **No `lessons.md` applied.** The foundation folder has none.
