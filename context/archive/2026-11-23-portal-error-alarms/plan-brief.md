# portal-error-alarms — Plan Brief

> Full plan: `context/changes/portal-error-alarms/plan.md`
> Research: `context/changes/portal-error-alarms/research.md`

## What & Why

The portal reports its own errors since `portal-client-errors`, but nobody is told: no line ever becomes an alarm, the
lines cannot be tied to a release, limits cut reports silently, and the production image does not even contain the
window reporter (`src/instrumentation-client.ts` is not copied into the build). This change closes twelve audit
findings (11-23e, 11-23n) so a portal failure reaches the owner the next morning, named by release.

## Starting Point

`Dockerfile` copies six of seven `src/` entries; no sha reaches the image except a label. Server lines
(`request_error`, `client_error`) carry no release; 413/415, the cap window and the 60 s dedup are silent; the client
marks a report sent before `fetch`. The wrapper reads no portal line; `ssh ad-ops runs` has no times.

## Desired End State

Every image carries the reporter (guarded by a test and an image-smoke PASS line) and a validated build id
(`portal: start … build=<12 hex|none>`, `tag=`/`build=` on error lines, `build=same` vs a stale tab). Limits leave
counts. Streams, Stop and the manual-run poll report precise fixed words. The share composer asks for a refresh on
skew; the landing has its own boundary with a plain „Zaloguj” link. The daily run counts owner-visible portal errors
and sends an advisory „ostrzeżenie” over the thresholds; `ssh ad-ops runs` lines carry ISO times.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Image guard | `COPY src ./src` + Vitest copies test + smoke PASS | the selective list caused the miss; the test catches the next one | Research |
| Release id | baked `ARG AI_DIGEST_BUILD_SHA` → client `NEXT_PUBLIC_*` + runtime `ENV`; 4 builders pass it | one source for both halves, no reinstall dependency | Research |
| Line width | 12-hex prefix, `same`/`none`/`other` | stays under `cmd_runs` 300-char budget; raw client value never logged | Research |
| OB-232 placement | daily run, advisory `portal-errors`, 24 h | the check timer is weekly; advisory keeps the digest stamp | Plan |
| Thresholds | request_error ≥ 3, owner client_error ≥ 5, owner skew ≥ 3, owner capped ≥ 1; anon never | one owner, deduped lines, post-deploy skews expected | Research/Plan |
| Retry | one retry after 2 s on throw/429/5xx; mark only on 2xx or final 4xx | no lost report, no loop (`MAX_SENDS` counts attempts) | Plan |
| `dropped=`/`suppressed=` | lazy, on the next call/emission | no timers in the route process | Plan |
| `cmd_runs` times | `-o short-iso`, normalised prefix, every `^` anchor prefixed, cut 330 | time without losing message budget | Research/Plan |
| Landing boundary | own `error.tsx`, reports via `@/lib/client-error`, static render test, no E2E | no product path crashes the landing; import guard stays | Plan |
| Copy | reuse `unavailable`, „Coś poszło nie tak”, „Spróbuj ponownie”, „Zaloguj”; two new sentences as `[human]` rows | fewer owner decisions | Research |

## Scope

**In scope:** NEW instrumentation-client copy; OB-232, OB-233, OB-234, OB-236, OB-237, OB-239, OB-240, OB-242, OB-246
(11-23e); OB-212, OB-230 (11-23n); follow-ups F3 (fixed), F4/F6/OB-48 (closed).

**Out of scope:** Friday-check placement, E2E landing crash, a client report about the client cap, an OB-230 badge,
Next `deploymentId`, OB-46 (re-deferred), migrations, unit files, roadmap.

## Architecture / Approach

Image first (complete + identified), then server words before the client sends them, then client and views, then the
wrapper/ops vertical (counter → advisory token → mail sentence; `cmd_runs` anchors) with the runbook and seam sweep,
and last the browser proofs. New image and old wrapper (and the reverse) both degrade safely.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Image completeness and release identity (tdd) | whole `src/` copy, guard test, build arg in 4 builders, `build=` start line, smoke PASS | a builder missed (grep-backed list in the plan) |
| 2. Server channel and lines (tdd, e2e yes) | `tag=`/`build=`, refusal/drop/suppressed counts, new words, `dangling_active` | tail order breaks `cmd_runs` tail rule |
| 3. Client reporter and streams (tdd, e2e yes) | retry, `network`/`client`/`cut`, Stop window, poll report, `build` in body | key-list specs |
| 4. Views (impl, e2e yes) | share notice, removal sentence, landing boundary | landing import guard |
| 5. Alarm, runs times, runbook, seam sweep (tdd) | daily `portal-errors`, `ssh ad-ops runs` times + `chat_fake=` | every `^` anchor in `cmd_runs` |
| 6. Browser proofs (e2e) | share skew, stream cut, poll once | fake chat setup for the share page |

**Prerequisites:** branch at `aa58b2d`; Docker for shellcheck/actionlint/installer test; ports 3100, 3102, 3103 free.
**Estimated effort:** six phase sessions plus impl-review (image build) and ship with a `deploy/` reinstall.

## Open Risks & Assumptions

- `dropped=` may never print if no later report arrives; thresholds are a first guess.
- `short-iso` offset spelling varies by systemd version (ERE accepts both).
- Two visual states need local uncommitted edits (reverted at once).

## Success Criteria (Summary)

- An image of this change passes image smoke with the reporter and build id lines; one without the arg logs `build=none`.
- A portal error line in `ssh ad-ops runs` shows its time and release; a bad portal day brings an „ostrzeżenie” mail.
- Owner accepts the two new sentences and the alarm policy.
