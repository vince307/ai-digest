---
change_id: portal-proc-lookup
title: Find the portal server process without relying on its cmdline
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T12:20:41Z
---

## Notes

Non-roadmap fix change (no roadmap row, no roadmap claim), run `2026-11-13-obsfix-s01`, branch `feat/portal-proc-lookup`
cut from `main` at `0daa4b2`. Unblock-deploy fix: `main` cannot deploy until the image smoke's portal kill step passes on
a native amd64 runner.

Source (verbatim): "Deploy run 43416931216 (merge 0daa4b2 of PR #62, portal-backup-watch): build job image smoke FAIL: cannot stop the portal server process (no /proc entry ending in server.js); comment on PR #62".

Intent: replace the last-argument `server.js` lookup over `/proc/<pid>/cmdline` with a criterion that does not depend
on cmdline content (Next.js rewrites it natively through `process.title`), in `mode_portal` `health_js`
(`deploy/systemd/ai-digest-run.sh`) and in `scripts/image-smoke.sh` (`health_js`, `stop_js`), with unit tests covering
both the native `next-server (v16.4.6)` cmdline and the emulated `node --no-opt -r /proc/.reset server.js` one.
No migration (profile § 4), no UI, no `src/app` change. Not a UI change, so no design-kit views apply.

## Claims checked against the repo (2026-11-13, at `0daa4b2`)

| Claim | Repo now | Correction |
|---|---|---|
| Deploy run 43416931216 for merge `0daa4b2` (PR #62) failed in job `build`, smoke step, with `FAIL: cannot stop the portal server process (no /proc entry ending in server.js)` | Confirmed: `gh run view 43416931216`: conclusion `failure`, headSha `0daa4b2…`, jobs `build` failure, `decide` success, `deploy` skipped; failed log line `FAIL: cannot stop the portal server process (no /proc entry ending in server.js)` after the SMTP fail-closed PASS lines | none |
| A comment on PR #62 records it | Confirmed: last PR #62 comment names the run, the step, the `process.title` cause and "produkcja zostaje na d2e4ab3" | none |
| Production is unchanged on `d2e4ab3` (deploy skipped) | Deploy job `deploy` was skipped (observed). Production's live sha itself not re-observed: `scripts/prod-current-sha.sh` is a production command and this docs step does not run it | Inherited, consistent with the skipped job; not observed in this step |
| `main` (`0daa4b2`) is undeployable: every Deploy build fails at this smoke step | `deploy.yml` job `build` runs `scripts/image-smoke.sh "$TAG"` on `ubuntu-latest` (native amd64) before push; the smoke's `stop_js` fails there deterministically if the lookup finds nothing | none |
| Next.js sets `process.title = "next-server (v…)"` in `node_modules/next/dist/server/lib/start-server.js` | Confirmed: `startServer` sets ``process.title = `next-server (v${"16.4.6"})` `` unconditionally; installed `next` is 16.4.6 | none |
| On native amd64 Linux that rewrites `/proc/<pid>/cmdline` | Consistent with the CI failure (the same image passed under emulation); not directly observed in this step (no native Linux host here) | Unobserved mechanism; research should reproduce it natively, e.g. a native-arch (arm64) image build on this Mac runs Node without Rosetta and should show the rewritten cmdline |
| The last-argument `server.js` lookup is in `health_js`/`stop_js` (`deploy/systemd/ai-digest-run.sh`) and in `scripts/image-smoke.sh` | `deploy/systemd/ai-digest-run.sh` has only `health_js` (in `mode_portal`). `scripts/image-smoke.sh` has `health_js` (byte-identical copy, pinned by a test) AND `stop_js` (SIGSTOP step) | `stop_js` exists only in `scripts/image-smoke.sh`, not in the wrapper |
| On the server the OB-15 hung-portal kill would never fire | True for the code on `main`: `health_js` would SIGKILL nothing and only exit 1. Today it is moot in production: `d2e4ab3` has no kill path at all and the portal unit is not enabled (runbook § 16 pending) | Latent, not live: it would bite once `0daa4b2`+ is deployed and the portal enabled |
| ci-local runs the amd64 image on a Mac under Rosetta, where the title does not change cmdline, so it was green and cannot prove cmdline-dependent behaviour | `scripts/ci-local.sh` job `image` builds `--platform linux/amd64` on this Mac; the archived impl-review F1 recorded the emulated cmdline `node --no-opt -r /proc/.reset server.js` and the green kill step | The archived impl-review F1 note "Natively the cmdline is `node server.js`, so production would have worked" was wrong; this change supersedes it |
| The container runs with `--init` (server = child of PID 1) | Confirmed: `--init` in the wrapper's portal flags and in the smoke's `portal_flags`; a test ("runs the portal under --init …") pins both | none |
| Unit tests must cover both cmdline forms | `deploy/systemd/ai-digest-run.test.ts` today only greps the JS text (`a[a.length-2]==="server.js"`, `d!=="1"`); no test executes the lookup against a fake `/proc` | Gap: the new tests need to execute the lookup logic against fixture process tables, not grep it |
| No migration, no UI, no `src/app` change | No file under `src/` is involved | none |

## Follow-ups whose Trigger names this change or portal-backup-watch follow-on work

Grep of `context/archive/*/follow-ups/review-fixes.md` for `Trigger:` lines naming `portal-backup-watch`,
`portal-proc-lookup`, `scripts/image-smoke.sh`, `deploy/systemd/ai-digest-run.sh` or the portal:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-13-portal-backup-watch` #1 check-alarm intro digest-oriented (OB-33) | first portal/backup alarm mail, or next edit of `notify-failure` | Out of scope: not fired (no `notify-failure` edit) |
| `2026-11-13-portal-backup-watch` #2 rejected `ad-backup` lines not in `runs` | a pull failing on a rejection | Out of scope: not fired |
| `2026-11-13-portal-backup-watch` #3 Docker version / `live-restore` not readable | dockerd incident or docker-ce upgrade | Out of scope: not fired |
| `2026-11-13-portal-backup-watch` #4 no `run: mode=portal` line (OB-20) | next edit of `cmd_runs` | Out of scope: `ad-ops-root` not touched |
| `2026-11-11-observability-fixes` #14, #25 and `2026-11-11-markdown-weekly-digest` #7 | next edit of `scripts/image-smoke.sh` | Already closed (digest-email-delivery p4); nothing to do. Keep the `|| fail "<what>"` convention on any new capture |
| `2026-11-11-automatic-friday-run` #13 hardening hygiene | next change to `deploy/systemd/ai-digest-run.sh` | Closed except (d) per-step env files, carried by audit-fixes-batch; out of scope (unrelated to the portal) |
| `2026-11-11-audit-fixes-batch` items with Trigger `step` / `HARDEN` flags | next change to `step` or the `HARDEN` set | Not fired: this change touches `mode_portal` `health_js` only |
| `2026-11-09-gated-server-deploy` "Reduced-env smoke" | a change to `job_image` in `scripts/ci-local.sh` | Not fired unless research decides to add a native-arch smoke to `job_image`; if it does, it fires and should be weighed then |
| `2026-11-08-ci-local` "image smoke with a reduced environment" | F-02 or a `ci-local` run on a foreign commit | Not fired by this change; out of scope |
| `2026-11-12-portal-walking-skeleton` #3 no "Verify portal" line in `deploy.yml`; #6 `portal_restart` skips a failed portal | a deploy whose portal failure was seen only by verify; portal enabled on the server | Not fired (this failure was in the build smoke, not verify); out of scope |

None is pulled into scope: this is a minimal unblock-deploy fix.

## Autonomous decisions

- **Change id and next step.** Chosen `portal-proc-lookup` (given by the orchestrator) and next step
  `/10x-research portal-proc-lookup` (fixed by the step prompt). Rejected the skill's default `/10x-plan` and the
  bug-signal `/10x-frame`. Why: the step prompt fixes the next command, and the lookup criterion (ppid==1 under
  `--init`, or another) is an open technical question that needs a native reproduction before planning; the framing
  itself (cmdline is unreliable, use a cmdline-independent criterion) is backed by the CI log and the Next.js source,
  so a frame step adds little. Would change: research failing to reproduce the rewrite natively would reopen the framing.
- **Scope kept minimal.** Chosen: only the lookup in `health_js` (wrapper and smoke, kept byte-identical) and `stop_js`
  (smoke), plus executable tests of the lookup. Rejected: pulling any triggered follow-up in, and correcting the
  archived impl-review text (archives are not edited; this change.md records the correction). Why: `main` is
  undeployable until this ships; every extra item delays the deploy. Would change: research finding that a
  cmdline-independent criterion needs a different container layout (e.g. no `--init`), which would widen the change to
  the portal flag set and its pinning tests.
- **Native proof before merge.** Not decided here, recorded for research: ci-local's amd64 emulation cannot prove
  cmdline behaviour, and the `Image` workflow refuses a dispatch off `main`. A native-arch (arm64) build on this Mac
  runs Node without emulation and may reproduce the rewrite pre-merge; the authoritative native proof remains the
  `Deploy` `build` smoke after the merge. Would change: a native amd64 runner reachable before merge.
