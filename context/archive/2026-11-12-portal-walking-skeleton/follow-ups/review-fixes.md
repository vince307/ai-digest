# Follow-ups — portal-walking-skeleton

Deferred from the slice; each carries a `Trigger:` line.

1. No browser test exists for the portal. Set up Playwright through `/10x-e2e-setup` (decision D6) and add the first browser-level risk of the login flow.
   Trigger: S-01 planning
   Closed by owner-login-link: Playwright set up by `/10x-e2e-setup`; the first login-flow browser specs land in S-01 phase 6.

2. `pnpm format:check` covers `src/app` only (`prettier --check src/app`); widen the scope (and the gate step) when portal code lands elsewhere.
   Trigger: the first portal code outside `src/app`
   Closed by owner-login-link: `format:check` now covers `src/app src/components src/lib src/proxy.ts`.

3. `deploy.yml` has no "Verify portal" line: a portal failure after a deploy reaches `prod-verify.sh` only, not the workflow summary.
   Trigger: a deploy whose portal failure was seen only by verify

4. The Friday check (`ai-digest-check`) does not alarm on a disabled portal; a portal left disabled after the owner enabled it goes unnoticed.
   Trigger: the portal enabled for 2 weeks

5. The kit's `/login` screen has a password form; the PRD specifies a one-time link. Resolve before building the login view.
   Trigger: S-01
   Closed by owner-login-link: the login screen is the one-time-link form, no password field.

## From impl-review (2026-11-12)

6. `deploy/ops/ad-deploy-root` `portal_restart` restarts only an `active` portal. An enabled portal in `failed` (start limit hit, e.g. after a dockerd restart) is skipped by the deploy but rejected by `prod-verify.sh`, so the run's rollback fails verify the same way (stuck rollback, maintainer step). Option: when `systemctl is-enabled` says `enabled`, `reset-failed` + `restart`. Mitigated for now by the runbook § 16 „Uwagi” line.
   Trigger: the portal enabled on the server (row 6.13), or a deploy/rollback whose verify failed on `portal_active=failed`

7. `scripts/portal-local.sh` smoke reuse branch (decision 18) accepts any listener answering `ok` on the port: a server left running from an older build passes the smoke on stale code (false PASS), and `scripts/portal-local.test.ts` has no reuse case. Option: compare the served build id with `.next/BUILD_ID`, or let the profile's smoke start its own server on a port the baseline does not use.
   Trigger: the next change to `scripts/portal-local.sh` or to profile § 2/§ 3, or a smoke PASS later contradicted by the build
   Closed by owner-login-link: the smoke's reuse branch now checks the served stylesheet against `.next/` and refuses another build, with a test.

8. `next.config.ts` leaves the image optimiser (`/_next/image`, sharp) on with defaults; the portal has no raster image. Set `images: { unoptimized: true }` until a view needs it (smaller public surface).
   Trigger: S-01 (first portal view behind login)
   Closed by owner-login-link: `images: { unoptimized: true }` in `next.config.ts`.

9. Docker Engine before 28.0 lets hosts on the same L2 segment reach ports published on `127.0.0.1` (portal 3100, CoiledSpring 4321). Runbook § 16 step 1 checks ≥ 25 only; check the server's version and require ≥ 28 if older.
   Trigger: runbook § 16 step 1 on the server (row 6.10)

10. `caddy validate` of `deploy/caddy/` runs by hand only (runbook § 16); `deploy/caddy/caddy.test.ts` is static. Add the pinned `caddy:2.10.2` validate to CI job `ops-check`.
    Trigger: the next change under `deploy/caddy/`
