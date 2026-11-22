# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-plan-review` step (run `2026-11-22-signal`). The plan is reviewed (VERDICT: PROCEED) and fixed in
place; implementation starts with Phase 1. The next agent must not get wrong: P1 takes the 16 before shots before its
first edit, and every phase — including P2 (tdd) now — runs the full E2E in its gate (`Full e2e in phase gate: yes`).

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | 4 on top of `b9bfae7`: change identity, research, plan, `docs(signal-portal): plan review` (this step) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/signal-portal/reviews/plan-review.md` | the review: 1 critical, 4 warnings, 4 observations, all triaged; ends `VERDICT: PROCEED` |
| `context/changes/signal-portal/plan.md` | fixes: P2 full E2E (F1), P3/P4 deliberate breaks that really go red (F2, F3), `itemsHref(Partial<ItemQuery>, …)` + row 2.4 (F4), Critical Implementation Details on `<img>` / `set-state-in-effect` lint, untitled filter panel, bracket-free nav marker (F5, F6, F8), new `## Known risks (plan review)` (F7, F9); Progress rows 2.3, 2.4, 3.2, 4.2 reworded, count unchanged |
| `context/changes/signal-portal/change.md` | status `planned` → `plan_reviewed` |
| `context/changes/signal-portal/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| spec surface read | `auth.setup.ts`, `seed.spec.ts`, `items.spec.ts`, `run-and-source-status.spec.ts`, `theme.spec.ts`, `portal-sources.spec.ts`, item-page/item-chat/usage greps — every asserted role/name/text kept by the plan's contracts (details in the review's Grounding) |
| code read | `app-shell.tsx`, `nav.ts`, `theme-toggle.tsx`, `item-row.tsx`, `pager.tsx`, `filters.tsx`, `queue-sentences.tsx`, `run-summary.tsx`, `primitives.tsx`, `verdict-badge.tsx`, `landing-header.tsx`, `ui-literals.test.ts` `EXCEPTIONS`, `globals.css` tokens, `eslint.config.mjs`, `vitest.config.ts` |
| `grep -c '^- \[ \]' plan.md` | 32 (unchanged) |
| `grep -n "Full e2e in phase gate" plan.md` | 6 lines, all `yes` |
| local gate | not run — docs-only step; baseline per contract `b9bfae7` (unit 167 files / 3185 tests, e2e 90) inherited, unverified here |

No deliberate break (no test written).

## 4. Next command

`/10x-implement signal-portal phase 1`

## 5. Open

- Manual rows (human checklist): 1.6 owner accepts F2 `#6f6585`; 3.5 owner accepts the 0-watch line and „Aktywne
  źródła”; 4.5 owner accepts thumbnails (`i.ytimg.com` from the browser); 6.6 owner accepts the portal look;
  `[visual]` rows 1.5, 3.4, 4.4, 5.4; `[reviewer]` rows 2.4, 5.5, 5.6 (CI at ship), 6.5.
- Risk (plan `## Known risks (plan review)`): `theme.spec.ts` reaches the switch in ≤10 Tabs; after P1 = 7 (skip link,
  brand, four nav links, switch) — no extra focusable before `ThemeToggle` in `AppShell`.
- Risk: P1 is broad (≈20 files + before shots); `NEEDS_CONTINUATION` rather than cutting it.
- Risk: P6 count row may not tell `week=none` from the archive-wide link on this seed (meta-check records it).
- DESIGN-GAPs planned: `WATCH_EMPTY` in `src/app/dashboard/watch-copy.ts`; production-only `ManualRun`/`UsageCard`
  panels; processing-state filter options and „Na początek” (follow-ups, P5).
- Still `[human]` from signal-landing: `context/foundation/autonomous-run.md` § 6 names the 2026-11-14 board.
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Claims verified inline against the code, no sub-agent (skill Step 3). Why: a fixed list of specs and components
   from the step prompt; direct reads gave the evidence. Would change: a claim needing a repo-wide caller sweep.
2. P2 gate flipped to full E2E (F1) instead of moving the `Pager` swap to P4. Why: one-line fix, keeps the helper and
   its first caller in the same phase. Would change: E2E cost making a tdd phase too slow → move the swap to P4.
3. `ItemThumb` stays a plain `<img>` with a reasoned lint disable, not `next/image` (F5). Why: `next/image` would need
   `images.remotePatterns` and route the third-party image through our server. Would change: a CSP or the owner
   preferring a server proxy.
4. P1 not split (F9). Why: class swaps over existing guards, 0 new components. Would change: the P1 agent returning
   `NEEDS_CONTINUATION` twice.
5. Skill's interactive triage replaced by in-place fixes (contract rule 1): CRITICAL/WARNING fixed, OBSERVATIONs fixed
   in text or recorded as known risks.
