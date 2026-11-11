# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-11-s05-s08-s06`. Phase 3 (`build-digest` command) is committed `f1bb610`; Progress rows 3.1–3.4 ticked, 3.5 is `[reviewer]` and left. The next agent starts
Phase 4 (image proof, docs, follow-ups, live check, seam sweep) with `/10x-implement`.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | docs commits, `91a9531` (p1), `3005dd3` (p2), `f1bb610` (p3), plus this handoff commit |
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
| `src/core/run-build-digest.ts` | `runBuildDigest(deps, args)` sync; `defaultRunBuildDigestDeps`; one `db.transaction(...).immediate()`: eligible -> saveDigest -> claim -> entries -> render -> writeFile |
| `src/core/run-build-digest.test.ts` | 14 cases on temporary roots incl. tsx entry point |
| `src/core/cli.ts`, `package.json` | `build-digest` command and script |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `runBuildDigest` returning 99) | 14 failed; first assertion: `AssertionError: expected 99 to be +0 // Object.is equality` (first build, empty build, lost, containment) and `expected 99 to be 2` (write lock) |
| GREEN `vitest run src/core/run-build-digest.test.ts` (sandbox off) | 14 passed |
| Break (a) writeFile after commit | red: failing-writeFile rollback case |
| Break (b) claim invalid items | red: corrupt-summary case |
| Break (c) render from eligible.ready | red: same-week rebuild case |
| Break (d) throw on first invalid | red: corrupt-summary case |
| All breaks restored | file copied back, diff identical; suite green |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK (one TS fix: `env` typed `NodeJS.ProcessEnv` in the test) |
| `vitest run --passWithNoTests` (sandbox off) | baseline 34 files + 4 (p1-p3) = 38 files; 711 tests (baseline 652: +59 net, p1 +19, p2 +26, p3 +14) |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | no complaints |

## 4. Next command

`/10x-implement markdown-weekly-digest phase 4`

## 5. Open

- Rows left: 1.5, 2.5, 3.5 `[reviewer]`; Phase 4 (4.1-4.9 automated, 4.10-4.12 `[reviewer]`); `[human]` 4.13/4.14.
- `build-digest` summary line: `added` = claimed this build, `listed` = entries in the week file, `skipped` = invalid
  summaries + claimed entries now unreadable (exit 1). `held:` line prints all six reasons (`no_summary=…`).
- Phase 4 needs for docs: AGENTS.md command text for `pnpm run build-digest` (exit 0/1/2, root rules, writes
  `digest/<label>.md` and tables `digests`/`digest_items` migration 0004); smoke line for the image.
- Renderer decisions for `[human]` 4.14 (from p2): unreadable summaries under their verdict section; `post` not rendered
  (S-09); `nowych` = watch+skim+skip.
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **Manual gate, commit message, next-phase, dirty-path, mixed-phase prompts** decided in place: TDD'd the runner,
   scaffolding (`cli.ts`, `package.json` script) inline; committed the planned set only; stopped after the phase.
   Phase keeps `Driver: tdd`.
2. **Sync runner** (`runBuildDigest` returns `number`), as the plan allows.
3. **`skipped` counts** invalid summaries plus claimed entries that render as unreadable, so exit 1 also flags those.
4. **Entry-point tsx test with a sandbox**: it fails inside the sandbox; run Vitest with the sandbox disabled (as the
   contract says).
5. Earlier decisions (p1/p2: `/digest/` gitignore, plain spaces around the dash, entry sort) stand.
