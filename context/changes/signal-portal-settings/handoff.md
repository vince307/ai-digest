# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-research` step of run `2026-11-22-signal`. `research.md` answers the six research questions and
proposes 5 coarse phases (P1 tokens + Źródła, P2 Ustawienia sections, P3 prompt editor, P4 test infrastructure + docs
+ seam sweep, P5 e2e last). The next agent must not change the dashboard's `SourceRow` output (additive
`layout` prop, default = today) and must open the versions `<details>` in `settings.spec.ts` in the same phase that
introduces it.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | 2 on top of `45e7dab` (change identity; `docs(signal-portal-settings): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-portal-settings/research.md` | research: sources layout/row/dialog/F6/F9, settings index/sections/#14, prompt editor (`MAX_PROMPT_CHARS`, „Cofnij zmiany”, `<details>`), Playwright route precedence (1.65.0 quote), mail-race fix, token table, component budget, phase shape |
| `context/changes/signal-portal-settings/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/signal-portal-settings/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-portal-settings` (observed) |
| `ls tests/e2e/*.spec.ts \| wc -l`; files importing `@playwright/test` | 24 specs; 26 files incl. `auth.setup.ts`, `engine.seed.ts` (observed) |
| spot-checks | `MAX_PROMPT_CHARS = 32_000` in `src/core/settings/operations.ts`; tokens in `src/app/globals.css` `@theme`; Tailwind 4.3.5 has the `--grid-template-columns` namespace in `dist/lib.js`; `SourceRow` callers = `dashboard/source-list.tsx`, `sources/page.tsx` (observed) |
| lint / typecheck / unit / build / smoke / e2e | not run: research-only step, no code touched. Baseline (inherited, unverified here): `45e7dab` unit 170 files / 3214 tests, e2e 96 passed |

## 4. Next command

`/10x-plan signal-portal-settings`

## 5. Open

- Verify in the browser (P1 gate, pinned in P5): focus after a successful delete — `ConfirmDelete` `onCloseAutoFocus`
  vs the row unmount order (`research.md` § Open Questions).
- Verify in P3: a user-opened versions `<details>` in `VersionList`/`PromptEditor` survives a restore revalidation.
- Plan decides: the „✓ N aktywnych źródeł” pill (inside `Sources` or left out), section numbering 01–06, optional
  `PageHead` component, editor line-height token.
- DESIGN-GAPs: „Adresy digestu” section, non-OK source states, 6-entry index, preview result layout, „N źródeł” plural.
- Follow-ups re-armed on archive: portal-sources F9 `logEvent` dedup / `not_listed` revalidate / YAML mapping
  (Trigger: next edit of `src/app/sources/actions.ts` or `src/core/status/sources.ts`).
- `[human]` carried: `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board;
  `context/foundation/test-stack.md` § E2E is stale (owned by `/10x-e2e-setup`, not edited).

## 6. Autonomous decisions

1. **No questions asked** (contract rule 1); scope from `change.md` and the step prompt. Would change: nothing.
2. **Settings index active state = hover/focus only**, no scroll-spy leaf and no `:target`. Why: zero client JS, no
   test depends on it, `:target` goes stale. Would change: the owner asking for a live active row.
3. **Mail race: drop `mailCount` and keep the 3xx assertion in the same test** (adjusts change.md decision 7: no other
   spec covers an anonymous Server Action POST, so the test stays). Rejected: marker filter (the caller controls no
   recipient), serial mode (other projects still run). Would change: a sink API that tags mails per test.
4. **Offline fixture swap in all 26 files**, not only the 8 reaching `/items`. Why: the next spec cannot forget it;
   page routes beat context routes in 1.65.0, so the thumbnail tests are unaffected. Would change: a Playwright upgrade
   changing route precedence.
5. **Filters #14 by controlled fields**, not by echoing values from `saveFiltersAction`. Why: no action/type change.
   Would change: a need to keep the form working without JavaScript after a refusal.
6. **Phase order**: test infra (offline fixture, race, F6) + docs + seam sweep in impl P4, e2e P5 last (step prompt).
   Would change: nothing — fixed by the prompt.
7. Skill checkpoint (`/10x-research` presents findings) decided in place; no clipboard copy (unattended run).
