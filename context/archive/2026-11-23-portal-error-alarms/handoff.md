# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

The visual-gate step of run `2026-11-23-audit-fixes-2` wrote this handoff: rows 4.6–4.8 captured and judged, `VISUAL: PASS`, no product change. The slice is ready for `/10x-archive`; the next agent must not forget that `deploy/` changed, so it is reinstalled after the verified deploy (runbook § 15, never Friday 05:00–09:15 Warsaw), and that row 5.12 is checked at ship from the ci-local logs.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 20 since `aa58b2d`; phases 1–6 `d77d3ca`, `b186896`, `46507c4`, `8be908a`, `49d4dde`, `773d9f7`; review fix `7f8cfd5`; last: `005a591 docs(portal-error-alarms): bramka wizualna` plus this handoff commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-23-audit-fixes-2/run-log.md |
| `change.md` status | `archived` |
| `## Progress` rows remaining | 7: `[human]` 4.5, 5.9, 5.10, 5.13, 5.14, 5.15; `[reviewer] (CI at ship)` 5.12 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-alarms/screenshots/gate/*.png` | 20 shots: `landing-error-*`, `landing-error-focus-*`, `share-skew-*`, `share-skew-card-*`, `remove-unavailable-*`, each 1280/400 × dark/light |
| `context/changes/portal-error-alarms/screenshots/README.md` | state · files · how reached, the two temporary local edits |
| `context/changes/portal-error-alarms/reviews/visual-review.md` | judgement against Signal, keyboard/focus, report body check; ends `VISUAL: PASS — …` |
| `context/changes/portal-error-alarms/follow-ups/review-fixes.md` | new section „From the visual gate”: empty preview iframe colour after a failed preview (pre-existing), with `Trigger:` |
| `context/changes/portal-error-alarms/plan.md` | `[visual]` 4.6, 4.7, 4.8 ticked |
| `context/changes/portal-error-alarms/handoff.md` | this file |

## 3. Verification

| Command / check | Result |
|---|---|
| `E2E_PORT=3101 pnpm exec playwright test -c <temporary config>` (build + `portal-local.sh serve 3101`, sink 3102; projects `engine-seed`, `setup`, temporary `visual`) | 3 passed; all 20 shots written; every shot `noHScroll=true`, `<html>` class as named |
| 4.6 boundary | document 200, report `{"kind":"boundary","route":"/","name":"Error","digest":"none","build":"none"}` → 204 (×4); `href="/login"` on „Zaloguj”; first Tab on „Zaloguj” |
| 4.7 skew | notice „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” visible, `draft_kept=true` ×4; journal `client_error kind=action_skew route=/items/[id]/share … caller=owner` |
| 4.8 unavailable | „Lista źródeł jest niedostępna.” in the dialog, dialog open, focus `BUTTON:Anuluj` ×4 |
| Reverts | `git checkout -- src/app/landing/product-preview.tsx src/app/sources/remove-source.tsx`; temporary spec/config moved to `$TMPDIR`; `git diff` and `git status --short` empty before the docs commit |
| Ports | 3100–3103 free afterwards (`lsof -ti` per port) |
| Local gate | not re-run: no product file changed in this step (inherited from impl-review: lint/typecheck clean, Vitest 191/3558, build + smoke ok, Playwright 112 passed — inherited, unverified here) |
| Deliberate break | none in this step (no new test); the first capture attempt failed `auth.setup.ts` because the unconditional landing throw also hit the login setup — fixed by gating the temporary throw on a `localStorage` flag |

## 4. Next command

`none — shipped`

## 5. Open

- `[human]` checklist:
  - 4.5: owner accepts the landing boundary sentence (`src/app/landing/error.tsx` `LandingError`).
  - 5.9: `ADVISORY_SENTENCE["portal-errors"]` (`src/core/run-notify-failure.ts`).
  - 5.10: thresholds 3 / 5 / 3 / 1 (`deploy/systemd/ai-digest-run.sh` `portal_errors_line`).
  - 5.13: reinstall `deploy/` after the deploy, outside Friday 05:00–09:15 Warsaw.
  - 5.14, 5.15: post-ship journal proofs.
- `[reviewer] (CI at ship)` 5.12: `scripts/ci-local.sh --log <40-hex sha> image|ops-check` — PASS lines reporter / build id / client bundle build id / usage track, ops-check `ALL PASSED`.
- Follow-ups (`follow-ups/review-fixes.md`): F4/F5 refusal lines not counted; F9 `.dockerignore` `**/node_modules`; new: share composer preview effect empties the iframe on failure (white at 1280 dark); earlier entries stand.
- Visual observation, not a defect of this change: the landing boundary has no header/brand (it replaces `page.tsx`, which carries the header) — owner may comment under row 4.5.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Capture tool | Playwright (repo `@playwright/test`, temporary spec + config outside the commit) | Claude-in-Chrome | 4.7 needs the action POST fulfilled 409 + `x-nextjs-action-not-found` (no request interception in the extension); 400 px is below the Chrome window minimum and profile § 9 has no mobile trick; shots must be files in the change dir; same choice as the 2026-11-23 worked example | a Chrome tool that intercepts requests and saves screenshots to disk |
| 2 | Reaching 4.6 | throw in `ProductPreview` gated on `localStorage["vg-crash"]`, reverted | an unconditional throw | the unconditional one broke the login setup that reads the landing; a server-side throw would break the static prerender | — |
| 3 | Reaching 4.8 | stub the action result in `RemoveSource` `onConfirm`, reverted | breaking the sources store on disk | no product path to `unavailable` without corrupting the engine root; the stub exercises the real `confirmFailureMessage` and `ConfirmDelete` | — |
| 4 | White empty preview at 1280 dark | follow-up, no fix | fixing it now | pre-existing (`setPreviewHtml("")` already in `aa58b2d`), not in the slice's scope; changing preview behaviour needs its own decision | owner calls it a defect |
| 5 | Landing `-light` shots | captured although identical to `-dark` | skipping | the row asks for both themes; the landing is always dark by design | — |
| 6 | Exec mode | no AskUserQuestion | — | run contract rule 1 | — |
