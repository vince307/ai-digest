---
change_id: markdown-weekly-digest
title: Tygodniowy digest w Markdownie od poprzedniego digestu
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T11:17:07Z
---

## Notes

Roadmap slice **S-05** (`context/foundation/roadmap.md` `### S-05`). Outcome: the author builds on disk a
digest of everything since the previous digest, labelled with the send week and grouped by verdict; one item's
error never stops the build. PRD refs: FR-009, US-01 (the Markdown half; the e-mail half is S-06).

Created by autonomous run `2026-11-11-s05-s08-s06` (step `/10x-new`). Next: `/10x-research markdown-weekly-digest`.

### What binds the format

- `ai-digest-2-PLAN.md` § 5 "Digest format": file `digest/<YYYY>-W<ww>.md`; header
  `# AI Digest — tydzień <ww> (<actual date range>)`; count line `N nowych · X warto obejrzeć · Y przejrzeć · Z pomiń`;
  sections `## 🎯 Warto obejrzeć`, `## 👀 Przejrzeć` (full entries: `### [title](url) — channel · min · date`, `TL;DR`,
  `**Nowe:**`, `**Dla kogo:**`, `**Fragmenty:**`), `## ⏭ Pomiń` (one line: link — channel · reason),
  `## 📝 Blogi` (S-09; no `post` items exist yet), `## ⚠️ Bez transkryptu` (link only).
- PRD FR-009 + its Socrates resolution: membership = everything since the previous digest (not a calendar week);
  label = ISO week of sending; the header gives the **actual** date range of the content.
- PRD US-01 acceptance: grouping watch / skim / skip / blogs / no transcript; a video without a transcript appears
  in "Bez transkryptu" as a link (plan § 3).
- PRD success criterion + plan § 6: one item's failure never stops the run; the digest still goes out.
- Reader-facing text in Polish, tool names in English (`AGENTS.md`). Field mapping from the stored summary
  (`src/core/summarise/schema.ts` `summarySchema`): `tldr` → TL;DR, `whats_new` → Nowe, `for_whom` → Dla kogo,
  `highlights` → Fragmenty, `verdict_reason` → the Pomiń reason; duration from `items.duration_sec`, date from
  `items.published_at`, channel label from `channelLabels`/`labelFor` (`src/core/summarise/input.ts`).

### Design source

Phase 1 has no UI and no design kit (`context/foundation/autonomous-run.md` § 6): the "design" of this slice is the
Markdown format above. No `DESIGN-GAP` applies.

### Migration expected?

**Yes, one additive migration** (`src/core/db/migrations/0004_<name>.sql`, forward-only, one transaction; profile
§ 4). Nothing in the schema today records that a digest was built or which items it contained (tables: `items`,
`transcripts`, `summaries` only). Proposed shape for research to confirm: a `digests` table (week PK, path, built
range, created_at; `sent_at` left for S-06) plus a membership table (`digest_items`: week, item_id) so "since the
previous digest" is decided by **membership, not by a timestamp**. It creates new tables only, so the
"altering an existing table needs a proof test on a populated table" rule applies only if research picks a column on
`items` instead.

### Roadmap claims checked against the repo (2026-11-11, main at `6a6e1f7`)

| Roadmap / plan claim (plan-time) | Repo now | Correction |
|---|---|---|
| Prerequisite S-04 | S-04 `video-verdict-summary` archived (`context/archive/2026-11-10-video-verdict-summary/`); `summaries` table (migration 0003) holds `verdict`, `json`, `created_at` | Holds. |
| Parallel with F-02, S-02 | Both `done` | Nothing to parallelise; S-05 is the next slice. |
| Blockers: — | None found | Holds. |
| Unknowns: — | Real unknowns exist: (a) a `pending` row resolved later keeps its first `seen_at` (`resolvePending` in `src/core/db/items.ts`), (b) a deleted pending row that reappears gets a new `seen_at`, (c) `summaries.created_at` is rewritten by `summarise --force` (`INSERT OR REPLACE` in `src/core/db/summaries.ts`), (d) items that never get a transcript have no terminal state until S-08 | Unknowns are the boundary inputs; none of `seen_at`, `published_at`, `summaries.created_at` alone is a safe boundary. Research must pick the membership key. |
| Risk: boundary error loses or repeats items | Confirmed by (a)–(c) above | Plan must test a **lost item** (e.g. summarised after the previous build but published/seen before it; a premiere resolved late) and a **repeated item** (re-summarised with `--force` after being in a digest; rebuild of the same week). |
| Plan § 2 data model: `items.transcript_status`, `digests(week, path, sent_at)` | No `transcript_status` (transcripts live in table `transcripts`, migration 0002); no `digests` table | Read transcript state from `transcripts.status`; add `digests` (+ membership) in migration 0004. |
| Plan § 2 module `digest.ts` renders Markdown **and HTML** | No digest code; `marked`/`nodemailer` not installed | S-05 renders Markdown only; HTML + e-mail are S-06. |
| Plan § 2 CLI command `digest` = full run (fetch → transcripts → summarise → digest → mail) | CLI has `fetch`, `add-source`, `probe-transcripts`, `transcripts`, `summarise` (`src/core/cli.ts`) | S-05 adds a command that builds the Markdown from stored data only; chaining the full run is S-07. Command name decided in plan. |
| Plan § 2 transcripts stored in `data/transcripts/<id>.txt` | Stored in `transcripts.text` | Not relevant to the digest beyond `status`. |
| Plan § 5 `## 📝 Blogi` section | No item of `kind = 'post'` is ever written (S-09) | Section omitted when empty (or rendered empty) — decide in plan; no blog work here. |
| Plan § 5 `## ⚠️ Bez transkryptu` | Transcript outcomes: `no_captions`, `unavailable`, `age_restricted` terminal; `blocked`/`error` retried forever (S-08); `no_captions` retried for 48 h | Which statuses (and when) put a video in "Bez transkryptu" vs. hold it for the next digest is a boundary question for research; FR-013's "once, then done" needs S-08's attempt limit. |
| Output dir `digest/` | Ignored by git (`.gitignore`); no path helper for it in `src/core/paths.ts` | Resolve `digest/` under the same root as `data/` (`AI_DIGEST_ROOT`), so live checks never touch the maintainer's tree. |

### Open follow-ups whose `Trigger:` names S-05

| Source | Item | Take on scope |
|---|---|---|
| `2026-11-07-first-video-fetch` "Digest membership and `pending` rows" | Membership must not rely on `seen_at`; may need an additive migration | **In scope** — it is the core of this slice; closed by the membership design + lost-item test. |
| `2026-11-07-first-video-fetch-review` #2 | Re-entered deleted pending row gets a new `seen_at`; abandoned premieres stay `pending` (attempt limit: FR-013) | **In scope for the `seen_at` half** (membership by item id makes it moot; test it as a repeated-item case). Attempt limit → S-08. |
| `2026-11-10-video-transcripts` #6 | `items.audio_language` NULL for legacy rows; stored `language` may differ from the spoken language | **Out of scope** unless the digest prints `language` (it does not need to). Note only. |
| `2026-11-10-video-verdict-summary` #5 | Reuse `channelLabels`/`labelFor` for digest lines | **In scope** — use it for the channel name. |
| `2026-11-10-video-verdict-summary` #8 (carried by observability-fixes) | Prompt-input hardening: header-field whitespace in `buildUserMessage`; `summarySchema.safeParse` in `createSummaryStore().get`; `ON CONFLICT DO UPDATE` instead of `INSERT OR REPLACE` in `save`; JSON-schema target; minimal SDK `env` | **Partly in scope**: `get` validation is required (the digest is the first reader and one corrupt row must not stop the build), and `ON CONFLICT DO UPDATE` matters if membership references `summaries`. The `buildUserMessage`, JSON-schema target and SDK `env` parts are prompt-side, not digest-side → leave open, re-triggered by the next `src/core/summarise/` edit. |
| `2026-11-11-observability-fixes` #10 (AS-8, P-10, SU-6) | Corrupt `channels.json` warns without a cause, next `set` overwrites it, prompt carries raw ids | **Partly in scope**: the digest must render with a raw-id fallback when labels are missing (no stop). Fixing `channel-cache.ts` itself stays out unless the plan edits that file. |
| `2026-11-11-observability-fixes` #23 (TR-4, TR-6) | `blocked`/`error` retried forever; `no_captions` permanent after 48 h without a line | **In scope for listing** (which of these videos the digest shows in "Bez transkryptu" and when); the attempt limit is S-08. |
| `2026-11-11-observability-fixes` #24 | `agent.ts` stderr/`result` scrub, uncapped `is_error` reason, quotes in `reason="…"` | **Out of scope** — the digest reads stored summaries, not summarise output; stays open on its other trigger (next edit of `agent.ts`). |

### Maintainer's run rules for S-05

- The boundary "since the previous digest" is the main risk: the plan must have tests for a **lost** item and a
  **repeated** item.
- One item's error (corrupt summary JSON, missing label, missing transcript row) never stops the build; it is
  skipped or degraded, logged, and counted.
- Reader-facing content in Polish; code and comments in English.
- Never write to `data/`; live checks only on a temporary absolute `AI_DIGEST_ROOT` under the scratchpad with a
  copied database.

## Autonomous decisions

1. **Next step: `/10x-research`, not the skill's default `/10x-plan`.** Chosen because the step prompt fixes it and
   because the membership key is a real codebase question (four candidate timestamps, each broken by a different
   path). Rejected: `/10x-plan` directly (would design the boundary without verifying `resolvePending`, the
   `--force` path and transcript retry rules); `/10x-frame` (the framing — FR-009's "since the previous digest" — is
   already settled by the PRD's Socrates note). Would change: research already on disk for this slice.
2. **Title in Polish, matching the roadmap's S-05 heading.** Rejected: an English title. Why: the roadmap and PRD
   name slices in Polish. Would change: a repo convention for English titles in `change.md`.
3. **Migration expected: yes (additive, new tables).** Rejected: a timestamp boundary with no new state (cannot
   tell a lost item from a repeated one, and `--force` rewrites `summaries.created_at`); a column on `items`
   (alters an existing table, needs a populated-table proof test, and still needs a per-digest record for S-06's
   re-send of a given week). Would change: research showing a pure query over existing columns that is
   provably lossless and repeat-free, including a rebuild of the same week.
4. **Follow-up scope as in the table above** (in: membership/`seen_at`, `channelLabels`, `get` validation,
   listing of no-transcript videos; out: attempt limit → S-08, prompt-side hardening, `agent.ts` scrub,
   `audio_language` backfill). Why: in-scope items are those the digest reads or that would stop the build;
   the rest belong to the writer side. Would change: the plan touching `src/core/summarise/` or
   `channel-cache.ts` anyway (then their triggers fire and the items join this slice).
