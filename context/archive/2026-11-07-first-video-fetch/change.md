---
change_id: first-video-fetch
title: First video fetch
status: archived
created: 2026-11-07
updated: 2026-11-07
archived_at: 2026-11-07T01:32:56Z
---

## Notes

<!-- Free-form notes for this change: links, ad-hoc context, decisions that don't belong in research/frame/plan. -->

Roadmap S-01, `first-video-fetch`, PRD FR-001 and FR-003. Outcome: the operator defines channels and filters in a config file and collects new videos with a manual command, without duplicates and without building a digest. Checked against `main` at `96ce583`, the code base is the untouched Next.js template.

### Roadmap claims against the repo

| Roadmap claim (`### S-01`, `## Baseline`) | Repo now | Correction |
|---|---|---|
| Outcome: channels and filters live in a config file | No `sources.yaml` and no loader. `.gitignore` does not ignore `sources.yaml`, so it would be tracked | None; still to build |
| Outcome: a manual command collects new videos, no duplicates, no digest | `package.json` scripts are `dev`, `build`, `start`, `lint`; no CLI entry, no `fetch` | None; still to build |
| PRD refs: FR-001, FR-003 | FR-001 also names blogs and FR-003 also names daily automatic runs. S-09 and S-07 carry those halves | **1.** S-01 delivers only YouTube channels plus filters from FR-001 and only the manual half of FR-003 |
| Prerequisites: none; parallel with F-01, F-02 | True: no code dependency, and neither F-01 nor F-02 has a change folder. But `## Streams` row A draws `F-01` → `S-01` | **2.** The `### S-01` block wins: F-01 does not gate this slice. The Streams chain is reading order only |
| Blockers: none | True | None |
| Unknown: where video length comes from; Block: no | Still open: nothing in the repo answers it. Plan §2 `items` has no duration column, while plan §3 `min_duration_sec` and the plan §5 line `24 min` both need one. PRD Open Question 3 is due at the first implementation stage | **3.** It does not block the start, but it must be settled inside this slice, and the data model must gain a duration field that plan §2 lacks |
| Risk: first engine without an application server | `src/core/` does not exist. Plan §2 lists modules directly under `src/`; plan §8.1, `AGENTS.md` and profile § 10 place the engine in `src/core/` | **4.** Engine modules go in `src/core/`, not `src/` |
| Risk: first data write | No database, no `data/` directory; `data/` is gitignored | None |
| Baseline, Frontend: partial, unused template in `src/app/` | True: `layout.tsx`, `page.tsx`, `globals.css`, `favicon.ico` | None |
| Baseline, Backend: absent; `package.json` holds only `next`, `react`, `react-dom` | True for `dependencies` | None |
| Baseline, Data: absent, arrives with the first stage that uses it | True | None |
| Baseline, Auth: absent, not needed | True | None |
| Baseline, Deploy / infra: absent, no `.github/` | True | None |
| Baseline, Observability: absent | True | None |

**Other plan-time facts this slice meets.** They are not roadmap claims, so they are not counted above.

| Source | Repo now | Consequence |
|---|---|---|
| Test plan §3 Phase 1: start from S-01, status `not started`; §4 Vitest 5.1.0 | `node_modules/.bin` has only `eslint`, `next`, `tsc`, `tsserver` | The slice installs Vitest; the run log requires at least one `tdd` phase. Risk #2 (lost or repeated items) is the one to prove here; the S-05 boundary comes later |
| Plan §7 step 1 dependency list (`tsx`, `rss-parser`, `better-sqlite3`, `zod`, `yaml`, `pino`) | None installed | The plan installs only what S-01 uses, not the whole list |
| Plan §2 `better-sqlite3` | `pnpm-workspace.yaml` `allowBuilds` lists only `sharp` and `unrs-resolver`, both `false`; local Node is v22.22.3; `package.json` has no `engines` | Research must check the native build under pnpm 12 against the alternatives |
| `AGENTS.md`: keep `.env.example` tracked | `.env.example` does not exist | Create it only if S-01 reads any env variable |
| `tech-stack.md`: `package_manager: npm` | `package.json` declares `pnpm@12.18.0` and the lockfile is `pnpm-lock.yaml` | Use pnpm; the document already says the manager is overridden at bootstrap |
| `AGENTS.md`: `src/core/` not created, no test runner | True today, false once this slice lands | `/10x-agents-md` or the plan refreshes those lines |
| Roadmap S-02 risk: a config format change affects `add-source` | No format exists yet | The format chosen here is a contract for S-02. Plan §3 resolves handles and caches them in `data/channels.json`; a hand-edited config needs that in S-01 too |

### Design binding (profile § 6)

No design-kit views, spec sections or copy keys bind this slice: profile § 6 lists none, because phase 1 has no UI. No `DESIGN-GAP` applies. Plan §5 digest copy belongs to S-05.

### Migration (profile § 4)

**Expected: yes, the first local schema.** Profile § 4 has provider `none` and says the local database arrives with S-01. There is no hosted instance and no migration rule yet. The plan must carry a `Profile change:` note that fills § 4 and § 2 (provider, probe, local reset, migrations directory and naming, post-migration command), mirrors them in `autonomous-run.env`, and removes `src/core` from the § 10 allow-list.

### Follow-ups triggered by this slice

None. `context/archive/` holds no archived slice, so `context/archive/*/follow-ups/review-fixes.md` matches nothing, and there is nothing to scope in.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research first-video-fetch`. Rejected: `/10x-plan`, the skill default and the roadmap's backlog note. Why: the step prompt fixes it, and the duration source and native SQLite build need evidence first. Would change the answer: nothing within this run; the prompt overrides the skill default.
- **Scope of FR-001 and FR-003.** Chosen: YouTube channels, filters and a manual command only. Rejected: fetching blogs or adding a daily schedule now. Why: S-09 and S-07 own those outcomes, and blogs follow a working video flow under FR-008. Would change the answer: the maintainer moving blogs earlier. Reserving a `blogs` key in the config format stays a plan decision.
- **Duration source.** Chosen: leave it open and route it to research, then decide at plan time. Rejected: picking a mechanism here, or waiting for the author, who owns the question in the roadmap. Why: there is no evidence in the repo, and Block: no allows the slice to start. Would change the answer: research finding that no free source exists, which would force a change to the `min_duration_sec` filter from FR-001 and needs a human.
- **Roadmap edits.** Chosen: record corrections here and leave `roadmap.md` unchanged. Rejected: editing it now. Why: `AGENTS.md` forbids hand-writing `context/foundation/`, and its skills own it. Would change the answer: `/10x-roadmap` being run, or a correction that changes another slice's order.
- **`change.md` shape.** Chosen: the skill's exact frontmatter and hint comment, plus the sections the step prompt requires. Rejected: moving them to a separate file. Why: the prompt names `change.md` as their home. Would change the answer: a `/10x-status` parser rejecting the extra sections.
- **Language.** Chosen: English for this file. Rejected: Polish, used in foundation documents. Why: the handoff schema and the schema-bound headings are English, and no rule fixes this for change artifacts. Would change the answer: the maintainer asking for Polish change artifacts.
- **Clipboard.** Chosen: skip the skill's copy of the next command. Rejected: running `pbcopy`. Why: nobody reads it in an unattended run, and it would overwrite the maintainer's clipboard. Would change the answer: an attended run.
