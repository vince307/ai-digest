# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-implement signal-landing phase 1` step of run `2026-11-22-signal`. Phase 1 is committed at `7715b0b`, Phase 2 (guards) at `167df97`; Phases 3-5 are untouched. The next agent must not take the adapter's
`--accent`/`--muted`/radius values (research § 1 „Rejected”) and must keep `designs/` paths out of `src/`.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 5 on top of `89b3b8e` plus the Phase 1 commit `7715b0b` and one docs commit (progress rows + this handoff) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| Progress rows remaining | 20 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/landing-imports.test.ts` | `violations(roots, landingDir)`: relative imports allowed only when they resolve inside the landing dir (`.css` resolves), transitive scan kept; 3 fixture rows |
| `scripts/ui-literals.test.ts` | `scanText` + CSS scan of `src/app/**/*.css` (not globals/fonts), 2 rows |
| `src/app/landing/landing-css.test.ts` | `unscopedSelectors` (exported from the test file, per plan) + real-files row |
| `src/app/landing/tabs.ts`, `tabs.test.ts` | `nextTab` and its rows |

## 3. Verification

| Command | Result |
|---|---|
| RED | stubs first for `nextTab`/`unscopedSelectors`: 8 rows red on assertions (e.g. `expected [ 'stub' ] to deeply equal [ 'body' ]`, `expected -1 to be 1`); the imports sibling row red on the old `violations`: `AssertionError: expected [ …(2) ] to deeply equal []` |
| Deliberate breaks | `probe.css` hex -> ui-literals red; `probe.css` `body {}` -> landing-css red (`expected [ 'body' ] to deeply equal []`); `probe.tsx` importing `@/core/portal/gate` -> landing-imports red; each restored, green. Meta-check: each break trips exactly the guard it targets |
| lint + format:check, typecheck | OK |
| Vitest full | 167 files / 3185 tests (baseline 164 / 3168; after p1 165 / 3171; delta +2 files, +14 tests) |
| build + smoke 3100 | OK |
| Full e2e | skipped (phase says `Full e2e in phase gate: no`) |
| Ports 3100, 3102, 3103 | free |

## 4. Next command

`/10x-tdd signal-landing phase 2`

## 5. Open

- Manual rows (human checklist): 1.5 `[visual]` logged-in before/after `/`, `/items`, `/settings` light+dark at 1280
  (before shots exist; the „after” shots are for the visual gate); 1.6 `[human]` owner accepts the colour shift; 2.4,
  3.5 `[visual]`, 3.6 `[human]`, 3.7, 4.4, 5.5 `[reviewer]`; 4.5 `[reviewer] (CI at ship)`.
- DESIGN-GAP planned: the newsletter „wkrótce” note wording in `src/app/landing/newsletter.tsx` `Newsletter`.
- Known risks (plan.md `## Known risks`): Phase 3 size (return `NEEDS_CONTINUATION` rather than cut the port);
  pure-hex id selectors would trip `scripts/ui-literals.test.ts` `PATTERNS`.
- Follow-ups Phase 4 records in `follow-ups/review-fixes.md`: favicon, radius scale + dialog shadow, `--container-reading`
  now published but unused, profile § 6 board (`[human]`), „Otwórz aplikację” label, newsletter backend.
- Sandbox notes: `tsx` (seed, sink) and `vitest` need the sandbox disabled; `pnpm build` runs sandboxed.

## 6. Autonomous decisions

1. **Light `--nav-active` background kept `#edeafa`, foreground moved to the new accent `#7250ad`; dark nav-active
   follows the Signal raised surface/text** (as research § 1). Rejected: leaving the foreground at the old violet (it
   would no longer equal `--accent`). Would change: the visual gate showing poor contrast on `#edeafa`.
2. **Light `--accent-foreground` stays `#ffffff`** (plan), so `--primary-foreground` is white in light, unlike the
   package's dark ink; recorded in the stylesheet header comment. Would change: the owner preferring the package value.
3. **Before shots taken in-step** with a scratch root under the scratchpad and the E2E seed; not an `ARTIFACT GAP`.
4. **Token test header regexes as the plan fixed them**; the `.panel-reveal` row reads the block up to the first
   `\n}`, which spans the enclosing `@layer components` — loose but it still fails if the var reference disappears.
   Would change: a second `.panel-reveal` rule appearing.
5. Commit message taken as proposed (contract rule 1); the sha suffixes and handoff are in a follow-up docs commit.
6. Phase 2 decisions: `unscopedSelectors` lives in `landing-css.test.ts` (plan) so no extra non-test file enters the landing's
   module graph; tab rule `tabs.ts` is production code with no imports. Commit message taken as proposed. Rows 2.4
   `[reviewer]` left. Driver stays `tdd`.
