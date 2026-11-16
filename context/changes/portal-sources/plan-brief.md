# portal-sources — Plan Brief

> Full plan: `context/changes/portal-sources/plan.md`
> Research: `context/changes/portal-sources/research.md`

## What & Why

Roadmap S-06 (FR-010, FR-014, FR-015, FR-016): the owner adds and removes a channel or blog on a portal page, checked
on add; the next engine run uses it; the portal and the server command are the only writers; a deploy never touches
the list.

## Starting Point

Sources live in `<root>/sources.yaml`, hand-copied to the server; the portal mounts the root read-only (only
`root/data` writable), so it cannot write them. `add-source` exists (with follow-ups AS-4/5/10 open), there is no
remove, no SSRF guard on the feed check, and the nightly backup plus the installed publisher and home pull script
accept exactly the file name `sources.yaml`.

## Desired End State

`/sources` „Źródła” lists the sources with their state, adds one (guarded feed check or YouTube lookup) and removes one
through a confirm dialog. The portal action and the CLI (`add-source`, new `remove-source`) call the same operations,
writing `<root>/data/sources.yaml` under a short lock; every reader prefers that file and falls back to the root file.
Without the YouTube key in the portal, channels are refused with a visible reason and blogs work.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Store | YAML at `<root>/data/sources.yaml`, seed-on-first-write, resolver with root fallback | Writable for the portal already; no mount change, no new DB track | Research |
| Invalid data store | Error naming it, no fallback | Falling back would resurrect removed sources | Plan |
| Backup | Same snapshot name `sources.yaml`, effective content, `meta` `sources_store=` | Installed publisher and home pull script need no change | Research |
| Lost update | `O_EXCL` lock 30 s stale, 2 s wait, re-read + re-check | Closes AS-5 with portal + CLI writers | Research |
| SSRF | `node:http(s)` with connect-time `lookup` hook, ≤ 5 manual redirects | Checks the dialled address per hop, no new dependency, no rebinding window | Plan |
| Guard scope | CLI and portal (one operation) | FR-015 | Research |
| YouTube key | Not in `portal.env` by default; `sources_channels=` informational | Owner decision; code safe without it | Research / Plan |
| AS-4 | Add with visible warning | An unreachable old handle must not block every add | Plan |
| E2E success add | Vitest only | Guard refuses loopback fixtures; no real network in tests | Research |
| UI | `/sources` „Źródła”, kit `ConfirmDelete` copy, rest DESIGN-GAP | Board/kit have no sources screen | Research |

## Scope

**In scope:** resolver and readers; seed-on-write; backup effective copy; `addSource`/`removeSource`, lock, CLI
`remove-source`; AS-4/5/10 fixes; guarded fetch; Server Actions; readiness line; `portal: source_*` log events and the
`ad-ops` filter; `/sources` page, nav, confirm dialog; runbook/AGENTS seam sweep; E2E.

**Out of scope:** enable toggle, filters editing, `settings.db`, `channels.json` pruning, feed autodiscovery, collector
SSRF, holding back a removed source's items, backup script changes.

## Architecture / Approach

`paths.ts` `resolveSources` → readers (`fetch`, dashboard, items, backup). `src/core/sources/operations.ts`
(`addSource`, `removeSource`) → checks outside the lock → `withSourcesLock` → re-read → edit → `writeFileAtomic` to
`data/sources.yaml`. CLI printers and Server Actions (`requireSession` first) sit over the operations; the add's feed
check uses `createGuardedFetch`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store resolver + backup (tdd) | data store, readers, seed-on-write, backup compat tests | breaking the installed backup chain |
| 2. Operations + CLI (tdd) | add/remove results, lock, AS-4/5/10, `remove-source` | lost update between writers |
| 3. Server surface (tdd, full e2e) | SSRF guard, actions, readiness line, log events, local hygiene | SSRF via redirect/DNS; readiness flipping |
| 4. Page + seam sweep (impl, full e2e) | `/sources`, form, dialog, nav, docs, follow-ups | invented copy; nav at 400 px |
| 5. E2E (e2e) | refusals, removal, store location, anon boundary | specs disturbing other specs' seed |

**Prerequisites:** S-02 and F-02 shipped (true); branch `feat/portal-sources`.
**Estimated effort:** ~5 sessions, one per phase.

## Open Risks & Assumptions

- Portal uid write access to the server's `root/data` is inferred; the first production add confirms it.
- Rollback: previous image reads only the root file; edits reappear on roll-forward (runbook note).
- `[human]`: key in `portal.env`, DESIGN-GAP copy, removed items in the next digest, PRD reading of the one-time switch,
  reinstall for the log filter, first production add/remove.

## Success Criteria (Summary)

- The owner adds a blog and removes a source in the portal; the next daily run uses the list.
- The cron engine works with either file; backups and pulls stay ok with no server reinstall.
- No add can reach a private address; no test touches `data/`, the network or YouTube.
