# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-plan-review` step of run `2026-11-22-signal`. The plan is reviewed (VERDICT: PROCEED) and fixed in
place; `change.md` is `plan_reviewed`. The next agent must not get this wrong: E2E cannot add a source, so the
focus-after-delete proof lives in `portal-sources.spec.ts`, and `signal-portal-settings.spec.ts` runs in project
`settings` beside `settings.spec.ts` and must write nothing.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | 4 on top of `45e7dab` (change identity; research; plan; `docs(signal-portal-settings): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 24 of 24 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-portal-settings/reviews/plan-review.md` | the review: 3 critical, 3 warnings, 3 observations, all triaged; ends `VERDICT: PROCEED` |
| `context/changes/signal-portal-settings/plan.md` | fixes applied: Current State AGENTS.md bullet (F3), Critical Implementation Details focus-after-delete (F4), P2 recipients footer + `Input` (F6), P4 §3 F6 post-count order (F5), P4 §4 update-in-place (F3), P5 File/contract/break (c)/automated row/Progress 5.1 (F1, F2), Open Risks 26-file count and `browser.newContext()` (F7) |
| `context/changes/signal-portal-settings/change.md` | `status: planned → plan_reviewed` |
| `context/changes/signal-portal-settings/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-portal-settings` (observed) |
| `grep -rl '@playwright/test' tests/` | 26 files (24 specs + `auth.setup.ts` + `engine.seed.ts`) + `playwright.config.ts` (observed) |
| `playwright.config.ts` projects | `settings` `testMatch: /settings\.spec\.ts/` and `chromium` `testIgnore` both match `signal-portal-settings.spec.ts` (observed) |
| Playwright 1.65.0 `coreBundle.js` `kImplicitRoleByTagName` | no `SUMMARY` entry, `DETAILS` → `group`: a summary is not a `button` (observed) |
| `AGENTS.md` | Signal already named (Hard Rules; § Phase 2 web app „owner's Signal decision of 2026-11-22”; tokens line with `narrow`/`nav`/`wide`) (observed) |
| code checks | `Card` region named by `<id>-heading`; `SourceRow` 2 callers, `ConfirmDelete` 1; `PromptEditor` keyed by `p.kind`; `VersionList` renders the `ul` only with versions; `recipients-form.tsx` 3 forms, `Input`; `FormMessage` always `role=status`; `MAX_PROMPT_CHARS = 32_000`; editor tokens used only in `settings/` (observed) |
| deliberate breaks of the plan | traced on paper against the asserted code (review F8); none can stay green after the fixes; to be observed red by the implementing phases |
| lint / typecheck / unit / build / smoke / e2e | not run: review step, no code touched. Baseline (inherited, unverified here): `45e7dab` unit 170 files / 3214 tests, e2e 96 passed |
| Plan Progress | 24 rows, one per Success Criteria bullet; no checkbox in phase bodies (observed after edits) |

## 4. Next command

`/10x-implement signal-portal-settings phase 1`

## 5. Open

- P1 first: 12 before shots (`screenshots/before/`) BEFORE any edit, or `ARTIFACT GAP: before shots` here.
- Focus after delete: `ConfirmDelete` `afterDelete` is called from the success continuation of `await onConfirm()` by
  rAF (not only `onCloseAutoFocus`); pinned in P5 by `toBeFocused()` in `portal-sources.spec.ts` „a confirmed removal …”.
- `signal-portal-settings.spec.ts` (P5) runs in project `settings` in parallel with `settings.spec.ts`: no writes.
- A user-opened versions `<details>` in `PromptEditor` must survive a restore (P3 spec assertion; fallback controlled
  `open` + `onToggle`).
- The dashboard `SourceList` look is guarded only by the visual row 1.5.
- `browser.newContext()` in `usage.spec.ts` `afterAll` and `portal-boundary.anon.spec.ts` bypasses the offline fixture
  (no thumbnails there today).
- Manual rows (human checklist): 1.5, 2.4, 3.4 `[visual]`; 4.4 `[reviewer]`; 4.5 `[reviewer] (CI at ship)`; 5.5
  `[reviewer]`; 5.6 `[human]` owner accepts the look, DESIGN-GAP copy and the pill left out.
- Follow-ups to write in P4 (`follow-ups/review-fixes.md`): pill; F9 `logEvent` dedup / `not_listed` revalidate / YAML
  mapping; active index row; radius scale closed; `[human]` profile § 6 board and `test-stack.md` § E2E.

## 6. Autonomous decisions

1. **Findings applied without triage questions** (contract rule 1): all CRITICAL and the three obvious WARNINGs fixed in
   `plan.md`; no `## Known risks` entry needed. Would change: a finding whose fix is not obvious.
2. **Heading-focus proof moved into `portal-sources.spec.ts`** (F1) rather than adding a source in E2E (impossible:
   SSRF guard, no YouTube key) or removing another seeded source (other specs read them). Would change: an E2E-reachable
   fixture feed.
3. **`signal-portal-settings.spec.ts` keeps its name and runs in project `settings`, write-free** (F2), rather than a new
   Playwright project or anchoring regexes in `playwright.config.ts` (config edits are `/10x-e2e-setup`'s territory and
   unnecessary once the spec writes nothing). Would change: P5 needing a write.
4. **Focus from the success continuation** (F4), not only `onCloseAutoFocus`. Would change: P5 showing the row never
   unmounts before close (the extra ref stays harmless).
5. **AGENTS.md updated in place** (F3): the existing Signal line kept, the tokens line extended. Would change: nothing.
6. **Verdict PROCEED** (step prompt format) — skill verdict REVISE → SOUND after the fixes.
