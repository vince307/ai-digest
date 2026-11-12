# Follow-ups — portal-walking-skeleton

Deferred from the slice; each carries a `Trigger:` line.

1. No browser test exists for the portal. Set up Playwright through `/10x-e2e-setup` (decision D6) and add the first browser-level risk of the login flow.
   Trigger: S-01 planning

2. `pnpm format:check` covers `src/app` only (`prettier --check src/app`); widen the scope (and the gate step) when portal code lands elsewhere.
   Trigger: the first portal code outside `src/app`

3. `deploy.yml` has no "Verify portal" line: a portal failure after a deploy reaches `prod-verify.sh` only, not the workflow summary.
   Trigger: a deploy whose portal failure was seen only by verify

4. The Friday check (`ai-digest-check`) does not alarm on a disabled portal; a portal left disabled after the owner enabled it goes unnoticed.
   Trigger: the portal enabled for 2 weeks

5. The kit's `/login` screen has a password form; the PRD specifies a one-time link. Resolve before building the login view.
   Trigger: S-01
