# Follow-ups — owner-login-link

Deferred from the slice; each carries a `Trigger:` line.

1. The portal reads only `portal.db`. When a portal view needs the engine data, open `ai-digest.db` read-only (never through `openDatabase`) and decide the mount of `/opt/ai-digest/root` into the portal container (today it mounts only `portal-state`).
   Trigger: S-02
   Closed by run-and-source-status: `src/core/db/read-only.ts` opens `ai-digest.db` read-only (`fileMustExist`, never `openDatabase`); the portal mounts `root` read-only at `/srv/engine` with `root/data` read-write on top (runbook § 16).

2. `migrate` accepts a database whose `user_version` is above the files the code ships only by throwing; the tolerance policy for a newer database under the previous image (rollback safety) is not written down for either track.
   Trigger: first engine migration after the portal is live
   Closed by run-and-source-status: the tolerance policy is written in `src/core/db/read-only.ts` and in `AGENTS.md` „Database access”; the portal shows „unavailable” for any other `user_version`.

3. `context/foundation/test-stack.md` § E2E is stale (auth none, a single `webServer` entry): it lacks the `setup` project, `storageState` and the SMTP sink entry on `E2E_PORT+1`.
   Trigger: next /10x-e2e-setup run

4. `context/foundation/test-plan.md` covers phase 1 only and has no portal-boundary risk (no content without a session; the link works once); phase 6 names it descriptively.
   Trigger: /10x-test-plan --refresh

5. Playwright is not a `scripts/ci-local.sh` job; the suite needs ports 3102 and 3103 (sink) free and a cold build.
   Trigger: next change to scripts/ci-local.sh

6. Impl-review F3: `src/core/portal/login.ts` `open` (used by `hasSession` from `src/proxy.ts` `proxy`) opens `portal.db`, runs the pragmas and `migrate` and closes it on every request with a session cookie; plan § Performance Considerations asked for one module-level handle per process. A misconfigured state dir also prints one `portal: db=unavailable` line per request. Keep one handle per path, migrated once, reopened after an error.
   Trigger: S-02
   Closed by run-and-source-status: one handle per path (`portal.db`, engine and runs readers) per process; F3 (bounded log map) with it.

7. Impl-review F7 and F9: anchor and escape the `src/proxy.ts` `config.matcher` exclusions (`icon.svg`, `fonts/` match as prefixes with an unescaped dot), and add the dot-segment form `next=/.//example.com` to `tests/e2e/portal-boundary.anon.spec.ts` (`portal-boundary: a verify link with an external next never leaves the portal`).
   Trigger: next change to src/proxy.ts or tests/e2e/portal-boundary.anon.spec.ts
   Closed by item-browse-and-page: the matcher is anchored (`icon\.svg$`, `reading-desk-mark\.svg$`, `fonts/`) in `src/proxy.ts` and the dot-segment form `/.//example.com` is in `tests/e2e/portal-boundary.anon.spec.ts`; confirmed at the proxy change of phase 5.
