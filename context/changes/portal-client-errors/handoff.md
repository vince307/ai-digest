# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-new` step of run `2026-11-23-audit-fixes`: the change folder and `change.md` exist, nothing is
researched or planned yet. The next agent must not get wrong: audit ids repeat across reports — always cite
„OB-2xx (2026-11-23)” or „(2026-11-18)”; OB-216 (2026-11-18) is merged into OB-229 (2026-11-23) here, so
`fix:engine-store-faults` must not fix it again.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | 1 on this branch after this step: `docs(portal-client-errors): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-client-errors/change.md` | change identity: source (audit 2026-11-23, PR #106, 11 findings), finding-vs-repo-now table, deferred list, target, DESIGN-GAP copy, migration (none), `deploy/` change (`cmd_runs` word `client_error`, reinstall after ship), follow-up scan, coarse phase cut, autonomous decisions |
| `context/changes/portal-client-errors/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-client-errors` |
| grep `client-error\|client_error\|isUnrecognizedActionError` in `src deploy scripts tests` | no match (OB-210, OB-211 hold) |
| read of `src/app/error.tsx` `ErrorPage`, `global-error.tsx`, `thread-picker.tsx` `run`, `manual-run.tsx` `start`, `use-chat-stream.ts` `start`, `sse-frames.ts` `takeFrames`, `confirm-delete.tsx`, `sources/actions.ts`, `settings/settings-props.ts` `recipientsView`/`poolView`, `settings/copy.ts`, `core/status/dashboard.ts` | every in-scope finding holds (table in `change.md`); OB-229 partly: unparsable row already logs `settings_db=recipients`, the throw does not |
| grep for the error page copy in `tests/` | no spec asserts it |
| lint / typecheck / unit / build / smoke / e2e | **not run**: docs-only step, and the orchestrator's baseline measurement owns the build and ports right now |

## 4. Next command

`/10x-research portal-client-errors`

## 5. Open

- Research questions (from `change.md` § Target): the Next 16 client-side hook (`src/instrumentation-client.ts` vs
  `onCaughtError`/`onUncaughtError`, read `node_modules/next/dist/docs/01-app/`); how to detect action skew
  (`unstable_isUnrecognizedActionError` in the installed Next); how the landing reaches `/api/client-error` past
  `src/proxy.ts` without a session and without opening a database (`landing-imports.test.ts`), with an in-memory rate
  limit; whether one stream helper covers `use-chat-stream.ts`, `use-share-stream.ts`, `use-preview-stream.ts`
  (OB-222 (2026-11-23), OB-174 (2026-11-18)); the `poolView` `today` catch in `settings-props.ts`.
- DESIGN-GAP copy chosen (error page sentence, „Kod błędu: …”, version-skew prompt, dashboard invalid count): becomes a
  `[human]` row in the plan; wording in `change.md` § Design source and new copy.
- `deploy/` reinstall after the verified deploy (runbook § 15): `deploy/ops/ad-ops-root` `cmd_runs` gains `client_error`.
- Follow-up that fires: `context/archive/2026-11-22-signal-portal-settings/follow-ups/review-fixes.md` item 2 (edit of
  `src/app/sources/actions.ts`); possibly the `team-summary-share.spec.ts` flake note if `use-share-stream.ts` is edited.
- Tell `fix:engine-store-faults`: OB-216 (2026-11-18) is done by this change.

## 6. Autonomous decisions

- Next step `/10x-research` instead of the skill default `/10x-plan`: fixed by the step prompt. Would change: nothing.
- OB-216 (2026-11-18) merged into OB-229 (2026-11-23): same function and catch. Rejected: leave it to
  engine-store-faults (two branches editing one catch). Would change: research finding the two fixes need different
  log words.
- New copy as plain Polish DESIGN-GAP wording, not invented silently and not waited for: kit has no error page or refresh
  prompt (grep of `designs/signal/`). Would change: owner or designer copy.
- Migration none; `deploy/` change yes (`cmd_runs`). Would change: research needing a persisted rate limit, or a way to
  surface the line without a new `portal:` head.
- Full list with rejected options: `change.md` § Autonomous decisions (10 rows).
