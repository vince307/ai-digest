# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-plan` step of run `2026-11-23-audit-fixes`: `plan.md` (6 phases, 38 Progress rows) and
`plan-brief.md` are written and `change.md` is `planned`. The next agent must not get wrong: the E2E crash probe must be
inert unless `crashAccepted` holds (flag `AI_DIGEST_E2E_CRASH=1` + `AI_DIGEST_E2E_DIR` + engine root inside, the
`fakeAccepted` rule), and nothing may be added to the landing's module graph (`landing-imports.test.ts` unedited).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | 3 on this branch after this step: change identity, research, `docs(portal-client-errors): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 38 (23 automated, 15 manual: 7 `[reviewer]` incl. 1 `(CI at ship)`, 3 `[visual]`, 5 `[human]`) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-client-errors/plan.md` | the plan: 6 phases with Driver / Driver why / Full e2e lines, Critical Implementation Details, Autonomous decisions, `## Progress` |
| `context/changes/portal-client-errors/plan-brief.md` | two-page brief with the key decisions table |
| `context/changes/portal-client-errors/change.md` | frontmatter only: `status: preparing → planned` |
| `context/changes/portal-client-errors/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-client-errors` |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md hash matched; `changed: true`, status `planned` |
| `grep -c '^- \[ \]' plan.md` | 38 |
| `grep -c '^Driver: ' plan.md` | 6 (one per `## Phase N:` body) |
| read `.ci-local/4d3af82…/ops-check.log` | contains `::: shellcheck (21 files)` and ends `ALL PASSED` (the row 1.6 lines) |
| lint / typecheck / unit / build / smoke / e2e | **not run**: docs step (step prompt forbids builds, servers and suites); baseline in the contract: unit 172 files / 3226 tests, e2e 101 passed at `4d3af82` |

## 4. Next command

`/10x-plan-review portal-client-errors`

## 5. Open

- Human checklist (manual Progress rows): 2.7, 3.6, 5.6 owner copy (DESIGN-GAP: error page description, „Kod błędu:
  <kod>”, „Zgłoszenie trafiło do dziennika serwera.”, skew prompt + „Odśwież”, „Nie udało się zapisać zmiany. Spróbuj
  ponownie.” in `ThreadPicker` `run`, „<n> streszczeń nie da się odczytać” in `QueueSentences`, a neutral `copy.ts`
  sentence if one is needed); 6.5 reinstall `deploy/` after the verified deploy (runbook § 15) so `ssh ad-ops runs`
  shows `client_error`; 6.6 a production report seen there.
- `[visual]` rows 2.6, 3.5, 5.5: server error page, client error page, logged-out error page on `/login`, the refresh
  prompt on `/settings` and in the „Usuń” dialog, the unreadable-summaries sentence on Przegląd; 1280 and ~400 px.
- Plan-review should check: `guardAction` rethrow of Next control-flow errors (public check in the installed package),
  the probe's place under Cache Components (`src/app/page.tsx`, `src/app/login/page.tsx`), and the `useActionState` scan
  row (Phase 3).
- Follow-up that fires: `2026-11-16-chat-share-obs-fixes` share clipboard flake (Phase 4 edits `use-share-stream.ts`):
  rerun once, not fixed. `2026-11-22-signal-portal-settings` item 2 `not_listed` revalidate is folded into Phase 5.
- Tell `fix:engine-store-faults`: OB-216 (2026-11-18) is done here (Phase 5, `settings_db=recipients | Name CODE`).

## 6. Autonomous decisions

- Forced crash for E2E: gated probe (`crashAccepted` + header `x-ai-digest-e2e-crash: server|client`) in the dashboard
  and login pages. Rejected: `page.addInitScript` sabotage (brittle, no server digest). Would change: plan review finding
  the probe reachable without the env.
- Landing error state proven via the root boundary on `/login` (anon) and a `window_error` from `/`. Rejected: a probe in
  the landing (breaks `landing-imports.test.ts`). Would change: OB-212 adding `landing/error.tsx`.
- Login forms wrapped by `guardAction`. Rejected: a follow-up. Would change: a login spec breaking on the wrapper.
- Caps anon 20 / owner 60 per 10 min per process, client 10 sends per page load. Rejected: persisted counters. Would
  change: `capped` lines on a normal production day.
- Accepted sentence shown only after a 2xx. Would change: owner copy decision (row 2.7).
- Six phases (tdd, impl, tdd, tdd, tdd, e2e), all `Full e2e in phase gate: yes` (each touches routes or rendered UI);
  the `cmd_runs` word rides in Phase 1. Rejected: a separate deploy phase. Would change: plan review wanting the
  `deploy/` diff isolated.
- No `global-error.tsx` E2E (needs a root-layout crash); it shares `ErrorView`. Would change: a root-layout failure seen
  in production.
- No test-plan risk id (test-plan covers phase 1 risks only); specs cite `portal-boundary` and the audit ids. Would
  change: a test-plan update adding portal risks.
- `plan-brief.md` written (skill default). Skill's interactive steps (complexity, questions, phase approval, clipboard)
  skipped: unattended run.
