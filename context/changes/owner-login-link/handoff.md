# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-plan-review` step of run 2026-11-13-obsfix-s01: verdict PROCEED, plan.md revised in place (2
CRITICAL, 5 WARNING fixed; 2 trade-offs in `## Known risks`), `change.md` is `plan_reviewed`. The thing the next agent
must not get wrong: session checks (`hasSession`/`endSession`) depend only on `readSessionConfig` (`AI_DIGEST_ROOT` +
`PORTAL_PUBLIC_URL`), never on the SMTP names, and every portal DB open/migrate error fails closed (no throw).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | 4 after this step: change identity, research, plan, `docs(owner-login-link): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/owner-login-link/reviews/plan-review.md` | review report (`<!-- PLAN-REVIEW-REPORT -->`), findings F1–F10 with decisions, `VERDICT: PROCEED` |
| `context/changes/owner-login-link/plan.md` | fixes: Critical Implementation Details (+3 bullets: standalone `.env`, fail closed, serialized E2E link requests); P1 row 1.3 breaks; P2 `requestLoginLink(env, { next }, deps?)`, `readSessionConfig`, `pruneExpired` caller, fail-closed test; P3 cookie deletion attributes and hidden `next`; P4 `anon` depends on `setup`, `mailCount`/`waitForLinkAfter`, all mail names set, protected-port guard; P5 `Full e2e in phase gate: yes`, row 5.9, 5.12 (e)/(f); P6 serial describe; new `## Known risks` |
| `context/changes/owner-login-link/plan-brief.md` | phase row 5 now `(impl, e2e yes)` |
| `context/changes/owner-login-link/change.md` | `status: plan_reviewed` |
| `context/changes/owner-login-link/handoff.md` | this file |

## 3. Verification

Review step: no product code changed; the local gate was not run (baseline on main at `bd96735` inherited, unverified here).

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/owner-login-link` |
| Python check: per phase, criteria bullets vs Progress rows, Driver and e2e lines | 1:1 (4/1, 4/1, 6/3, 5/1, 9/6, 4/1); drivers tdd, tdd, impl, impl, impl, e2e; e2e no, no, yes, yes, yes (after fix), yes; one `## Progress`, no checkboxes in bodies |
| `ls -a .next/standalone` | contains `.env` (evidence for F5); repo `.env` names include `SMTP_HOST`, `SMTP_USER`, `SMTP_PORT` (names only, no values read) |
| `cat .dockerignore` | excludes `.env`, `**/.env`, `.next`, `data` → image unaffected by F5 |
| `cat deploy/caddy/sites/ai-digest-portal.caddy` | no access log, `Referrer-Policy no-referrer`, `/api/health*` 404 |
| grep Next docs `data-security.md`, `proxy.md` | Origin vs `Host`/`X-Forwarded-Host` confirmed; proxy Node runtime by default |
| grep research.md spike (e) | `import.meta.url` resolves to `.next/standalone/src/core/db/…` at runtime (traced copy) |
| grep `Trigger:` in archived follow-ups | S-01 triggers: F-01 #1, #2, #5, #7, #8, all in plan scope; PL-3 re-deferred to S-02; portal-backup-watch #1 not triggered |

No deliberate breaks (no code). No server, watcher or background shell started.

## 4. Next command

`/10x-tdd owner-login-link phase 1`

## 5. Open

- Manual rows (human checklist): 3.7 `[visual]` all login states at 1280/~400 px (portal started with all five transport
  names + both `PORTAL_*` names pointing at the sink, never `.env`'s host); 3.8 `[human]` DESIGN-GAP copy 1–6;
  5.12 `[human]` deviations (a)–(f) incl. global throttle and anon-visible states; 5.13 `[human]` `portal.env`,
  reinstall `deploy/`, runbook § 16; 5.14 `[human]` live login proof incl. Server Actions Origin behind Caddy;
  5.15 `[human]` refresh `test-stack.md` § E2E and `test-plan.md` portal risk.
- CI-at-ship rows: 5.10, 5.11.
- Known risks (plan.md `## Known risks`): global throttle denial-of-login; anon-visible throttled/not-configured
  states; E2E retries under `CI=1` vs the 3/15 min budget.
- DESIGN-GAPs 1–6 (change.md) unchanged; code comments land in P2 (`src/core/mail/login-mail.ts`) and P3.
- Follow-ups to file in P5 (`context/changes/owner-login-link/follow-ups/review-fixes.md`) unchanged from the plan.

## 6. Autonomous decisions

1. **Codebase verification done inline, no sub-agent** (skill Step 3 says one general-purpose sub-agent). Chosen:
   the risky claims were few and file-local (open.ts, mode_portal, Dockerfile, playwright config, Caddy, Next docs);
   reading them directly is cheaper and observed, not relayed. Would change: a plan touching many modules.
2. **Triage decided in place, no AskUserQuestion**: every CRITICAL and every obvious WARNING fixed in plan.md; F8 recorded
   as Known risks plus `[human]` 5.12 (e)/(f) instead of overturning decisions 4–5 (not clearly wrong against the PRD:
   mechanism state, not content). Would change: the maintainer reading „ani stanu” literally.
3. **P4 `Full e2e in phase gate: yes` kept** although it touches no route: it edits the seed spec and Playwright config
   and the suite is its only proof. Would change: the orchestrator's rule being applied literally (then rows 4.1/4.2
   still run the suite).
4. **P5 flipped to `Full e2e in phase gate: yes`** (F2) with the reason in `Driver why:` to keep the flag line exactly
   `yes`. Would change: the seam sweep scoped to non-UI files only.
5. **P3 not split** despite its size: its smokes, Dockerfile copy and seed must move with the gate in one commit to keep
   every phase green. Would change: a P3 agent returning NEEDS_CONTINUATION.
6. **Session config split (F3) chosen over making the image smoke set all seven names**: also stops a broken SMTP
   variable from logging the owner out. Would change: none.
7. **Status set by a one-line frontmatter edit** (no metadata-guard script in this skill version for `plan_reviewed`).
   Would change: a guard command for that status.
