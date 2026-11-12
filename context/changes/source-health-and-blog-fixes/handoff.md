# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-new` step of run `2026-11-12-source-health-fixes`: the change folder and its identity
(`change.md`: source verbatim, scope table, claim corrections, migration and deploy notes) exist; nothing else does.
The next agent must not get wrong: source memory is a **digest section only** (owner decision #14, no alert mail,
no wrapper or `ad-ops` change for OB-6), and `postId` (#10) must keep every already stored post id.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes`, cut from `main` at `ab76610` |
| Commits | 1 on the branch: `docs(source-health-and-blog-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/source-health-and-blog-fixes/change.md` | identity: verbatim source, 9 scope items, claim / repo now / correction table, migration 0008 expectation, deploy/ notes (old wrapper + new image), triggered follow-ups, deferred list, autonomous decisions |
| `context/changes/source-health-and-blog-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/source-health-and-blog-fixes` |
| `grep` of `ai-digest-run.sh` / `ai-digest-run.test.ts` for `channels ok`/`feeds ok` | regex `(^\|[^0-9])0/[0-9]+ channels ok` confirmed (OB-11 open); `0/0` test exists for feeds only |
| `git grep -c srv2033611` | `deploy/README.md:2`, no other tracked file |
| registry `fast-xml-parser` times (curl `registry.npmjs.org`) | 5.12.0 published 2026-11-03T12:15:08Z; repo pins 5.11.2 |
| `git grep` for a two-week release-age rule | none in the repo |
| Gates (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline on `main` `ab76610` per contract, inherited, unverified) |

## 4. Next command

`/10x-research source-health-and-blog-fixes`

## 5. Open

- Research questions (from `change.md` corrections): source key for a YouTube channel that fails before its id
  resolves (`src/core/collect.ts` `collect`, `createChannelCache`); the "failed on every daily run since the previous
  digest" rule against `latestDigestBuiltAt` (`src/core/db/items.ts`) and the first-ever digest; placement and copy of
  „⚠️ Źródła z błędami” in `renderDigest` (PR #49 layout) and whether `compose.ts` `INLINE` needs anything; guid
  shape of the three configured feeds for a back-compatible `postId`; Latent Space twin shape (#3); whether
  `getBounded` messages can carry a URL (OB-7 print, `src/core/blogs/http.ts`, `page.ts` `fetchPostText`).
- Migration 0008 expected (one new table, see `change.md`).
- `[human]` row needed in the plan: reinstall `deploy/` after the merge for OB-11
  (`deploy/systemd/ai-digest-run.sh` `daily_alerts`), runbook `deploy/README.md` § 15 commands listed in `change.md`.
- Follow-ups to carry into `follow-ups/review-fixes.md` of this change (triggers fired, deferred by scope):
  video-verdict-summary #7/#9 (`pnpm-workspace.yaml` `minimumReleaseAgeExclude`), video-verdict-summary #8 rest
  (`src/core/summarise/input.ts` `buildUserMessage`), digest-email-delivery #1 (`createDigestStore` `weekEntries`),
  audit OB-9 (`buildPostMessage` empty text).
- `fast-xml-parser` deadline 2026-11-26 (bump to 5.12.0 decided; see §6).

## 6. Autonomous decisions

- **Next step `/10x-research`** (not the skill's default `/10x-plan`, not `/10x-frame`): the source-memory design,
  `postId` back-compat, the twin shape and the URL-in-message check need reading first; framing was fixed by the
  owner (PR #51). Would change: a scope with none of those items.
- **"Empty" = feeds only** (0 entries or all `skipped`); a channel with no upload is not a fault. Would change:
  the owner asking for a per-channel "no upload in N weeks" signal.
- **Empty feed not added to the `blogs:` `failed` count** (own appended counter + stderr warning + source memory),
  so the OLD wrapper with the NEW image raises no new `fetch-blogs-failed` alarm. Would change: the owner wanting
  empty feeds to alert.
- **Bump `fast-xml-parser` to 5.12.0 now**: the repo's only age guard is pnpm's default 1-day
  `minimumReleaseAge`; the "two-week rule" in follow-up #12 has no source in the repo. Rejected: waiting to
  2026-11-17. Would change: research finding such a rule → bump on/after 2026-11-17, still before 2026-11-26.
- **Fired-but-unlisted triggers deferred** (listed in §5) because the run contract limits scope to the
  owner-approved list. Would change: the owner widening scope.
- **Host name → neutral word** („serwer produkcyjny”), not `<host>`, since the lines are historical results.
  Would change: the owner preferring a placeholder.
