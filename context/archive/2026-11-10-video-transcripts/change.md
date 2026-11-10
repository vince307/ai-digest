---
change_id: video-transcripts
title: Video transcripts
status: archived
created: 2026-11-10
updated: 2026-11-10
archived_at: 2026-11-10T22:00:07Z
---

## Notes

**Roadmap slice S-03** (`### S-03` in `context/foundation/roadmap.md`): the author can fetch the transcript of a collected video, with a fallback mechanism, the transcript is kept, and a video without a transcript is marked (PRD FR-004, FR-014). Run `2026-11-10-s03-s04`, slice 1 of 2 (`context/runs/2026-11-10-s03-s04/agent-contract.md`); S-04 `video-verdict-summary` builds on what this slice stores.

Checked on `feat/video-transcripts` at `f7d0d47` (= `main`) on 2026-11-10. No `lessons.md` in `context/foundation/` (nothing to apply). UI: none (phase 1 CLI; profile § 6 has no kit, no views, no copy keys — nothing to bind, no DESIGN-GAP). User-facing strings, if any, in Polish; code and comments in English.

### Roadmap claims against the repo

The `### S-03` block was written at roadmap time; since then F-01 (probe), F-02 (gated deploy, live 2026-11-10) and F-03 (home proxy, re-probe green 2026-11-10) shipped.

| Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|
| Outcome: "pobrać transkrypt zebranego filmu z mechanizmem zapasowym" | Both mechanisms exist only as **probes**: `probePrimary` (`src/core/transcripts/primary.ts`, `youtube-transcript` 1.3.1) and `probeFallback` (`fallback.ts`, `yt-dlp` + `vttText`) return a `ProbeResult` (class, ms, chars) and **discard the text**. Both take a fixed `ProbeVideo { id, lang }`. No command fetches a transcript for a collected item; `src/core/cli.ts` knows `fetch`, `add-source`, `probe-transcripts` only | **1.** S-03 builds a production fetcher on the probe code (reuse the classification, `observingFetch`, `sanitizeDetail`, `defaultRunYtDlp`), returning text, plus a primary→fallback chain. The probe stays as is (it is the server's health check, § 12). Research: refactor shared pieces vs. a sibling module |
| (implicit) language of the transcript | Probes pass a known `lang`; collected items have no language. `src/core/youtube/client.ts` asks `videos.list` for `contentDetails,snippet` but keeps no language (`snippet.defaultAudioLanguage` unread); `sources.yaml` mixes English channels with `@Przeprogramowani` (Polish) | **2.** New unknown: how to pick the caption track for a real video (Data API `defaultAudioLanguage` / `defaultLanguage`, the first available track, auto-generated vs manual, `yt-dlp --sub-langs` pattern). Research item; a schema column for it would be part of the migration |
| Outcome: "transkrypt zostaje zachowany" (FR-014: archive of all transcripts) | `items` (`src/core/db/migrations/0001_items.sql`) has no transcript column or status; plan §3 `ai-digest-2-PLAN.md` says raw text in `data/transcripts/<videoId>.txt` and §4 a `transcript_status` column | **3.** Storage is a plan decision (file under `data/transcripts/` vs. a column/table; `data/` is gitignored and on the server a mounted volume, `deploy/README.md` § 7). Either way a **migration is expected** for the status (see below) |
| Outcome: "film bez transkryptu jest oznaczony" | Nothing marks it; the probe's classes (`ok`, `blocked`, `no_captions`, `unavailable`, `error`) are the natural vocabulary | **4.** Persist a per-item transcript status. Note the difference the digest needs (FR-013, plan §5 "Bez transkryptu"): `no_captions`/`unavailable` are final, `blocked`/`error` are retryable. The attempt limit itself is S-08 (PRD Open Question 4) — S-03 only must not make it impossible (e.g. keep an attempt count or leave room for it) |
| Prerequisites: F-03, S-01 | F-03 `done` (§ 12 row 2026-11-10: 4/4 + 4/4 `ok` through the proxy, `--js-runtimes node` solved challenges), S-01 `done` | **5.** Met |
| Unknowns: "Czy pobieranie transkryptów działa z docelowego serwera? — Rozstrzygnięte 2026-11-10 … przez pośrednika" | True for the **probe container** only: `ad-ops-root` `cmd_probe_transcripts` is the only server command that gets the proxy env-file (`read_proxy_file`). The engine never runs on the server: `ad-ops` allows `status` and `probe-transcripts` only; no timer (S-07) | **6.** S-03 is proven locally (Mac, home IP, no proxy needed) and offline in Vitest. Running the transcript step on the server (engine container with the five-line env-file) is S-07's delivery; S-03 does **not** add an `ad-ops` command unless the plan finds a cheap reason. The code must honour the proxy env exactly as the probe does (`NODE_USE_ENV_PROXY`, yt-dlp inherits env), so S-07 only wires the container |
| (implicit) both mechanisms runnable locally | `yt-dlp` is **not on the Mac's PATH** (`which yt-dlp` → not found); in the image it is (`Dockerfile`, `YTDLP_VERSION=2026.10.26`, `docker/yt-dlp.conf` with `--js-runtimes node`) | **7.** Local fallback needs `yt-dlp` installed or a run in the image (`docker run … ai-digest:local`). The plan's manual row must say which; tests stay offline (fakes like `probeFallback`'s `FallbackDeps`) |
| Risk: depends on an external service that may change behaviour | `youtube-transcript` pinned `1.3.1`; follow-up suggests `youtube-transcript-plus` if it breaks | **8.** Unchanged; fixtures follow profile § 7 (`src/core/transcripts/recordings/`, `doc-shaped-samples.ts`), no real YouTube in the suite |
| Parallel with: F-02, S-02 | Both done | **9.** Nothing parallel; S-04 in this run waits on S-03 |
| PRD refs FR-004, FR-014 | FR-004 must-have; FR-014 "archive of all summaries and transcripts" | **10.** Confirmed; FR-013 (retries) is touched only as a constraint (point 4) |

### Migration (profile § 4)

**Expected: yes**, `src/core/db/migrations/0002_<name>.sql` (forward-only, one transaction). At minimum a transcript status on `items` (plan §3 names `transcript_status`), plus whatever the plan picks for storage/language/attempts. Altering the existing `items` table → **a proof test on a populated table** is mandatory (profile § 4). Would change: the plan keeping status in a new table keyed by item id (still a migration, but no ALTER — proof test then optional).

### Follow-ups triggered by this slice

Grep of `context/archive/*/follow-ups/review-fixes.md` for `Trigger:` naming S-03.

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-07-first-video-fetch` "YouTube terms for `yt-dlp` and page access" — assess the ToS before transcript work | S-03 | **In scope as a research item, not code.** Research records what the ToS say (or that they could not be read again) and the maintainer's standing decision (PRD OQ2 accepted the risk of the transcript path). Does not block the plan |
| `2026-11-08-server-transcript-probe` #2 — VTT de-duplication, transcript storage, `youtube-transcript-plus` if 1.3.1 breaks | S-03 | **In scope: de-dup and storage.** The § 12 rows show yt-dlp text ~3× primary (`chars=322464` vs `104668`): rolling auto-captions repeat lines, so `vttText` output must be de-duplicated before it is stored or summarised (S-04 trims at ~60k). `youtube-transcript-plus`: **out** (only if 1.3.1 breaks) |
| `2026-11-08-server-transcript-probe` #4 — `BLOCK_REASON` (`primary.ts` `classify`) matches `/sign in/i`, so an age gate reads as `blocked` | S-03 | **In scope.** The production classifier decides retry vs. final; an age-restricted video must not be retried as blocked forever. Tell "Sign in to confirm your age" from "not a bot" in both mechanisms; doc-shaped sample + test |
| `2026-11-09-transcript-home-proxy` #1 — audit P5-P7, P9 (OOM/kill-after in `cmd_probe_transcripts`, `signal` in `defaultRunYtDlp`, `suspect=` in summary, `audit` lines) | S-03 | **P6 in scope** (`defaultRunYtDlp` is reused by the production fallback; pass `signal` into the outcome/detail — small). **P5, P9 out** (`ad-ops-root` probe only; S-03 does not touch it → re-trigger S-07). **P7 out** (probe summary only; carry) |
| `2026-11-09-transcript-home-proxy` #3 — engine container gets the same five-line env-file, reuse `read_proxy_file` | S-03, S-07 | **Out → S-07**, unless the plan adds a server command (see correction 6). Constraint kept: S-03 code reads proxy only from env |
| `2026-11-09-transcript-home-proxy` #6 — `src/core/cli.ts` top-level error handler prints `err.message` without the userinfo scrub of `sanitizeDetail` | S-03, S-07 | **In scope.** S-03 adds transcript code under `fetch`-like commands whose errors can reach that handler with a proxy URL in them. Scrub `<scheme>://<userinfo>@` (no 200-char cap) + a test case |
| `2026-11-07-first-video-fetch-review` #2 — re-entered pending rows / abandoned premieres need an attempt limit | S-05; FR-013 | Not this slice's trigger; noted only because S-03 adds the first per-item status — the attempt limit stays S-08 |

## Autonomous decisions

- **Next step.** Chosen: `/10x-research video-transcripts`. Rejected: `/10x-plan` (skill default), `/10x-frame`. Why: the step prompt fixes it, and real unknowns need evidence first: caption-language choice for real videos, storage (file vs. DB) under FR-014, the status vocabulary vs. FR-013 retries, VTT de-dup, how to reuse the probe code without changing the probe's output, the command shape (new `pnpm run transcripts` vs. a step in `fetch`). Would change: nothing within this run.
- **Title.** Chosen: `Video transcripts` (from the change-id; no intent argument). Would change: an intent string in the invocation.
- **Roadmap status.** Chosen: no roadmap edit in this step. Why: `/10x-new` does not edit the roadmap; precedent (F-03 identity) leaves status to later steps. Would change: the orchestrator instructing a status edit at identity time.
- **Server delivery.** Chosen: S-03 proves transcripts locally and offline; running them on the server through the proxy is S-07. Rejected: adding an `ad-ops` engine command in S-03. Why: the roadmap gives the server run to S-07 (timer, engine container, env-file follow-up #3); every `ad-ops-root` change costs a maintainer re-install; F-03 already proved both mechanisms through the proxy on the server. Would change: the plan finding the author needs transcripts from the server before S-07, or S-04 needing server-side data.
- **Follow-up scope.** Chosen: in — ToS note (research), VTT de-dup + storage, age-gate vs. bot-wall, audit P6, `cli.ts` scrub; out — `youtube-transcript-plus`, P5, P7, P9, env-file (#3, → S-07). Why: the in-items sit in code S-03 reuses or adds and change what gets stored or retried; the out-items touch only the probe or `ad-ops-root`. Would change: the plan sizing any in-item beyond a phase — then carry it with a new `Trigger:`.
- **Migration.** Chosen: expect one (`0002_*`), with a populated-table proof test. Why: no column can hold a transcript status today. Would change: research showing status can live purely on disk (rejected in advance as weak: the digest query in S-05 needs it in SQL).
- **Language.** English change artifacts (worked examples are English). Would change: a rule asking for Polish change artifacts.
