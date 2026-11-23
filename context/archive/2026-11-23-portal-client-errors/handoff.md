# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the visual-gate step of run `2026-11-23-audit-fixes`: `VISUAL: PASS`, one focus defect in `ConfirmDelete`
fixed (`72d6760`), `[visual]` rows 2.6, 3.5, 5.5 ticked. Next is the archive, then ship. The next agent must not get
wrong: the `[human]` rows and 1.6 `(CI at ship)` stay open; the crash env `AI_DIGEST_E2E_CRASH` exists only in
`playwright.config.ts` and tests, never anywhere else.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity `d25a956` … `f7d0ddf` (impl-review docs), `72d6760` fix (visual gate), then `docs(portal-client-errors): bramka wizualna` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` (unchanged; the archive step stamps it) |
| `## Progress` rows remaining | 6: 1.6 `(CI at ship)`; `[human]` 2.7, 3.6, 5.6, 6.5, 6.6 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/components/reading-desk/confirm-delete.tsx` | `ConfirmDelete`: `refocus` state + effect returns the focus to „Anuluj” after a failed or skewed deletion (`72d6760`) |
| `tests/e2e/action-skew.spec.ts` | the skewed-removal test asserts „Anuluj” focused after the refresh prompt (`72d6760`) |
| `context/changes/portal-client-errors/reviews/visual-review.md` | the visual review, ends with the `VISUAL:` line |
| `context/changes/portal-client-errors/screenshots/README.md` | state · files · how reached |
| `context/changes/portal-client-errors/screenshots/gate/*.png` | 42 shots: 1280/400 × light/dark (error pages, skew prompts, Przegląd, 400 Wyloguj focus) |
| `context/changes/portal-client-errors/plan.md` | rows 2.6, 3.5, 5.5 ticked `— visual gate (72d6760)` |
| `context/changes/portal-client-errors/follow-ups/review-fixes.md` | item 11 (settings forms drop focus while pending); item 2 (item-browse 9) closed |
| `context/changes/portal-client-errors/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| Capture (Playwright, build of `72d6760`, port 3101) | 42 shots, every one `scrollWidth <= clientWidth`, theme class as named; reports 204 with fixed fields; draft kept in all 4 skew shots |
| Deliberate break: `ConfirmDelete` fix stashed, new assertion kept | red: `expect(locator).toBeFocused()` on „Anuluj” timed out (`action-skew.spec.ts` „skewed removal”); restored → green. Meta-check: before the fix the scratch probe showed focus on `BODY`, first Tab on „Usuń bezpowrotnie”; after: `BUTTON:Anuluj inDialog=true` — the assertion proves the refocus, not the dialog's initial focus (that was on „Anuluj” already and is lost by the disabled click) |
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK |
| Vitest | 183 files / 3331 tests (baseline 172 / 3226 on main; +0 in this step — no unit layer for components) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 109 passed (baseline 101, +8; this step adds one assertion, no test) |
| Ports | 3100–3103 free at the end; all servers and waiters stopped |

## 4. Next command

`/10x-archive portal-client-errors` then ship

## 5. Open

- `[human]` 2.7 error page wording (`src/components/reading-desk/error-view.tsx`), 3.6 skew prompt wording
  (`src/components/ui/stale-page-notice.tsx` `StalePageNotice`) and the thread transport sentence, 5.6
  „<n> streszczeń nie da się odczytać” (`src/app/dashboard/queue-copy.ts` `invalidWords`); 6.5 reinstall `deploy/` after
  the deploy (runbook § 15); 6.6 production `client_error` line. Screenshots for the owner: `screenshots/gate/`.
- 1.6 `(CI at ship)`: CI job `ops-check`, log lines `::: shellcheck (21 files)` and `ALL PASSED`.
- Follow-ups 6–11 in `follow-ups/review-fixes.md` (11 new: settings forms' submit buttons drop the focus while pending,
  e.g. `prompt-editor.tsx`); item 2 closed.
- Observation for the owner: the logged-out error page on `/login` offers „Przegląd”, which leads to the landing
  (OB-212 deferred, kept by the plan).
- Earlier opens hold: in-memory caps, share clipboard flake, tell `fix:engine-store-faults` that OB-216 (2026-11-18)
  is done here.

## 6. Autonomous decisions

- Playwright for every state instead of Claude-in-Chrome first: the crash needs a request header on the document
  request and the skew an intercepted Server Action POST, which the extension cannot do; one tool kept one build and
  one data set for all 42 shots (same as the previous gate). Would change: a state reachable without either (none here).
- Invalid summary seeded by an `UPDATE` of one `summaries.json` in a throw-away root (step prompt fixes it; the
  product has no path to an unreadable summary). Would change: a product path that produces one.
- Fixed the dialog focus (keyboard path is part of the gate; inside a modal the first Tab hit the destructive button)
  by returning focus to „Anuluj”, consistent with the initial focus. Rejected: focusing „Odśwież” (needs a ref into
  `StalePageNotice` and differs for the plain refusal path). Would change: the owner preferring „Odśwież” as the target.
- Did not fix the same disabled-while-pending focus drop on `/settings` forms: pre-existing across every form, not a
  modal, announced by `role="alert"`; recorded as follow-up 11. Would change: a keyboard review flagging it as a blocker.
- Extra shot `error-login-anon-server-*` (server crash logged out) beyond the row's client one, for completeness.
