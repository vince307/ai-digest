# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-implement` phase 1 step: gate hygiene is in (Prettier, production audit, dependency bumps) and
committed; phases 2–6 are pending. The one thing the next agent must not get wrong: `cmd_deploy` must never fail the
deploy on the portal (it reports); an unhealthy enabled portal fails `prod-verify.sh`, which is the only path to the
run's rollback — and verify must still pass with a notice when the portal lines are missing (old server scripts).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | 4 planning commits + `feat(portal-walking-skeleton): Gate hygiene … (p1)` + a `docs(portal-walking-skeleton): handoff p1` commit stamping the row SHAs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 48 (`grep -c '^- \[ \]' plan.md`); phase 1 left: 1.8, 1.9 (`[reviewer]`, not mine) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | next/eslint-config-next 16.4.6, react/react-dom 19.3.1, nodemailer 10.5.0, smtp-server 3.21.4, `@types/node` ^22 (22.20.5), tailwindcss and `@tailwindcss/turbopack` ^4.3.5, prettier 3.9.10 + prettier-plugin-tailwindcss 0.8.1 exact, script `format:check`; the nine `minimumReleaseAgeExclude` entries removed |
| `.prettierrc.json`, `.prettierignore`, `.editorconfig` | formatter config (printWidth 120, tailwind plugin on `./src/app/globals.css`), ignore list, editor config |
| `src/app/layout.tsx`, `src/app/page.tsx` | `prettier --write` output only |
| `scripts/audit-prod.sh`, `scripts/audit-prod.test.ts` | production audit wrapper (exit 0/1/2/3) and its fake-pnpm tests |
| `scripts/ci-local/gate.sh`, `.github/workflows/ci.yml`, `scripts/ci-local.test.ts` | gate gains `format` and `audit` steps after lint (both copies); three new gate-body cases (order, format failure, audit failure); the typegen case got a fake `scripts/audit-prod.sh` |
| `context/changes/portal-walking-skeleton/plan.md`, `change.md`, `handoff.md` | Progress rows 1.1–1.7 ticked; status `implementing` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| Registry check (GET `registry.npmjs.org/<name>/<version>`) | 200 for next 16.4.6, eslint-config-next 16.4.6, react 19.3.1, react-dom 19.3.1, nodemailer 10.5.0, smtp-server 3.21.4, @types/node 22.20.5, prettier 3.9.10, prettier-plugin-tailwindcss 0.8.1; `latest` of tailwindcss and @tailwindcss/turbopack = 4.3.5 |
| `pnpm install` without the excludes, then `--frozen-lockfile` | exit 0; the pnpm release-age check accepted the SDK without the excludes (follow-up `source-health-and-blog-fixes` #1 closed) |
| `pnpm format:check`; the three config files exist | exit 0 |
| `pnpm audit --prod --audit-level high --json`, pnpm 12.18.0, observed | ok: exit 0, JSON `{"advisories":{},"metadata":{"vulnerabilities":{"info":0,"low":0,"moderate":0,"high":0,"critical":0},...}}`; registry error (`--registry http://127.0.0.1:9`): exit 1, EMPTY stdout, stderr `ERR_PNPM_AUDIT_BAD_RESPONSE … Connection refused`; a real high finding was not observable (none on the tree), so the finding shape (`advisories.<id>.{severity,module_name,findings[].version,url}`, npm-bulk format) is the documented one and covered by the fake only — inherited, unverified live |
| `scripts/audit-prod.sh` on the real tree | `audit: ok prod high=0 critical=0`, exit 0 |
| `audit-prod.test.ts` + `ci-local.test.ts` | pass (6 + 4 gate-body cases) |
| Deliberate break 1: appended an over-long line to `src/app/page.tsx` | `pnpm format:check` exit 1 naming `src/app/page.tsx`; restored with `git checkout --`, check green again. Meta-check: the red names the file, so it is the formatter, not an unrelated failure |
| Deliberate break 2: wrapper's `if (high + critical > 0)` → `if (false)` | "exits 1 and names each high or critical advisory" red (1 failed, 5 passed); restored |
| Deliberate break 3: non-JSON output treated as ok | two registry/non-JSON cases red (exit 3 expected); restored. Meta-check: the registry case fails if the wrapper ever exits 0 or 1 there |
| shellcheck v0.11.0 on `audit-prod.sh`, `gate.sh`; actionlint 1.7.7 on the three workflows | exit 0 / exit 0 |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 52 files (baseline 51, +1), 1176 tests (baseline 1167, +9) |
| `pnpm build` | OK |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Background processes | none started |

## 4. Next command

`/10x-implement portal-walking-skeleton phase 2`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the commands
  the plan names (`scripts/portal-local.sh smoke 3100`, visual 3101, protected 3000/4321).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md`.
- Phase 1 manual rows 1.8, 1.9 are `[reviewer]`: CI-at-ship gate log lines, and a read of versions/step order.
- Phase 6 must fold `pnpm format:check` into the profile's lint row and note that the rest of follow-up
  `observability-fixes` #11 stays open.
- Implementer notes (plan § Open Risks): Phase 4 `exec` vs the wrapper's `run` function and `EXIT` trap; Phase 5
  `systemctl is-enabled` on a missing unit → `portal=not-found`; `--health-start-interval` needs Docker ≥ 25 on the server.
- Human checklist (Progress rows 6.9–6.17, maintainer): unchanged from the plan review.
- Follow-ups booked in Phase 6 (`follow-ups/review-fixes.md`) plus the PL-3 re-deferral in
  `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Exec mode: implemented in this context** (skill offered delegate or in-context). Why: Phase 1 is small and the
   deliberate breaks must run here anyway. Would change: a much larger phase.
2. **Commit message: approved as proposed** `feat(portal-walking-skeleton): Gate hygiene … (p1)`; staged by path.
3. **Tailwind range:** `pnpm update` raised `^4` to `^4.3.5` in `package.json` (newest `^4`, within major, as the plan says).
4. **Audit wrapper:** decides by the JSON content, not pnpm's exit code (a finding and a registry failure both exit 1);
   registry failure = empty or non-JSON stdout or a JSON `error`/no `advisories` object → exit 3.
5. **Gate-body tests:** the existing typegen case now needs a fake `scripts/audit-prod.sh` in its work dir (the gate
   body calls it by relative path after `cd /work`), added rather than weakening the case.
6. **Earlier decisions from the plan review (F1–F4, coupling, six phases)** stand unchanged: deploy reports and verify
   fails; `/api/health*` closed at Caddy; `--health-start-interval 2s`; PL-3 re-deferred. Would change: see plan §
   Autonomous decisions.
