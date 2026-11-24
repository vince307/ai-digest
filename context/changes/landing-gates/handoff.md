# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-implement landing-gates phase 2` (run `2026-11-23-audit-fixes-2`). Phase 2 is committed (`3da16cb`) after the
full local gate incl. E2E. Must not be got wrong: the served landing `Cache-Control` is NOT `private, no-store` (see §5), so the
plan's "exactly private, no-store" was adapted to a token rule; Phase 5 (`ad-ops-root` `portal_landing`) must use the same
token rule, not an exact string.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | docs commits, `bdd1799` (p1), `3da16cb` (`feat(landing-gates): dokładne smoke'i, gałąź sesji i spec anon (p2)`), this handoff/Progress commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`): 2.1, 2.2, 2.4, 2.5 ticked with `3da16cb`; 2.3 left (break (b) not observable, §3), 2.6/2.7 `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/portal-local.sh` | smoke: exact login-link needle, h1 `<h1>Mniej szumu.<`, Cache-Control token rule (`exact_private`) on GET and HEAD `/`, temp `smoke_root` + tsx-made session (`mk-session.ts`, token only in a variable), bogus and valid session branches, `SKIP:` on a reused portal, one `/fonts/*.woff2` GET (`PASS: font 200`); server gets `AI_DIGEST_ROOT=<temp>` and loopback `PORTAL_PUBLIC_URL`, still no `SMTP_*`/`MAIL_*`/`PORTAL_LOGIN_EMAIL` |
| `scripts/portal-local.test.ts` | new rows: needle-only, no h1, unsafe Cache-Control values, accepted Next value, HEAD without header, SKIP on reuse, session branch with a stub `node` (env, token never printed, root removed) |
| `scripts/image-smoke.sh` | `client_js` tests the exact needle (escaped quotes); header comment names the session config and `hasSession` -> `openPortalDb` |
| `scripts/landing-needle.test.ts` | new: `LandingHeader` renders the needle; both scripts carry it |
| `tests/e2e/portal-landing.anon.spec.ts` | GET and HEAD `/` assert the header via `expectPrivateNoStore` (token rule) |
| `context/changes/landing-gates/plan.md`, `handoff.md` | Progress rows, this file |

## 3. Verification

| Command | Result |
|---|---|
| `vitest run scripts/portal-local.test.ts scripts/landing-needle.test.ts` | green (26 then 21 rows after the rule change); first runs red on my own bugs, fixed |
| `scripts/portal-local.sh smoke 3100` | all PASS incl. `font 200`, `a bogus session gets the landing`, `a valid session skips the landing`, `portal-local: ok`; ports free, no temp dir left |
| Break (a) `href="/login/"` in `landing-header.tsx` | `landing-needle.test.ts` red (`expected '<header…' to contain '<a class="login" href="/login"><span>…'`); restored (smoke not rebuilt for this one) |
| Break (c) `token = ""` in `src/proxy.ts` | rebuilt; smoke red `FAIL: a valid session still got the landing`; restored. Meta-check: product code changed, the valid-session row proves the smoke exercises `hasSession` and the real session |
| Break (b) proxy header `public, max-age=60` | rebuilt; smoke stayed GREEN: the proxy's `Cache-Control` never reaches the client (see §5). Not restored-by-red; restored. Fixture rows (`public, max-age=60`, `max-age=60`, `s-maxage`, `private` only, `no-store` only, HEAD without header) prove the rule instead |
| `bash -n` both smokes; shellcheck v0.11.0 (Docker) on both | clean |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 194 files / 3588 tests (baseline 191 / 3558; P1 193 / 3575; P2 +1 file, +13) |
| `pnpm build` | OK |
| `pnpm exec playwright test` | 112 passed (baseline 112); 3100-3103 free afterwards |

## 4. Next command

`/10x-tdd landing-gates phase 3`

## 5. Open

- **ARTIFACT GAP (plan assumption false)**: the served `GET|HEAD /` (and `/login`) carries Next's
  `private, no-cache, no-store, max-age=0, must-revalidate`; the proxy's `response.headers.set("Cache-Control", "private,
  no-store")` in `src/proxy.ts` (landing rewrite) is overridden by the prerender/PPR response (`x-nextjs-postponed: 1`) and is
  not observable. So OB-216's exact value cannot be asserted; the smoke and anon spec assert tokens (private + no-store, no
  public/s-maxage, max-age only 0). Phase 5 `portal_landing` words (`shared_cache` vs `ok`) must use the same token rule.
  Consider a follow-up: drop or fix the dead proxy header and its comment (product change, not done here).
- Break (b) of row 2.3 could not go red against the product; 2.3 left unticked for the reviewer to accept the fixture proof.
- Manual rows: 1.5 `[visual]`; 2.6, 2.7 `[reviewer]` (impl-review builds the image and runs `scripts/image-smoke.sh`, which changed:
  needle with escaped quotes, comment only); 3.5, 4.6, 5.6, 6.8, 6.9 reviewer; 5.7, 5.8 `[human]`.
- The landing h1 is split by markup (`<h1>Mniej szumu.<!-- --> <span …>`), so the smoke needle is `<h1>Mniej szumu.<`.
- Engine image: P2 changes no `src/core` import; Dockerfile copies unaffected.
- Closed follow-ups from P1 still to note in the Phase 6 sweep.
- DESIGN-GAPs: none.

## 6. Autonomous decisions

- **Cache-Control rule**: tokens instead of the exact string (chosen); rejected: exact `private, no-store` (smoke would always fail, the
  value is not ours) and fixing the proxy (product change, out of phase). Would change: owner wanting the dead proxy header removed or
  made effective (then an exact check becomes possible).
- **Row 2.3 left unticked** rather than claiming break (b). Would change: a reviewer accepting the fixture proof.
- **Session branch**: the token is made before the server starts and `portal.db` therefore exists before the bogus request; the
  bogus row proves the landing for a bogus cookie, the valid row proves `hasSession`. Would change: a need to prove the proxy itself creates the file.
- **Dashboard marker** `>Przegląd<` (the signed-in `/` h1 renders with an empty engine root). Would change: that heading's copy changing.
- **Commit message** proposed form accepted; commit set = the five planned paths plus `plan.md`. Interactive skill steps (exec mode, dirty paths) decided in place: implemented in this context.
