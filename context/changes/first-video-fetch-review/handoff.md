# Handoff — `first-video-fetch-review` (slice non-roadmap fix)

Written by the `/10x-research` step. `research.md` answers the seven review findings with code anchors, 4 live read-only Data API calls and offline checks; status `partial` only because a real zero-upload channel's playlist answer was not observable. The one thing the next agent must not get wrong: once paths are anchored to the repo root, `process.loadEnvFile` fills in `YOUTUBE_API_KEY` from the repo `.env` even though `childEnv` deletes it, so the `real entry point under tsx` tests must point the root override (`AI_DIGEST_ROOT` suggested) at their temp dir.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch-review`, cut from `main` at `e73e5a8` |
| Commits | 2 on top of `e73e5a8`: the `/10x-new` identity commit `9197187`, and this step's `docs(first-video-fetch-review): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit (three files staged by explicit path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/first-video-fetch-review/research.md` | Research: per-finding code path, API shape (observed / docs / unresolved), options with a recommendation, proof tests, migration stance (none), proposed 3 `tdd` phases |
| `context/changes/first-video-fetch-review/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/first-video-fetch-review/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch-review` |
| Live GETs (scratchpad script, key from `.env`, never printed; `NODE_USE_ENV_PROXY=1`) | `videos.list [real,bogus]` → 200, 1 item (real), `totalResults 1`; `videos.list [bogus]` → 200, `items: []`; `playlistItems.list` non-existent `UU…` → 404 `playlistNotFound`; recorded uploads page with `part=status` → 50/50 `public`, 0 placeholder titles, 0 missing `videoPublishedAt` |
| Offline checks (scratchpad, in-memory DB / temp dir) | `z.iso.datetime()` accepts `…Z`, rejects `garbage`/`""`/`+01:00`; `now - NaN > x` is `false`; `json_each` IN query works on SQLite 3.53.4; `UPDATE` on a missing id → `changes 0`; `process.loadEnvFile` keeps preset vars and fills unset ones |
| `metadata-guard.mjs inspect` / `mark-researched` | OK, `changed: true` |
| Lint / typecheck / Vitest / build | Not run: research-only step, no code changed. Baseline on `main` at `e73e5a8` (85 tests in 8 files) inherited, unverified |
| Nothing written to `data/` | Confirmed: every experiment used the scratchpad or `:memory:` |

## 4. Next command

`/10x-plan first-video-fetch-review`

## 5. Open

- Unresolved: how a real zero-upload channel's uploads playlist answers (`items: []` + `totalResults: 0`, or 404 `playlistNotFound`). Research recommends accepting only the first as "no uploads" in `listUploads` (`src/core/youtube/client.ts`) and keeping 404 loud; candidate `[human]` row.
- Not observed: a private/deleted placeholder entry in an uploads playlist; recommendation B for finding 1 (absent fresh id not stored, absent pending row deleted via a new `ItemStore` method) handles it either way.
- Plan decisions left open in `research.md` § Open Questions: whether "every looked-up id absent" fails the channel; the override variable name; whether `lookupLengths` signals absence by a `Map` miss or a third `Length` value.
- Tests that pin old behaviour and must change: `client.test.ts` "upcoming, live, PT0S and a missing id are unknown", "a 2xx with empty items from listUploads is empty_uploads, not an empty list"; `collect.test.ts` "a channel whose uploads come back empty is failed and keeps its existing rows".
- Out of scope, carried: a premiere stuck `upcoming` forever stays `pending` (FR-013 / PRD Open Question 4); a deleted pending row that reappears gets a new `seen_at` (note for S-05, follow-up "Digest membership and `pending` rows").
- Run Vitest with the Bash sandbox disabled (tsx IPC `listen EPERM` otherwise).

## 6. Autonomous decisions

- **Finding 1: option B (absent = not stored / pending row deleted), no migration.** Rejected: A (new `unavailable` status, table-rebuild migration) and C (age bound on pending). Why: B keeps premieres `pending` (Risk #2), is self-healing if `videos.list` wrongly drops ids (Risk #4), needs no schema change. Would change the answer: S-05/FR-014 needing a durable record of unavailable videos, or the maintainer wanting no repeat lookups for dead fresh ids.
- **Finding 2: accept only 2xx with `pageInfo.totalResults === 0` as "no uploads".** Rejected: any empty array as no news; 404 `playlistNotFound` as empty. Why: Risk #4 demands positive evidence; 404 is indistinguishable from a stale cached id. Would change the answer: a real empty channel observed answering 404 (then add a `videoCount` check).
- **Finding 3: `import.meta.url` anchor + env override read before `.env`.** Rejected: anchor alone (tests would hit the real `.env`/`data/`), `process.chdir`, cron `cd`. Would change the answer: the maintainer preferring a CLI flag over an env var.
- **Live calls made (4 GETs).** Allowed by the step prompt; needed `NODE_USE_ENV_PROXY=1` so Node used the sandbox proxy — a local transport setting, not a variation to get past a refusal (YouTube refused nothing). Would change the answer: nothing.
- **Phase shape: 3 phases, all `tdd`.** Rejected: 4 phases (one per finding group) as too fine for a small change; an `impl` driver, since every phase has a failing test that can lead. Would change the answer: the plan finding Phase 2 too large for one agent.
- **Status `partial`.** Why: one required fact (zero-upload channel) unobservable. Would change the answer: such a channel becoming known.
- **Lessons file.** Absent in the foundation folder; nothing applied.
