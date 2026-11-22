# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-new` step (run `2026-11-22-signal`). The change folder exists with `change.md` (status `new`):
scope, claim/repo/correction table, view binding, per-view test list, follow-up takes, split recommendation. The next
agent must not get wrong: Signal **colour tokens are already in `globals.css`** (signal-landing); this change is layout,
primitives and the remaining scale tokens — and every spec-asserted name/label stays unless the same phase updates the
spec.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | 1 on top of `b9bfae7`: `docs(signal-portal): change identity (autonomous run)` |
| pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | no `plan.md` yet |
| working tree | clean after the commit (`designs/` excluded via `.git/info/exclude`, `.claude/` ignored) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/signal-portal/change.md` | change identity: scope, hard keeps, package-claim table, view → route/component binding, tests per view, migration (none), follow-up takes, size/split recommendation, DESIGN-GAPs, autonomous decisions |
| `context/changes/signal-portal/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| local gate (lint/typecheck/unit/build/smoke/e2e) | not run — docs-only step, no code changed; baseline per contract `b9bfae7`: unit 167 files / 3185 tests, e2e 90 (inherited, unverified here) |
| E2E locator inventory | `grep` of `getBy*`/`locator` over `tests/e2e/*.spec.ts` + `auth.setup.ts` (observed this step; summarised in `change.md` § Tests) |

No deliberate break (no test written).

## 4. Next command

`/10x-research signal-portal`

## 5. Open

- **Split decision for the orchestrator**: `change.md` § Size and split recommends `signal-portal` (foundation +
  shell, Przegląd, Materiały, item detail + chat, E2E + docs) and a new `fix:signal-portal-settings` (Źródła,
  Ustawienia, prompts). Research should scope findings for both but mark which belong to (1).
- Research questions (anchored on symbols): count of `rounded-*`/`shadow-card` uses before remapping the radius scale
  (`globals.css` `@theme inline`); 800 px vs `md` 768 for the `AppShell` top bar; `readEngineStatus().counts.watch`
  vs `readItemList` with `verdict=watch&week=none` on the E2E seed; CSP/Caddy headers for `i.ytimg.com` images and the
  offline E2E fallback; `item-detail.tsx` two-column layout vs today; `PromptEditor` „Cofnij zmiany” and `VersionList`
  in `<details>` vs `settings.spec.ts`; dark `--border-strong` replacement value ≥3:1 on `--surface`; O4
  `html:has(.signal-landing)` guard.
- Follow-ups taken/left: table in `change.md` § Open follow-ups (sources:
  `context/archive/2026-11-22-signal-landing/follow-ups/review-fixes.md`, `context/archive/2026-11-14-portal-theme-refresh/change.md`,
  `context/archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md`).
- `[human]` still open from signal-landing: `context/foundation/autonomous-run.md` § 6 names the 2026-11-14 board.
- DESIGN-GAPs listed in `change.md` § DESIGN-GAPs (zero-count overview copy, production-only cards, state filter).

## 6. Autonomous decisions

See `change.md` § Autonomous decisions (9 entries, each with its reversal condition). In short:

1. Next step research (prompt-fixed). Would change: nothing.
2. Recommend a split into two changes. Would change: research showing Źródła + Ustawienia fit one phase.
3. Spec-asserted production copy wins over package copy. Would change: owner asking for the package wording.
4. No „Landing page” sidebar link. Would change: owner wanting it.
5. YouTube thumbnails in scope (`i.ytimg.com`, no-referrer, lazy, icon fallback). Would change: CSP or owner refusing
   third-party requests.
6. h1 stays the screen name. Would change: owner wanting the slogans.
7. No new routes (prompts stay anchors in `/settings`). Would change: owner asking for a prompts page.
8. „Na początek” overview list out of scope. Would change: owner asking.
9. Overview watch block links to `/items?verdict=watch&week=none`. Would change: research finding the populations
   differ.
