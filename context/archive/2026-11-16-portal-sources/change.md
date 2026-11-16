---
change_id: portal-sources
title: Dodawanie i usuwanie źródeł formularzem w portalu
status: archived
created: 2026-11-16
updated: 2026-11-16
archived_at: 2026-11-16T02:14:52Z
---

## Notes

Roadmap slice **S-06 `portal-sources`** (run `2026-11-15-obsfix4-s04-s06-s05`, third of four slices), branch
`feat/portal-sources`, cut from `main` at `c538ca8` (merge of PR #78, `item-chat`). Outcome (roadmap, verbatim):
„Właściciel może dodać i usunąć źródło (kanał lub blog) formularzem ze sprawdzeniem przy dodaniu; następny przebieg
silnika go używa, portal jest jedynym źródłem prawdy o źródłach (obok komendy na serwerze), a wdrożenie nigdy ich nie
nadpisuje.”

PRD (`context/foundation/prd-v2.md`): FR-010 (must-have; add and remove a channel or blog by form, checked on add; the
next engine run uses it; after the switch the portal is the only source of truth beside the server command, and a
deploy never overwrites sources), FR-014 (the engine reads portal-changed settings on every run, also with the portal
down), FR-015 (the portal calls the same engine operation as the CLI; the CLI stays the emergency entry), FR-016 (data
survives every change), Constraints → Kompatybilność danych („Źródła przechodzą z pliku w repo do portalu
jednorazowo; po przejściu wdrożenie nigdy ich nie nadpisuje”, forward-only, previous image tolerates it), Access
Control (everything behind the session; Server Actions call `requireSession`, `AGENTS.md` § Phase 2 web app).

### Roadmap claims checked against the repo now

| Roadmap claim (plan-time) | Repo now (2026-11-16, `c538ca8`) | Correction |
|---|---|---|
| Prerequisite S-02 done („żeby od razu było widać stan nowego źródła”) | Dashboard card „Źródła” (`src/app/dashboard/source-list.tsx` `SourceList`) over `src/core/status/dashboard.ts`, which reads `loadSources(join(root, "sources.yaml"))` read-only and joins `source_health` (migration 0008); a source never fetched shows „Jeszcze nie sprawdzono” (`never`) | holds; the reader is hard-wired to `<root>/sources.yaml`, so wherever sources move, `dashboard.ts` must follow |
| Prerequisite F-02 done | `pnpm run backup` (`src/core/run-backup.ts`) copies `<root>/sources.yaml` and **fails** (`InputError`) when it is absent; the wrapper's `publish_backup` requires `sources.yaml` in the snapshot; the home pull script `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` whitelists exactly `data/(ai-digest|chat)\.db`, `sources\.yaml`, `meta`, `digest/…`. Restore drill row 5.14 closed 2026-11-14; § 17 timers enabled 2026-11-14 (maintainer notes, not verified from the repo) | holds today; **any new location or new file for sources breaks the backup chain in three places** (engine, wrapper, home script) and the home script is copied to the device by hand ([human], as for `chat.db` in S-04) |
| „jednorazowe przejście z pliku w repo” (the repo file is production config) | Production already reads its **own** copy: `/opt/ai-digest/root/sources.yaml`, copied once by hand at install (`deploy/README.md` § 7, `scp` + `install -o 1000`); `ad-deploy-root` never touches `root/`; the image does not bake `sources.yaml` in (only `scripts/image-smoke.sh` mounts the repo file) | the repo file is **already** not production config and a deploy **already** never overwrites it. What is left of „the switch”: the portal gains write access to the server copy (or a new store seeded once from it), and the repo `sources.yaml` becomes dev/test only (comment + docs) |
| „portal jest jedynym źródłem prawdy (obok komendy na serwerze)” — the portal can write sources | The portal container mounts the engine root **read-only** (`-v "$APP_DIR/root:/srv/engine:ro"`), only `root/data` read-write on top (`deploy/systemd/ai-digest-run.sh` `mode_portal`, `PORTAL_FLAGS` `AI_DIGEST_ENGINE_ROOT=/srv/engine`; `src/core/status/engine-root.ts` `engineRoot`); the portal's only write in `root/data` is `chat.db` (runbook § 16 step 5) | **the portal cannot write `<root>/sources.yaml` at all today.** Research must pick the store: under `root/data` (file or DB, writable already) or a mount change (wrapper → server reinstall, [human]). A single-file rw bind mount breaks the atomic rename of `writeFileAtomic` (rename onto a mount point fails) |
| „komenda na serwerze” stays a second entry | `pnpm run add-source <url>` exists (`src/core/run-add-source.ts` `runAddSource`); **there is no remove command**; `ssh ad-ops` allowlist is `status`, `runs`, `probe-transcripts` only, so „on the server” means the maintainer's own `docker run … add-source` as root | FR-015 needs a `remove-source` engine operation + CLI command in this slice (the portal's „Usuń” calls it); `add-source` must be split into a reusable operation (today it prints lines and returns an exit code) |
| „ze sprawdzeniem przy dodaniu” works from the portal | Blogs: `checkFeed` (`src/core/blogs/feed-check.ts`) needs network only. Channels: `runAddSource` needs `YOUTUBE_API_KEY` (`lookupChannel`, alias check over every handle, `data/channels.json` cache); the portal container reads only `portal.env`, which by design has **no** `YOUTUBE_API_KEY` (runbook § 7, § 16 step 5) | adding a **channel** from the portal cannot be checked in production until the key is in `portal.env` — a [human] server step + owner decision (widens the portal's blast radius: key leak / quota). Blogs work without it |
| „następny przebieg silnika go używa” | `fetch` loads sources once at start (`src/core/run-fetch.ts` `loadSources`), then records `source_health` and prunes sources no longer listed | holds for any store the engine reads at run start; the engine (timer, no portal) must read the new store first — FR-014 |
| Parallel with S-04, S-05, S-08 | S-04 shipped (`c538ca8`); S-05 is the next slice of this run (serial); S-08 parked as draft #72 | serial; both S-06 and S-08 add nav entries and portal writes |
| S-07 / S-09 depend on „przejście ustawień do bazy” | filters live in the same `sources.yaml` (`filters.min_duration_sec`, `max_age_days`, schema `src/core/config/sources.ts`) | the store chosen here is the one S-07 extends (filters, prompts with history, model) and S-09 (recipients); the choice should not paint S-07 into a corner, but S-06 moves **sources only** |

### Design sources this slice binds (profile § 6)

- **Board** (owner decision 2026-11-14, https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`: tokens, sidebar shell (`AppShell`, `nav.ts`
  `NAV_LINKS`), `Card`, `SourceAvatar`, controls (`src/components/ui/button.tsx`, `input.tsx`). The board has **no
  sources or settings screen** (it covers Przegląd and Materiały).
- **Kit (history, screens/copy only):** `designs/docs/SCREENS.md` nav line „AI Digest | Przegląd Materiały Digesty
  Udostępnione Ustawienia” (a sources screen under „Ustawienia”, route `/settings` in the sketch
  `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` section „Komponenty uzupełniające”); kit patterns
  `designs/src/components/reading-desk/primitives.tsx` `ConfirmDelete` (copy verbatim: „Usuń”, „Usunąć „{name}”?”,
  „Tej operacji nie można cofnąć. Usuń tylko wskazany element.”, „Anuluj”, „Usuń bezpowrotnie”, „Usuwanie…”,
  „Nie udało się usunąć. Spróbuj ponownie.”; Radix AlertDialog — `radix-ui` 1.4.3 is already a dependency) and
  `SettingCheckbox` „Uwzględniaj to źródło” (an enable toggle — **not** in FR-010, out of scope).
- Existing view to extend: the dashboard row `SourceList` (DESIGN-GAP 3 of S-02) — the new list should reuse its row
  (avatar, name, „Kanał”/„Blog”, state word).
- **DESIGN-GAP (expected):** route and nav label (`/sources` „Źródła” vs `/settings` „Ustawienia”), the add form
  (one URL field, label, placeholder, submit „Dodaj”, pending „Sprawdzanie…”), the refusal / temporary-failure /
  „kanały niedostępne: portal nie ma klucza YouTube” messages, the success message, both themes and 400 px. Each gets
  a `DESIGN-GAP` comment + a row here, never invented silently.

### Migration

**Not expected under the leaning below; if research picks a database store, yes — on a new separate track, never
`src/core/db/migrations` 0009.** Tracks today: `ai-digest.db` (0001–0008, engine), `portal.db` (portal-migrations
0001, disposable, not backed up), `runs.db` (runs-migrations 0001, not backed up), `chat.db` (chat-migrations, in the
backup). An engine migration 0009 is rejected: the portal accepts exactly its own `ai-digest.db` track length
(`src/core/db/read-only.ts` tolerance policy) and must never write the engine DB (`AGENTS.md` § Database access).
`portal.db` is rejected (disposable, outside `root/`, not backed up). Candidates: (A) a YAML file under `root/data`
(no migration; seeded once from `root/sources.yaml` by the engine), (B) a new `settings.db` track under `root/data`
(forward-only, own `portal`/engine opener, joins the backup set). Either way backup + pull script + restore runbook
§ 17 change.

### Follow-ups whose `Trigger:` names this slice

| Source | Follow-up | Take on scope |
|---|---|---|
| `2026-11-11-observability-fixes` → 8 (AS-5, AS-9) „`sources.yaml` read-modify-write without a freshness check; add-source output exists only in the terminal” (Trigger: phase 2 web UI runs add-source unattended) | lost update between two writers (portal + CLI) and no durable record of an add | **Closed in p2 (f2abd2a)** by `operations.test.ts` „AS-5: a concurrent edit between the check and the write is kept” / „…a duplicate that appears…”. **In.** The portal is exactly the unattended second writer: the write must refuse or retry on a changed store (compare-and-swap on content/mtime, or a lock file under `root/data`, or a DB transaction); the add/remove outcome gets a fixed `portal: source_add|source_remove …` line (names/fixed words only) |
| `2026-11-11-observability-fixes` → 7 (AS-4, AS-10) „duplicate check skips unresolvable handles yet prints `Added`; a serialisation bug is reported as `Refused:`” (Trigger: next edit of `run-add-source.ts` / `config/write-sources.ts`) | correctness of the add result | **Closed in p2 (f2abd2a)** by `operations.test.ts` „AS-4: an unresolvable existing handle…” and „AS-10: a store that breaks…is failed, never refused”. **In** — this slice refactors both files; the portal must show „sprawdzenie duplikatów niepełne” rather than a clean success, and an internal serialisation error must not read as a user refusal |
| `2026-11-12-db-offsite-backup` → 1 „A backup timer never enabled stays silent” (Trigger: S-04 or S-06 planning) | make plain `backup=not-enabled` an alarm | **In only if the plan changes the backup set** (likely: a new store under `root/data`); then the check change is cheap in the same wrapper edit. § 17 timers were reportedly enabled 2026-11-14 (check `ssh ad-ops status` before relying on it). Decide in `/10x-plan` |
| `2026-11-11-failed-item-retries` → 7 (Trigger: „S-06 (touches `src/core/digest/render.ts`)”) | exhausted summary failure loses its suffix on rebuild | **Out — name collision:** the trigger means phase-1 S-06 (`digest-email-delivery`, shipped). This slice does not touch `render.ts`. Stays open on its other trigger („a report of the mislabel”) |
| `2026-11-11-markdown-weekly-digest` → 1, 2, 8 (Trigger: S-06) | | **Closed already** by phase-1 S-06 `digest-email-delivery` (recorded there) |

### Production risks (must be designed, not discovered)

1. **The portal cannot write sources today** (read-only `/srv/engine`; only `root/data` rw). Writing under `root/data`
   needs no mount change; any other choice changes `mode_portal` → wrapper reinstall by the maintainer (runbook § 15,
   [human]). Blast radius: a compromised portal could then rewrite what the engine fetches (bounded: URLs only, the
   engine validates them).
2. **Engine reads the new store without the portal (FR-014)** and the one-time seed from `root/sources.yaml` happens in
   the engine (timer run), not in the portal; idempotent, never overwrites an existing store.
3. **Rollback safety:** the previous image reads `root/sources.yaml` only. After a rollback, portal edits are invisible
   to the engine until roll-forward (silent divergence). The plan must state it (keep `root/sources.yaml` untouched by
   the new code so rollback returns exactly the pre-switch list) and, if needed, warn in the runbook.
4. **Concurrency with a scheduled run:** `fetch` reads sources once at start and prunes `source_health` for absent
   sources; a portal edit mid-run is picked up by the next run (acceptable), but two writers (portal, CLI add-source on
   the server) need a freshness check (follow-up 8). The run-active marker `root/data/run-active` (S-04,
   `src/core/chat/guards.ts`) exists if edits must be refused during a run — not required by the PRD.
5. **YouTube key in the portal:** channel adds need `YOUTUBE_API_KEY` in `portal.env` — [human] server step + owner
   decision; without it the form accepts blogs and shows channels as unavailable (readiness must treat a missing key
   as informational, never an image fault for `prod-verify.sh`).
6. **Backup coverage (F-02):** a new file under `root/data` must join `run-backup.ts`, `publish_backup` checks and the
   home pull script's `SUMS_LINE_RE` — the old pull script rejects a snapshot with an unknown file, so the maintainer
   copies the new script to the home device **before** the first snapshot carries it ([human], the `chat.db`
   precedent in runbook § 17).
7. **Outbound fetch from the portal:** the add check makes the portal fetch an arbitrary owner-supplied URL (feed check)
   — bounded by `checkFeed` (15 s, 64 KiB head); the portal runs as uid 1000, `--cap-drop ALL`; SSRF to loopback
   services on the server is the residual risk (owner-only form behind the session).

**[human] server steps expected:** `YOUTUBE_API_KEY` in `portal.env` (owner decision), home pull script copy if the
backup set changes, wrapper reinstall only if the mount changes. The slice can merge and deploy before them (blogs work,
channels gated).

## Autonomous decisions

- **Next step `/10x-research portal-sources`** (chosen) over the skill's default `/10x-plan`. Why: the step prompt
  fixes it, and the store choice (file vs DB), the write path through the read-only mount, the backup chain and the key
  question need code reading first. Would change: none — the prompt fixes it.
- **Store leaning: (A) a YAML file under `root/data`, seeded once by the engine from `root/sources.yaml`** (chosen as
  the research hypothesis, not a decision); rejected: (C) `ai-digest.db` migration 0009 (portal read-only tolerance,
  portal must not write the engine DB), (D) mounting `root` or `root/sources.yaml` rw (wrapper reinstall, wider blast
  radius, atomic rename onto a bind-mounted file fails), `portal.db` (disposable, not backed up); (B) a `settings.db`
  track stays open. Why A: keeps `parseSources`/`addSourceEntry`, the human-editable emergency path (FR-015) and the
  schema; no new track for the previous image to tolerate; writable without a mount change. Would change: research
  showing S-07's prompt history or a lost-update guard is clearly simpler in SQLite (then B), or the owner wanting
  sources out of files.
- **`remove-source` engine operation + CLI command is in scope** (chosen). Why: FR-015 forbids a portal-only removal
  path. Rejected: portal-side YAML edit. Would change: the owner accepting removal only in the portal.
- **Channel adds gated on `YOUTUBE_API_KEY` in `portal.env`** (chosen, mirrors S-04's token gating); rejected:
  unchecked channel adds resolved later by `fetch` (violates „ze sprawdzeniem przy dodaniu”), giving the portal
  `secrets.env` (breaks least privilege). Would change: the owner refusing the key in the portal (then channels stay
  CLI-only and the outcome is narrowed, recorded in the PRD/roadmap).
- **Follow-ups 7 and 8 (observability-fixes) in; F-02 #1 conditional; failed-item-retries #7 out (name collision)** —
  as in the table. Would change: the plan not touching `run-add-source.ts` (then 7 waits).
- **Enable/disable toggle („Uwzględniaj to źródło”) out of scope** — not in FR-010. Would change: owner asking for it.

## DESIGN-GAPs (Phase 4)

| # | Gap | Chosen in code |
|---|---|---|
| 10 | The kit and the board have no sources screen. Route `/sources`, nav label „Źródła” (`ListIcon`), page heading, the card „Dodaj źródło”, field label „Adres kanału (@nazwa) lub kanału RSS/Atom” (no placeholder), submit „Dodaj” / pending „Sprawdzanie…”, one message per action code (`src/app/sources/messages.ts`), the channels-unavailable note, the engine-unavailable note under the list, the empty list „Brak źródeł”, and the dialog note „Materiały z tego źródła, które już zebrano, nadal trafią do najbliższego digestu.” plus per-refusal dialog errors | `src/app/sources/*`, `src/components/reading-desk/nav.ts`, `confirm-delete.tsx` |
| 3 (reused) | The source row is the dashboard's (S-02), extracted to `reading-desk/source-row.tsx` with an optional trailing action | `source-row.tsx` |

Kit copy used verbatim: „Usuń”, „Usunąć „{name}”?”, „Tej operacji nie można cofnąć. Usuń tylko wskazany element.”, „Anuluj”, „Usuń bezpowrotnie”, „Usuwanie…”, „Nie udało się usunąć. Spróbuj ponownie.”
