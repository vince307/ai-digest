# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-new` step of run `2026-11-28-m3`: the change folder and its identity (`change.md`) exist, with the
roadmap claims checked against the repo, the UI and DESIGN-GAPs named, the store/rollback, proxy/guard and
privacy/abuse shapes proposed, and the triggered follow-ups listed. Nothing is built. The one thing not to get wrong:
**a GET of the confirm or unsubscribe page must never change anything** (link scanners prefetch), and no address may
appear in any log line, fixture copied from production, or commit.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup`, cut from `main` at `77c14f9` (merge of #139, S-06) |
| Commits | 1 on top of `77c14f9`: `docs(newsletter-signup): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit (`change.md` and `handoff.md` staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-signup/change.md` | Identity: source refs, roadmap claim / repo now / correction table, UI + DESIGN-GAPs 1–5, store and rollback, proxy gate + `role-guard-scan.test.ts` lists, privacy and abuse, triggered follow-ups, autonomous decisions 1–10 |
| `context/changes/newsletter-signup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| Uniqueness of `newsletter-signup` under `context/changes/` and `context/archive/` | none existed (observed) |
| Local gate | not run: docs-only step, no code changed (baseline on main 77c14f9 inherited, unverified here) |

## 4. Next command

`/10x-research newsletter-signup`

## 5. Open

- Research questions (from `change.md`): the unsubscribe-token design without a server secret (decision 7,
  `src/core/portal/config.ts` reads no secret); whether `src/core/guests/address.ts` `normaliseGuestAddress` can be the
  one normaliser for both stores; the client-safe `src/lib/` module the landing leaf needs and its entry in
  `src/app/landing/landing-imports.test.ts` `ALLOWED`; how the rewrite of `src/app/landing/newsletter.test.ts` keeps
  OB-217's point; `Origin` vs `PORTAL_PUBLIC_URL` behind Caddy; the daily wrapper step for retention
  (`deploy/systemd/ai-digest-run.sh` daily mode) and the opt-in backup stamp (`src/core/run-backup.ts` `runBackup`,
  `SNAP_FILE_RE`/`SUMS_LINE_RE` in the wrapper and `deploy/home/ai-digest-pull.sh`); the `ad-ops-root` `cmd_runs` word
  list for the new `portal:` words (reinstall).
- DESIGN-GAPs 1–5 (`change.md` „UI this slice touches”): privacy/refusal copy on the landing form, confirm page,
  unsubscribe page, `/settings` „Subskrybenci” section, confirmation mail — each becomes a `[human]` copy row in the plan.
- Owner-only step expected (plan will write it as a `[human]` row): copy the new `deploy/home/ai-digest-pull.sh` to the
  home device and create the root-owned backup enable file (decision 8).
- Older `[human]` row 7.7 of `context/archive/2026-11-28-guest-access/plan.md` (owner confirms the `guests.db` backup
  deferral to S-07) is resolved by this slice doing the backup; the plan should say so.

## 6. Autonomous decisions

Recorded in full in `change.md` `## Autonomous decisions` (1–10). Summary: next step `/10x-research` (prompt-fixed);
S-07 builds the shared public-form guard but not S-09's form; GET never mutates (page + POST); owner view on
`/settings` section 07 `[human-review]`; unsubscribe deletes the row; `SUBSCRIBER_CAP` 50 checked at confirm
`[human-review]`; confirm tokens hashed, unsubscribe token design left to research; `guests.db` + `newsletter.db` in the
backup, opt-in through a root-owned stamp the owner sets after the Pi script copy `[human-review]`; retention by a daily
engine step plus prune-on-write; no readiness line. The skill's own "copy next command to clipboard" step was skipped
(unattended run).
