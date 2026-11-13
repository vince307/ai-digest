# Handoff — `item-browse-and-page` (slice S-03)

The `/10x-plan` step of run `2026-11-13-obsfix3-s02` wrote `plan.md` (six phases, `## Progress` with 45 unchecked rows)
and `plan-brief.md`, set `change.md` to `planned` and the roadmap row S-03 to `planning`. The next agent must not get
two things wrong:
- **Phase 1's parity test is written and green on the unmodified `DigestStore.eligible` first**, then the extraction
  keeps it green; the deliberate break must go red through `eligible`.
- **The 404 placement in Phase 5 is decided by building, not assumed**: variant A (existence read before Suspense)
  only if `pnpm build` passes and an authenticated probe shows `404`; otherwise variant B, written into the plan.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `b7d0a31`, `4959861`, `16307a3`, `dcd733a`, and this plan commit `docs(item-browse-and-page): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-browse-and-page/plan.md` | Six phases with `Driver:` / `Driver why:` / `Full e2e in phase gate:` lines, Critical Implementation Details, 20 Autonomous decisions, `## Progress` (45 rows) |
| `context/changes/item-browse-and-page/plan-brief.md` | Two-page brief: key decisions, phases at a glance, risks |
| `context/changes/item-browse-and-page/change.md` | Frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-03 `proposed` → `planning` (At a glance row and item body) |
| `context/changes/item-browse-and-page/handoff.md` | This file |

## 3. Verification

Docs-only step: no product code changed, so the local gate was not run.

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-browse-and-page` |
| Success Criteria bullets vs Progress rows per phase (awk count) | 6/6, 8/8, 7/7, 5/5, 12/12, 7/7 — one to one |
| `metadata-guard.mjs inspect` then `mark-planned` | `changed: true` |
| `scripts/ci-local.sh --log cb377f6cba6c6f7a3cd0fc24501b2b27938c8f96 gate` (sandbox disabled) | `Test Files  73 passed (73)`, `✓ Compiled successfully` — cited by row 6.6 |
| same, `image` / `ops-check` | `PASS: portal reads the idle engine database read-only (user_version 8, write refused)`, `ALL PASSED` / `PASS: systemd units installed and verified` |
| Next docs read | `03-file-conventions/loading.md` § Status codes: with Cache Components the shell starts the response with a 200 — basis of the variant A/B rule |
| Lessons file in the foundation folder | absent; none applied |

Nothing was broken on purpose in this step (no test or code changed).

## 4. Next command

`/10x-plan-review item-browse-and-page`

## 5. Open

- **Manual rows (human checklist after ship):** 5.9 DESIGN-GAP copy 1–8 together with S-02 row 5.10; 5.10 deviations
  (text filter without transcripts, no player/thumbnails, tag filter, waiting under „Bez werdyktu”, digest week, 404
  variant); 5.11 server timing after deploy; 6.7 `/10x-test-plan --refresh` for `items-browse-matches-engine`,
  `items-only-after-login`.
- **Visual row 5.8** names every state (list: unfiltered, no match, zero items, „Bez werdyktu”; detail: ready video,
  partial post, no transcript, summary failure, not-found; plus unavailable and pager) at 1280 and ~400 px against
  `ItemsSketch`.
- **Reviewer (CI at ship) row 6.6** cites log lines seen in the `cb377f6…` gate and image logs.
- **Risks carried:** 404 status under `cacheComponents` (plan § Phase 5 `404 placement`); VPS cold-cache timing;
  `eligible` parity (`classifyVideo`/`classifyPost` in `src/core/db/digests.ts`); seed `source_id` change in
  `tests/e2e/support/engine-seed.ts` `seedEngineRoot` must keep the dashboard specs green.
- **Follow-ups** to be filed in Phase 5 (`follow-ups/review-fixes.md`): transcript full-text search, thumbnails/embed,
  SQL-side fold, test-plan risks. S-02 follow-up #7 is closed in Phase 1.

## 6. Autonomous decisions

The full list (20 items, chosen / rejected / why / what would change) is in `plan.md` § Autonomous decisions. The ones
a reviewer should check first:
1. **Six phases, research's split kept, seed moved into P3.** Rejected merging P3+P4 (about seven new UI pieces for one
   agent). Would change: an implementer finishing P3 well inside budget.
2. **Text filter without transcript/post text** — against the literal PRD FR-003 „tekst”; `[human]` 5.10 (a). Would
   change: the owner asking for full-text search, or more than 5 000 accepted items.
3. **No player or thumbnails** — against the kit's „compact 16:9 player”; `[human]` 5.10 (b). Would change: the owner
   accepting third-party requests.
4. **404 variant A first, variant B recorded fallback** — B is against the step prompt's "proven by an E2E 404 status";
   `[human]` 5.10 (f). Would change: the build accepting the pre-Suspense read.
5. **English URL params** (`q`, `source`, `verdict`, `week`, `tag`, `page`), rejecting research's `?strona=`. Would
   change: the owner wanting Polish URLs.
6. **Tag filter in; waiting items under „Bez werdyktu”; invalid summary shown as summary-failed; verdict only from a
   validated summary JSON.** Would change: owner answers on rows 5.9/5.10.
7. **No `AskUserQuestion`**: complexity HIGH, zero questions — research and the step prompt settled every product
   choice (contract rule 1); the phase-structure approval was taken as the recommended option.
8. **Roadmap S-03 → `planning`** committed with the plan (step prompt).
