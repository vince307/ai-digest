---
change_id: blog-post-summaries
title: Blog post summaries in the weekly digest, with full text when the feed gives only an excerpt
status: archived
created: 2026-11-12
updated: 2026-11-12
archived_at: 2026-11-12T01:28:21Z
---

## Notes

Roadmap slice **S-09** (`context/foundation/roadmap.md` `### S-09`). Outcome: the author can define blogs in the
configuration and get summaries of their posts in the digest, also when the blog's feed gives only an excerpt of the
text. PRD refs: FR-001 (blogs in the config file, filters), FR-008 (blog summaries, delivered after the working video
flow; the Socrates note: feed text first, the full post from the page when the feed text is incomplete).
Run: autonomous run `2026-11-11-audit-fixes-s09` (slice 2 of 2), branch `feat/blog-post-summaries` cut from `main` at
`c104115` (merge of PR #45, audit-fixes-batch).

No UI (phase 1 CLI): no design kit binding, no visual gate, E2E off (profile § 6, § 11). User-facing text (the
digest's „📝 Blogi” section, the summary prompt) is Polish; code and comments English.

### Facts that bind the slice

- The schedule is LIVE on the server since 2026-11-11 (daily 05:00: `check-mail` → `fetch` → `transcripts` →
  `summarise`; Friday 06:00/07:30: `build-digest` → `send`; check Friday 09:15). A deploy changes only the engine
  image; the wrapper `deploy/systemd/ai-digest-run.sh` reads `APP_TAG` per run. Whatever S-09 adds to `fetch` or
  `summarise` runs on the server on the next daily timer after the deploy.
- Any change under `deploy/systemd/` or `deploy/ops/` reaches the server only by the maintainer's reinstall
  (`deploy/README.md` § 15) and must be safe with the old wrapper against the new image and vice versa.
- `sources.yaml` already lists three blog feeds (Simon Willison Atom „everything”, Latent Space and The Pragmatic
  Engineer, both Substack). On the server the copy lives in `/opt/ai-digest/root/sources.yaml`.

## Roadmap claims vs repo now

Checked against `main` at `c104115` on 2026-11-12 (S-01…S-08, S-07 and audit-fixes-batch shipped since the roadmap
was written).

| # | Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|---|
| 1 | Prerequisites: S-07 | `done` in `## At a glance`; archived `context/archive/2026-11-11-automatic-friday-run/`; the timers are enabled on the server (run contract) | none — met |
| 2 | Parallel with: S-02, S-08 | Both `done` (archived 2026-11-07, 2026-11-11) | moot: S-09 is the last open slice |
| 3 | Blockers: — | None in the repo. Not proven: that the VPS reaches the blog hosts directly (the `fetch` container gets no proxy; only `transcripts` does, `read_proxy_file` in `ai-digest-run.sh`). Substack can answer a datacenter address with 403/challenge | not a blocker; research checks it, the plan treats a 403 from a feed host as a failed source, the first server run is a `[human]` observation row |
| 4 | Outcome: „zdefiniować blogi w konfiguracji” (FR-001, blog half) | Already shipped by S-01/S-02: `sources.yaml` `blogs:` (`schema` in `src/core/config/sources.ts`, `normalizeBlogUrl` duplicate check), `pnpm run add-source <feed url>` with `checkFeed` (`src/core/blogs/feed-check.ts`, root element only). `sources.yaml` comment: „Blogs are validated but not collected yet” | config half done; S-09 builds collection, not config. Update that comment and the `AGENTS.md` `fetch` line („collect new videos”, „needs `YOUTUBE_API_KEY`”) |
| 5 | Outcome: „dostawać w digeście streszczenia ich wpisów” | Nothing collects posts: `collect` (`src/core/collect.ts`) iterates `sources.youtube` only; no RSS/Atom parser in `package.json`. Schema is ready in part: `items.kind` admits `'post'` (0001), `digest_items.section` admits `'post'` (0004), `Section` type in `src/core/db/digests.ts` has `"post"`, but no code writes either. Every store query filters `i.kind = 'video'` (`src/core/db/transcripts.ts`, `summaries.ts`, `digests.ts` `candidates`). `render.ts` has no „📝 Blogi” section (plan § 5 puts it between „Pomiń” and „Bez transkryptu”) | to build: feed parse + post items, post text, a post summary path, digest claim (`section='post'`) and render |
| 6 | Outcome: „także gdy kanał bloga podaje tylko fragment tekstu” (FR-008 Socrates resolution) | No page fetch, no HTML-to-text extraction, no such dependency | to build; the hardest part (risk 8). Research picks the extraction approach and the „incomplete” test |
| 7 | Unknown: „Czy blogi dostają werdykt jak filmy?” (roadmap OQ 5, PRD OQ 5) | Still open. `summaries.verdict` is `NOT NULL CHECK (watch/skim/skip)` (0003); `summarySchema` is video-shaped (`highlights[].t` timestamps); plan § 5 shows blogs in their own section, not grouped by verdict | decided provisionally in place of the owner (decision A2 below); `[human]` row to confirm |
| 8 | Risk: full text from the page may need handling of different blog layouts | Unchanged, and sharper: two of three configured feeds are Substack (paywalled posts give a truncated page too); the Simon Willison „everything” feed mixes long entries with short link/quote items | research measures the three real feeds (excerpt vs full) before the plan; a post whose full text cannot be had is summarised from what exists or listed, never silently dropped |
| 9 | PRD ref FR-001 filters (minimum length, maximum age) | `filters.max_age_days` applies to videos in `collect`; `min_duration_sec` is video-only. A first blog fetch would see a whole feed backlog (a feed often carries 20–50 entries) | posts take `max_age_days` (no length filter); research counts what a first run would accept (model-call volume on the subscription) |
| 10 | (implied) blog posts flow through the scheduled run | The daily chain exists and is LIVE (`mode_daily` in `deploy/systemd/ai-digest-run.sh`); its alert classifier (`daily_alerts`) reads `(^|[^0-9])0/[0-9]+ channels ok` from `fetch` and `^stopped: ` / `(record|count)=failed` from `transcripts` and `summarise` | posts ride the existing `fetch` and `summarise` steps (decision A3) so no `deploy/` change is needed; follow-up audit-fixes-batch #11 applies |
| 11 | (implied) `fetch` can collect blogs | `runFetch` exits 2 before touching anything when `YOUTUBE_API_KEY` is missing; the summary line is YouTube-only | plan decides whether a missing key still lets blogs run; the existing `channels ok` line keeps its meaning (decision A4) |
| 12 | Backlog Handoff: „Ready for `/10x-plan`: yes”, next step `/10x-new` | `/10x-new` done here | next step is `/10x-research` (run prompt; rows 5, 6, 8, 9 need measured facts first) |

**UI:** none — phase 1 is a CLI; the only reader-facing output is the digest Markdown/e-mail section „📝 Blogi”.

**Migration expected? Yes, probably one: `0007` (forward-only, one transaction, profile § 4).** Post text has no home:
`transcripts` has `CHECK` constraints that are video-specific (`status` values, `mechanism IN ('primary','fallback')`,
`track_kind`), and changing a `CHECK` in SQLite means rebuilding the table. The likely shape is a new table (post
text + source of the text: feed or page, fetch status/attempts), which alters no existing table and so needs no
populated-table proof test; if the plan instead alters `transcripts` or `summaries` (for example a nullable verdict
for posts), that is a table rebuild and needs the proof test on a populated table. `items` (`kind='post'`) and
`digest_items` (`section='post'`) need no change. A migration touching `digests` would fire audit-fixes-batch
follow-up #3 (SE-5, `send_count`); none is expected.

## Daily-run and wrapper impact

- **What changes in the daily run once deployed:** `fetch` also reads the configured feeds and stores new posts
  (`items.kind='post'`, `source_id` = the feed, filtered by `max_age_days`); `summarise` also summarises posts (one
  model call each, same subscription, same rule R / `ATTEMPT_LIMIT` / stop rules). The Friday `build-digest` claims
  them into „📝 Blogi”. `transcripts` is untouched (video only).
- **Line formats the wrapper classifier reads, which must keep their meaning:**
  - `fetch`: `(^|[^0-9])0/[0-9]+ channels ok` = every YouTube channel failed → alert. The existing summary line
    stays byte-compatible for channels; blog results go on their own line whose wording cannot match that regex
    (for example `M/K feeds ok, F failed; …`). An all-feeds-failed line would NOT alert under the old wrapper — the
    plan decides whether that needs an alert (follow-up #11 says „a stop or failure line of a new blog step must be
    added to the alert classifier”); by owner decision #16 single-source failures (exit 1) send no mail.
  - `summarise`: `^stopped: ` and `record=failed` / `count=failed` keep their meaning for posts too (posts join the
    same batch, or a second batch printing the same line forms).
  - Exit codes keep 0/1/2: a feed failure is exit 1 (like a channel), never 2 unless nothing ran.
- **`deploy/` changes:** none intended (decision A3). If the plan nevertheless adds a wrapper grep (for an
  all-feeds-failed alert) or a step, it is a `[human]` reinstall row with the exact commands of
  `deploy/README.md` § 15, and the new image must work under the old wrapper (the old wrapper simply would not alert
  on the new line) — record that window in the plan.
- **Network from the server:** `fetch` runs without the transcript proxy; blog hosts are reached directly from the
  VPS. A 403/challenge there is a failed source (exit 1, no mail under #16), visible in the journal and `ad-ops runs`.
- **Step timeouts:** `fetch` 900 s and `summarise` 3600 s (`step` calls in `mode_daily`). Page fetches and extra
  model calls must fit; a first-run backlog cap (row 9) keeps the first day inside them.

## Follow-ups whose `Trigger:` names S-09

| Source (`context/archive/…/follow-ups/review-fixes.md`) | Item | Take |
|---|---|---|
| `2026-11-07-add-source-command` „Feed autodiscovery from a home page” | `add-source` refuses a home page; reading `<link rel="alternate">` would accept the site URL | **deferred** (decision A5): not needed for the outcome (all three configured blogs are feed URLs; the refusal already says „give the feed URL”). Re-trigger: the author pastes a home page and is refused, or phase 2 `/settings` „test a feed” |
| `2026-11-11-observability-fixes` #9 (AS-6) | a feed 5xx/429/403 at add time is a permanent refusal (`checkFeed` → `refused`) | **in scope** (decision A5): the collector needs the same split (transient = failed source, try next run; 404/not-a-feed = refused), so one shared classification fixes both. Small |
| `2026-11-11-observability-fixes` #9 (AS-7) | a blog is accepted but never collected | **in scope**: it is this slice's outcome; closes when `fetch` collects posts |
| `2026-11-11-audit-fixes-batch` #11 | the wrapper's `fetch` classifier (`^0/N channels ok` = every source failed); a stop/failure line of a new blog step must reach the alert classifier | **in scope** as a constraint: keep the channel line's meaning, add no new step, reuse `stopped: ` / `record=failed` in `summarise`. Whether an all-feeds-failed outcome alerts is a plan decision; if yes it is a `deploy/` change with a `[human]` reinstall row |

Also near the slice (trigger not S-09, but S-09 may fire it): observability-fixes #7 (AS-4, AS-10; trigger „next edit
of `run-add-source.ts` / `config/write-sources.ts`”) fires only if AS-6 is fixed inside `run-add-source.ts`;
audit-fixes-batch #1 (DG-1, `held:` age; trigger „next edit of `digests.ts` `eligible`”) and #2 (DG-2) fire when
`build-digest` learns posts. The plan lists them and includes or re-defers each.

## Autonomous decisions

- **A1 — Next step `/10x-research`, not `/10x-plan`.** Chosen: research. Rejected: the skill's default `/10x-plan`.
  Why: the run prompt fixes it, and rows 5, 6, 8, 9 need measured facts (feed shapes of the three configured blogs,
  excerpt vs full text, backlog size, server reachability, a parser/extractor choice). Would change: nothing in this
  run (fixed by the orchestrator).
- **A2 — Blog verdict (roadmap/PRD OQ 5), provisional.** Chosen: posts get a Polish summary of the same core shape
  (TL;DR, what is new, for whom) and are rendered in their own „📝 Blogi” section, as plan § 5 draws it, not grouped
  under the video verdict headings; whether a verdict is stored/shown inside that section is left to the plan (a
  stored verdict keeps `summaries.verdict NOT NULL` without a table rebuild). Rejected: grouping posts with videos
  by verdict (contradicts plan § 5 and the PRD's grouping list „warto obejrzeć, przejrzeć, pomiń, blogi, bez
  transkryptu”). Why: the PRD and plan § 5 both name a separate blog section; the owner left OQ 5 for planning.
  Would change: the owner answering OQ 5 differently (`[human]` row in the plan).
- **A3 — Posts ride the existing `fetch` and `summarise` steps; no new CLI step in the daily chain, no `deploy/`
  change intended.** Rejected: a separate `fetch-posts`/`summarise-posts` step (needs a wrapper change, a maintainer
  reinstall, and a window where the old wrapper never runs it). Why: the schedule is live and a `deploy/` change
  reaches the server only through a reinstall; riding existing steps makes the new image work under the old wrapper
  unchanged. Would change: research showing the page fetch must go through the transcript proxy (only the
  `transcripts` container gets it), or that the combined step no longer fits its timeout.
- **A4 — The `fetch` channel line keeps its exact form; blogs report on a separate line.** Rejected: one merged
  `N/M sources ok` line (breaks `daily_alerts` `fetch-all-failed` and `run-fetch.test.ts` `^0/N channels ok`).
  Why: follow-up audit-fixes-batch #11 and the live wrapper. Would change: a planned wrapper change with a reinstall
  row that moves the classifier to a new line in the same release.
- **A5 — Follow-up scope.** In: AS-7 (the outcome), AS-6 (shared transient/permanent HTTP split for feeds),
  audit-fixes-batch #11 (as a constraint). Deferred: feed autodiscovery (re-trigger above). Why: autodiscovery is
  an add-source convenience with no effect on the outcome; AS-6 is the same classification the collector needs
  anyway. Would change: research finding that a configured blog has no stable feed URL (then autodiscovery is
  needed), or AS-6 turning out to need a `run-add-source.ts` rework (then it is re-deferred with its trigger).
- **A6 — Migration provisionally expected (one new table, 0007).** Rejected: storing post text in `transcripts`
  (video-specific `CHECK`s; a rebuild). Why: profile § 4 forward-only rules; a new table avoids altering a populated
  table. Would change: the plan finding that feed text can be summarised without being stored (then no migration),
  or deciding a nullable verdict (then a `summaries` rebuild with a proof test).
