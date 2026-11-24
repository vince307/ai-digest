# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-tdd daily-guardian phase 3` step of run `2026-11-24-audit-fixes-3`. Phase 3 is committed (sha in
`git log -1 --format=%h --grep '(p3)'`), rows 3.1–3.6 ticked; 3.7 is `[human]`, 3.8 `[reviewer]`. The next agent must not
miss: `landing_js` is one literal in `deploy/ops/ad-ops-root` and `deploy/systemd/ai-digest-run.sh` (byte-equal, seam row);
the check prints `run: mode=check portal_landing=<w>` only when `img=current` and ready is `yes|no`; `PORTAL_LANDING` and
`PORTAL_READY` are globals set in `portal_line` and read in `mode_check` (reason `portal-landing`; `unknown` only with
ready=yes; `predates` never).

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian` |
| Commits | `9271d9c` (p1), `e069daf` (p2), p3 `feat(daily-guardian): … (p3)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged, orchestrator owns it) |
| Phases done | 3 of 5 (Driver `tdd`, no redirect) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` (incl. `[human]`/`[reviewer]` rows of phases 1–3) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops-root` | `landing_js` gains `predates`; word regex; `portal_state` reads landing only when ready is yes/no (F10) |
| `deploy/systemd/ai-digest-run.sh` | new `portal_landing`, `portal_line` prints the landing line, `mode_check` reason `portal-landing`, budget comment 595 s |
| `deploy/systemd/ai-digest-check.service` | `TimeoutStartSec=11min` |
| `deploy/systemd/ai-digest-run.test.ts` | stub landing exec (`STUB_LANDING_OUT` default `ok`, `STUB_LANDING_EXIT`), describe „landing (OB-266)” (7 rows incl. byte-equal seam) |
| `deploy/ops/ad-ops.test.ts` | JS rows with real temp `landing.html` dirs, F10 row, `predates` passthrough |
| `deploy/systemd/units.test.ts`, `scripts/landing-needle.test.ts`, `scripts/prod-verify.test.ts`, `scripts/prod-verify.sh` | pin 11min; wrapper listed as needle reader; `predates` notice |
| `scripts/image-smoke.sh` | new `ok "portal image ships the prerendered landing (landing.html carries the needle)"` (not run: needs Docker image) |

## 3. Verification

| Command | Result |
|---|---|
| RED (first runs, assertions) | `expected [ 'portal_landing=unknown' ] to deeply equal [ 'portal_landing=predates' ]`; `expected 'shared_cache' to be 'predates'`; `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check portal_landing=ok\n'`; `expected [ '10min' ] to deeply equal [ '11min' ]`; `expected 'prod-verify: portal_landing=unknown (…' to contain 'prod-verify: portal_landing=predates …'`; 11 + 4 red |
| GREEN | ad-ops, run, units, landing-needle, prod-verify: 904 tests passed |
| Break (a) one char (`10000`→`10001`) in the wrapper's `landing_js` | red: the byte-equal seam row (1) |
| Break (b) `if(!s)` → `if(s)` in both JS copies | red: 3 predates rows + all 8 shared_cache JS rows. Meta-check: the rows run the real JS in node against a stub server and a real temp dir, so it proves the file read |
| Break (c) `ready` guard dropped in `portal_line` | red (2 rows: ready unknown / other-image no-exec) |
| Gate (sandbox disabled) | lint + format:check OK; typegen + tsc OK; Vitest 201 files / 3694 tests (baseline 201 / 3660, +34 incl. p1–p2); `pnpm build` OK; smoke 3100 OK; `bash -n` of wrapper, ad-ops-root, image-smoke OK; E2E skipped (`Full e2e in phase gate: no`) |
| Not run | Docker (`install-ops.test.sh`, shellcheck, image smoke): Phase 5 / reviewer rows |

## 4. Next command

`/10x-tdd daily-guardian phase 4`

## 5. Open

- `[human]` rows 1.8–1.10, 2.6–2.8, 3.7; `[reviewer]` 3.8 (ci-local image job).
- shellcheck of the new wrapper function (`SC2016` disable placed above the `local landing_js` line, as in ad-ops-root) is unverified locally.
- `change.md` status still `plan_reviewed`.

## 6. Autonomous decisions

- TDD gate: `predates`, wrapper landing call and seam absent; Driver stays `tdd`, no mixed-phase question.
- Manual gate, commit message, next-phase prompt: decided in place (planned set only, stop after phase 3).
- Wrapper stub: landing exec defaults to `ok` so earlier readiness rows keep their meaning; the readiness-exec count row now matches `DOCKER exec .*ready`.
- Breaks B and C were restored with `sed` inverses, not `git checkout` (the work was uncommitted); the full suite after was green (3694), which confirms the restore.
- ad-ops `portal_state` landing JS tests moved to real temp dirs with a `landing.html` so the existing word rows keep meaning.
