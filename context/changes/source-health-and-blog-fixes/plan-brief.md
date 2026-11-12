# Source health in the digest, blog-post fixes, runbook host name — Plan Brief

> Full plan: `context/changes/source-health-and-blog-fixes/plan.md`
> Research: `context/changes/source-health-and-blog-fixes/research.md`

## What & Why

A channel or feed that keeps failing (or a feed that answers empty) today shows only in the server journal, and a
single failing source never mails (owner decision #16). The owner decided (#14) that such a source gets a short
„⚠️ Źródła z błędami” section in the weekly digest — source and since when — with no extra mail. The same slice
closes the small blog follow-ups from S-09 (incomplete-text cause, podcast twins, id collision, prompt header,
`fast-xml-parser` advisory), one wrapper false-alarm pattern (OB-11) and a host name in the runbook.

## Starting Point

`fetch` prints per-source failures to stderr and stores nothing about them; an empty feed counts as `ok`. The digest
(PR #49 layout) has five sections ending with „⚠️ Bez transkryptu”; `compose.ts` reads only the summary line.

## Desired End State

Each `fetch` records per-source health (migration 0008); the Friday digest lists, last, every source that had a
problem on every check since the previous week's digest. `fetch` names empty feeds, prints why a post text is
incomplete, drops Latent Space podcast twins; non-URL guids no longer collide; the wrapper no longer treats `0/0
channels ok` as a total failure; no host name remains in the repo's current files.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| What counts as a check | every `fetch` that reaches the collectors | engine cannot tell daily from manual; only the daily unit runs `fetch` on the server | Research |
| Listing rule | problem on every check after the previous week's `built_at`, no ok since | the current week's own row would hide everything on a rebuild | Research |
| Removed sources | pruned by `fetch` | keeps `build-digest` free of `sources.yaml` | Research |
| Section | last, `- <label> (YouTube\|blog) — błąd pobierania\|pusty feed od <date>`, no raw reason | owner asked for source + since when | Research / Plan |
| Empty feed | `ok` in the `blogs:` numerator, ` empty=` appended, exit 1 | no new alert path under the old wrapper | Research |
| Health write failure | exit 2 (`fetch-exit2`) after both summary lines | an environment fault, alerts under both wrappers | Plan |
| Podcast twins | collect-layer rule: enclosure + ≤ 24 h + title containment/shared tail | measured on the live feed; keeps the 4 untwinned episodes | Research |
| Post id | feed-scope only non-URL guids | every stored id unchanged | Research |
| `fast-xml-parser` | 5.12.0 now, exact | owner put #12 in scope; no repo age rule (departs from S-09's two-week practice) | Plan |
| Phases | 5 coarse, tdd ×4 / impl ×1 | each a vertical, independently green chunk | Plan |

## Scope

**In scope:** migration 0008 `source_health` + store; empty-feed detection; digest section and
` sources_failing=`; OB-7 detail line; #3 twins; #10 `postId`; #9 header; OB-11 regex + test; `fast-xml-parser`
5.12.0; host name out of `deploy/README.md`; AGENTS.md, follow-ups, seam sweep.

**Out of scope:** any new alert or mail; `deploy/ops/`, units, `step`/`HARDEN`; verdict prompt; `compose.ts`;
`buildUserMessage`; deferred fired triggers (video-verdict-summary #7/#9, #8; digest-email-delivery #1; OB-9) → follow-ups.

## Architecture / Approach

`collect` / `collectBlogs` reports → `runFetch` builds `SourceCheck[]` → `createSourceHealthStore.record` (upsert +
prune, one transaction) → table `source_health`. `runBuildDigest` reads `previousBuiltAt(label)` and `failing(prev)`
inside its `build` transaction → `RenderModel.sources` → pure `renderDigest` adds the last section. Line contracts the
wrapper greps stay byte-identical; new counters are appended at line ends.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Source memory recorded by `fetch` | 0008, store, empty feeds, `empty=` | `blogs:` numerator semantics under the old wrapper |
| 2. Section in the digest | previous-week query, reader, render, `sources_failing=` | rebuild hiding sources; summary line drift |
| 3. Blog fixes | detail line, twins, `postId`, header | changing a stored post id |
| 4. Wrapper OB-11 | `0/N` (N ≥ 1) regex + tests; reinstall row | left guard lost |
| 5. Deps, docs, sweep | 5.12.0, host name, AGENTS.md, follow-ups, owner rows | scope creep |

**Prerequisites:** branch `feat/source-health-and-blog-fixes` at `main` `ab76610`; Docker for shellcheck.
**Estimated effort:** ~5 phase sessions, one ship.

## Open Risks & Assumptions

- A source failing only some days is never listed (by design, #14).
- Twin rule misses an enclosure item stored a run before its article (rare).
- Older image after rollback refuses a v8 database (as for every migration).
- `[human]`: wrapper reinstall (4.7), first daily run (5.11), first real digest with the section (5.12).

## Success Criteria (Summary)

- The first digest after a persistently failing source lists it, last, with the date the problem started.
- No new alert mail, no change to the subject or the existing sections; both wrapper generations stay quiet on healthy runs.
- Gate green at 51 test files; no host name in current repo files.
