# Follow-ups — owner-login-link

Deferred from the slice; each carries a `Trigger:` line.

1. The portal reads only `portal.db`. When a portal view needs the engine data, open `ai-digest.db` read-only (never through `openDatabase`) and decide the mount of `/opt/ai-digest/root` into the portal container (today it mounts only `portal-state`).
   Trigger: S-02

2. `migrate` accepts a database whose `user_version` is above the files the code ships only by throwing; the tolerance policy for a newer database under the previous image (rollback safety) is not written down for either track.
   Trigger: first engine migration after the portal is live

3. `context/foundation/test-stack.md` § E2E is stale (auth none, a single `webServer` entry): it lacks the `setup` project, `storageState` and the SMTP sink entry on `E2E_PORT+1`.
   Trigger: next /10x-e2e-setup run

4. `context/foundation/test-plan.md` covers phase 1 only and has no portal-boundary risk (no content without a session; the link works once); phase 6 names it descriptively.
   Trigger: /10x-test-plan --refresh

5. Playwright is not a `scripts/ci-local.sh` job; the suite needs ports 3102 and 3103 (sink) free and a cold build.
   Trigger: next change to scripts/ci-local.sh
