# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-research` step of run `2026-11-23-audit-fixes`: `research.md` answers every open question of
`change.md` with installed Next 16.4.6 source and repo symbols, and proposes a 5-phase cut. The next agent must not get
wrong: our own `error.tsx` / `global-error.tsx` errors never reach `window` in production (Next's `onCaughtError` only
`console.error`s them), so the boundaries must report themselves; `instrumentation-client.ts` catches only the rest.
Audit ids keep their report date (OB-216 2026-11-18 is done here, aligned to `settings_db=recipients`).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | 2 on this branch after this step: `docs(portal-client-errors): change identity (autonomous run)`, `docs(portal-client-errors): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-client-errors/research.md` | research: Next 16.4.6 client error flow, `unstable_isUnrecognizedActionError` (`next/navigation`), channel contract (line grammar, kinds, route patterns, caps, 204/400/413/415/429), proxy opening, `guardAction`, stream helper, local-fix words, `cmd_runs` change, E2E risks, 5-phase cut |
| `context/changes/portal-client-errors/change.md` | frontmatter only: `status: new → preparing` (metadata guard) |
| `context/changes/portal-client-errors/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-client-errors` |
| read `node_modules/next/package.json` | `16.4.6` |
| read `next/navigation.d.ts` → `dist/client/components/navigation.d.ts` | re-exports `unstable_isUnrecognizedActionError` from `./unrecognized-action-error` |
| read `server-action-reducer.js` `fetchServerAction`, `action-handler.js` `handleUnrecognizedAction` | skew = 409 + `x-nextjs-action-not-found: 1` → `UnrecognizedActionError`; server only `console.warn` |
| read `app-index.js` `reactRootOptions`, `error-boundary-callbacks.js`, `on-recoverable-error.js` | callbacks fixed by Next; custom-boundary errors → `console.error` only; uncaught/recoverable → `window.reportError` |
| read `docs/.../error.md`, `instrumentation-client.md` | `retry` stable since 16.3.0; `error: unknown`; `digest`; client file convention in `src/` |
| `ls src/proxy*` + grep of tests for `proxy` | no unit test of `src/proxy.ts` |
| `metadata-guard.mjs mark-researched` | `changed: true` |
| lint / typecheck / unit / build / smoke / e2e | **not run**: research-only step; the orchestrator's baseline measurement owns the build and ports 3100/3102/3103 |

## 4. Next command

`/10x-plan portal-client-errors`

## 5. Open

- Plan picks the forced-crash mechanism for the E2E (`page.addInitScript` sabotage vs. an E2E-gated trigger like
  `src/core/chat/` `fakeAccepted`); research § 10.
- Login forms (`src/app/login/login-form.tsx`, `login/verify/confirm-form.tsx`) under `guardAction`: default include,
  plan confirms against `tests/e2e/portal-boundary.anon.spec.ts`.
- Cap numbers (anon 20 / owner 60 per 10 min) are a proposal.
- `[human]` row for the DESIGN-GAP copy: error page sentence, „Kod błędu: …”, „Zgłoszenie trafiło do dziennika serwera.”,
  skew prompt + „Odśwież”, a `ThreadPicker` `run` transport sentence (no `ERRORS` entry fits), dashboard invalid count in
  `QueueSentences`.
- Follow-ups that fire: `2026-11-22-signal-portal-settings` item 2 (`removeSourceAction` `not_listed` revalidate; the
  `logEvent` dedup part is moot, `logEvent` already uses `dedup: false`); `2026-11-16-chat-share-obs-fixes` share E2E
  flake (`use-share-stream.ts` edited in phase 4: rerun once, not fixed).
- `deploy/ops/ad-ops-root` `cmd_runs` gains `client_error`; Claude reinstalls `deploy/` after the verified deploy
  (runbook § 15).
- Tell `fix:engine-store-faults`: OB-216 (2026-11-18) is done here with `settings_db=recipients | Name CODE`.

## 6. Autonomous decisions

- Caller class decided in the route (`readSessionCookie` + `hasSession`, as `src/app/api/manual-run/route.ts`), not by a
  proxy-set header. Rejected: trusted header (a second channel to strip). Would change: a need to avoid the second
  `hasSession` call per report.
- Landing covered by root `src/app/error.tsx` + `src/instrumentation-client.ts`; no landing import of the reporter, so
  `landing-imports.test.ts` is untouched. Rejected: a landing leaf importing `src/lib/client-error.ts` (the test refuses it
  today). Would change: OB-212's `landing/error.tsx` (then it imports the reporter and the test gains one allowed path).
- One stream helper for chat, share and preview (closes OB-174 2026-11-18 too). Rejected: chat only. Why: the three hooks
  are the same skeleton over `takeFrames`. Would change: the plan finding the share `hasRow` path needs its own loop.
- OB-229 words: recipients throw `settings_db=recipients` (OB-216 2026-11-18 wording), pool throw `settings_db=error`,
  usage `today` fault `usage_db=error`. Rejected: `settings_db=error` for both (loses the recipients distinction).
  Would change: an alarm parser keyed on a single word.
- „Zgłoszenie trafiło do dziennika serwera.” shown only after a 2xx — recommended in. Rejected: no confirmation
  sentence. Would change: owner copy decision.
- 5 phases (deploy word folded into phase 1 where the word is born). Rejected: 6 with a separate deploy phase. Would
  change: the plan wanting the `deploy/` diff isolated for the reinstall.
- Proxy decision as a pure `src/core/portal/gate.ts` function with a test, because `src/proxy.ts` has no unit test.
  Would change: none expected.
