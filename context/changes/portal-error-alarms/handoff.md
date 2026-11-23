# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-implement` Phase 4 step of run `2026-11-23-audit-fixes-2`. Phases 1 (`d77d3ca`), 2 (`b186896`), 3 (`46507c4`) and 4 (`8be908a`) are committed. Phase 5 (tdd: wrapper counter, advisory reason, runs timestamps, `chat_fake=`, runbook, seam sweep) must not get wrong: `deploy/` is touched (reinstall after deploy, never Friday 05:00-09:15), the privacy rule (fixed words, counts, Name CODE), and the one new sentence `ADVISORY_SENTENCE["portal-errors"]` is a DESIGN-GAP `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phase 1 `d77d3ca`, Phase 2 `b186896`, Phase 3 `46507c4`, Phase 4 `8be908a`, plus docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | Phase 1: 1.7 `[reviewer]`; Phase 2: 2.7 `[reviewer]`; Phase 3: 3.6 `[reviewer]`; Phase 4: 4.5 `[human]`, 4.6-4.8 `[visual]`; Phases 5-6 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/error.tsx` | landing boundary: own `.signal-landing` root and `./landing.css`, plain `<a href="/login">Zaloguj</a>`, button calls `retry`, `reportClientError({kind:"boundary"})` once; no ErrorView, no src/core |
| `src/app/landing/error.test.ts`, `landing-imports.test.ts` | static render rows (next/link mocked with a marker so a Link is caught); `ALLOWED` gains `@/lib/client-error` |
| `src/app/landing/landing.css` | `.boundary` rules, scoped, tokens only |
| `src/lib/guard-action.ts` | `reportActionFailure` returns `skew`/`failed` |
| `src/app/items/[id]/share/share-composer.tsx` | `stale` state set from preview, autosave and send catches; `<StalePageNotice />` above the problem line, draft kept |
| `src/app/sources/messages.ts`, `remove-source.tsx`, `messages.test.ts` | `confirmFailureMessage(state, fallback)`: `unavailable` gets the existing sentence |
| `change.md` | Phase 4 DESIGN-GAP note (landing sentence) |

## 3. Verification

| Command / check | Result |
|---|---|
| Deliberate breaks | (a) `@/core/portal/gate` import in `landing/error.tsx`: `landing-imports.test.ts` red (`expected [ …(2) ] to deeply equal []`); (b) `next/link` for the login link: first stayed GREEN (static markup of Link is a plain anchor), so the test was strengthened with a `next/link` mock that adds `data-next-link`, then red (`expected … not to contain 'data-next'`); (c) `unavailable` mapped to the fallback: `messages.test.ts` red. All restored. Meta-check: (a) walks the real module graph so the guard covers the boundary; (b) proves the mock-marker, i.e. the boundary does not use `next/link`, not browser behaviour; (c) proves the mapping function, not that `remove-source.tsx` calls it (covered by tsc and the Phase 6/visual proofs) |
| Full Vitest (sandbox disabled) | 190 files / 3534 tests = Phase 3 188 / 3530 + 2 files / +4 tests (the 4 new rows, plus mapping rows; baseline 183 / 3451) |
| lint, format:check, typegen, tsc | clean |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok (first build failed: `messages.ts` is read by a server page and imported client-only `confirm-outcome`; fixed by passing the fallback in) |
| Playwright (full, `Full e2e in phase gate: yes`) | 109 passed = baseline 109 + 0; ports 3100-3103 free after |

## 4. Next command

`/10x-tdd portal-error-alarms phase 5`

## 5. Open

- Manual: 1.7, 2.7, 3.6 `[reviewer]`; 5.11, 5.12, 6.4 `[reviewer]`; 4.6-4.8 `[visual]` (landing error page via a local throw, share notice, removal sentence via a local stub); 4.5, 5.9, 5.10, 5.13-5.15 `[human]`.
- Image smoke build-id check still needs an image build (impl-review).
- The landing boundary is not exercised in a browser yet (no E2E; visual row 4.6).
- Known risks F6, F7, F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Exec mode and commit gates | implement in this context, take the proposed commit message, stop after Phase 4 | AskUserQuestion | contract rule 1 | - |
| 2 | `confirmFailureMessage` signature | takes the fallback line as a parameter | importing `CONFIRM_FAILED` in `messages.ts` | `messages.ts` is read by a server page; `confirm-outcome` pulls client-only `next/navigation` (build failed) | moving the constant to a client-free module |
| 3 | Landing boundary markup | reuse landing classes `button primary/secondary`, `lead`, `actions`; new `.boundary` padding rule | ErrorView / Card | ErrorView imports the portal components; landing css must stay scoped | owner redesign |
| 4 | Landing sentence | plan's DESIGN-GAP wording verbatim | other wording | contract: no invention | owner edit at row 4.5 |
