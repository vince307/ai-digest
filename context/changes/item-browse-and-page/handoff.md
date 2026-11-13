# Handoff — `item-browse-and-page` (slice S-03)

Phases 1 to 5 are committed (`94b76bf`, `8a3b2ba`, `23e1c49`, `5a6d4b9`, `aa834b9`). The next agent must not get two things wrong:
- **Row 1.1 stays unticked** (phase 1: classifier/verdict/label cases never seen red).
- **The 404 is variant C and exists only through `src/proxy.ts`**; no E2E asserts it yet (phase 6 must: status 404 plus „Nie ma takiego materiału”).

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (p1), `8a3b2ba` (p2), `23e1c49` (p3), `5a6d4b9` (p4), `aa834b9` (p5), plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | unchanged (`plan_reviewed`); phase 5 DESIGN-GAP copy added |
| `## Progress` rows remaining | 17 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/page.tsx`, `item-detail.tsx`, `not-found.tsx` | item page (one request-time pass behind `requireSession`, `notFound()` as safety net), its body, route not-found |
| `src/app/items/item-not-found.tsx`, `src/app/not-found.tsx` | the not-found UI; the root file shows the item copy when the proxy set `x-ai-digest-item-missing`, else „Nie ma takiej strony” |
| `src/core/status/item-route.ts` (+test) | `itemRouteDecision` (pure: `pass` / `missing`), `ITEM_MISSING_PATH` = `/items/missing.nf/x`, the header name |
| `src/proxy.ts` | for a signed-in request: `missing` rewrites to a path no route matches (Next answers 404 with the root not-found); anonymous requests keep the login redirect |
| `src/core/status/format.ts` | `formatWeekLabel` (seam fix: the week label regex was in `page.tsx` and `filters.tsx`) |
| `AGENTS.md`, `follow-ups/review-fixes.md` (5 `Trigger:` lines), owner-login-link archive follow-up #7 „Closed by” line | docs |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| vitest | 79 files, 1737 tests (baseline 78 / 1732: +1 file, +5 tests `item-route.test.ts`) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK |
| Full Playwright, cold | 14 passed (no new E2E this phase; baseline 14); ports 3100 to 3103 free after |
| 404 probe (authenticated, built standalone on 3102, seeded root, cookie from `owner.json`) | `/items/doesNotExist1` 404, `/items/%2E%2E%2Fx` 404, `/items/%E0%A4%A` 404, `/items/missing.nf` 404; seeded ids (video, partial post, summary failure, no captions, gone source) 200; body of 404 has „Nie ma takiego materiału”; anonymous `/items/<id>` and `/items/doesNotExist1` both 307 to `/login?next=…` (no existence oracle) |
| Variant finding | `NextResponse.rewrite(url, { status: 404 })` to an existing page (static or dynamic) stayed 200, and a rewrite to the item's own missing path looped (proxy re-runs on the rewritten path); a rewrite to a path no route matches gives a real 404 |
| Break 1: `itemRouteDecision` uses raw segment (id helper skipped) | `item-route.test.ts` red (`is missing for a malformed id without asking the store`); restored, `diff` empty |
| Break 2: `itemExists` returns `no` when the database cannot answer | `items.test.ts` 2 red (busy and unavailable expect `unknown`); restored, `cmp` identical |
| Break 3: proxy `missing` branch disabled | probe: unknown and malformed ids answered 200 (restored: 404); restored, `cmp` identical |
| Meta-check | Break 1 and 2 are unit-level and prove only the decision helper and `itemExists`; break 3 is proven by a status probe, not by a committed test, so the 404 status itself stays un-asserted until phase 6 (`item-page.spec.ts` must check `response.status() === 404`) |
| Seam sweep | `git grep -nE 'better-sqlite3\|SELECT ' -- src/app`, `git grep -n '"use client"' -- src/app/items`, `git grep -n AI_DIGEST_E2E_DIR -- src scripts deploy Dockerfile`: no hits; no `openDatabase`/write call in `src/app` or `src/components`; no import of `summarise/input` there; one id regex (`item-query.ts`, `VIDEO_ID` is the engine's own), one `PAGE_SIZE`; no second verdict branch outside `verdict.ts`. Finding fixed: duplicated week-label regex → `formatWeekLabel`. `validate-rule-files.sh` PASS |
| Matcher follow-up (owner-login-link #7) | confirmed anchored in `src/proxy.ts` and `/.//example.com` in `portal-boundary.anon.spec.ts`; „Closed by” line added |
| Full e2e in phase gate | yes, run |

## 4. Next command

`/10x-e2e item-browse-and-page phase 6`

## 5. Open

- Row 1.1 unticked; rows 1.6, 2.8, 3.7, 4.5 and 5.12 are `[reviewer]`; 5.8 (visual), 5.9 to 5.11, 6.7 (human), 6.6 (reviewer) unchanged.
- DESIGN-GAPs 1 to 8 copy now all recorded in `change.md`; owner acceptance pending (rows 5.9 / 6.7). New in p5: not-found texts, transcript sentences, reason and highlight links, „Otwórz na YouTube”; the stored transcript `detail` is not shown (follow-up 5).
- `/items/missing.nf/x` is the proxy's rewrite target; any signed-in unmatched path gets „Nie ma takiej strony” with 404.
- The `[id]` page's own `notFound()` (item vanished after the proxy check) stays status 200 with `noindex`.
- Risks carried: VPS cold-cache timing; the `x-ai-digest-item-missing` header is set only by the proxy, a client could send it to see the item copy on a 404 (cosmetic).

## 6. Autonomous decisions

1. **Variant C kept, mechanism changed**: rewrite to an unmatched path plus a request header selecting the copy in the root `not-found.tsx`, because a rewrite with `{ status: 404 }` to an existing page stays 200 and a rewrite to its own missing path loops. Would change: a Next release that honours the status.
2. **Root `not-found.tsx` added** (generic „Nie ma takiej strony” for other signed-in unknown paths) as a side effect; DESIGN-GAP 7 copy.
3. **Transcript state at the limit** shows „Limit prób wyczerpany (3).”; under-limit states are `waiting` („W kolejce”), so the „Pobieranie zostanie ponowione” sentence is only the fallback.
4. **`formatWeekLabel` in `status/format.ts`** instead of a new file, to remove the duplicated regex.
5. **Manual-confirmation gate, commit message, next-phase prompt** decided in place: committed the planned set only, stopped after phase 5. Plan ticks and this handoff are in the docs commit (the code sha was needed).
