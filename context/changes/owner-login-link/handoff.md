# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-implement owner-login-link phase 5` step of run 2026-11-13-obsfix-s01: phase 5 (server wiring, image DB proof, runbook, docs, profile, follow-ups, seam sweep) is committed (`7d824e9`). What the next agent must not get wrong: the plan's `outputFileTracingIncludes` break does NOT turn the smoke red (see §3); `getByRole("alert")` is ambiguous (route announcer); the suite needs `setup` first, and P6 specs named `*.anon.spec.ts` run in project `anon` with no storageState; the login mail's TEXT part ends the link with a full stop (`mailbox.ts` strips it).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad`, p2 `b82d1e3`, p3 `f472ec7`, p4 `49caf5e`, p5 `7d824e9`, handoff commits between |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_portal`: dies exit 3 without `$APP_DIR/portal.env` or with a symlinked `portal-state`; creates `portal-state` (uid 1000, 0700; plain `install -d -m 0700` in dry-run); args gain `--env-file portal.env` and `-v portal-state:/srv/ai-digest/data/portal` outside `PORTAL_FLAGS` (unchanged) |
| `deploy/systemd/ai-digest-run.test.ts` | 3 new cases (missing portal.env, symlinked state dir, 0700 creation) and the old "no secrets" case rewritten to: exactly one `-v`, exactly one `--env-file` (portal.env), no `secrets.env`/root/transcript-proxy |
| `scripts/image-smoke.sh` | portal container gets a temp state dir and `PORTAL_PUBLIC_URL`; the client sends a bogus session cookie; new line `PASS: portal opens portal.db in the image (user_version 1)` |
| `deploy/README.md` | § 16 new step 5 (`portal.env`, seven names, placeholders), renumbered steps, live-proof list, rollback note, § 7 pointer |
| `AGENTS.md`, `.env.example`, `src/app/page.tsx` | docs true again (no "imports no src/core"); names `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`; DESIGN-GAP comment mentions the sign-out button |
| `context/foundation/autonomous-run.md` (+ `.env` comment) | § 2 e2e row (3102 and 3103), § 3 sink port 3103, § 9 setup/storageState flow; `validate-rule-files.sh` PASS |
| `follow-ups/review-fixes.md` (new, 5 Trigger lines); F-01 file: Closed lines for #1, #2, #5, #7, #8 | |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && format:check`, `next typegen && tsc` | OK |
| `vitest run --passWithNoTests` | 62 files / 1435 tests (p4: 1432; +3 wrapper tests) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, PASS lines |
| `playwright test` (full, cold) | 2 passed (setup + seed; e2e baseline 1, +1), ports 3100/3102/3103 free after |
| image build (amd64) + `image-smoke.sh ai-digest:local` | all PASS incl. `portal / redirects to /login`, `portal /login renders the login screen`, `portal opens portal.db in the image (user_version 1)`, health, hung-server 137; `ALL PASSED` |
| `install-ops.test.sh` | ALL PASSED; shellcheck on the AGENTS.md file set exits 0 (it first flagged SC2174 on `mkdir -p -m`, fixed with `install -d -m 0700`) |

Row 3.4 (the image carries the migration files and the binding) is now covered by the smoke line above; it stays un-ticked as the phase-3 row (not ticked here per instruction; nothing broke it).
Rollback safety: old image `bd96735` rebuilt locally from `git archive` and started under the new flags (`--env-file`, state mount, read-only root): `/api/health` 200, `/` 200 (the old portal ignores the env file and the mount; Docker creates the missing mount point). Containers and image removed.
Deliberate breaks: (1) `--env-file secrets.env` added in `mode_portal`: the "mounts only its own state dir…" wrapper test red (the one test that asserts no `secrets.env` and one `--env-file`); restored, suite green. Meta-check: it proves the argv guard, not that the container cannot read the file otherwise. (2) The plan's break (drop `portal-migrations` from `outputFileTracingIncludes`, rebuild) stayed GREEN: Next traces the migration directory from the `join(dirname, "portal-migrations")` read anyway, so the include is belt and braces. Replaced by an image-level break: a derived image with `/app/portal/src/core/db/portal-migrations` removed: smoke FAILed `portal.db user_version is 'user_version 0', expected 'user_version 1'`; that proves the smoke line detects missing traced migrations. The exact plan wording of 5.4 is therefore not literally met; ticked on the stronger substitute (change it if the reviewer disagrees). `next.config.ts` restored (no diff).
Seam sweep (P1-P5 diff): no second cookie-name reader (proxy and `session.ts` both use `sessionCookieName`), no second token hasher (`portal-auth.ts` only), no flag set outside `PORTAL_FLAGS`/`portal_flags` (equality test unchanged and green). Stale texts fixed: `mode_portal` header and wrapper header comment, `image-smoke.sh` header, `src/app/page.tsx` DESIGN-GAP comment, `deploy/README.md` § 16 ("until S-01 no login" lines), AGENTS.md. `open.ts` and `playwright.config.ts` comments are current. Not changed: `scripts/portal-local.sh` header still says "F-01 phase 2" (harmless).
Local gate: all green including e2e (this phase says `Full e2e in phase gate: yes`). Rows 5.1-5.9 ticked with `7d824e9`.

## 4. Next command

`/10x-e2e owner-login-link phase 6`

## 5. Open

- Un-ticked and not mine: 3.4 (see §3), 3.7 [visual], 3.8 [human], 3.9 [reviewer], 4.6 [reviewer], 5.10/5.11 [reviewer, CI at ship], 5.12-5.15 [human], phase 6 rows.
- Server steps (portal.env, reinstall, Caddy, enable, live proof) are runbook § 16 text and [human] rows only.
- `test-stack.md` § E2E stale: row 5.15 [human].

## 6. Autonomous decisions

1. Phases 1-4: see earlier handoff commits (radix-ui pin, proxy redirect form, streamed `next` field, verify-page copy, prettier on kit files, sink port PORT+1).
2. Phase 5: implemented in this context; commit message proposed as is; stopped after the phase.
3. Dry-run of `mode_portal` uses plain `install -d -m 0700` (no `-o 1000`, tests run unprivileged); the real run uses `-o 1000 -g 1000`. Would change: running the wrapper tests as root.
4. Image smoke state dir is `chmod 0777` (the macOS/CI temp dir is not uid 1000); `portal.db` is read back through a second container with the image's `better-sqlite3`, rw mount (WAL needs the shm file).
5. `PORTAL_LOGIN_EMAIL`/`PORTAL_PUBLIC_URL` documented as portal-only; the SMTP names are duplicated into `portal.env` (separate file by design).
6. Break (2) substitution, see §3.
