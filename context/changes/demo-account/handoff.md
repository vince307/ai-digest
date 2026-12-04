# Handoff — `demo-account` (slice S-10)

Written by the `/10x-tdd demo-account phase 3` step of run `2026-12-04-audit-batch`: phase 3 (public demo door, link mail, switch, landing block, readiness lines, fault/origin words) is committed (`a4901c8d`). Do not get wrong: **the door ships CLOSED (`PORTAL_DEMO` unset → `GET` says `open:false`, `POST` 404, the landing block renders nothing); a demo session still sees exactly what a guest sees (`demoRedirect` unchanged, phase 4 narrows it); `.immediate()` on `consumeToken` stays unprovable by a test (phase 1).**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, `01861bd2` (p1), `da15c41c` (p2), `a4901c8d` `feat(demo-account): publiczne drzwi demo, mail z linkiem, przełącznik i blok na landingu (p3)`, then this handoff/plan-tick commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 34 (`grep -c '^- \[ \]' plan.md`): phase 3 rows 3.1–3.8 ticked with `a4901c8d`; 3.9 is [visual]; 1.5 still open |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/demo/door.ts` (+ `door.test.ts`) | new: `handleDemoRequest` (order: switch 404 → type 415 → size 413 → body 400 → config 503 → honeypot 202 → Origin 403 → consent 400 → address 400 → process window 429 → store; capped 429 `{"state":"full"}`, fault 503; link mail in `schedule`), `demoDoorStatus` (`GET` → `{open}`, switch only); journal `demo_request=…`, `demo_db=busy\|error` |
| `src/core/demo/operations.ts` | `requestDemoLink` (capped writes nothing; busy / unavailable; non-busy fault drops the handle) |
| `src/app/api/demo/request/route.ts` | shell: `GET`, `POST` (`connection()`, `after()`) |
| `src/core/portal/config.ts`, `gate.ts`, `public-form.ts`, `src/proxy.ts` | `demoEnabled`, `demoRequestOpen` (GET\|HEAD\|POST of the exact path, one `pass` line), `WindowKind` `demo` 10 / 10 min |
| `src/core/mail/demo-mail.ts` (+ test) | `composeDemoLinkMail` (DESIGN-GAP 10 copy) |
| `src/lib/demo-request.ts` (+ test), `src/app/landing/demo-entry.tsx`, `page.tsx`, `landing.css`, `landing-imports.test.ts` | client-safe copy, the one client leaf (fetches `GET` after hydration, renders nothing until `open:true`), `.demo-block` styles (own class, not `.beta-contact`, so the tester spec's locator stays unique), allow-list entry |
| `src/core/portal/readiness.ts` (+ test) | `demo_db=` after `editions_db=`, `demo=enabled\|disabled` as the last line; both informational |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh`, `src/core/run-notify-failure.ts`, `deploy/readiness-fixtures.ts`, `scripts/image-smoke.sh` | fault ERE `demo_request=failed`, origin ERE gains `demo_request` (wrapper copies equal), clause reworded „formularz zapisu, prośby testera lub demo”, rollback readiness fixture, smoke regex |
| `playwright.config.ts`, `tests/e2e/demo-entry.anon.spec.ts`, `tests/e2e/support/engine-seed.ts`, `portal-readiness.anon.spec.ts` | `PORTAL_DEMO=1` for the E2E server, DA-E1…E3, seed deletes `demo.db*`, readiness lines |
| tests | `gate`, `proxy`, `public-form`, `config`, `readiness`, `journal-seam`, `journal-emitters-scan`, `role-guard-scan` (open route), `run-notify-failure` |
| `context/changes/demo-account/plan.md`, `handoff.md` | rows ticked with the sha; this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed, stubs returning wrong values) | `door.test.ts` `AssertionError: expected 500 to be 202`; `gate.test.ts` `expected false to be true`; `proxy.test.ts` `expected 401 to be 200`; `demo-request.test.ts` `expected '' to be '/api/demo/request'`; `demo-mail.test.ts` `expected '' to be 'AI Digest — link do demo'`; `config.test.ts` `expected false to be true`; `run-notify-failure.test.ts` `expected … to contain 'formularz zapisu, prośby testera lub demo …'`; 51 failed in the first run (readiness, seam and public-form rows went red the same way) |
| GREEN / REFACTOR | all implemented; the readiness test file's old line-count and `at(-2)` rows moved to the new tail |
| `node_modules/.bin/vitest run` (sandbox off) | 257 files / 5287 tests green (baseline 254 / 5212: +3 files, +75 tests) |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean (Prettier `--write` once on `demo-entry.tsx`) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok; `portal-local: ok` |
| shellcheck (all repo shell scripts, incl. the wrapper) | exit 0 |
| E2E `pnpm exec playwright test` (`CI=true`) | 145 passed (baseline 142, +3 `demo-entry.anon` DA-E1…E3), no retry, no flaky; ports 3100/3102/3103 free afterwards |
| Row 3.5 note | the new fixture row (`demo_db=SQLITE_CORRUPT` + `demo=enabled` lines, `ready=yes problems=none`, no check reason) was green from the start: both parsers ignore unknown lines, which is the rollback proof itself (no parser edit needed) |
| Break 1: consent check moved after the store write | RED on `refuses consent …` and `a request with no consent writes nothing to the store` (`expected true to be false` = the store file exists, not only the status). Restored |
| Break 2: honeypot after the Origin check | RED on the honeypot rows with a foreign origin / `null` (`expected 403 to be 202`). Restored |
| Break 3: `POST` removed from `demoRequestOpen` | unit rows aside, the E2E DA-E2 went RED with `Expected: 400 Received: 401` (the proxy, not only the unit row); DA-E3 did not run. Restored, full suite green afterwards |
| Meta-check | breaks 1–2 prove the order inside the door; break 3 proves the proxy pass line (the unit `gate.test.ts` rows alone cannot, a missing `pass` line in `proxy.ts` is covered by `proxy.test.ts` and E2E) |

## 4. Next command

`/10x-implement demo-account phase 4`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (ARIOM, purpose, 12 months from the last entry, removal on request; PRD v4 OQ6) and then sets `PORTAL_DEMO=1` in `portal.env` — `src/lib/demo-request.ts` `DEMO_COPY.consent`, Progress row 5.14 — blocks: none
- QUESTION: Keep `data/demo.db` out of the people backup (D16 default „w tej samej kopii osób”), or take the follow-up with its own flag and a new pull-script copy — `src/core/run-backup.ts` optional stores, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE`, Progress row 5.15 — blocks: none
- Row 3.9 is [visual]: landing demo block at 1280 and ~400 px, dark and light, idle / sent / full / error and the closed door (no gap). Row 1.5 is open (phase 1 break 2). Rows 1.7, 1.8, 2.8 are [reviewer].
- DESIGN-GAP: block copy (`DEMO_COPY` eyebrow, lead, labels, statuses: gap 1), consent notice (gap 2, OQ6), link mail (`composeDemoLinkMail`, gap 10), `ADVISORY_SENTENCE["demo-prune"]` (phase 1). Owner/human rows: 5.9, 5.13, 5.14, 5.15. Visual rows 3.9, 4.8, 5.8. Reviewer rows 1.7, 1.8, 2.8, 4.9, 5.10, 5.11, 5.12, 6.4, 6.5.
- Follow-ups: phase 5 writes `follow-ups/review-fixes.md` (S-03 forward note, backup follow-up, `readBoundedBody`, `portal-client-errors` #9, and the re-armed `audit-m3-fixes` „next change to `public-form.ts`” which fired on `WindowKind` `demo`).
- Carried: `demo=enabled` and `demo_db=` appear in `/api/health/ready` for any caller of that loopback route (informational only); a per-address `full` answer is an enumeration signal for “has this address asked 3 times” (accepted, plan Known risks); E2E is bounded by the global 10 links per day (this phase uses one valid request).
- The landing block is a client leaf that fetches `GET /api/demo/request` on every landing load (one tiny uncached request); no store is opened by it.

## 6. Autonomous decisions

1. **Driver stays `tdd`**: no door existed. Inline scaffolding named: `PORTAL_DEMO` in `playwright.config.ts`, the seed's `demo.db*` deletion, the `image-smoke.sh` regex, CSS and the `landing-imports.test.ts` allow-list entry. Changes if: a reviewer wants them split out.
2. **RED through stubs** (`handleDemoRequest` → 500, `demoRequestOpen` → false, `demoEnabled` → false, mail and lib stubs returning empty strings, `WindowKind` `demo` with a wrong cap), so the quoted RED is an assertion.
3. **`requestDemoLink` lives in `src/core/demo/operations.ts`** (the plan listed only the door): the door must not open the store itself (DB access through the store's operations, FR-015); the door passes `onFault` and a test seam `openWriter`.
4. **Demo block uses its own class `.demo-block`** and the same CSS values as `.beta-contact` by twin selectors, because the tester E2E spec locates `.beta-contact` and would hit a strict-mode violation once the demo block is open. Changes if: the tester spec's locator is made more specific.
5. **`full` answer shape**: `429 {"state":"full"}` for the process window, `capped reason=contact|global` alike (the plan names both); the process window is logged `capped reason=window`.
6. **Store fault journaling**: `demo_db=busy` (state, not counted) or `demo_db=error | Name CODE` (already in the fault ERE from phase 2) plus `demo_request=unavailable reason=store`.
7. **Mail copy**: the plan's intro split into a lead and a tail around the link; `ttlMinutes` comes from `LOGIN_TOKEN_TTL_MIN` (15). DESIGN-GAP 10, owner accepts in a [human] row.
8. **Commit message**: `feat` (production code dominates), no push; plan rows carry `a4901c8d`, written in the handoff commit.
