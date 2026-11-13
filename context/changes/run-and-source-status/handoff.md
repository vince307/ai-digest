# Handoff — `run-and-source-status` (slice S-02), phase 5 done

Written by the `/10x-implement phase 5` step of run `2026-11-13-obsfix3-s02`. Phase 5 (dashboard `/`, E2E engine seed, seam sweep) is committed as `f4cbdd8`; rows 5.1–5.6 and 5.8 ticked, 5.7 left open on purpose, 5.9–5.12 are `[visual]`/`[human]`/`[reviewer]`. Next is phase 6 (`/10x-e2e`): Playwright cannot load files that use `import.meta`, so a spec that imports engine code (e.g. `openReadOnly`) must run it through tsx or read the expected numbers another way.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `7d18264` (P1), `9bf3728` (P2), `281dd61` (P3), `7d37a48` (P4), `f4cbdd8` (P5), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 17 (P5: 5.7 and 5.9–5.12; P6 all; earlier reviewer/human rows) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/page.tsx` | root page = dashboard: `TopNav` (only „Przegląd”, „Wyloguj” form at the right end, 44 px button), `h1` „Przegląd”, `Suspense` fallback `LoadingState`; async `Dashboard` does `connection()`, `requireSession()`, then `readEngineStatus` and `readRunStatus`; „Następny digest” from `nextDigestAt`/`SCHEDULE` |
| `src/app/dashboard/{run-summary,source-list,queue-sentences,engine-state,icons,num}.tsx` | server components; one `role="status"` region (the run results); inline SVG icons (the portal has no `lucide-react`); DESIGN-GAP comments 1–8 with the plan's copy |
| `src/components/reading-desk/{top-nav,primitives}.tsx` | kit copies (headers name the source and the changes): `TopNav` gains the `end` slot, `SourceAvatar` is a server component (initials only) |
| `src/core/status/format.ts` (+test) | `formatWarsawDay` („Piątek, 20 listopada”) |
| `src/core/summarise/blog-label.ts`, `input.ts`, `src/core/status/dashboard.ts` | `blogLabel` moved out of `input.ts` (re-exported there): `input.ts` builds paths from `import.meta.url` at module level, which failed `next build` for `/` |
| `src/core/db/read-only.ts`, `src/core/portal/login.ts`, `src/core/portal/readiness.ts` | one `isBusyCode`, used by all three (seam sweep) |
| `tests/e2e/engine.seed.ts`, `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/seed-constants.ts` | project `engine-seed` runs `pnpm exec tsx …/engine-seed.ts <E2E_DIR>/root` (seeds `sources.yaml`, the DB through the stores, three `record-run` calls); refuses empty, relative and repo `data/` roots (checked by hand, exit 2); constants shared with specs |
| `tests/e2e/seed.spec.ts`, `playwright.config.ts` | seed spec now checks nav `aria-current`, h1, `main` max width, body background, and the seeded failing source name; `setup` depends on `engine-seed` |
| `AGENTS.md` | dashboard sentence, `reading-desk/`, the `engine-seed` project |
| `context/changes/run-and-source-status/plan.md` | Progress rows 5.1–5.6, 5.8 ticked with `f4cbdd8` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit` | clean |
| full `vitest run` (sandbox off) | 73 files, 1686 passed = baseline 73/1685 + 1 (`formatWarsawDay`) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | ok; `/` still redirects to `/login`; 3100 free after |
| `pnpm exec playwright test` (full, cold, sandbox off) | 8 passed = baseline 7 + 1 (`engine-seed`); ports 3102 and 3103 free after |
| `git grep AI_DIGEST_E2E_DIR -- src scripts deploy Dockerfile`; `git grep -E 'better-sqlite3\|SELECT ' -- src/app`; `"use client"` and raw hex in the new files | all empty |
| Rendered page (temporary spec, removed) | three run kinds with „Błąd”, reason, step and „pominięto”, counts and waiting sentences, source rows |
| Break 1: `readEngineStatus` replaced by constant `unavailable` in `page.tsx` | seed spec red (`toContainText("@e2e-failing")`, main shows „Stan jest niedostępny” while the run results still render); restored (cmp) |
| Break 2: `requireSession` removed and `/` added to the proxy allowlist | smoke `FAIL: GET / is not a 307 to /login: 200`; restored (cmp) |
| Meta-check | break 1 proves the spec reads engine data (runs stayed visible, only the source list vanished), not only the shell; break 2 proves the smoke guards the gate, though only both removals together (each alone leaves the other layer); the anonymous no-leak check is P6 |
| Seam sweep findings | (1) `blogLabel` import dragged `input.ts` into the portal bundle and broke the build: split out; (2) three BUSY classifiers (`read-only.ts`, `login.ts`, `readiness.ts`): one `isBusyCode`; (3) AGENTS.md root-page sentence made true, kit dir and seed project documented; (4) no second engine-root reader, no flag set outside `PORTAL_FLAGS`; (5) stale comments in `mode_portal`, `image-smoke.sh`, `open.ts` read in P4, none found |
| Scope row 5.7 | NOT ticked: the diff also holds files the plan does not name (`blog-label.ts`, `input.ts`, `readiness.ts`, `login.ts`, `read-only.ts` seam fixes, `AGENTS.md`); each is a seam-sweep fix above |
| Not run | image build and `install-ops`/shellcheck (no deploy/, Dockerfile or scripts change in P5); no screenshots (visual gate is a later orchestrator step) |

## 4. Next command

`/10x-e2e run-and-source-status phase 6`

## 5. Open

- 5.7 (scope, see above), 5.9 `[visual]`, 5.10 and 5.11 `[human]` (copy for DESIGN-GAPs 1–8; the deviations), 5.12 `[reviewer]`.
- The seed spec and P6 take expected numbers from the seed's constants and store calls; a spec that imports engine code (`openReadOnly` uses `import.meta` through `open.ts`) will not load in Playwright: P6 should shell out to tsx or compute the counts through a tsx helper.
- The `empty` seed variant writes the DB and YAML but no `runs.db`; the unavailable state needs a root with no `data/ai-digest.db` (not seeded; make one by hand in the visual gate).
- The busy state (5.9 f) is not reachable through the seed; use an exclusive lock on a scratchpad copy or record "not captured".
- `lucide-react` is not a portal dependency: the three icons are inline SVGs in `src/app/dashboard/icons.tsx`.
- Follow-ups: `context/changes/run-and-source-status/follow-ups/review-fixes.md`. OB-52 closes now that the copy exists, pending 5.10.

## 6. Autonomous decisions

1. **Driver `impl`** as planned; executed in this context. Manual gate, commit message and next-phase prompts: proposed message used, stopped after P5.
2. **`SourceAvatar` copied as a server component** (no image, no `useState`) because the plan forbids client components; a broken image fallback is not needed. Would change: sources with logos.
3. **Inline SVG icons** instead of `lucide-react` (plan: no new dependency). Would change: the owner accepting the dependency.
4. **Seed runs through tsx, constants in a separate file**: Playwright's loader fails on `import.meta` (first full run: `Cannot use 'import.meta' outside a module`). Rejected: making the engine code Playwright-loadable. Would change: the package becoming `type: module`.
5. **Two sentences in the bordered block** (digest counts, then the waiting sentence); counts line „<n> nowych · … · <n> bez werdyktu” with `bez werdyktu` omitted at 0, no heading words beyond the plan. Would change: designer copy (5.10).
6. **Seam fixes outside the plan's file list** (`blog-label.ts`, `isBusyCode`): needed for the build, resp. named by the plan's „a second BUSY classifier”. Would change: the reviewer wanting them as a separate commit.
7. **Seed data**: two channels and two blogs, one of each state (ok, failed, empty, never); the ok blog the plan's „two blogs” would give is replaced by the empty and never ones, so the list has one OK row. Would change: P6 needing an OK blog.
