# portal-client-errors — Plan Brief

> Full plan: [`plan.md`](plan.md) · Research: [`research.md`](research.md) · Scope: [`change.md`](change.md)

## What & Why

The 2026-11-23 observability audit (OB-210, critical) found that a client crash in the portal leaves no trace, while
the error page claims it was logged; a Server Action from a tab opened before an automatic deploy fails invisibly and
loses the prompt draft (OB-211). This change adds a fixed-word client error channel, makes the error page truthful (with
the server digest to quote), turns action throws into values with a refresh prompt, and fixes the client catches, the
stream reasons and four local portal defects.

## Starting Point

- `error.tsx` / `global-error.tsx` say „Błąd został zapisany w dzienniku serwera.” and never render the digest.
- Next 16.4.6 sends errors caught by our boundaries only to `console.error`; nothing reaches the server.
- No `src/instrumentation-client.ts`, no `/api/client-error`, no action wrapper; three copied stream loops that flatten
  every HTTP status; `ConfirmDelete` shows raw `e.message`.
- `ad-ops-root` `cmd_runs` drops any `portal:` head it does not list.

## Desired End State

- `portal: client_error kind=… route=<pattern> name=<Name> digest=<d|none> caller=<owner|anon>[ reason=…]` in the
  journal for boundary, window, action and stream failures; capped per caller class; visible in `ssh ad-ops runs` after
  the reinstall.
- Error page: „Kod błędu: <digest>” for server errors; „Zgłoszenie trafiło do dziennika serwera.” only after a 2xx.
- Stale action → „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” + „Odśwież”, form and draft kept.

## Key Decisions Made

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| E2E crash trigger | gated probe: `crashAccepted` (flag + `AI_DIGEST_E2E_DIR` + root inside, like `fakeAccepted`) + header `x-ai-digest-e2e-crash: server\|client` | `addInitScript` sabotage | inert in production, yields both server (digest) and client errors |
| Landing coverage | root boundary + `instrumentation-client.ts`; no landing import | probe/reporter in landing | keeps `landing-imports.test.ts` and the static landing |
| Caller class | decided in the route via session cookie; proxy opens only `POST /api/client-error` | proxy-set header | one trust channel; no store open for cookie-less callers |
| Caps | anon 20 / owner 60 per 10 min per process; client 10 sends per page load | persisted counters | no migration for a journal line |
| Login forms | wrapped by `guardAction` | follow-up | skew hits them too; only the failure arm changes |
| Streams | one `runStream` for chat, share, preview | chat only | same skeleton; closes OB-174 (2026-11-18) too |
| OB-229 words | `settings_db=recipients`, `settings_db=error`, `usage_db=error` with ` \| Name CODE` | one word | keeps the recipients distinction; OB-216 (2026-11-18) done here |
| `ConfirmDelete` | `onConfirm(): Promise<string \| null>`, throw → fixed sentence | filtering `e.message` | only the caller knows safe sentences |

## Scope

In: OB-210, OB-211, OB-220, OB-221, OB-222, OB-223, OB-225, OB-227, OB-228, OB-229 (+ OB-216 2026-11-18), OB-231.
Out: OB-212..OB-219, OB-224, OB-226, OB-230 (deferred by the run contract); `global-error` E2E; draft stash in storage;
the share clipboard flake.

## Architecture / Approach

Fixed words live once in client-safe `src/lib/client-error.ts`; the core validator (`src/core/portal/client-error.ts`)
re-checks them and logs through `portalLog` (60 s dedup). The route is the HTTP edge; `gate.ts` `clientErrorOpen` is the
proxy decision. Boundaries share one `ErrorView` that reports itself; `instrumentation-client.ts` reports the rest.
`guardAction` / `callGuarded` in `src/lib/` turn action throws into state.

## Phases at a Glance

| # | Phase | Driver | Full e2e |
|---|---|---|---|
| 1 | Client error channel + `cmd_runs` word | tdd | yes |
| 2 | Truthful error pages, window hook, E2E crash probe | impl | yes |
| 3 | `guardAction`, skew prompt, client catches | tdd | yes |
| 4 | Stream runner, reasons, bad frames | tdd | yes |
| 5 | Local fixes + seam sweep | tdd | yes |
| 6 | E2E: crash, anon report, skew, stream | e2e | yes |

Prerequisites: branch `feat/portal-client-errors`; ports 3100/3102/3103 free. Estimated effort: one run day; no
migration.

## Open Risks & Assumptions

- Next's control-flow errors must be rethrown by `guardAction`; the public check is confirmed in the installed package.
- The probe must sit after the page's dynamic read under Cache Components.
- Anon cap can be spent by a visitor (10 min silence, `capped` line shows it).
- `[human]` copy rows: error page sentences, skew prompt, thread sentence, dashboard invalid count.

## Success Criteria (Summary)

Gate green per phase (baseline 172 files / 3226 tests, E2E 101 + new); every new spec seen red by a deliberate break;
`client_error` lines in `ssh ad-ops runs` after the post-deploy reinstall of `deploy/`.
