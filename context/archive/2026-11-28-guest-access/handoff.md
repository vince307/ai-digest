# Handoff — `guest-access` (slice S-02)

Updated by the ship step of run `2026-11-28-m3` (2026-11-29) before the push; first written by the visual gate step: 54 frames captured with Claude-in-Chrome, two
defects fixed in `a6e835d`, verdict `VISUAL: GAPS` (impl-review F3 is visible: the owner's nav empties for ~0.3 s while
`/items` streams; „Goście” is off-screen in the 400 px top bar). Neither gap blocks shipping; both wait for the owner.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | 22 since `49cbffa`: … `4dd71eb` (impl-review), `a6e835d` `fix(guest-access): formularz zaproszenia zachowuje adres po odmowie, akcje wiersza po prawej`, then `docs(guest-access): bramka wizualna` (this file) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-28-m3/run-log.md |
| `change.md` status | `archived` (by `/10x-archive guest-access` in the ship step) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` = 9 (1.7, 5.5, 6.8, 6.11, 7.4–7.8); 5.6 and 6.9 ticked here |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/guests/invite-form.tsx` `InviteForm` | controlled field (cleared only on „invited”), `type="text"` + `inputMode="email"`, so a refusal keeps the address and shows the server's Polish message |
| `src/app/guests/guest-actions.tsx` `GuestActions` | `ml-auto`: wrapped row actions stay on the right |
| `context/changes/guest-access/reviews/visual-review.md` | the review: frames, DOM/keyboard checks, hand-checked times, discrepancies 1–4, `VISUAL: GAPS` |
| `context/changes/guest-access/screenshots/*.png`, `README.md` | 54 frames (53 states + 1 before-fix evidence) and how each was reached |
| `context/changes/guest-access/follow-ups/review-fixes.md` | #4 updated with the F3 measurement; #7 (400 px top bar) added |
| `context/changes/guest-access/plan.md` | rows 5.6 and 6.9 ticked |

## 3. Verification

| command | result |
|---|---|
| Capture | Claude-in-Chrome, same-origin iframe of exact width (window fixed at 1512×773), port 3101, sink 3103, scratch root seeded by `engine-seed.ts`; no horizontal scroll on any frame |
| Hand check | anna `activated_at` 23:43:48Z → „aktywny od 29 lis, 00:43”; logins 23:43/23:45Z → „ostatnie logowanie 29 lis, 00:45” and the history; darek `invite_expires_at` 2026-11-27T23:42Z < now → „wygasło” (CLI `guests list` `status=expired`) |
| Fix observed in browser | before: refused „exists” emptied the field (`before-fix-exists-field-cleared-1280-dark`); after rebuild: „nie-adres”, anna, owner address stay in the field with their Polish messages; „filip” invited → field cleared, „Zaproszenie wysłane.” |
| `pnpm lint`, `pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| Vitest full (sandbox off) | 224 files / 4208 tests, equal to the impl-review final tree (baseline 211 / 4029: +13 / +179); no new unit row for the fix (client-only form state; covered by the browser check and GA-E1) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test tests/e2e/guest-access.spec.ts` | 86 passed (the spec with its project dependency chain), GA-E1…E5 green after the fix; full suite not re-run (fix touches only the guests form and row; ship's ci-local `e2e` runs it) |
| Deliberate break | none for the fix (no unit test protects it); the visual before/after frames are the evidence |
| Ports | 3100–3103 empty at the end; the Chrome tab closed |

## 4. Next command

none — shipped

## 5. Open

- Human checklist: 5.5 `[human]` (login copy, guest nav, chatless page: DESIGN-GAPs 1, 4, 5 — also judge F3 and the 400 px nav, below); 6.8 `[human]` (`/guests` copy, invitation mail: DESIGN-GAPs 2, 3); 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07.
- `(CI at ship)` rows left for ship: 1.7 (`image`, `^PASS: guests track in the image$`), 6.11 (`ops-check`, `^ALL PASSED$`), 7.8 (`e2e`, `^\s+[0-9]+ passed`, expect 120).
- QUESTION: while `/items` or `/items/<id>` streams, should the nav fallback show the guest's single link to everyone, guess the owner's set, or stay empty as now (~0.3 s)? — `src/app/items/page.tsx` `Items`, `src/app/items/[id]/page.tsx` `ItemPage` — blocks: none
- Follow-ups (`follow-ups/review-fixes.md`): #4 F3 measured (Trigger: owner answer | S-03); #7 „Goście” off-screen in the 400 px top bar — `src/components/reading-desk/app-shell.tsx` `AppShell` (Trigger: S-03 or a new owner nav link); #5, #6 and #1–#3 unchanged.
- Known risks as in plan.md `## Known risks` (global guest ceiling, `after()` loss, backup deferral).

## 6. Autonomous decisions

0. **Ship step: archived with 9 open Progress rows** (1.7, 6.11, 7.8 `(CI at ship)` ticked after the ci-local logs; 5.5, 6.8, 7.4–7.7 `[human]` are the post-run checklist, not a blocker). SHA repoint declined: the phase SHAs are the run's evidence. Would change: an automated row the CI log disproves.

1. **Fixed the invite form and row alignment here** — real discrepancies against the accepted `/sources` pattern, a few lines each. Rejected: a follow-up. Would change: the owner wanting the field cleared on every result.
2. **`type="email"` dropped for `type="text"` + `inputMode="email"`** so the Polish server message, not the browser's bubble, answers a bad address (as `/sources` does). Rejected: keeping native validation. Would change: the owner preferring the browser check. The `/login` guest field keeps `type="email"` (optional field, neutral reply; not judged a defect).
3. **F3 not fixed although visible** `[human-review]` — the handoff of impl-review said a visible flicker means fix before ship, but both fixes in follow-up #4 trade one harm for another (owner sees one link instead of none; or a guest briefly sees owner links). Left as a QUESTION; verdict GAPS. Would change: the owner choosing an option (one-line change in two fallbacks).
4. **Expired invitation reached through `inviteGuest` with a back-dated clock** (tsx script in the scratchpad), because `pnpm run guests` has no clock option; same operation the CLI calls, no hand edit of the database. Would change: a `--now` CLI option.
5. **Login at 1000 px captured only dark filled/sent** — `/login` has no sidebar; the 1000 px rule is for the sidebar. Would change: nothing.
6. **Full E2E suite not re-run** after the fix; the guest spec with its dependency chain (86 tests) ran green and ship's ci-local `e2e` runs everything. Would change: a fix outside the guests form.
