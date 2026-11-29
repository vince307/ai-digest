# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-plan` step of run `2026-11-28-m3`: `plan.md` (six phases with drivers, `## Progress` of 45 rows)
and `plan-brief.md` are written; nothing is built. The things not to get wrong: **a GET of the confirm or unsubscribe
page never changes anything**, the sign-up's address-independent caps are checked **before** the address lookup (any
other order is an oracle), no address appears in any log line, and the backup of `guests.db`/`newsletter.db` stays
off until the owner has copied the new Pi pull script and created `/opt/ai-digest/backup-people`.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup`, cut from `main` at `77c14f9` (merge of #139, S-06) |
| Commits | 3 on top of `77c14f9`: change identity, research, `docs(newsletter-signup): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (plan, brief, change.md, handoff, roadmap staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-signup/plan.md` | Plan: 6 phases (Driver / Driver why / Full e2e lines under each phase body), autonomous decisions 1–13, `## Progress` |
| `context/changes/newsletter-signup/plan-brief.md` | Two-page brief with the key-decision table |
| `context/changes/newsletter-signup/change.md` | Frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-07 `Status: ready → planning` (At a glance row and the `### S-07` block) |
| `context/changes/newsletter-signup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 image\|ops-check\|e2e\|gate` (sandbox disabled) | observed: `PASS: guests track in the image`, `PASS: editions track in the image`; `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`; `128 passed (2.8m)`; `Test Files 232 passed (232)` — the lines the `[reviewer] (CI at ship)` rows 1.6, 5.8, 6.3 cite |
| Anchor spot-check (grep) | `gate.ts` `clientErrorOpen`/`guestRedirect`, `proxy.ts` `OPEN_PATHS`, `role-guard-scan.test.ts` `OPEN_*`, `landing-imports.test.ts` `ALLOWED`, `settings-sections.tsx` `SECTIONS`, `run-backup.ts` usage opt-in, wrapper `STEP_EXTRA_ENV`/`SNAP_FILE_RE`/`read_proxy_file`/`mode_daily`, pull `SUMS_LINE_RE`, `mailbox.ts` helpers, Playwright projects — all present |
| Progress mapping | each phase's Success Criteria map one-to-one onto Progress rows (6/7/4/5/11/12 = 45) |
| `metadata-guard.mjs inspect` / `mark-planned` | `changed: true` (observed) |
| Local gate | not run: docs-only step (baseline on main 77c14f9 inherited from the contract, unverified here) |

## 4. Next command

`/10x-plan-review newsletter-signup`

## 5. Open

- Phases: 1 store/rules/ops/CLI `tdd` (e2e no); 2 public door (gate, routes, two pages) `tdd` (e2e yes); 3 landing
  form `impl` (e2e yes); 4 `/settings` section 07 `impl` (e2e yes); 5 ops, backup opt-in, seam, docs + seam sweep
  `impl` (e2e no); 6 browser proof `e2e` (yes).
- `[human]` rows (checklist): 5.10 copy the Pi pull script (`scp deploy/home/ai-digest-pull.sh …`, `install -m 755`);
  5.11 create `/opt/ai-digest/backup-people` (`install -m 600 -o root -g root /dev/null …`) and verify
  `backup_people=enabled`; 6.4 owner view on `/settings`; 6.5 caps; 6.6 raw unsubscribe token; 6.7–6.11 DESIGN-GAP 1–5
  copy; 6.12 first real sign-up in production (blocks: S-08).
- `[visual]` rows 2.7 (confirm/unsubscribe pages), 3.4 (landing form states incl. no-JS), 4.5 (`/settings` section 07).
- `[reviewer]` rows 1.6, 5.8, 5.9 (seam sweep), 6.3.
- DESIGN-GAPs 1–5 (`src/lib/newsletter-signup.ts`, `src/app/newsletter/*/page.tsx`, `src/app/settings/subscribers-section.tsx`,
  `src/core/mail/newsletter-mail.ts`): copy ours, proposed in the plan.
- Follow-ups that fire (handled in the plan): filters-prompts-model #8 (phase 5 `too_new` skip), portal-error-alarms F7
  (phase 3 E2E case), signal-landing O2 (phase 3 `landing-css.test.ts` rows), guest-access #1 / row 7.7 (phase 5).
  New follow-up to write in phase 5: the four duplicated `readBoundedBody` copies.
- Unverified: Caddy forwards `Origin` unchanged (documentation default; row 6.12 proves it).

## 6. Autonomous decisions

1. **The skill's interview was decided in place** (no AskUserQuestion): complexity HIGH, zero substantive questions,
   because research and change.md settle every solution choice; product choices are `[human-review]` entries. Phase
   structure approved as research proposed (6 phases, docs merged into phase 5), with the two public pages moved into
   phase 2 so the door is a vertical slice before the landing form. Would change: plan-review finding a phase not
   independently green.
2. **Plan decisions 1, 3, 4, 5 are `[human-review]`** (raw unsubscribe token, caps, `/settings` view, backup enable
   file); each has a `[human]` Progress row (6.6, 6.5, 6.4, 5.10/5.11).
3. **Page states collapse** (`invalid` for expired+unknown, `done` for ok+unknown), the journal keeps the detail.
   Would change: the owner wanting distinct copy.
4. **Submit disabled until hydration with a `<noscript>` note** instead of a no-JS path. Would change: the owner wanting
   sign-up without JavaScript.
5. **`ssh ad-ops status` gains `backup_people=`** so the owner can verify the enable file without root. Would change:
   plan-review preferring the backup run line alone.
6. **`newsletter_signup=failed` and `newsletter_db=error` count as daily faults; refusals and caps do not.** Would
   change: evidence of abuse worth alarming on.
7. **The address normaliser is reused** (`src/core/guests/address.ts` `normaliseGuestAddress`), not moved. Would change:
   S-09 needing it too (then a neutral module).
