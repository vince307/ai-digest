# Handoff — `item-chat` (slice S-04)

Written by the `/10x-impl-review item-chat` step of run `2026-11-15-obsfix4-s04-s06-s05`. The full-plan review found one CRITICAL (F1) and fixed it in `46c721d`, together with three cheap warnings; the report ends `MERGE: CLEAR`. Next is the visual gate for rows 4.5 and 5.5. Do not get this wrong: the E2E limit test leaves a one-hour `chat_pause` in its root, so the screenshots need a freshly seeded root (or the paused state captured last).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, 2 `9215f4a`, 3 `b9158c2`, 4 `431f0d7`, 5 `818ceaa`, 6 `2481299`; review fix `46c721d`; docs commits, including this handoff (`docs(item-chat): przegląd implementacji`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10: [reviewer] (CI at ship) 1.7 and 3.7; [visual] 4.5 and 5.5; [human] 1.8, 3.8, 3.9, 3.10, 5.6, 5.7 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat/reviews/impl-review.md` | the review report: F1–F9, the suites, the breaks, the hard-safety answers, `MERGE: CLEAR` |
| `src/app/items/[id]/chat/actions.ts` (+ `actions.test.ts`) | F1: `createThreadAction` answers `unavailable` when `chatMode` is `disabled`, so it never creates `chat.db` |
| `src/app/items/[id]/chat/thread-picker.tsx`, `chat-pane.tsx` | F1: „Nowy wątek” is disabled through `canCreate` while the pane is `disabled`; F4: a DESIGN-GAP 9 comment on `END_ANNOUNCEMENT` |
| `src/app/api/items/[id]/chat/route.ts` (+ `route.test.ts`) | F2: `POST` answers 415 to anything that is not `content-type: application/json` (CSRF) |
| `tests/e2e/item-chat.spec.ts` | F3: `test.beforeAll` requires `chat=fake` from `/api/health/ready` |
| `src/app/items/[id]/chat/composer.tsx`, `message-list.tsx` | F4: DESIGN-GAP 9 comments |
| `next.config.ts`, `AGENTS.md` | F4: the comment names four tracks and the chat prompt; AGENTS.md names every track and `chat.db` among the tracks the previous image never opens |
| `context/changes/item-chat/change.md` | `status: impl_reviewed`; DESIGN-GAP row 9 |
| `context/changes/item-chat/follow-ups/review-fixes.md` | follow-ups F5, F6 and F7, each with a `Trigger:` line |
| `context/changes/item-chat/plan.md` | reviewer rows 1.6, 2.5, 2.6, 3.6 and 4.4, 5.4, 6.4 ticked |

## 3. Verification

All observed in this step. Contract baseline: 81 files / 1811 tests, e2e 26.

| Command | Result |
|---|---|
| lint; format:check | OK. The rerun's format check first flagged `actions.ts`; after `prettier --write` (a formatting-only change), both pass |
| `next typegen` + `tsc --noEmit` | OK |
| Vitest (sandbox disabled) | 90 files / 2003 tests = baseline + 9 files / +192 tests (before the fixes: 90 / 2001; the fixes add 2 cases) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 33 passed = baseline 26 + 7, both before and after the fixes |
| shellcheck (AGENTS.md command) | exit 0, no output |
| `install-ops.test.sh` in Docker | `PASS: systemd units installed and verified`, `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh` | `ALL PASSED`, including `PASS: portal healthy under the server flags` and `PASS: portal starts the bundled Claude CLI under the server flags` (run on `aea263c`; the fixes change no image input except the `src/app` sources) |
| `portal-local.sh serve 3100` with a token in the repo `.env` | `/api/health/ready` showed `chat=disabled`, so the token does not leak into a local server |
| Break, tdd (p1): `runBackup` creates an empty `chat.db` | red: „without chat.db … chat_db=absent” and „writes exactly the fixed file set …”; restored |
| Break, impl (p4/p5): `text-red-500` in `message-list.tsx` | red: `ui-literals.test.ts`; restored |
| Break, e2e (p6): `chatAvailability` ignores `runActiveMarker` | red: the run-active test, expected „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”, 6 passed; restored. Meta-check: the run-active test is the only one that failed, so the red comes from the guard and not from setup |
| Break, F1: drop the `chatMode` refusal | red: `{ ok: true, threadId: 1 }` ≠ `{ ok: false, reason: 'unavailable' }`; restored |
| Break, F2: disable the content-type check | red: „answers 415 …”; restored |
| Break, F3: `beforeAll` expects `chat=enabled` | red: the first test fails on the pattern and 5 did not run; restored |
| Hooks | not bypassed; nothing left unfixed |
| Ports 3100–3103 | free; no Docker container left running |

## 4. Next command

visual gate for `item-chat` (rows 4.5, 5.5): `.claude/skills/10x-autonomous-run/references/visual-gate.md`, port 3101, E2E-seeded root with the scripted fake

## 5. Open

- **Visual gate:** seed a fresh E2E root, because the `[e2e:limit]` test in `tests/e2e/item-chat.spec.ts` leaves `chat_pause` (finding F9). Capture the paused state last. The disabled state needs a server without `AI_DIGEST_CHAT_FAKE`, and since F1 „Nowy wątek” is disabled in that state.
- **Reviewer rows for the ship step (CI):**
  - [ ] 1.7: `scripts/ci-local.sh --log <ship sha> ops-check` must show `PASS: systemd units installed and verified` and `ALL PASSED`.
  - [ ] 3.7: `--log <ship sha> image` must show `PASS: portal healthy under the server flags`, `PASS: portal starts the bundled Claude CLI under the server flags` and `ALL PASSED`.
- **Human rows, in this order, after the merge:**
  - [ ] 1.8: reinstall `deploy/` (§ 15) and copy the new pull script.
  - [ ] 3.8: owner decision on the token.
  - [ ] 3.9: add the token, then check `portal_ready=yes`.
  - [ ] 3.10: measure memory and set `--memory`.
  - [ ] 5.6: first live turn.
  - [ ] 5.7: owner confirms the product defaults.
- **WARNING:** no step ran a live turn on the real subscription; only rows 5.6 and 3.10 prove it.
- **Container flags:** `--memory 1g`, the `/home/node` tmpfs and `CLAUDE_CONFIG_DIR` live in the installed wrapper's `PORTAL_FLAGS`, so they ship only with the maintainer's reinstall. Until then the new image runs under the old flags, which is safe while chat is disabled.
- **Follow-ups** (`follow-ups/review-fixes.md`):
  - F5: journal line for chat failures. Trigger: before row 5.6.
  - F6: `page.tsx` `chatProps` degrades on a bad `chat.db`. Trigger: chat migration 0002.
  - F7: smoke CLI version pin, `TURN_MAX_MS` hard deadline, rename/pin item scoping, body cap, `item-page.spec.ts` `.first()`, Warsaw time helpers. Trigger: SDK upgrade or S-05.
  - Earlier rows: Markdown answers (Trigger: S-05) and the usage API (Trigger: SDK upgrade).
- **DESIGN-GAP:** row 9 added to `change.md` (composer and generation wording).

## 6. Autonomous decisions

- **F1 rated CRITICAL and fixed in code.**
  - Why: the step prompt makes a broken nightly backup or pull CRITICAL. The plan's safety argument ("chat.db only after the token") had a hole through `createThreadAction`.
  - Chosen: gate the action on `chatMode` and disable the button. Rejected: an ordering note only.
  - Would change: the reinstall becoming part of the deploy.
- **F2: the content-type check instead of an Origin check.**
  - Why: it has no dependency on `PORTAL_PUBLIC_URL` or proxy headers, and a JSON content type forces a CORS preflight the route never answers.
  - Would change: a client that cannot send JSON.
- **F3: the guard is in the spec, not in `playwright.config.ts`.**
  - Why: the contract leaves the webServer fields to `/10x-e2e-setup`.
  - Would change: that skill setting `reuseExistingServer: false`.
- **Row 3.6 ticked.** `deploy/README.md` names the fake variables only to say they never go into `portal.env`, and the plan's seam sweep requires that description.
- **F5 and F6 deferred** (the triage rule: fix a warning if cheap). F5 needs an ops-script allowlist change and a reinstall; F6 needs a new state and copy, and cannot happen today.
- No AskUserQuestion. The skill's "how to proceed" was answered as triage now. `lessons.md` is absent.
