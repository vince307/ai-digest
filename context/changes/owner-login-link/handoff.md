# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-implement owner-login-link phase 4` step of run 2026-11-13-obsfix-s01: phase 4 (E2E harness) is committed (`49caf5e`). What the next agent must not get wrong: the login mail's TEXT part ends the link with a full stop (`mailbox.ts` strips it); `getByRole("alert")` is ambiguous (route announcer); the suite needs `setup` first, and P6 specs named `*.anon.spec.ts` run in project `anon` with no storageState.

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad`, p2 `b82d1e3`, p3 `f472ec7`, p4 `49caf5e`, handoff commits between |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/support/smtp-sink.ts` | test-only SMTP sink (`smtp-server`, STARTTLS, AUTH accepted, 127.0.0.1); writes `$AI_DIGEST_E2E_DIR/mail/<n>.eml` atomically; run by a Playwright webServer entry |
| `tests/e2e/support/mailbox.ts` | `mailCount()` (take before the request) and `waitForLinkAfter(count)` (polls, no fixed sleep) |
| `tests/e2e/auth.setup.ts` | `setup` project: log in through the UI, save `playwright/.auth/owner.json` |
| `playwright.config.ts` | webServer array (sink on PORT+1, then portal with explicit AI_DIGEST_ROOT, SMTP_*, MAIL_*, PORTAL_LOGIN_EMAIL, PORTAL_PUBLIC_URL, NODE_TLS_REJECT_UNAUTHORIZED=0); projects `setup`, `chromium` (storageState), `anon`; refuses 3000/4321 |
| `tests/e2e/seed.spec.ts` | authenticated shell assertions plus „Wyloguj” visible |
| `plan.md` | rows 4.1-4.5 ticked |

Earlier phases' artifacts: see commits p1-p3 (proxy, login pages, stores, kit Button, smokes).

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 62 files / 1432 tests passed (unchanged from p3) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, PASS lines, ALL ok |
| `playwright test` (full, cold, 3 runs: two before the break, one after) | 2 passed each (setup + seed; e2e baseline 1, +1), ~7 s each; ports 3102/3103 and 3100 free after |
| `git grep 'AI_DIGEST_E2E_DIR\|NODE_TLS_REJECT' -- src scripts deploy Dockerfile` | empty |

Gate command unchanged: `pnpm exec playwright test` (cold, nothing on 3102 and 3103 first; the sink runs on 3103 = E2E_PORT+1, `reuseExistingServer: false`). Phase 5 must record 3103 in the profile.
Deliberate break B1: the sink acknowledges mail without writing it: setup red (`mailbox: no mail beyond 0 within 20000 ms`), seed "did not run". Meta-check: the seed fails only through its dependency on `setup` (it never ran), so the break proves the link path (request, mail, mailbox), not the seed's own assertions; restored (`cmp` equal).
First run failed once for a real harness bug (trailing full stop in the link from the text part), fixed in `mailbox.ts`.
A stale `node server.js` (started Monday, pid 54142, not on any gate port, not mine) was left untouched.

## 4. Next command

`/10x-implement owner-login-link phase 5`

## 5. Open

- Row 3.4 un-ticked (phase 3, accepted open); rows 3.7 [visual], 3.8 [human], 3.9 [reviewer], 4.6 [reviewer] not mine. 5.12-5.15 and CI-at-ship 5.10, 5.11 later.
- `test-stack.md` § E2E still says auth none / webServer single entry: refreshing it is row 5.15 [human] via `/10x-e2e-setup`.
- Dockerfile changes (phase 3) unbuilt locally; phase 5 builds the image and runs `image-smoke.sh`.

## 6. Autonomous decisions

1. Execution mode (delegate or in context), commit message and next-phase prompts: implemented in this context, proposed message, stopped after phase 3.
2. `radix-ui` pinned 1.4.3 (kit's `^1.4`, latest 1.x that is old enough), the others at the kit's resolved versions; `server-only` not imported (package absent).
3. The proxy redirects with `NextResponse.redirect(new URL(path, request.url))`: a hand-built relative `Location` makes Next throw `Invalid URL`; Next itself relativises same-host redirects, so the smoke still sees `/login…`.
4. The hidden `next` field streams behind Suspense inside a static form shell: a Suspense-swapped whole form lost its state when clicked before the swap (found in a live browser check).
5. Verify-page copy beyond the plan (DESIGN-GAP 3, marked in code): pending „Logowanie…”, busy „Nie udało się zalogować. Spróbuj ponownie za chwilę.”, not configured reused; a missing token shows the invalid state.
6. `prettier --write` reformatted the copied kit files; they are no longer byte-identical but carry the source header.
Would change: a maintainer-supplied copy for DESIGN-GAPs 1-6.
7. Phase 4: implemented in this context; the E2E sink port is passed as an argument (PORT+1), `AI_DIGEST_E2E_DIR` is set in the config and inherited by workers and both servers; `MAIL_TO` set to an unused test address so the transport reader is complete. Would change: a different port layout.
