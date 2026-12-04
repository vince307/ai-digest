# Handoff — `demo-account` (slice S-10)

Written by the `/10x-tdd demo-account phase 2` step of run `2026-12-04-audit-batch`: phase 2 (third role, demo cookie, login confirm, guard net) is committed (`da15c41c`). Do not get wrong: **a demo session still sees exactly what a guest sees (`demoRedirect` is a separate copy of the guest set so phase 4 only narrows it); `requireOwner` and `routeSession` are untouched in their rules; `DemoStrip` goes inside each page's guarded component; `.immediate()` on `consumeToken` stays unprovable by a test (phase 1).**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | 5 docs commits, `01861bd2` (p1), handoff commit of p1, `da15c41c` `feat(demo-account): trzecia rola, ciasteczko demo, potwierdzenie logowania i siatka straży (p2)`, then this handoff/plan-tick commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged: `implementing` is set by the skill only in a clean flow; left as is) |
| Progress rows remaining | 42 (`grep -c '^- \[ \]' plan.md`): phase 2 rows 2.1–2.7 ticked with `da15c41c`; 2.8 is [reviewer]; 1.5 still open |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/roles.ts` | new, client-safe `Role = "owner" \| "guest" \| "demo"`, reused by `session.ts`, `ConfirmResult`, `sessionRole`, `Caller`, `navLinks`, `AppShell` (`NavRole` deleted) |
| `src/core/portal/config.ts`, `gate.ts`, `caller.ts`, `client-error.ts` (`CAPS.demo` 20), `request-error.ts` (`caller=demo` printed as is) | `demoCookieName`, `demoRedirect`, caller precedence owner > guest > demo |
| `src/core/portal/login.ts` | `confirmLoginLink` owner → guest → demo (`demo.db` only when it exists, `role=demo` line), `sessionRole(env, {owner, guest, demo})` with the guest early return turned into a fall-through (a guest-store fault still null), `endDemoSession`, `demoFailed` (`demo_db=error op=<session\|confirm\|logout> \| Name CODE`), `LoginDeps.openDemoDb` |
| `src/app/session.ts`, `logout.ts`, `login/actions.ts`, `src/proxy.ts` | three cookies, `requireViewer`, `requireDemo`, logout ends all three, demo cookie 7 days and `/items` default target, proxy demo branch; dead `readSessionCookie` and `findGuestByAddress` deleted |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | fault ERE and its wrapper copy gain `demo` in the `_db=error` group and `demo_db=unavailable` (`demo_db=busy` stays a state word) |
| tests | `login.test.ts`, `session.test.ts`, `logout.test.ts`, `login/actions.test.ts`, `proxy.test.ts`, `gate.test.ts`, `caller.test.ts`, `client-error.test.ts`, `journal-seam.test.ts`, `shell/nav-role.test.ts`, `guests.test.ts` (dead symbol), `role-guard-scan.test.ts` (`VIEWER_PAGES`, `DEMO_ACTIONS`, `PURE_COMPONENTS`, `ScanLists` param, data-component rule, 5 new fixtures) |
| `context/changes/demo-account/plan.md`, `handoff.md` | rows ticked with the sha; this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | with stubs (`demoCookieName` → "", `demoRedirect` → null, `requireViewer/requireDemo` → `requireReader`, `endDemoSession` no-op): `login.test.ts` `AssertionError: expected { ok: false, reason: 'invalid' } to match object { ok: true, role: 'demo', … }` and `expected null to be 'demo'`; `proxy.test.ts` `expected 200 to be 307`; `gate.test.ts` `expected null to be '/items'`; `session.test.ts` `promise resolved "{ role: 'owner', … }" instead of rejecting`; `logout.test.ts` `expected "vi.fn()" to be called with arguments: [ …, 'd' ]`; `caller.test.ts` `expected 'anon' to be 'demo'`; `journal-seam.test.ts` `portal: demo_db=error op=session …: expected false to be true`; 34 failed in all. `client-error` demo rows failed with `TypeError … reading 'start'` (no `demo` window yet), not an assertion |
| GREEN / REFACTOR | all of the above implemented; `demoRedirect` made its own copy instead of delegating (so a break of the guest set cannot hide a demo break) |
| `role-guard-scan.test.ts` | scan rule and its self-tests live in one file, so there was no separate RED; proved by break 5 below |
| `node_modules/.bin/vitest run` (sandbox off) | 254 files / 5212 tests green (baseline 254 / 5158: +0 files, +54 tests) |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean (Prettier run on `src/app` once) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok; `portal-local: ok` |
| `install-ops.test.sh` (docker), shellcheck | `ALL PASSED`; shellcheck exit 0 |
| E2E `pnpm exec playwright test` (`CI=true`) | 142 passed (baseline 142, +0), no retry, no flaky; the `blocking-prerender-current-time` WebServer notice is the existing server log, not a failure; ports 3100/3102/3103 free afterwards |
| Break 1: `requireOwner` accepts `role !== "guest"` | RED only on `session.test.ts` "requireOwner sends a demo session to /items" (`promise resolved … instead of rejecting`). Meta-check: `role-guard-scan.test.ts` stayed GREEN with this break, as the plan predicted: the scan reads guard names, never what a guard lets through, so only the behavioural row protects the rule. Restored |
| Break 2: demo lookup before guest in `sessionRole` | RED on the precedence row (`expected 'demo' to be 'guest'`), on the guest-fault fail-closed row (`expected 'demo' to be null`) and on the demo-fault line row. Restored |
| Break 3: `await requireOwner()` removed from the first action of `src/app/guests/actions.ts` | RED on the real tree (`reports no unguarded page, route method, Server Action …`, 1 issue), not only a fixture. Restored |
| Break 4: `/guests` dropped from `demoRedirect` | RED on `gate.test.ts` (`/guests`, `/guests/`, "is the guest's set") and `proxy.test.ts` ("is sent from /guests to /items"). Restored |
| Break 5 (extra): `page.tsx:WeekLabel` removed from `PURE_COMPONENTS` | RED on the real tree: `app/page.tsx: data component without guard: WeekLabel`, so the tightened rule is live. Restored |

## 4. Next command

`/10x-tdd demo-account phase 3`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (ARIOM, purpose, 12 months from the last entry, removal on request; PRD v4 OQ6) and then sets `PORTAL_DEMO=1` in `portal.env` — `src/lib/demo-request.ts` consent constant (plan phase 3), Progress row 5.14 — blocks: none
- QUESTION: Keep `data/demo.db` out of the people backup (D16 default „w tej samej kopii osób”), or take the follow-up with its own flag and a new pull-script copy — `src/core/run-backup.ts` optional stores, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE`, Progress row 5.15 — blocks: none
- Row 1.5 is open: break 2 of phase 1 (`.immediate()` in `consumeToken`) cannot be shown red by a test (phase 1 §3).
- Row 2.8 is [reviewer]: precedence owner > guest > demo identical in `sessionRole`, `callerFromCookieHeader`, `logout` and the proxy; no owner Server Action body or `src/app/api/**/route.ts` changed (the diff touches only tests, `session.ts`, `logout.ts`, `login/actions.ts` (login door), `proxy.ts`).
- `shellRole()` now can answer `demo` (nav shows „Materiały” only); `NavRole` is gone, `AppShell` takes `Role | null`.
- Carried: the demo cookie value is looked up on every proxy hit only after the owner and guest lookups fail (one extra store read for a visitor with a stale cookie; `demo.db` is opened only when the file exists).
- DESIGN-GAP: `ADVISORY_SENTENCE["demo-prune"]` (phase 1) is still a proposal. Owner/human rows: 5.9, 5.13, 5.14, 5.15. Visual rows 3.9, 4.8, 5.8. Reviewer rows 1.7, 1.8, 2.8, 4.9, 5.10, 5.11, 5.12, 6.4, 6.5.
- Follow-ups: phase 5 writes `follow-ups/review-fixes.md` (S-03 forward note, backup follow-up, `readBoundedBody`, `portal-client-errors` #9).
- Carried risks: per-address „full” enumeration signal; rollback advisory `demo-prune`; E2E bounded by the global link limit 10 and `windowAllows("demo")`; phase 4 size.

## 6. Autonomous decisions

1. **Driver stays `tdd`**: no demo session code existed. Scaffolding done inline and named: the `roles.ts` type file and the pure type moves (`NavRole` removal, `Caller` retyping), deletion of the two dead symbols, the fault-ERE and wrapper copy edit. Changes if: a reviewer wants these split out.
2. **RED through stubs** for `demoCookieName`, `demoRedirect`, `requireViewer/requireDemo`, `endDemoSession` (wrong values, never throw), so the quoted RED is an assertion.
3. **Scan fixtures use an injected `ScanLists` parameter** (`scanRoles(root, lists = REAL_LISTS)`), because `VIEWER_PAGES` and `DEMO_ACTIONS` are empty in the real tree; the real tree is scanned with the real lists. Changes if: phase 4/5 prefer other fixture paths.
4. **Data-component rule** = async function in a non-open page file whose body mentions a name imported from `…/core/…` or a `*props` module must contain a guard call before its first await that is not `connection()`/`params`/`searchParams`; `app/page.tsx:WeekLabel` is exempt with a reason. Changes if: a component reads data through a name the import regex misses (default imports, `@/core`-style alias is covered only when the path contains `/core/`).
5. **`demoRedirect` is its own copy** of the guest regex, not a delegate (plan: "its own tests so phase 4 only narrows it").
6. **`sessionRole` order**: owner, guest, demo; a guest cookie that is unknown, expired or without `guests.db` falls through, a guest-store fault answers null at once (fail closed, per plan-review F5).
7. **`CAPS.demo` = 20** (the anon cap); `caller=demo` counts in no client field and no `anon_errors` (seam rows). `request_error` now prints `caller=demo` as itself.
8. **Commit message**: the skill's proposal taken, type `feat` (production code dominates), no push; the plan rows carry `da15c41c`, written in the handoff commit (as in phase 1).
