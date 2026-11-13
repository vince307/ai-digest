# Test stack

## E2E

<!-- Written by /10x-e2e-setup. Re-run it to change this section; other skills only read it. -->

- runner: Playwright Test, @playwright/test 1.65.0
- config: playwright.config.ts
- single-spec command: pnpm exec playwright test tests/e2e/<name>.spec.ts
- full-suite command: pnpm exec playwright test
- base URL: http://127.0.0.1:3102
- port: 3102 (the E2E port of the autonomous-run profile § 3; 3000 and 4321 are the maintainer's, 3100 the gate, 3101 the visual gate; Next.js default 3000 is refused by `scripts/portal-local.sh`; override with E2E_PORT)
- web server command: pnpm build && scripts/portal-local.sh serve $E2E_PORT; reuseExistingServer outside CI
- auth setup project: none (no login before S-01; S-01 adds a `setup` project and storageState)
- storageState: none
- seed: tests/e2e/seed.spec.ts — protects portal-shell-renders: the standalone build renders the root page with the kit's styles and the static mark (a build without `.next/static` turned it red at setup)
- browser CLI: npx -y @playwright/cli (no global `playwright-cli` on this machine), command skill at .claude/skills/playwright-cli/SKILL.md
- updated: 2026-11-13
