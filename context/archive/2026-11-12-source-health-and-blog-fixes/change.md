---
change_id: source-health-and-blog-fixes
title: Source health in the digest, blog-post fixes and runbook host-name cleanup
status: archived
created: 2026-11-12
updated: 2026-11-12
archived_at: 2026-11-12T12:05:59Z
---

## Notes

Non-roadmap fix change (no roadmap row; roadmap status edits are skipped). Run `2026-11-12-source-health-fixes`,
the only slice (`fix:source-health-and-blog-fixes`), branch `feat/source-health-and-blog-fixes` cut from `main` at
`ab76610`.

### Source (verbatim from the step prompt)

"audit 2026-11-12_0239 OB-6+OB-8 (source memory → „⚠️ Źródła z błędami” digest section, owner decision = blog follow-up #14; no new alert mail), OB-7, OB-11; blog-post-summaries follow-ups #3, #9, #10, #12 (fast-xml-parser ≥ 5.12.0 by 2026-11-26); remove the server host name from deploy/README.md. Scope approved by the owner 2026-11-12 (decision PR #51)."

Resolved to files:

- Audit: `context/audits/observability/2026-11-12_0239-daily-alert-policy-blog-posts.md` (commit `fcada98`), findings
  OB-6, OB-7, OB-8, OB-11 and its § 6 fix order (1. OB-6+OB-8 together, 2. OB-7, 3. OB-11).
- Follow-ups: `context/archive/2026-11-12-blog-post-summaries/follow-ups/review-fixes.md` #3, #9, #10, #12, #14
  (#14 is the owner's decision on OB-6: a channel or feed that failed on every daily run since the previous digest
  gets a short „⚠️ Źródła z błędami” section — source + since when — with no extra mail; the daily alert policy,
  automatic-friday-run #16, stays as it is).
- `deploy/README.md`: the server host name.
- Out of scope by the run contract: every other finding and follow-up in those files; verdict-prompt tuning (owner
  decides after the real W47 on 2026-11-20).

### Scope (items in)

| # | Item | Where it lands now (file + symbol) | Kind |
|---|---|---|---|
| 1 | OB-6 + OB-8 + #14: source memory → „⚠️ Źródła z błędami” | new store under `src/core/db/` (migration 0008), written by `src/core/run-fetch.ts` `runFetch` from `collect` (`src/core/collect.ts`, `ChannelReport`) and `collectBlogs` (`src/core/collect-blogs.ts`, `BlogReport`); read by `src/core/run-build-digest.ts` → `src/core/digest/render.ts` `renderDigest` (new section) | engine + digest |
| 2 | OB-8 detection: feed `ok` with 0 entries or all `skipped` → warning line, counter, counted as a source problem in #1 | `src/core/collect-blogs.ts` `collectFeed` (`report.skipped`, `status: "ok"`), `src/core/blogs/feed.ts` `parseFeed` (`rss.channel ?? {}`) | engine |
| 3 | OB-7: print the cause of an incomplete post text | `src/core/collect-blogs.ts` `collectFeed` (`texts.set(…, { detail })`), `src/core/run-fetch.ts` `runFetch` | engine output |
| 4 | OB-11: `0/0 channels ok` must not alert | `deploy/systemd/ai-digest-run.sh` `daily_alerts` (fetch branch) + `deploy/systemd/ai-digest-run.test.ts` | **deploy/systemd** |
| 5 | #3 Latent Space post/podcast twins (no title dedup) | `src/core/collect-blogs.ts` `collectFeed` / `src/core/db/digests.ts` `postCandidates` (research picks the layer) | engine |
| 6 | #9 post title/URL outside the `<post>` fence, unsanitised | `src/core/summarise/input.ts` `buildPostMessage` | prompt input |
| 7 | #10 post id collision on non-URL guids | `src/core/collect-blogs.ts` `postId` | engine (id scheme) |
| 8 | #12 bump `fast-xml-parser` 5.11.2 → ≥ 5.12.0 | `package.json`, `pnpm-lock.yaml` | dependency |
| 9 | Server host name out of `deploy/README.md` | `deploy/README.md` § 12 „Wyniki” (two `Przebieg …` lines) | docs (deploy/, no reinstall needed) |

### Write-time claims checked against the repo now (`feat/source-health-and-blog-fixes` = `main` at `ab76610`)

The audit was written at `fcada98`; PR #49 (`db4b31f`, 2026-11-12) has since changed `src/core/digest/render.ts`
and `src/core/mail/compose.ts`.

| Claim (source) | Repo now | Correction |
|---|---|---|
| OB-6: `daily_alerts` fetch branch alerts only on `0/N channels ok` / `^blogs: 0/[1-9]… feeds ok`; `mode_daily` stamps on `alert=no`; `runFetch` exits 1 on any failed channel or feed; `cmd_runs` filters `^run: mode=` | true: `ai-digest-run.sh` `daily_alerts` greps `(^\|[^0-9])0/[0-9]+ channels ok` and `^blogs: 0/[1-9][0-9]* feeds ok`; `runFetch` `if (failed.length > 0 \|\| feedsFailed > 0) return 1`; `ad-ops-root` `cmd_runs` unchanged | none |
| OB-6: `renderDigest` has no section about sources | true; but the layout is now PR #49's: `# AI Digest — tydzień <W> (<date range>)`, summary line, then 🎯 Warto obejrzeć, 👀 Przejrzeć, ⏭ Pomiń (skipped posts joined here), 📝 Blogi, ⚠️ Bez transkryptu; items are `- ` list lines or full entries joined by `---` (`join`) | the new section follows this layout (list lines, `section(...)` helper) and must not touch the summary line `N nowych · M warto obejrzeć · …` (`compose.ts` `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m`). `compose.ts` styles every `h2` inline (`INLINE.h2`), so a new `##` section needs no mail change — research confirms |
| OB-6 fix direction: counter per source, alarm `reasons=source-failing:<n>` or digest line after ≥ 3 days; `run: mode=daily sources_failed=<n>` in `ssh ad-ops runs` | superseded by the owner's decision (#14) | digest section only, no alarm, no wrapper/`ad-ops-root` change for OB-6; the threshold is "failed on every daily run since the previous digest", not "≥ 3 days" |
| OB-6: source failure lines exist only in journald | true: `collect.ts` `${handle}: failed: ${reason}` and `collect-blogs.ts` `${url}: failed: ${reason}` (stderr); nothing is stored | migration needed (see below) |
| OB-8: `parseFeed` returns `[]` for `<rss>` without `<channel>`; `collectFeed` returns `status: "ok"` whatever the row count; `skipped` only on the per-feed info line | true (`feed.ts` `(rss.channel ?? {}) as Node`; `collect-blogs.ts` `return { url, status: "ok", ...report }`; `iso()` returns `""` on an unparseable date) | none |
| OB-7: `post_texts.detail` is never printed; `fetch` prints only `incomplete=`/`page=` sums | true (`runFetch` `blogs:` line; per-feed line) | none |
| OB-7: the page `detail` carries no URL (`fetchPostText` strips it) | `src/core/blogs/page.ts` `fetchPostText` returns fixed strings or `err.message` of `getBounded` with `request failed` → `page request failed` | research must confirm `getBounded`/`transportTags` messages never contain the URL before the detail is printed |
| OB-11: the regex lets `0/0 channels ok` through; only feeds have a `0/0` test | true (`(^\|[^0-9])0/[0-9]+ channels ok`; test „fetch with 0/N feeds ok … 0/0 feeds ok do not”; channel tests use `0/3`/`1/3`) | the fix keeps the left guard: `(^\|[^0-9])0/[1-9][0-9]* channels ok` — the engine's channel line has no `fetch:` prefix (`runFetch`), the wrapper tests stub `fetch: …`; both must still match |
| audit-fixes-batch #11 describes the classifier as `^0/[1-9][0-9]* channels ok` | text differs from code (see OB-11) | historical text in a closed follow-up; the fix makes the code match the intent, not the text |
| AGENTS.md: the channel summary line "stays the LAST line" of `fetch` | `runFetch` prints `No new videos` after it when `added === 0` | informational: the wrapper greps, it does not read the last line. Any new output (OB-7, OB-8) goes before the `blogs:` line or onto it as an appended field, keeping both summary lines byte-compatible at their prefix |
| #9: `Tytuł:` and `URL:` outside the `<post>` fence, unsanitised | true (`buildPostMessage`: `` `Tytuł: ${input.title}` ``, `` `URL: ${input.url}` ``) | none |
| #10: `postId` hashes `guid \|\| link` only | true (`post-` + 16 hex of sha256) | constraint: changing the id of an already stored post re-collects it as new (duplicate item, repeated in the next digest within `max_age_days` 10). The new scheme must keep every existing id (e.g. include the feed only for a guid that is not an absolute URL/URI) — research checks the guid shape of the three configured feeds |
| #3: the same Latent Space episode can come as a post and a podcast entry | not verifiable statically (fixtures under `src/core/blogs/recordings/` are neutral) | research reads the live `https://www.latent.space/feed` shape (read-only GET) or the copied DB on a temporary root |
| #12: `fast-xml-parser` 5.11.2; 5.12.0 "under the two-week age rule today", trigger 2026-11-26 | `package.json` pins `5.11.2` (exact); registry: 5.12.0 published **2026-11-03T12:15Z**, the newest 5.x. `pnpm-workspace.yaml` sets no `minimumReleaseAge` (pnpm default 1 day, per video-verdict-summary #9); no two-week rule exists in the repo (`git grep`) | 5.12.0 is two weeks old on **2026-11-17**, not 2026-11-26; pnpm's guard admits it today. See Autonomous decisions |
| Host name in `deploy/README.md` | the server host name twice in § 12 „Wyniki” (`Przebieg 2026-11-09`, `Przebieg 2026-11-10`); every other host mention is the placeholder `<host>.<tailnet>.ts.net`; no other tracked file has it | replace with a neutral word (e.g. „serwer produkcyjny”); git history keeps the old text (no rewrite — repo rule) |

### UI kit

None: phase 1 is a CLI. The visible surface is the digest Markdown and the mail rendered from it (`compose.ts`);
copy is Polish and follows the PR #49 layout.

### Migration expected: yes — `0008_<name>.sql`, one new table

Source memory needs per-source state that survives between daily runs; today no table records fetch outcomes
(`items`, `transcripts`, `summaries`, `digests`, `digest_items`, `summary_failures`, `post_texts` only). Expected:
one row per source key (YouTube handle/channel from `sources.yaml`, feed URL) with at least the last good fetch
time, the time it started failing (or answering empty), the last short reason (no URL userinfo; feeds have none,
channels only the handle) and the last check time; `fetch` writes it, `build-digest` reads it against
`latestDigestBuiltAt` (`src/core/db/items.ts`). A new table alters no existing one, so profile § 4's
populated-table proof rule does not bind; the migration test still opens a v7 database with rows and checks they
survive. Rejected: a per-run log table (grows daily, needs pruning); a file under `root/` (outside the database
the digest is built from, no transaction with the items write).

### Touches deploy/

- `deploy/systemd/ai-digest-run.sh` + `deploy/systemd/ai-digest-run.test.ts` (OB-11): reaches the server only
  through the maintainer's reinstall → `[human]` row with the exact runbook § 15 commands (`git checkout main &&
  git pull`, `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`,
  `bash /root/ai-digest-deploy/ops/install-ops.sh`, then `systemctl list-timers 'ai-digest-*'`; timers are already
  enabled, the run never installs, enables or starts units).
  - **OLD wrapper + NEW image**: safe if the engine keeps the channel line `<ok>/<n> channels ok, …` and the
    `blogs: <ok>/<n> feeds ok, …` prefix byte-identical (new counters only appended at the end) and does not move
    an empty feed into the `failed` count of the `blogs:` line (that would make all-empty feeds alert
    `fetch-blogs-failed` under the old wrapper). The `0/0` false alarm stays latent (`sources.yaml` has 7
    channels) until the reinstall.
  - **NEW wrapper + OLD image**: safe — the narrower regex only drops the `0/0` match.
  - No change to `step` or `HARDEN` (would fire audit-fixes-batch #8/#10).
- `deploy/README.md` (host name): documentation only, no reinstall needed (the installer copies the file but does
  not read it).
- `deploy/ops/`: nothing expected (the owner's decision drops the `ssh ad-ops runs` line of the audit's OB-6
  direction).

### Open follow-ups whose Trigger names this change or its items

Found with `grep -n -i -E 'Trigger:' context/archive/*/follow-ups/review-fixes.md` filtered for this change, OB-6/7/8/11,
blog #3/#9/#10/#12/#14, the batched audit-fix slice, and the files this change edits.

| Follow-up | Trigger | Take |
|---|---|---|
| blog-post-summaries #14 | "the next batched audit-fix slice" | **in** (item 1) |
| blog-post-summaries #3, #9, #10 | owner noise / next edit of `buildPostMessage` / a non-URL-guid feed | **in** (items 5–7) |
| blog-post-summaries #12 | 2026-11-26 or the next dependency change | **in** (item 8) |
| automatic-friday-run #8, #11, #13–#17; audit-fixes-batch #1, #11 | the batched audit-fix slice / S-09 | already **closed** (by audit-fixes-batch or blog-post-summaries) |

### Deferred (trigger unchanged unless noted)

- Audit OB-1 (alarm through the same SMTP): owner decision automatic-friday-run #7, off-server check.
- Audit OB-9 (empty post text still summarised): its trigger "next edit of `buildPostMessage`" **fires** with #9; deferred by the run contract (not in the source list) → carried to this change's follow-ups.
- Audit OB-10 (daily run that never starts seen only on Friday): owner decision #15 suffices.
- blog #1 / audit-fixes-batch #2 DG-2 (invalid stored summary never retried): trigger not fired (no `summarySchema` change).
- blog #2 feed autodiscovery: no edit of `run-add-source.ts`.
- blog #4 page-fetch retry: trigger becomes observable through OB-7; not fired.
- blog #5 post length floor: owner has not asked.
- blog #6 server egress to blog hosts: unobserved; item 1 makes a failing feed visible in the digest.
- blog #7 posts without a verdict: `[human]` 5.8 unanswered.
- blog #8 page GET to private hosts: no untrusted feed added.
- blog #11 short posts past the page cap: trigger becomes observable through OB-7; not fired.
- blog #13 non-UTF-8 feeds, future-dated entries: no such feed.
- video-verdict-summary #7/#9 (drop the nine `minimumReleaseAgeExclude` SDK entries): its trigger "the next `pnpm install` / dependency change" **fires** with #12; not in the source list → deferred, carried to this change's follow-ups for the owner.
- video-verdict-summary #8 rest (`buildUserMessage` header whitespace for videos, `get` validation, JSON-schema target, SDK `env`): trigger "next edit of `src/core/summarise/`" **fires** with #9; deferred (the video twin of #9 is the obvious pairing; owner approval needed) → carried.
- digest-email-delivery #1 = failed-item-retries #7 (`summaryFailed` suffix lost on rebuild, `createDigestStore` `weekEntries`): trigger "next edit of `render.ts`" **fires** with item 1; deferred → carried.
- audit-fixes-batch #3 SE-5 send history: trigger "the next migration touching `digests`" — migration 0008 does not touch `digests`; not fired.
- audit-fixes-batch #4–#10, #12; automatic-friday-run #1–#7, #9, #10, #12; env-failures #1, #2, #5; failed-item-retries #2, #3, #5: unrelated triggers, not fired (provided the plan does not edit `step`, `HARDEN`, `agent.ts` or `summaries.ts`).

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan`.** Chosen because the source-memory design (keys, "since the
  previous digest" rule, migration), the `postId` back-compat constraint, the Latent Space twin shape and the
  `getBounded` message check all need codebase/data reading first. Rejected: `/10x-plan` directly (skill default),
  `/10x-frame` (the owner fixed the framing in PR #51). Would change: a research-free scope (e.g. dropping items
  1, 5, 7).
- **"Answered empty" applies to feeds only.** A YouTube channel with no new upload in a week is a quiet creator,
  not a fault; OB-8 defines "empty" for feeds (0 entries parsed, or every entry `skipped`). A feed whose entries
  are all `too_old` is healthy. Rejected: treating a channel with 0 uploads as empty. Would change: the owner
  asking for "no upload in N weeks" per channel.
- **An empty feed stays out of the `failed` count of the `blogs:` line.** It gets its own appended counter and a
  stderr warning and counts as a source problem in source memory. Why: keeps the old wrapper safe with the new
  image (no new `fetch-blogs-failed` alarm) and keeps decision #16. Exit code for an empty feed (0 or 1) is the
  plan's choice; 1 is harmless (daily `SuccessExitStatus=1`). Would change: the owner wanting empty feeds to
  alert.
- **`fast-xml-parser` bump in this slice to 5.12.0 (exact pin).** The only age guard the repo enforces is pnpm's
  `minimumReleaseAge` default (1 day), which 5.12.0 (2026-11-03) passes; the "two-week rule" in follow-up #12 has
  no source in the repo. Rejected: waiting until 2026-11-17. Would change: research finding an owner or project
  two-week rule → the bump phase lands on or after 2026-11-17 (still before the 2026-11-26 deadline), or a later
  5.12.x with a fix.
- **Fired-but-unlisted triggers stay deferred** (video-verdict-summary #7/#9 and #8, digest-email-delivery #1,
  audit OB-9). Why: the run contract limits scope to the owner-approved list. They go to this change's
  `follow-ups/review-fixes.md` with their trigger marked fired, so the owner can pull them in. Would change: the
  owner widening the scope on PR #51 or the next PR.
- **Host name replaced by a neutral word, not a placeholder.** The two lines are historical results; a placeholder
  `<host>` would read as an instruction. Would change: the owner preferring `<host>`.
