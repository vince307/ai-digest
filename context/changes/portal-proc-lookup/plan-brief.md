# Find the portal server process without relying on its cmdline — Plan Brief

> Full plan: `context/changes/portal-proc-lookup/plan.md`
> Research: `context/changes/portal-proc-lookup/research.md`

## What & Why

`main` cannot deploy: the `Deploy` `build` smoke (run 43416931216) failed with `cannot stop the portal server process
(no /proc entry ending in server.js)`. Natively, Next.js rewrites the server's cmdline (`process.title` →
`next-server (v`), so the hung-portal kill path (OB-15) finds nothing — in the smoke and, once deployed, in production.

## Starting Point

`health_js` (wrapper `mode_portal` and `scripts/image-smoke.sh`, byte-identical) and the smoke's `stop_js` select the
server by the last cmdline argument `server.js`. ci-local runs under Rosetta, where the cmdline is untouched, so it was
green; the only tests grep the JS text and pinned the broken predicate.

## Desired End State

The health command and the smoke find the server as the only child of PID 1 (docker-init under `--init`), reading only
`/proc/<pid>/stat`. Tests run the real JavaScript against fixture process tables of both architectures; the native
arm64 and Rosetta smokes pass locally, and the post-merge `Deploy` smoke passes natively so the deploy proceeds.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Lookup criterion | `pid != 1` and `stat` ppid (after the last `)`) `== 1` | Identical natively and under Rosetta; reads nothing Next or Rosetta controls | Research |
| Rejected criteria | cmdline (either form), `comm`, `exe`, dropping `--init` | Each differs per architecture, depends on Next's title, or makes the server unkillable | Research |
| `stop_js` strictness | exactly one match, else `matched=<pids>` and exit 1 | The smoke must prove it stopped the server, never a stray process | Plan |
| `health_js` strictness | kill every match | A stale orphan must not block killing a hung server | Plan |
| Test style | execute the real bytes against fixture `/proc` trees | The grep tests pinned the broken predicate green | Research / Plan |
| Pre-merge amd64 proof | local `buildx --platform linux/amd64` under a run tag + `image-smoke.sh` | ci-local refuses an unpushed commit; same build as `job_image` | Plan |
| Native amd64 proof | `Deploy` `build` smoke after the merge | No native amd64 host before merge | Research |
| Archived F1 error | corrected in `change.md`, archive untouched | Archives are immutable | Plan |

## Scope

**In scope:** the predicate in `deploy/systemd/ai-digest-run.sh` `health_js` and `scripts/image-smoke.sh` `health_js`
and `stop_js` (plus the `fail` text); executable tests in `deploy/systemd/ai-digest-run.test.ts`; runbook § 16 and
comments; native and Rosetta container proofs.

**Out of scope:** container flags, a portal-only smoke mode, a native ci-local job, any follow-up, `ad-ops`/`ad-deploy`,
`src/`, migrations, the archive, the profile.

## Architecture / Approach

Under `--init` the process tree is fixed: docker-init (PID 1) → server; `docker exec` and healthcheck shells enter with
ppid 0; the probe `node` is the shell's child. "Only child of PID 1" is therefore a property of the container layout the
repo already pins, not of Next or the CPU emulation.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. The server is the only child of PID 1 (tdd) | ppid predicate in three strings, executable fixture tests | A test that reads the real `/proc` in Linux CI (guarded by substitution assertions) |
| 2. Real-container proof, runbook, seam sweep (impl) | native arm64 + Rosetta proofs, § 16 text, stale-comment sweep | Native amd64 unobserved until the `Deploy` smoke |

**Prerequisites:** Docker on this Mac (sandbox disabled); research's native reproduction.
**Estimated effort:** ~2 sessions (one per phase); the amd64 image build and smoke take ~10–15 min.

## Open Risks & Assumptions

- Native amd64 is inferred from native arm64; if the `Deploy` smoke fails again `main` stays undeployable (production
  untouched on `d2e4ab3`).
- An orphaned probe reparented to PID 1 would also match: harmless for `health_js`, a loud `matched=…` failure for
  `stop_js`.

## Success Criteria (Summary)

- The `Deploy` run of the merge sha passes its `build` smoke with `PASS: portal health kills a hung server (exit 137)`
  and deploys.
- A hung portal in production is killed by its own health command (exit 137 → restart → one mail) once § 16 enables it.
