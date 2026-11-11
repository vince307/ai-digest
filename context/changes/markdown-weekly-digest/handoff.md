# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-tdd` Phase 2 step of run `2026-11-11-s05-s08-s06`. Phase 2 (week label, Polish dates, Markdown
renderer) is committed `3005dd3`; Progress rows 2.1–2.4 ticked, 2.5 is `[reviewer]` and left. The next agent starts
Phase 3 (`build-digest` command) test-first.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | docs commits, `91a9531` (p1), `3005dd3` (p2), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/digest/week.ts` | `DIGEST_TZ`, `warsawDate`, `isoWeek(now)` -> `{year, week, label}`, `polishRange(dates, fallback)` (plain spaces around the en dash) |
| `src/core/digest/render.ts` | `renderDigest({week, buildDate, entries, labels})` -> `{text, counts}`; pure |
| `src/core/digest/week.test.ts`, `render.test.ts` | edge cases for the label, dates, range; golden file and render edges |
| `.gitignore` | `digest/` narrowed to `/digest/` (it ignored `src/core/digest/`) |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs returning wrong values) | 25 failed; first assertion: `expected { watch: -1, skim: -1, skip: -1, …(2) } to deeply equal { watch: 2, skim: 1, skip: 2, …(2) }`; also `expected '' to contain '**Dla kogo:**'` |
| GREEN `vitest run src/core/digest` | 2 files, 26 passed (one fix: ICU prints thin spaces around the en dash in cross-month ranges; normalised to plain spaces) |
| Break (a) UTC date for the week | red: `2026-11-08T23:30Z` and `2026-07-05T22:30Z`; `2026-11-13` stayed green (time zone tested, not the arithmetic) |
| Break (b) calendar year instead of ISO week-year | red: `2027-01-01` case |
| Break (c) fields joined with single `\n` | red: golden case |
| Break (d) no link-text escape | red: bracket-title case |
| All breaks restored | files copied back from backups; suite green |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` (sandbox off) | baseline 34 files + 1 (p1) + 2 = 37 files; 697 tests (baseline 652: +45 net, p1 +19, p2 +26) |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | no complaints |

## 4. Next command

`/10x-tdd markdown-weekly-digest phase 3`

## 5. Open

- Rows left: 2.5 `[reviewer]`, 1.5 `[reviewer]`, Phases 3-4, CI `[reviewer]` 4.10/4.12, `[human]` 4.13/4.14.
- Phase 3 uses `isoWeek(now).label` for the file name and week key, `renderDigest` for the text; `labels` map is
  `sourceId` -> channel label from `sources.yaml`/cache (renderer strips one leading `@`; unknown id printed raw).
- Renderer decisions to mention in `[human]` 4.14: unreadable `summary` entries land in their `entry.verdict` section
  (fallback `skim` when null); `post` entries are not rendered (S-09); count `nowych` = watch+skim+skip.
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **Manual gate, commit message, next-phase, dirty-path prompts** decided in place: committed the planned set only,
   stopped after the phase. Phase keeps `Driver: tdd` (pure logic, no scaffolding).
2. **`.gitignore` `digest/` -> `/digest/`**: the unanchored pattern ignored the new `src/core/digest/`; runtime
   `digest/` output at the root stays ignored. Would change: a preferred directory name for the code.
3. **Plain spaces around the range dash**: ICU emits thin spaces; normalised so the header matches the plan text.
4. **Unreadable summary section**: `entry.verdict` (from `summaries.verdict`), `skim` when absent; an unreadable
   entry counts in its verdict count and in `unreadable`. Would change: a reviewer wanting them outside the counts.
5. **Entry sort** by `published_at`, then `id`. Single-line link lists (skip, no-transcript, unreadable) joined by `\n`.
