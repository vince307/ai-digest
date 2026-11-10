---
change_id: video-verdict-summary
title: Video verdict summary
status: archived
created: 2026-11-10
updated: 2026-11-11
archived_at: 2026-11-10T23:17:06Z
---

## Notes

**Roadmap slice S-04** (`### S-04` in `context/foundation/roadmap.md`): the author can summarise a single video in Polish, with a watch/skim/skip verdict and its reason, keep the result, and tune the prompt on real videos (PRD FR-005, FR-007, FR-014). Run `2026-11-10-s03-s04`, slice 2 of 2 (`context/runs/2026-11-10-s03-s04/agent-contract.md`); builds on S-03 `video-transcripts` (merged in `d7feb42`).

Checked on `feat/video-verdict-summary` at `d7feb42` (= `main`) on 2026-11-10. No `lessons.md` in `context/foundation/` (nothing to apply). UI: none. Profile § 6 has no kit, no views and no copy keys; the copy source is the PRD and `ai-digest-2-PLAN.md` § 4/§ 5 (Polish fields `tldr`, `for_whom`, `verdict_reason`, `highlights.note`; tool names in English). Nothing to bind, no DESIGN-GAP.

### Roadmap claims against the repo

The `### S-04` block was written at roadmap time; since then S-02, F-01, F-02, F-03 and S-03 shipped.

| Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|
| Prerequisite: S-03 | S-03 merged (`d7feb42`): table `transcripts` (`0002_transcripts.sql`, `status`, `language`, `track_kind`, `text` with `[mm:ss]` line prefixes, `chars`), store `createTranscriptStore` (`src/core/db/transcripts.ts`), command `pnpm run transcripts [<video-id>]` (`runTranscripts`) | **1.** Met. The summary input is `transcripts.text` where `status = 'ok'`; the `[mm:ss]` prefixes make `highlights` (plan § 4: "only if transcript has timestamps") feasible for every `ok` row |
| Outcome: "streścić pojedynczy film" | No summariser: no `@anthropic-ai/claude-agent-sdk` in `package.json` (deps: `better-sqlite3`, `tsx`, `yaml`, `youtube-transcript`, `zod` 4), no `prompts/` dir, `src/core/cli.ts` knows `fetch`, `add-source`, `probe-transcripts`, `transcripts` only | **2.** New dependency (`@anthropic-ai/claude-agent-sdk`, pinned) and a new command, shaped like `transcripts`: `pnpm run summarise <video-id>` (plan § 2/§ 7 step 4) plus, for the research to decide, a batch form over videos with an `ok` transcript and no summary. Output validated with `zod` (plan § 4 schema), retry once on malformed JSON (plan § 2 `summarise.ts`) |
| Outcome: "z werdyktem watch/skim/skip i powodem" | Schema exists only in `ai-digest-2-PLAN.md` § 4 (`tldr`, `whats_new`, `for_whom`, `verdict`, `verdict_reason`, `highlights`, `tags`) | **3.** Confirmed as the target shape (FR-005 lists the same fields). The prompt text in plan § 4 is the seed; it lives in an editable file (plan: `prompts/summarise.md`) |
| Outcome: "zachować wynik" (FR-014) | No summary storage. Plan § 2 data model: `summaries(item_id PK, json, model, created_at)` | **4.** Storage in SQLite, new table → **migration expected** (below). Must also store what makes a prompt change visible (test plan risk #5): at least model and a prompt identity (hash or version) |
| Outcome: "stroić prompt na prawdziwych filmach" (FR-007) | Nothing; test plan § 2 risk #5 ("prompt change silently shifts verdicts"), § 3 Phase 2 "Bezpieczne strojenie promptu" (not started, after S-04), cookbook row "przegląd werdyktów na stałym zestawie" (local, on demand) | **5.** The slice ships the tuning loop: edit the prompt file, re-summarise one video (a re-run must be explicit, since the default must not re-summarise, test plan risk #6), compare verdicts. The live tuning on 3–4 real videos (plan § 7 step 4) is a plan row, see "Live check" below. No model call in CI or Vitest (test plan #5: "wywołania modelu w CI" excluded) |
| (implicit) input "title, channel, published date, URL" (plan § 4) | `items` holds `title`, `url`, `published_at`, `duration_sec`, `source_id` (= channel **id** `UC…`); the channel name/handle is not in the DB, only in `data/channels.json` (handle → id cache) and `sources.yaml` | **6.** Research decides the channel label (reverse lookup in `channels.json`, or the id). No migration for it unless research finds one cheap |
| (implicit) transcript size | S-03 stored up to ~60k chars (live: `TFCDWrEBaFM` 60191); plan § 4 trims to ~60k keeping start + end | **7.** Trim rule stays a plan decision; transcript text is untrusted data (test plan #5: "transkrypt to tylko dane", it may contain instructions), so the prompt must fence it and the call runs with no tools |
| Unknowns: subscription usage on a real run | Unmeasured. One headless `claude -p` call on this Mac (2026-11-10, in this step) worked on the logged-in subscription and reported ~25k cache-creation input tokens for a one-word prompt: the default Claude Code system prompt plus project `CLAUDE.md` | **8.** The SDK call must use its own system prompt, no tools and no project settings (`settingSources` empty), or every summary pays the Claude Code preamble. Usage per video is recorded in the live-check rows (from the SDK result's `usage`), not guessed |
| Risk: weak verdicts undermine the secondary success criterion; tuning precedes the digest | Unchanged | **9.** Confirmed; S-05 waits on this slice |
| Parallel with: F-02, S-02 | Both done | **10.** Nothing parallel |
| PRD refs FR-005, FR-007, FR-014 | FR-005/FR-007/FR-014 must-have; FR-006 (per-run model) parked | **11.** Confirmed. One default model (plan § 4: Sonnet), held in config or a constant, no `--model` flag (FR-006 parked) |

### Migration (profile § 4)

**Expected: yes**, `src/core/db/migrations/0003_<name>.sql` (forward-only, one transaction), a new `summaries` table keyed by `item_id` (FK to `items`, `ON DELETE CASCADE` like `transcripts`). A new table alters no existing table, so the populated-table proof test is not mandatory; a test that `0003` applies on top of a v2 database with rows is still cheap and recommended. Would change: the plan adding a column to `items` or `transcripts` (then the proof test on a populated table is mandatory).

### Auth constraint and the live check

`AGENTS.md` and `shape-notes.md` `## Forward: tech-stack`: the unattended run authenticates with `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`); never `ANTHROPIC_API_KEY` (it would take precedence), never `--bare` (it does not read the token). The `Dockerfile` already installs Claude CLI `2.1.319` and never sets `ANTHROPIC_API_KEY`; on the server the token sits in `/opt/ai-digest/secrets.env` (`deploy/README.md` § 7). Also: `cli.ts` loads `.env` with `process.loadEnvFile`, so a stray `ANTHROPIC_API_KEY` in `.env` would reach the SDK; the plan should refuse to run (or strip it) when it is set.

Observed now (names only, no values): `ANTHROPIC_API_KEY` unset, `CLAUDE_CODE_OAUTH_TOKEN` unset in the run environment and absent from `.env` (only `YOUTUBE_API_KEY`); `claude` 2.1.321 on PATH, logged in with the maintainer's subscription. A headless `claude -p` inside the Bash sandbox answered (exit 0; the only sandbox denial was Datadog telemetry).

**Live check: feasible in this run**, as an agent-run row, not `[human]`: on a temporary copy of `data/ai-digest.db` (which is still schema v1, 350 items, no transcripts: S-03's `[human]` row 5.12 is open), run `transcripts` for 3–4 chosen videos (Mac home IP, as S-03 did), then the new summarise command; it authenticates through the local subscription login, prints no secret, and records verdicts plus per-call `usage`. What it does **not** prove: the `CLAUDE_CODE_OAUTH_TOKEN` path and the image's CLI; that is the server run (S-07) or a `[human]` row (`claude setup-token` on the Mac, then one call with the token in env). The final judgement "the verdicts are good" stays a `[human]` row (FR-007; test plan "werdykty: ręczny przegląd").

### Follow-ups triggered by this slice

Grep of `context/archive/*/follow-ups/review-fixes.md` for `Trigger:` naming S-04 / `video-verdict-summary`.

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-08-vps-agent-ops` #1: Claude CLI in the image (`CLAUDE_CODE_VERSION` in `Dockerfile`) vs the Agent SDK's bundled binary; one CLI version | S-04 | **In scope as a decision, small code.** Adding the SDK forces it: either drop the global CLI from the image and rely on the SDK's binary, or point `pathToClaudeCodeExecutable` at the global one. Research checks what the pinned SDK version bundles; `scripts/image-smoke.sh` holds the version literal, so the image job must stay green |
| `2026-11-07-first-video-fetch` "Data retention against FR-014": YouTube Developer Policies III.E.4 (30 days) vs a lasting archive | S-04 | **Research note, not code.** Summaries are our own text derived from transcripts, not API data; `items.title`/`duration_sec` are API data stored since S-01. Record the position and leave the decision to the maintainer as a `[human]` row (as S-03 did with its ToS row 5.10) |
| `2026-11-10-video-transcripts` #6: `items.audio_language` NULL for legacy rows; stored `language` may differ from the spoken one | S-05 / S-04 | **Mostly out.** The impl-review fix made `language` correct for the 15 live videos; S-04 only reads `transcripts.language` as a prompt hint (or ignores it: the output is Polish regardless). No backfill here; carry to S-05 |
| `2026-11-10-video-transcripts` #7 (`youtube-transcript-plus`), #8 (probe `vttText`), #9 (fallback dub, S-07), #10 (batch exceptions, S-08/S-07), #11 (`scrubUserinfo`, S-07), #12 (detail cap, S-08) | not S-04 | **Out.** Listed because the step prompt asked for S-03's 6–12; none names S-04. #10 is a pattern to avoid: the summarise batch should not let one exception exit 2 after rows were written |

## Autonomous decisions

- **Next step.** Chosen: `/10x-research video-verdict-summary`. Rejected: `/10x-plan` (skill default), `/10x-frame`. Why: the step prompt fixes it, and there are real unknowns: the Agent SDK version and options (no tools, own system prompt, empty `settingSources`, structured output vs. JSON in text), the bundled vs. global CLI (follow-up #1), the summary table shape, the channel label, the trim rule, re-summarise semantics. Would change: nothing within this run.
- **Title.** Chosen: `Video verdict summary` (from the change-id; no intent argument). Would change: an intent string in the invocation.
- **Roadmap status.** Chosen: no roadmap edit in this step. Why: `/10x-new` does not edit the roadmap; S-03's identity step did the same. Would change: the orchestrator instructing a status edit at identity time.
- **Live check runs in this run (local subscription), token path deferred.** Chosen: an agent-run live row on a temporary copy of the database; the `CLAUDE_CODE_OAUTH_TOKEN` path and the verdict-quality judgement are `[human]`/S-07. Rejected: making the whole tuning a `[human]` row. Why: a headless call worked here on the subscription with no secret in the environment, and S-03 set the precedent of live runs on a temporary copy. Would change: the maintainer forbidding subscription use by the autonomous run, a usage limit hit, or the SDK refusing to start nested inside a Claude Code session (`CLAUDECODE` is set here); then the row becomes `[human]`.
- **Feasibility probe.** One `claude -p "Odpowiedz jednym słowem: ok" --max-turns 1` was run in this step to answer the step prompt's feasibility question with evidence; it wrote nothing to the repo. Would change: n/a.
- **Migration.** Chosen: expect one new table (`0003_*`). Rejected: summaries as files under `data/` or JSON on `transcripts`. Why: S-03 kept transcripts in SQLite, S-05 needs verdicts in SQL to group the digest, and plan § 2 names `summaries`. Would change: research finding a reason to store per-prompt history in another shape (still a new table).
- **Follow-up scope.** Chosen: in: CLI-vs-SDK binary (#1, vps-agent-ops), retention note (research + `[human]`); out: S-03 #6–#12. Why: the in-items are forced by adding the SDK or by storing summaries; the rest touch transcripts or server runs. Would change: the plan sizing the CLI decision beyond a phase; then carry it with a new `Trigger:`.
- **Language.** English change artifacts (worked examples are English). Would change: a rule asking for Polish change artifacts.
