# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-implement signal-landing phase 1` step of run `2026-11-22-signal`. Phase 1 (Signal values on the
existing role names) is committed at `7715b0b`; Phases 2-5 are untouched. The next agent must not take the adapter's
`--accent`/`--muted`/radius values (research § 1 „Rejected”) and must keep `designs/` paths out of `src/`.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 5 on top of `89b3b8e` plus the Phase 1 commit `7715b0b` and one docs commit (progress rows + this handoff) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| Progress rows remaining | 23 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/globals.css` | Signal values on the existing role names (both themes), seven new theme-aware names, `--motion-fast`/`--motion-ease` on `:root` (used by `.panel-reveal`), `--container-reading`, classes `.signal-primary`/`.signal-feature`/`.signal-heading`, new header comment (no `designs/` path) |
| `src/app/globals-tokens.test.ts` | light/dark custom-property parity, the seven new names in both, motion tokens once on `:root` and used by `.panel-reveal` |
| `context/changes/signal-landing/screenshots/before/` | six PNGs `<overview|items|settings>-<light|dark>.png`, 1280 px, taken on base commit `cfd6017` before the first edit |
| `context/changes/signal-landing/plan.md` | Progress rows 1.1-1.4 ticked with sha |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| Before shots | taken on base `cfd6017` via a scratch engine root (`tests/e2e/support/engine-seed.ts` pattern), SMTP sink on 3103, portal on 3101, a Playwright script (login through the UI); servers stopped |
| `vitest run src/app/globals-tokens.test.ts scripts/ui-literals.test.ts` | 5 passed; `ui-literals.test.ts` unchanged and green |
| Deliberate break | deleted `--gradient-start` from the `.dark` block: 2 of 3 rows red (parity row `expected ['--gradient-start'] to deeply equal []`, and the new-names row); restored, 3/3 green. Meta-check: the rows read the real `globals.css`, and the third row stayed green as it should (it does not touch that name), so the break proves the parity guard on the file itself |
| lint + format:check | OK |
| typecheck (`next typegen` + `tsc --noEmit`) | OK |
| Vitest full | 165 files / 3171 tests (baseline 164 / 3168, +1 file, +3 tests) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK (`PASS: / renders the landing` …) |
| Full `pnpm exec playwright test` | 80 passed (baseline 80, +0); no flake this time |
| Ports 3100-3103 | free after every server stopped |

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
