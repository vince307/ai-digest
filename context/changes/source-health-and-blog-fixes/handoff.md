# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-research` step of run `2026-11-12-source-health-fixes`: `research.md` answers every scope item
with file + symbol evidence and proposes a 5-phase shape; no product code exists yet. The next agent must not get
wrong: "the previous digest" for source memory is `max(built_at)` of weeks **before** the current label (not
`latestDigestBuiltAt`, which includes the current week on a rebuild), and empty feeds stay in the `ok` numerator of
the `blogs:` line (OLD wrapper safety).

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes`, cut from `main` at `ab76610` |
| Commits | 2 on the branch: change identity, then `docs(source-health-and-blog-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/source-health-and-blog-fixes/research.md` | findings 1–13 (source memory design + migration 0008 sketch, digest section copy, OB-7 detail set, OB-11 regex/test + line-by-line wrapper safety, #3 live twin shape, #10 back-compat id, #9, #12 version/age, host name), proposed phases |
| `context/changes/source-health-and-blog-fixes/change.md` | frontmatter `status: preparing` only |
| `context/changes/source-health-and-blog-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/source-health-and-blog-fixes` |
| read-only GET of the three configured feeds (scratch, parsed with the repo's `parseFeed`) | Simon Willison 30 entries, Pragmatic Engineer 20, Latent Space 20; all 70 guids `URL.canParse`; Latent Space: 2 twin pairs, 6 enclosure items |
| registry `fast-xml-parser` + GHSA-474x-hrwr-fgx4 + 5.12.0 tarball CHANGELOG | 5.12.0 latest (2026-11-03T12:15Z), same dep ranges as the lock; advisory needs `stopNodes` (unused in `feed.ts` `parser`) |
| `pnpm config get minimumReleaseAge`; `pnpm --version` | `undefined`; `12.18.0` |
| read-only scratch copy of local `data/ai-digest.db` (`sqlite3` on the copy) | `user_version` 3, no `digests` table: no local post evidence (production DB not inspected) |
| Gates (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline on `main` `ab76610` per contract, inherited, unverified) |

## 4. Next command

`/10x-plan source-health-and-blog-fixes`

## 5. Open

- Plan must carry a `[human]` row: reinstall `deploy/` after the merge for OB-11 (`deploy/systemd/ai-digest-run.sh`
  `daily_alerts`), exact commands in `research.md` § 8 (runbook `deploy/README.md` § 15 „Reinstalacja”).
- Migration 0008 bumps two version assertions: `src/core/db/db.test.ts` "fresh open reaches user_version 7" and
  `src/core/run-fetch.test.ts` "resolves the migrations directory outside Vitest: user_version is 7".
- Carried risk (existing pattern): a rollback to a pre-0008 image after 0008 applied makes every DB step exit 2
  (`src/core/db/open.ts` `migrate` "newer than the code").
- #3 residual: an enclosure twin collected in a run before its article appears is stored (`collectFeed`); rare.
- Scratch leftovers: `$TMPDIR/feeds/*.xml`, `$TMPDIR/fxp/` (public data) and a copy of the maintainer's local DB under
  the scratchpad `dbcopy/` (deletion was refused by the permission system; it is outside the repo).
- Follow-ups to write into this change's `follow-ups/review-fixes.md` (fired, deferred by contract):
  video-verdict-summary #7/#9 (`pnpm-workspace.yaml` `minimumReleaseAgeExclude`), video-verdict-summary #8 rest
  (`src/core/summarise/input.ts` `buildUserMessage`), digest-email-delivery #1 (`createDigestStore` `weekEntries`),
  audit OB-9 (`buildPostMessage` empty text).

## 6. Autonomous decisions

- **Every `fetch` is a check** (no daily/manual distinction). Why: the engine gets no signal, and adding one needs a
  wrapper reinstall the OLD wrapper would not honour. Rejected: an env flag from `mode_daily`. Would change: the owner
  wanting manual Mac runs excluded (they use another `data/`, so only server manual runs would matter).
- **Listing rule** = checked after the previous week's `built_at` and no `ok` since (first digest: never `ok`).
  Rejected: a fixed "≥ 3 days" (superseded by #14). Would change: the owner wanting a minimum streak length.
- **Prune removed sources in `fetch`**. Rejected: build-time filtering against `sources.yaml` (build-digest reads
  stored data only). Would change: a need to keep history of removed sources.
- **Section last, after „⚠️ Bez transkryptu”; copy „<label> (YouTube|blog) — błąd pobierania|pusty feed od
  YYYY-MM-DD”; raw reason not rendered.** Why: owner asked for source + since when; reasons are free text. Would
  change: the owner asking for the cause in the mail.
- **#3 at the collect layer with a conservative twin rule** (enclosure + ≤ 24 h + title containment or shared
  guest tail). Rejected: dropping enclosure items (loses 4 of 6 genuine episodes), title equality (misses both pairs),
  render-time dedup (pays two summarise calls). Would change: the feed exposing a shared episode id.
- **#10 feed-scope only non-parsable guids**: keeps all 70 live ids. Would change: a stored post whose guid was not
  parsable (none in the live documents).
- **#12: 5.12.0 now, exact pin, no `feed.ts` change.** Would change: an owner two-week rule (then on/after 2026-11-17).
- **5 coarse phases** (store+fetch, digest section, blog fixes, wrapper, deps+docs) instead of one per item: each is
  a vertical, testable chunk with one driver. Would change: the plan finding a dependency that forces a split.
