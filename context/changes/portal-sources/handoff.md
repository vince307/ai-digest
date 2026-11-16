# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-tdd portal-sources phase 2` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 2 (shared
`addSource`/`removeSource`, lock, `remove-source` CLI, AS-4/5/10) is implemented test-first and committed (`f2abd2a`);
rows 2.1-2.3 ticked. The one thing the next agent must not get wrong: **`SourceOpsDeps.feedFetch` is plain `fetch` today;
Phase 3 must pass the guarded fetch there, and the portal calls the same `addSource`/`removeSource` (never a copy).**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, p1 `5bd3414`, p2 `f2abd2a` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 24 (row 2.4 is [reviewer]; 1.5, 1.6 [reviewer]; Phases 3-5 untouched) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/sources/operations.ts` | `addSource`, `removeSource`, `AddResult`, `RemoveResult`, `SourceOpsDeps` (`lock?` option for tests); the only store writer |
| `src/core/sources/lock.ts` | `withSourcesLock` (`data/sources.yaml.lock`, `wx`, stale 30 s removed once, 2 s wait, `"busy"`) |
| `src/core/config/write-sources.ts` | `removeSourceEntry`, `SourceEditError` (`not_listed`, `last_channel`, `invalid`, `invalid_entry`); `addSourceEntry` now throws it |
| `src/core/config/sources.ts` | `parseSources` names the file on a YAML syntax error (was unnamed) |
| `src/core/run-add-source.ts` | printer over `addSource`; warnings on stderr; `Error:` (never `Refused:`) for temporary/busy/failed |
| `src/core/run-remove-source.ts`, `cli.ts`, `package.json` | `remove-source` command (lazy), script, usage string |
| tests | `sources/operations.test.ts`, `sources/lock.test.ts`, `config/write-sources.test.ts` (`removeSourceEntry`), `run-remove-source.test.ts`, `run-add-source.test.ts` (AS-4 wording, entry point), `run-fetch.test.ts` (YAML-syntax data file, no fallback) |
| `plan.md`, `change.md` | rows 2.1-2.3 ticked; follow-ups 7 and 8 marked closed |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs: `removeSourceEntry` returns text, lock runs fn, operations return `failed`) | `AssertionError: expected [ { handle: '@a' }, { handle: '@B' } ] to deeply equal [ { handle: '@a' } ]`; `expected true to be 'busy'` (lock); `expected { status: 'failed', detail: 'stub' } to deeply equal { status: 'added', kind: 'blog', …(2) }`; `expected 'YAMLParseError: Flow sequence…' to contain '<data path>'` (runFetch YAML-syntax case, a real gap: the parser error did not name the file) (observed, 42 red) |
| GREEN | `src/core` 75 files / 1301 tests (observed) |
| Break: no re-read under lock | 3 red (both AS-5 cases, AS-10). Meta-check: the fake feed writes the store between the check and the lock, so it proves the re-read, not the lock alone (observed, restored) |
| Break: edit throw as `refused` | 1 red (AS-10 case) (observed, restored) |
| Break: incomplete flag dropped | first attempt stayed GREEN because the under-lock recheck re-raised the flag (reported); recheck now skips handles already checked, break re-run: AS-4 case red (observed, restored) |
| Break: resolver falls back when the data file is not YAML | `runFetch` YAML-syntax case red (plus AS-10) (observed, restored) |
| `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh` | exit 0 |
| `rg writeFileAtomic src/core` (non-test) | store written only in `sources/operations.ts` |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | baseline 90 files / 2018 + 3 files / + 42 tests = 93 / 2060 (observed) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| e2e | skipped: plan says `Full e2e in phase gate: no` |
| Lessons file | absent |

## 4. Next command

`/10x-tdd portal-sources phase 3` (Phase 3, `Driver: tdd`)

## 5. Open

- Phases 3-5 as in the plan (3 tdd e2e yes; 4 impl; 5 e2e).
- Rows 1.5, 1.6, 2.4 are [reviewer]; [human] rows 3.6-3.8, 4.7-4.10 unchanged.
- `AddResult.added` gained an optional `channelId` (to keep the CLI line `Added <handle> (channel <id>)`); Phase 3 may ignore it.
- `removeSource` answers refusals before taking the lock (so a refusal creates no `data/`); the in-lock re-check repeats them.
- `addSource` cache write and `no_videos` warning happen after the lock is released.
- Follow-ups still to record in `follow-ups/review-fixes.md` (plan "out of scope"): channels.json not pruned on remove, feed autodiscovery re-deferred, no SSRF guard on collector fetches.

## 6. Autonomous decisions

- **Manual gate, unrelated-dirty-paths, commit-message prompts**: planned set only, proposed Polish subject, stop after the phase. Would change: none.
- **`SourceEditError` gained `invalid_entry`** (result fails the schema after an add: a bad handle) so a user-invalid entry stays `refused: invalid_input` while any other edit throw is `failed` (AS-10). Would change: a plan that wants the schema failure `failed`.
- **`parseSources` wraps YAML syntax errors as `Invalid <label>: …`** so `fetch` names the data file; the fixed failure word stays `invalid`. Would change: a consumer depending on the raw `YAMLParseError` text.
- **AS-4 CLI output**: the old per-handle warning became one fixed line (`duplicate check incomplete`), because results carry fixed words only; the existing test was updated. Would change: owner wants the handle named (needs a detail field).
- **Channel handle duplicate stays after the lookup** (keeps the existing cache-refresh behaviour and test); blog duplicates are checked before any network.
