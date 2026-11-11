# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-plan` step of run `2026-11-11-s05-s08-s06`. `plan.md` (5 phases, 30 Progress rows) and
`plan-brief.md` are on disk; `change.md` is `planned`; roadmap S-05 is `planning`; no code yet. The next agent must
not accept any timestamp as the "since the previous digest" boundary: membership is a claim per item
(`digest_items.item_id` PRIMARY KEY), and Phase 1's lost/repeated-item tests plus deliberate break (d) guard it.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | 3 on the branch: change identity, research, `docs(markdown-weekly-digest): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/markdown-weekly-digest/plan.md` | Plan: 5 phases (1 migration 0004 + digest store tdd; 2 week/dates/renderer tdd; 3 `build-digest` command tdd; 4 Polish header in the image impl; 5 docs, follow-ups, live check, seam sweep impl), Autonomous decisions, Known risks, `## Progress` |
| `context/changes/markdown-weekly-digest/plan-brief.md` | Two-page brief with the Key Decisions table |
| `context/changes/markdown-weekly-digest/change.md` | Frontmatter `status: planned`, `updated` |
| `context/foundation/roadmap.md` | S-05 status `proposed → planning` (At a glance row + item body) |
| `context/changes/markdown-weekly-digest/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/markdown-weekly-digest` |
| `Intl.DateTimeFormat("pl-PL", …Europe/Warsaw…).formatRange(d, d)` and same Warsaw day (node local, ICU 78.2) | `5 listopada 2026` both (single-date header form confirmed) |
| `.ci-local/6a6e1f7…/gate.log`, `image.log` read for the CI rows | gate: `Test Files  34 passed (34)`; image: `ALL PASSED`, `PASS: claude-agent-sdk binary 2.1.322 (Claude Code)` |
| `metadata-guard.mjs inspect` / `mark-planned` | inspect ok; `changed: true` |
| Plan structure | 5 `## Phase N:` bodies each start with `Driver:`, `Driver why:`, `Full e2e in phase gate: no`; Success Criteria map 1:1 to 30 Progress rows |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main `6a6e1f7` per contract: 34 test files) |

## 4. Next command

`/10x-plan-review markdown-weekly-digest`

## 5. Open

- Human checklist (Progress rows, `[human]`): 5.8 read the first real digest, decide a one-time floor;
  5.9 confirm/reverse plan § 5 layout deviations (blank lines between fields, `; ` in `Nowe`, empty sections
  omitted, fixed count form), header range = min–max publication date, empty week still writes a file,
  `blocked`/`error` held until S-08.
- `[reviewer] (CI at ship)` rows: 4.6 (image log regex `^PASS: build-digest in the image: Polish header$` + `ALL
  PASSED`), 5.7 (gate `Test Files .*passed`).
- For S-06: `digests.sent_at` freeze and unsent-earlier-digest handling (Phase 5 follow-ups file will carry them).
- For S-08: extend `createDigestStore` `eligible` `no_transcript` predicate with the attempt limit.
- Writer-side follow-up #8 parts (`ON CONFLICT DO UPDATE`, `buildUserMessage`, JSON-schema target, SDK `env`) stay
  open; the plan deliberately does not edit `src/core/summarise/**` or `src/core/db/summaries.ts`.
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **No interview, no subagents** (skill asks for complexity/budget/structure approval): research answered every
   codebase question; decisions recorded in `plan.md` `## Autonomous decisions`. Would change: a maintainer note.
2. **Five phases, week merged with renderer** (tdd ×3, impl ×2). Rejected: six thin phases. Would change: an
   implementing agent nearing its context limit in Phase 1.
3. **Header range = min–max Warsaw publication date of listed items; empty week → build date and a file is still
   written.** Rejected: collection window; no file. Would change: maintainer reading (`[human]` 5.9).
4. **First digest has no floor** (FR-009 literal). Would change: the live check or `[human]` 5.8 finding it too long.
5. **Layout deviations from plan § 5** (blank lines, `; `, omitted empty sections, fixed count form). Why: consecutive
   Markdown lines merge into one paragraph. Would change: `[human]` 5.9.
6. **Command `build-digest`, no arguments; strip leading `@`.** Rejected: `digest` (S-07), `--week` (S-06). Would
   change: S-07 naming.
7. **Validation of stored summaries in the digest store, not in `summaries.ts`.** Why: keeps follow-up #8 triggers
   from firing. Would change: plan-review asking for one shared validated reader.
8. **Image ICU proof** as a new smoke check plus a direct `docker run --entrypoint node` line in Phase 4.
9. **Decisions against the PRD's literal text: none**; working-plan deviations go to `[human]` 5.9.
10. **Roadmap `planning` committed with the plan** (step prompt overrides the skill). Clipboard copy skipped.
