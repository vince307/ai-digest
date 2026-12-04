# Handoff — `demo-account` (slice S-10)

Written by the `/10x-implement demo-account phase 5` step of run `2026-12-04-audit-batch`: phase 5 (sample, owner contacts and tile, ops words, docs, seam sweep) is committed (`a252e439`) with no split; it is the last impl phase. Do not get wrong: **the sample address comes only from the session row behind the demo cookie (`sendDemoSampleAction` takes no argument, `requireDemo()` first); the door still ships closed (`PORTAL_DEMO` unset) and the consent text is the owner's to accept before go-live; row 1.5 stays open on purpose (see §5).**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, `01861bd2` (p1), `da15c41c` (p2), `a4901c8d` (p3), `5733b3de` (p4), `a252e439` `feat(demo-account): próbka na potwierdzony adres, kontakty i kafel właściciela, słowa ops i dokumentacja (p5)`, then this handoff/plan-tick commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the epilogue belongs to phase 6) |
| Progress rows remaining | 20 (`grep -c '^- \[ \]' plan.md`): rows 5.1–5.7 ticked with `a252e439`; 5.8 [visual], 5.9 [human], 5.10–5.12 [reviewer], 5.13–5.15 [human] are not mine; 1.5 and 3.9 still open, plus phase 4's 4.8/4.9 and phase 6 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/demo/sample.ts`, `sample.test.ts` | `sendDemoSample({ env, sessionToken, now, transport })`: contact from `sessionContact` (ended session or removed contact → `refused reason=session`), latest sent edition before any slot is spent, `reserveSample` before the send, certain failure frees the slot; journal `demo_sample=<sent|refused|capped|failed|uncertain|busy|none>` |
| `src/core/db/demo.ts` (+ test) | `sampleAllowed` counts only `sent`/`uncertain` rows; new `reserveSample` (check + insert in one immediate transaction) and `settleSample` |
| `src/core/mail/demo-mail.ts` | `composeDemoSampleMail` („[Próbka] ” prefix, demo footer, owner sections stripped, no `List-Unsubscribe`) |
| `src/core/digest/owner-sections.ts`, `render.ts`, `src/core/mail/list-mail.ts` | the two owner section titles moved out of `render.ts` (re-exported there); `list-mail.ts` and the demo mail no longer reach `summarise/input` |
| `src/app/demo-actions.ts`, `src/lib/demo-sample.ts`, `src/components/reading-desk/demo-sample.tsx`, `demo-strip.tsx` | the one demo action (no argument), client-safe copy/states, the leaf (`guardAction`, `useActionMessage`), the strip control |
| `src/app/guests/{demo-contacts,remove-demo-contact}.tsx`, `actions.ts` (`removeDemoContactAction`), `guests-props.ts` (`contactsProps`: null for any role but owner), `guests-view.tsx`, `page.tsx`, `messages.ts`, `types.ts` | owner section „Kontakty demo” and its removal |
| `src/app/dashboard/demo-tile.tsx` (`demoTileFor`), `dashboard-view.tsx`, `src/app/page.tsx` | owner-only tile „Demo: nowych w 7 dni” under the metric strip |
| `src/app/role-guard-scan.test.ts`, `src/app/session.ts` | `DEMO_ACTIONS` filled, explicit rows for the demo and the contacts actions; one stale comment |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh`, `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`, `src/core/portal/journal-seam.test.ts`, `journal-emitters-scan.test.ts` | `fault` ERE gains `demo_sample=(failed\|uncertain)` and `demo_admin=remove result=failed`; `cmd_runs` keeps `demo_request=`, `demo_sample=`, `demo_admin=`, `demo_db=` |
| `AGENTS.md`, `deploy/README.md` (§ 16 „Konto demo”, § 17 note) | the demo bullet, `pnpm run demo`, door pair and role-gate lines; runbook: how the owner opens the door, limits, retention, words, backup out |
| `context/changes/demo-account/follow-ups/review-fixes.md` | six follow-ups with `Trigger:` (S-03 third role, demo.db backup, the two re-armed ones of plan-review F6, props builder prompt read, row 1.5) |
| `plan.md`, `handoff.md` | rows ticked with the sha; this file |

## 3. Verification

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run` (sandbox off) | 266 files / 5368 tests green (phase 4 baseline 264 / 5351: +2 files, +17 tests); the first full run caught `settings-imports.test.ts` red (see seam below), fixed, rerun green |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok; `portal-local: ok` |
| `CI=true pnpm exec playwright test` | 145 passed (baseline 145, +0: the demo browser journeys are phase 6), 2.8 min, no retry; no server left running. The log shows the existing `/landing` and `/login` „new Date() while prerendering” notes (not from this phase's files) |
| `docker run … install-ops.test.sh`, shellcheck over the shell files | `ALL PASSED`; shellcheck clean |
| Break 1: the sample address read from a field (`to: deps.address ?? contact.address`) | RED `takes the address from the session row, never from anything else` (forged `address`/`contactId` on the deps). Restored |
| Break 2: `sampleAllowed` counts `failed` rows | RED `a certain failure does not consume the slot, an uncertain one does`. Restored |
| Break 3: `demoTileFor` ignores the role | RED `counts new contacts for the owner and is absent for a demo visitor` (demo and guest get tile props). Restored |
| Break 4: `sendDemoSampleAction` guarded by `requireOwner` | RED twice in `role-guard-scan.test.ts` (the real-tree scan and the explicit row). Restored |
| Meta-check | break 1 proves the only request-derived input is the token (a field cannot redirect it) but the real action has no field to read at all, so the row guards a future edit; break 3 proves the builder is the seam (the page calls only `demoTileFor`). The browser-level proof that a demo cookie reaches the sample and gets no tile is phase 6 |
| Seam sweep (greps) | `readBoundedBody` still private in the four owner routes (the carried follow-up, re-armed); `honeypotFilled`/`originCause`/`normaliseGuestAddress` single-sourced; `"owner" \| "guest"` literal only in `login.ts` `AddressLinkOutcome.role` (the typed-address login path, demo has its own door); one `LOGIN_TOKEN_TTL_MIN`; no `request-error` union left; stale comment „both roles” in `session.ts` fixed; AGENTS door-pair and gate lines updated; **found and fixed:** the sample action reached `digest/render.ts` → `summarise/input.ts` (reads prompts via `import.meta`) from the settings page bundle through the strip, caught by `settings-imports.test.ts`; titles moved to `owner-sections.ts` |
| Row 1.5 (`.immediate()` two-process race) | left open: under WAL, dropping `.immediate()` turns the concurrent consume into `SQLITE_BUSY_SNAPSHOT` at the `UPDATE`, with it the second waits and answers `invalid`; both are a failed second consume, so no cheap deterministic assertion separates them (follow-up 6) |

## 4. Next command

`/10x-e2e demo-account phase 6`

## 5. Open

- Manual rows: 5.8 [visual] (sample control in the strip at 1280 and ~400 px in dark and light: idle, sending, sent toast, already sent, full, no edition, error; owner „Kontakty demo”: empty, two rows, „niedostępne”, the dialog; the tile with 0 and N), 5.9 [human] (copy DESIGN-GAP 1–12 and the `[human-review]` decisions), 5.13 [human] (post-ship reinstall and the `demo-prune` journal line), 5.14 [human] (consent text and `PORTAL_DEMO=1`), 5.15 [human] (backup decision); 5.10–5.12 [reviewer]; 4.8/4.9, 3.9 and 1.5 still open.
- DESIGN-GAP (new copy, owner accepts): sample states copy (`src/lib/demo-sample.ts`, 8), sample subject prefix and footer (`demo-mail.ts`, 9), „Kontakty demo” heading and rows (11), tile placement and label (12).
- Follow-ups with triggers: `follow-ups/review-fixes.md`. Phase 6 E2E must prove: the demo cookie reaches the strip and the sample button (the mail lands in the sink at the session's address only), a demo gets no „Kontakty demo” and no tile, the owner's server-side refusals with the owner's action bound and the demo cookie swapped (plan-review F2).
- Carried: `settingsProps` for demo still loads version texts into server memory (follow-up 5); the demo dashboard still shows run summaries and source names (public, D12).

## 6. Autonomous decisions

1. **Slot reserved before the send** (`reserveSample`) instead of `recordSample` after it: two clicks in flight cannot both pass the check; the row is `uncertain` until settled and a certain failure sets it `failed` (frees the slot). Plan said `recordSample` after; same observable rule, stronger. Changes if: the owner wants a `failed` row to also count.
2. **`sampleAllowed` counts only `sent|uncertain`** (the plan states the rule; the phase 1 query counted every row, and its test used `failed` rows to fill the global cap, now `sent`).
3. **No `root` argument** on `sendDemoSample`: the engine root comes from the env (`engineRoot`), like the other core operations; tests set `AI_DIGEST_ROOT`.
4. **Owner contacts and tile are separate builders** (`contactsProps`, `demoTileFor`), null for any role but owner, instead of a field on `GuestsProps`/the dashboard props, so the demo's payload cannot carry them by a missing branch.
5. **`removeDemoContactAction` returns `GuestFormState`** with two new codes (`contact_removed`, `contact_not_found`) and logs `demo_admin=remove result=…` itself, like the guests actions.
6. **Titles moved to `digest/owner-sections.ts`** (re-exported from `render.ts`) rather than relaxing `settings-imports.test.ts`: the guard is right, the dependency was avoidable.
7. **Row 1.5 left open** `[human-review]`-free: no test can honestly separate the two outcomes (§3); a half-proof would be a false green. Changes if: the journal mode changes or a double consume is ever seen.
8. **Commit message**: `feat` with the plan's scope in Polish; no push; rows 5.1–5.7 carry `a252e439`, written in the handoff commit.
