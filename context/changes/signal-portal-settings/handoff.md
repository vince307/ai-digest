# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-new` step of run `2026-11-22-signal`. The change folder exists with `change.md` (status `new`):
scope, the package-claim table, the view → route binding, tests per view, migration none, follow-ups taken. The next
agent must not copy prototype copy or sample data, and must keep every spec-asserted name unless the same phase
updates the spec (`change.md` § Tests).

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | 1 on top of `45e7dab` (`docs(signal-portal-settings): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-portal-settings/change.md` | change identity: scope, claim / repo now / correction table, view binding, tests per view, migration none, follow-ups with takes, size proposal (5 phases), DESIGN-GAPs, autonomous decisions |
| `context/changes/signal-portal-settings/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-portal-settings` (observed) |
| kebab-case + uniqueness of the id | ok: no `context/changes/signal-portal-settings` or archive folder existed |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code touched. Baseline (inherited, unverified here): contract line `45e7dab`, unit 170 files / 3214 tests, e2e 96 passed |

Facts in `change.md` were read in this step from: `src/app/sources/{page,add-source-form,remove-source,messages}.tsx|ts`,
`src/components/reading-desk/{confirm-delete,source-row,primitives}.tsx`, `src/components/ui/button.tsx`,
`src/app/settings/{page,prompt-editor,version-list,preview-pane,filters-form,model-form,pool-form,form-message,recipients-form,copy}.tsx|ts`,
`src/app/globals.css` (tokens), `scripts/ui-literals.test.ts` (`EXCEPTIONS` empty), `tests/e2e/{portal-sources,portal-sources.anon,settings,settings.anon,signal-portal}.spec.ts`,
`tests/e2e/support/mailbox.ts`, the design package (APP-HANDOFF, DESIGN, `dist/app/app.css`/`app.js`/`index.html`, the four screenshots, three before-references).

## 4. Next command

`/10x-research signal-portal-settings`

## 5. Open

- Research questions (from `change.md`): `SourceRow` variant vs wrapper so the dashboard list is unchanged; the
  sources grid split as a token; dialog width token (440 px); `<details>` versions vs `settings.spec.ts` (state after a
  restore re-render); settings index active state without scroll-spy; whether a page-head kicker/description pattern
  exists from signal-portal; Playwright context-vs-page route precedence for the offline fixture; whether
  `portal-boundary.anon.spec.ts` already proves an anonymous Server Action POST is gated (mail-race fix).
- Follow-ups taken/left: `change.md` § Follow-ups (signal-portal ×2 + e2e offline + mail race; portal-sources F6, F9
  focus; filters-prompts-model #14). Re-arm on archive: portal-sources F9 actions/core parts (Trigger: next edit of
  `src/app/sources/actions.ts` or `src/core/status/sources.ts`).
- DESIGN-GAPs: „Adresy digestu” section, non-OK source states, 6-entry index, preview result layout, „N źródeł” plural.
- `[human]` carried: `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board (setup interview).

## 6. Autonomous decisions

See `change.md` § Autonomous decisions 1–9 (next step fixed by the prompt; anchors not routes; spec copy wins;
versions `<details>` closed + spec opens it; `SourceRow` dashboard look kept; offline fixture at context level;
mail-race by dropping the global count; radius remap not taken; small follow-ups taken). Each lists what would change
the answer. Skill checkpoint: `/10x-new` suggests `/10x-plan`; overridden by the step prompt (`/10x-research`).
No clipboard copy (unattended run).
