# Handoff — `demo-account` (slice S-10)

Written by the `/10x-implement demo-account phase 4` step of run `2026-12-04-audit-batch`: phase 4 (read-only views with server-side redaction) is committed (`5733b3de`) with no split. Do not get wrong: **a demo session now reaches `/`, `/sources`, `/settings`, `/guests`, `/items` and `/items/<id>` (the door itself still ships closed, `PORTAL_DEMO` unset); the redaction lives only in the server builders, so a later edit that adds a field to a demo type or passes `"owner"` into a builder leaks it; `requireOwner`, `routeSession` and every owner Server Action are untouched.**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, `01861bd2` (p1), `da15c41c` (p2), `a4901c8d` (p3), `5733b3de` `feat(demo-account): widoki tylko do odczytu z redakcją po stronie serwera (p4)`, then this handoff/plan-tick commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 27 (`grep -c '^- \[ \]' plan.md`): rows 4.1–4.7 ticked with `5733b3de`; 4.8 is [visual], 4.9 [reviewer]; 1.5, 3.9 still open |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/components/reading-desk/demo-strip.tsx`, `read-only-note.tsx` | new: `DemoStrip` (kit `.demo-strip`, DESIGN-GAP 3), `ReadOnlyNote` („W demo tylko podgląd”, kit `.callout`, DESIGN-GAP 4), `DisabledDelete` (inert „Usuń”) |
| `src/components/reading-desk/nav.ts` | `navLinks("demo")` = the owner's five links; `AppShell` unchanged (F1) |
| `src/core/portal/gate.ts`, `src/proxy.ts`, `src/app/login/actions.ts` | `demoRedirect` only `/items/<id>/share` → `/items/<id>`; `/login` for demo → `/`; confirm lands a demo on `next` (default `/`), a guest still on `/items` |
| `src/core/status/usage.ts` | `DemoUsageStatus`, `redactUsage` (field by field, no cost field in the type, `demo: true`) |
| `src/app/page.tsx`, `dashboard/usage-card.tsx`, `manual-wire.ts` (`toDemoWire`), `manual-run.tsx` (`readOnly`), `dashboard-view.tsx` | dashboard: `requireViewer`, redacted usage and manual wire (no log), strip, read-only leaf with no poll |
| `src/app/sources/{page,sources-view,add-source-form}.tsx` | viewer page, `readOnly` add form and `DisabledDelete` |
| `src/app/settings/{page,settings-props,types,demo-sections,settings-layout,settings-sections,filters-form,model-form,pool-form,remove-subscriber,subscribers-section}.tsx\|ts` | `settingsProps(env, log, now, "demo")` returns `DemoSettingsPageView` (example recipients, `DemoPromptView` with no text/candidates/versions, `DemoPoolView` with no USD); `DemoSettingsSections` (server) + `DemoRecipients`, `DemoPrompt`; `SettingsLayout` extracted (owner markup byte-identical, snapshot test) |
| `src/app/guests/{page,guests-view,guests-props,guest-actions,invite-form}.tsx\|ts` | `guestsProps(env, now, "demo")` never opens the store: `DEMO_GUEST_ROWS` (two `@przyklad.pl` rows, `example: true`, „przykład” `TagChip`), disabled actions and invite form |
| `src/app/items/page.tsx`, `items/[id]/{page,reader-chat,example-chat}.tsx\|ts` | strip on both reader pages; `chatForRole(role, build, example)` demo branch returns `ExampleChat` and never calls the builder that reads `chat.db` |
| `src/app/role-guard-scan.test.ts` | `VIEWER_PAGES` = `page.tsx`, `sources/page.tsx`, `settings/page.tsx`, `guests/page.tsx`; real tree must count exactly 4 viewer pages |
| tests | `*.demo-props.test.ts` beside `settings-props`, `guests-props`, dashboard (usage + manual wire), `reader-chat`; `src/app/shell/read-only-leaves.test.ts`, `demo-views.test.ts`, `owner-markup.test.ts` (+ snapshot written against the pre-phase code); `gate.test.ts`, `proxy.test.ts`, `nav-role.test.ts`, `login/actions.test.ts` updated |
| `context/changes/demo-account/plan.md`, `handoff.md` | rows ticked with the sha; this file |

## 3. Verification

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run` (sandbox off) | 264 files / 5351 tests green (phase 3 baseline 257 / 5287: +7 files, +64 tests) |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean (Prettier `--write` applied to new files) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok; `portal-local: ok` |
| `CI=true pnpm exec playwright test` | 145 passed (baseline 145, +0: the demo browser journeys are phase 6), 2.8 min, no retry, no flaky; no server left running |
| Owner markup unchanged (row 4.2 second half) | `owner-markup.test.ts` snapshots were generated with `git stash` on the pre-phase code (8 written) and pass against the new code: filters, pool, subscribers, add-source, invite, row actions, manual run, usage card |
| Break 1: `settingsProps` ignores the role (demo gets the owner view) | RED: `expected … not to contain 'secret-recipient@firma.test'`, the address-only-`@przyklad.pl` row and the demo-shape row. Restored |
| Break 2: the stored recipient text added to the demo props (a client hiding it by CSS would do the same) | RED on the same serialisation rows: the value is still in the props, which is the point (hiding is not redaction). Restored |
| Break 3: `requireViewer()` dropped from `src/app/sources/page.tsx` | RED: `app/sources/page.tsx: viewer page without requireViewer()` on the real tree and the viewer-page floor. Restored, suites green |
| Meta-check | breaks 1–2 prove the builder is the seam and the test reads serialised props, not the DOM; break 3 proves the scan covers the real tree. Not proven by tests: that the Next RSC payload carries exactly these props (it does by construction: the page passes them to the view), and the browser-level absence is phase 6 |

## 4. Next command

`/10x-implement demo-account phase 5`

## 5. Open

- Row 4.8 is [visual]: demo views at 1280 and ~400 px, dark and light (strip, usage card, manual-run card, sources, every settings section, guests rows, item page example chat) and the owner's same pages unchanged. Row 4.9 is [reviewer] (no private value decided in a client component; `usage-imports.test.ts`, `manual-imports.test.ts` green). Rows 1.5 and 3.9 still open; 1.7, 1.8, 2.8 are [reviewer].
- DESIGN-GAP (new copy, owner accepts): strip label and description (3), `ReadOnlyNote` treatment (4), prompt descriptions and „dostępne we własnej instancji” (5, `PROMPT_DESCRIPTION` in `demo-sections.tsx`), „przykład” on recipients and guest rows (6, 9), example chat question, answer and callout (7, `example-chat.tsx`), the demo week tile „streszczenia” in place of the cost tile (`usage-card.tsx`).
- Carried from earlier phases: consent notice and `PORTAL_DEMO=1` (rows 5.14), backup of `demo.db` (5.15); phase 5 writes `follow-ups/review-fixes.md`.
- Carried: `settingsProps` for demo still calls `readSettingsState`, which loads version texts into server memory; none reaches the props (tested), but the plan's „never reads a prompt body” is met at the props boundary, not at the store read. A future cheaper reader would close it.
- Carried: the demo dashboard still shows plan percentages, run summaries and source names (public, D12); the item list for a demo is the owner's real list.

## 6. Autonomous decisions

1. **No split**: all five pages shipped in one commit; each page is opened (`requireViewer`) in the same commit as its redacted props. Changes if: a reviewer wants the half-split of Known risks recorded retroactively.
2. **`readOnly` on seven leaves, not thirteen** (ADAPT): `AddSourceForm`, `InviteForm`, `GuestActions`, `FiltersForm`, `ModelForm`, `PoolForm`, `RemoveSubscriber`, `ManualRun` take `readOnly`; `PromptEditor`, `VersionList`, `PreviewPane` and `RecipientsForm` are not given it, because the demo view of those sections is a different shape (`DemoPromptView`, `DemoRecipientsView`) rendered by the server components `DemoPrompt` and `DemoRecipients` with disabled controls. The plan's contract for those four assumed a text to show; the redaction rule is stronger without it (no editor ever receives a prompt). „Usuń” is `DisabledDelete` at the call site, `ConfirmDelete` unchanged. Changes if: the owner wants the real editor chrome in the demo.
3. **Prompt character count dropped from `DemoPromptView`**: the plan lists „character count” and also „never reads a prompt body”; the second wins (a count needs the body). The card shows the model, version count, newest save date and the max length. `[human-review]` (copy decision, cheap to add). Changes if: the owner wants the count (read the length only on the server).
4. **Demo week tile**: with no cost the week tile reads „Tydzień Wnn: streszczenia”, `n/m` and a plain detail, instead of vanishing (DESIGN-GAP, `usage-card.tsx`).
5. **Strip placement**: dashboard, sources, settings and guests draw `DemoStrip` as the first element of their guarded component; the two reader pages draw it inside their `AppShell` (the shell is already after the guard there). On the four owner pages the strip therefore sits under the static heading block, not above it (F1 consequence).
6. **`settingsProps` overloads** (`"demo"` returns `DemoSettingsPageView`, default owner unchanged) rather than a second exported builder, so the plan's break „pass `owner` instead of the role” is the literal one-token break; the page passes the literal `"demo"` only inside its `role === "demo"` branch.
7. **Owner byte-identity proven by snapshot** generated on the pre-phase tree (`git stash`), not by eye; the snapshot file is committed and fails on any later owner-markup drift (an intended change updates it).
8. **`/login` for demo → `/`; confirm default `/`** (plan: demo lands on `next`, default `/`); the phase 2 test that expected `/items` was updated, the guest rows are unchanged.
9. **Commit message**: `feat` with the plan's title; no push; rows 4.1–4.7 carry `5733b3de`, written in the handoff commit.
