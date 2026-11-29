# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-research` step of run `2026-11-28-m3`: `research.md` settles the token design, the open-path
predicate, the landing form, caps, retention, backup order, the owner view and E2E, and proposes six phases. Nothing is
built. The things not to get wrong: **a GET of the confirm or unsubscribe page never changes anything**, no address
appears in any log line or fixture copied from production, and the backup of `guests.db`/`newsletter.db` stays off
until the owner has copied the new Pi pull script and created the enable file.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup`, cut from `main` at `77c14f9` (merge of #139, S-06) |
| Commits | 2 on top of `77c14f9`: `docs(newsletter-signup): change identity (autonomous run)`, `docs(newsletter-signup): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit (`research.md`, `change.md`, `handoff.md` staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-signup/research.md` | Research: 8 areas with file + symbol anchors, recommendations, proposed phases 1–6 with drivers and e2e flags |
| `context/changes/newsletter-signup/change.md` | Frontmatter only: `status: new` → `preparing`, `updated` 2026-11-29 |
| `context/changes/newsletter-signup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true` (observed) |
| Local gate | not run: docs-only step, no code changed (baseline on main 77c14f9 inherited, unverified here) |
| Live experiments | none (all questions settled from source; no temporary root needed) |

## 4. Next command

`/10x-plan newsletter-signup`

## 5. Open

- Proposed phases (research.md „Proposed phase shape”): 1 store/rules/ops/CLI `tdd` (e2e no); 2 public routes + proxy
  `tdd` (e2e yes); 3 landing form + confirm/unsubscribe pages `impl` (e2e yes); 4 `/settings` section 07 `impl` (e2e
  yes); 5 ops (retention step, backup opt-in, seam, docs) `impl` (e2e no); 6 browser proof `e2e` (yes).
- Owner-only steps the plan writes as `[human]` rows: copy the new `deploy/home/ai-digest-pull.sh` to the home device,
  then create the root-owned backup enable file (`deploy/systemd/ai-digest-run.sh` `mode_backup`); copy rows for
  DESIGN-GAPs 1–5; cap numbers (PRD Open Question 4).
- `[human]` row 7.7 of `context/archive/2026-11-28-guest-access/plan.md` is answered by this slice doing the guest backup.
- Follow-ups that fire (research.md „Historical Context”): filters-prompts-model #8 (`src/core/db/backup.ts`
  `verifyCopy` → skip with `<name>_db=too_new`), portal-error-alarms F7 (landing boundary case), signal-landing O2 if
  `landing.css` changes.
- Unverified: Caddy's default header forwarding (documentation default; `deploy/caddy/sites/ai-digest-portal.caddy`
  has no `header_up`).

## 6. Autonomous decisions

1. **Unsubscribe token stored raw, confirm token hashed.** Chosen: one raw random unsubscribe token per subscriber row
   (delete-only capability; S-08 must put it into every mail and no secret exists — `src/core/portal/config.ts` reads
   none); confirm token SHA-256-hashed, 7 days, atomic spend like `src/core/db/portal-auth.ts` `consumeLoginToken`.
   Rejected: hash-only unsubscribe (S-08 would need per-mail tokens), a new secret (owner-provisioned on two sides).
   Would change: a secret becoming available, or S-08 preferring per-mail tokens. `[human-review]`
2. **Confirmation mail carries both links** („Potwierdź” and „To nie ja — usuń”), so a pending row can be removed at once
   and E2E reads the unsubscribe link from the mailbox. Rejected: a separate welcome mail (one more outbound mail per
   person). Would change: owner copy preferring no unsubscribe link before confirmation.
3. **Route handlers for confirm/unsubscribe, not Server Actions.** Why: no-JS form POST + `303`, and S-08's RFC 8058
   one-click POST needs a form-encoded route. Would change: nothing in S-07's scope.
4. **Origin required on the sign-up, only a foreign one refused on confirm/unsubscribe.** Why: browsers send `Origin` on
   fetch POST; mail providers' one-click POST does not. Would change: evidence that a real browser omits `Origin`.
5. **Retention failure is an advisory reason `newsletter-prune`.** Why: prune-on-write also holds the bound; a hard alarm
   would withhold the daily stamp for a one-night miss. Would change: the owner wanting a hard alarm.
6. **Backup opt-in via a root-owned enable file and `AI_DIGEST_BACKUP_PEOPLE=1`**, regexes extended in wrapper and Pi
   script, `not_requested` meta words without the flag. Rejected: the usage.db „one sitting” sequence (a `pull-stamp`
   window). Would change: the owner preferring that sequence. `[human-review]`
7. **Caps** process 10/10 min (`globalThis` slot), per address 1/24 h, global 20/24 h, pending 50 (`429`),
   `SUBSCRIBER_CAP` 50 at confirm. Would change: the owner's answer to PRD Open Question 4. `[human-review]`
8. **The skill's interview** (AskUserQuestion) was skipped; the scope came from `change.md` and the step prompt.
