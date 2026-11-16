# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-implement portal-sources phase 4` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 4 (the `/sources` page, add form, remove dialog, nav entry, seam sweep) is implemented and committed (`9d6ba7b`); rows 4.1-4.3 ticked. The one thing the next agent must not get wrong: **Phase 5 specs must run with no `YOUTUBE_API_KEY` (channels disabled, `sources_channels=disabled`) and the seed must leave `data/sources.yaml` and its lock absent, so the first add/remove seeds from the root file; blog success adds stay in Vitest (no real network).**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, p1 `5bd3414`, p2 `f2abd2a`, p3 `107ad55`, p4 `9d6ba7b` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 18 (Phase 4: 4.4, 4.5 [reviewer], 4.6 [visual], 4.7-4.10 [human]; Phase 5: 5.1-5.3; earlier [reviewer]/[human]: 1.5, 1.6, 2.4, 3.4-3.8) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/sources/page.tsx` | server page, `requireSession` first (inside the Suspense body after `connection()`); list card + „Dodaj źródło” card; channels-unavailable note |
| `src/app/sources/add-source-form.tsx`, `remove-source.tsx`, `messages.ts` | client leaves over `addSourceAction`/`removeSourceAction` (`useActionState`, field `input`, one `role="status"` region); one Polish line per `SourceFormState.code` plus warnings; no `src/core` import |
| `src/components/reading-desk/confirm-delete.tsx` | kit `ConfirmDelete` (Radix `AlertDialog` from `radix-ui`), focus on „Anuluj”, error stays in the dialog; `note` prop; thrown Error message replaces the kit error line |
| `src/components/reading-desk/source-row.tsx` | the dashboard row extracted, `hideState`, trailing `action`; `src/app/dashboard/source-list.tsx` uses it |
| `src/core/status/sources.ts` | `readSourceStates(env)`: list from the effective store, health rows when readable (`statesKnown`), `channelsEnabled` = key presence; `toSourceState` exported from `status/dashboard.ts` |
| `nav.ts`, `app-shell.tsx`, `icons.tsx` | „Źródła” `/sources` with `ListIcon` |
| `AGENTS.md`, `deploy/README.md` (§§ 7, 13, 16, 17), `.env.example`, `change.md` (DESIGN-GAP 10), `follow-ups/review-fixes.md` | seam sweep |

## 3. Verification

| Command | Result |
|---|---|
| Break: `bg-blue-500` added to the add form | `scripts/ui-literals.test.ts` red (`src/app/sources/add-source-form.tsx:39: bg-blue-500`), restored, green. Meta-check: the scan reaches the new file under `src/app`, so it proves the rule covers it (observed) |
| Seam greps | no hand-joined `"sources.yaml"` outside `paths.ts` and the backup snapshot name; no `src/core` import in client files; `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh deploy/ops/ad-backup` exit 0 |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | 96 files / 2186 = baseline of phase 3 (no new test: the page is proved by Phase 5 and the visual gate) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` | 33 passed (baseline 33, no new spec) |
| Not run: shellcheck, `install-ops.test.sh` (no shell or ops file touched; runbook text only) | |
| Ports 3100-3103 | free |
| Lessons file | absent |
| Page rendered in a browser | no (visual gate row 4.6 is the orchestrator's); only build and typecheck prove it renders |

## 4. Next command

`/10x-e2e portal-sources phase 5` (Phase 5, `Driver: e2e`)

## 5. Open

- Phase 5 (e2e); rows 4.4, 4.5 [reviewer], 4.6 [visual], 4.7-4.10 [human] are not mine. DESIGN-GAP 10 in `change.md` lists the copy to accept.
- `ConfirmDelete` dialog width is `w-11/12 max-w-lg` (the kit's bracketed width is banned by `ui-literals`); follow-up 5.
- Add form keeps the typed value on a refusal and clears it only on `added` (controlled input; React resets uncontrolled fields after every action).
- `/sources` with an unreadable engine DB still lists the store (no state words, note below the list); with an invalid or missing store it shows `EngineState unavailable`.
- Follow-ups recorded in `follow-ups/review-fixes.md` (6 entries with `Trigger:`).

## 6. Autonomous decisions

- **Manual gate, dirty-paths, commit-message, exec-mode prompts**: implemented in this context, planned set only, proposed Polish subject, stop after the phase. Would change: none.
- **`readSourceStates` in a new `status/sources.ts`** (plan allowed either place) with `toSourceState` shared from `dashboard.ts`, so the page never depends on the engine DB opening. Rejected: reuse `readEngineStatus` (fails whole when the DB is unreadable).
- **`ConfirmDelete` takes `onConfirm` that rejects; a thrown message is shown, empty message keeps the kit line**: refusals (`not_listed`, `last_channel`, `busy`) get their own sentence, `failed`/`unavailable` use the kit copy. Would change: owner wants only the kit line.
- **Dialog trigger is `destructive` `sm` with 44 px min height**; theme prop dropped (class on `<html>`).
- **Removed-source note** in the dialog states collected items still reach the next digest (row 4.8).
- **`sources_channels` and key note**: the add card shows the channels-unavailable note whenever the key is absent; the form stays enabled for blogs.
- **Doc wording**: § 17 restore puts the snapshot `sources.yaml` at `root/data/sources.yaml`; § 13 carries the rollback note; § 16 gained a „Źródła w portalu” subsection.
