# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-plan` step of run `2026-11-22-signal`. `plan.md` (5 phases: impl ×4, e2e last) and
`plan-brief.md` are written; `change.md` is `planned`. The next agent must check that every deliberate break really
goes red against the specs it names (the strict one-`status`-per-card rule, the `<details>` hiding `list „Zapisane
wersje”`, the substring region names) and that no phase leaves a spec-asserted name changed without its spec.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | 3 on top of `45e7dab` (change identity; research; `docs(signal-portal-settings): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| Progress rows remaining | 24 of 24 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-portal-settings/plan.md` | the plan: P1 tokens + shared props + Źródła (with 12 before shots first), P2 Ustawienia sections + filters #14, P3 prompt editor + `groupDigits` + `settings.spec.ts` `<details>` edits, P4 offline fixture + import swap + mail race + F6 + AGENTS.md + follow-ups + seam sweep, P5 `signal-portal-settings.spec.ts`; `## Autonomous decisions`; `## Progress` (24 rows) |
| `context/changes/signal-portal-settings/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/signal-portal-settings/change.md` | frontmatter `status: preparing → planned` |
| `context/changes/signal-portal-settings/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-portal-settings` (observed) |
| plan structure check (awk/grep) | 5 `Driver:` lines, 5 `Full e2e in phase gate: yes`, 24 Progress rows = 5+4+4+5+6 Success Criteria bullets, one-to-one; no checkbox in phase bodies (observed) |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md hash matched; `{"changed":true}` (observed) |
| `.ci-local/8ee24cede309f05bc3a44879555c1bcaba85d8bc/` | `summary` gate/ops-check/image success; `gate.log` ` Test Files  170 passed (170)`, `      Tests  3210 passed \| 4 skipped (3214)`, `├ ◐ /settings`, `└ ◐ /sources`; `image.log` `PASS: portal image carries the settings track`, `PASS: portal /items redirects to /login` (read; cited in row 4.5) |
| spot-checks | `lg:`/`rounded-lg`/`max-w-lg`/`w-11/12` only where the seam sweep expects them today (`preview-pane.tsx`, `settings/page.tsx`, `sources/page.tsx`, `confirm-delete.tsx`); spec region names (`Filtry`, `Pula czatu`, `Adresy digestu`, `Prompt streszczania filmów`, `Źródła`, `Dodaj źródło`); no `*.test.tsx` in `src/` (observed) |
| lint / typecheck / unit / build / smoke / e2e | not run: plan-only step, no code touched. Baseline (inherited, unverified here): `45e7dab` unit 170 files / 3214 tests, e2e 96 passed |

## 4. Next command

`/10x-plan-review signal-portal-settings`

## 5. Open

- Verify in P1 (visual) and pin in P5: focus after a delete (`ConfirmDelete` `afterDelete`, Radix `onCloseAutoFocus` vs
  the row unmount order).
- Verify in P3: a user-opened versions `<details>` in `PromptEditor` survives a restore (spec assertion; fallback a
  controlled `open` + `onToggle`).
- The dashboard `SourceList` look is guarded only by the visual row 1.5 (no render tests exist).
- Manual rows (human checklist): 1.5, 2.4, 3.4 `[visual]`; 4.4 `[reviewer]`; 4.5 `[reviewer] (CI at ship)`; 5.5
  `[reviewer]`; 5.6 `[human]` owner accepts the look, the DESIGN-GAP copy and the pill left out.
- DESIGN-GAPs (comments in code, P1–P3): „Adresy digestu” section, non-OK source states, 6-entry index, section numbers
  01–06, „Domyślny”/„Wbudowany” tags, preview result layout.
- Follow-ups to write in P4 (`follow-ups/review-fixes.md`): the pill; F9 `logEvent` dedup / `not_listed` revalidate /
  YAML mapping (Trigger: next edit of `src/app/sources/actions.ts` or `src/core/status/sources.ts`); active index row;
  radius scale closed; `[human]` profile § 6 board and `test-stack.md` § E2E.

## 6. Autonomous decisions

1. **No questions asked** (contract rule 1): complexity, question rounds, phase approval and the clipboard copy of the
   skill decided in place from research, `change.md`, the handoff and the step prompt. Would change: nothing.
2. **`Card` kicker/aside/focusableHeading moved into P1** (research had them in P2), because the Źródła cards need
   them. Would change: a sources-only header (rejected: duplicate markup).
3. **Pill „✓ N aktywnych źródeł” left out** (follow-up + owner row 5.6). Would change: owner asks.
4. **Section numbers 01–06**, `aria-hidden`, outside the `h2`. Would change: owner finds six numbers noisy.
5. **Editor bar is the visible label „Treść promptu”** (label-in-name, spec `getByLabel`), not „Instrukcja
   systemowa”. Would change: owner asks for the package word.
6. **`groupDigits` pure helper** instead of `toLocaleString` (hydration safety); written test-first inside impl P3,
   P3 stays `impl`. Would change: plan review asking for a tdd P3.
7. **Offline fixture proven by its own spec with `abort("blockedbyclient")`** in P4 (not left to P5), so P4's commit
   ships a proven fixture regardless of the machine's network. Would change: nothing.
8. **`[reviewer] (CI at ship)` row in P4** (last impl phase), citing the lines read from
   `.ci-local/8ee24ce…/gate.log` and `image.log`.
9. **No roadmap edit** (non-roadmap change; step prompt).
