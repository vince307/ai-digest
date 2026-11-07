# Add Source Command — Plan Brief

> Full plan: `context/changes/add-source-command/plan.md`
> Research: `context/changes/add-source-command/research.md`

## What & Why

Roadmap S-02 / PRD FR-002: the author adds a source with one command, giving its URL, and the command verifies it so an error shows at once instead of on the next Friday run. Today `sources.yaml` is edited by hand and a typo surfaces only when `fetch` fails.

## Starting Point

The S-01 engine exists: `cli.ts` knows only `fetch`; `loadSources` validates `sources.yaml` (handles only, case-sensitive duplicate check, no writer); the YouTube client resolves `@handle` through `channels.list`; `data/channels.json` caches handle → ids and never expires. Blogs are validated but not collected (S-09).

## Desired End State

`pnpm run add-source <url>` accepts a YouTube `@handle` URL (or bare `@handle`), a `/channel/UC…` or `/user/…` URL, or a blog feed URL; verifies it live; refuses duplicates (by channel id, so `@theo` = `@t3dotgg`); appends to `sources.yaml` keeping comments and order, re-validated and atomic; refreshes the cache entry. Exit 0 added, 1 refused, 2 nothing ran; a refusal leaves the file byte-identical.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Verification | Data API `channels.list` (`snippet,contentDetails,statistics`), never a youtube.com page | One call gives id, uploads, `customUrl`, `videoCount`; plan §3's page regex is superseded | Research |
| `/channel/`, `/user/` | Stored as `customUrl`; schema not widened | Every probed channel had it; widening touches the S-01 contract | Research |
| `/c/`, video URLs, non-Latin handles | Refused with a message (`[human]` 4.10) | No exact lookup / regex is the S-01 contract | Research + Plan |
| `@handle` input | Stored as typed; bare `@handle` accepted | Keeps the author's spelling; lookups are case-insensitive | Plan |
| Duplicates | Channel id + case-insensitive handle; normalized blog URL; also in `loadSources` | `@t3dotgg`/`@theo` alias probe | Research |
| Writer | `yaml` Document API (`addIn` / `setIn` for missing `blogs`), padding collapse accepted | Text splicing landed under the wrong comment | Research |
| Feed check | Live GET, sniff root `rss`/`feed`/`rdf:RDF` in first 64 KiB, no dependency | Content-Type does not separate feeds from pages | Research + Plan |
| Stale cache | Overwrite on add/re-add; expiry/refresh/remove filed | Minimal answer to the triggered follow-up | Research |
| Zero uploads | Warn, still add | `videoCount` comes in the same call | Research |
| Phases | 4, all `tdd` | Small slice; more phases would split functions from their caller | Research + Plan |

## Scope

**In scope:** `parseSources` + writer + `writeFileAtomic`; URL classifier; `lookupChannel`; re-recorded `channels.json`; `URLSearchParams` redaction form; `checkFeed`; `runAddSource` + CLI + script; AGENTS.md; follow-ups file.

**Out of scope:** schema widening, `/c/` support, cache expiry / `--refresh` / remove-source, feed parsing or autodiscovery (S-09), `listUploads` 404 fix, migrations, UI, E2E.

## Architecture / Approach

`classifySource` → `parseSources(current file)` → key check (YouTube) → `lookupChannel` or `checkFeed` → duplicate check (string, then id via cache / `resolveHandle`) → `addSourceEntry` (re-validates) → `writeFileAtomic` → `cache.set`. Side effects last, injected deps like `runFetch`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Config parser and writer | `parseSources`, duplicate rules, comment-preserving `addSourceEntry`, shared atomic write | `yaml` traps (missing `blogs` → map) |
| 2. YouTube classification and lookup | `classifySource`, `lookupChannel`, live re-recording, redaction fix | Live recording blocked by network → phase BLOCKED |
| 3. Blog feed check | `checkFeed` root sniff | A feed whose root the sniff misreads |
| 4. Command, docs, sweep | `runAddSource`, CLI, script, AGENTS.md, follow-ups, seam sweep | Stale-cache ordering in the duplicate check |

**Prerequisites:** S-01 merged (done); `YOUTUBE_API_KEY` in `.env` for the Phase 2 recording and the live check.
**Estimated effort:** ~4 phase sessions plus impl-review's live run.

## Open Risks & Assumptions

- `customUrl` assumed present for wanted channels (9/9 probes); otherwise the add is refused.
- An existing handle that fails to resolve is skipped in the id comparison, so an alias of a broken handle could slip through.
- First add rewrites inline-comment padding in `sources.yaml` (cosmetic, one-time).

## Success Criteria (Summary)

- Adding a valid channel or feed takes one command and the next `fetch` collects it.
- A wrong, unsupported or duplicate source is refused at once with a clear message and the file untouched.
- Gate green at baseline + deltas; impl-review's live run on a temporary root passes.
