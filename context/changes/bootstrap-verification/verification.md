---
bootstrapped_at: 2026-11-06T22:04:00Z
starter_id: next
starter_name: Next.js
project_name: ai-digest
language_family: js
package_manager: pnpm
cwd_strategy: subdir-then-move
bootstrapper_confidence: verified
phase_3_status: ok
audit_command: pnpm audit --json
---

## Hand-off

```yaml
starter_id: next
package_manager: npm
project_name: ai-digest
hints:
  language_family: js
  team_size: solo
  deployment_target: self-host
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: verified
  path_taken: custom
  quality_override: false
  self_check_answers:
    typed: true
    from_official_starter: true
    conventions: true
    docs_current: true
    can_judge_agent: true
  has_auth: false
  has_payments: false
  has_realtime: false
  has_ai: true
  has_background_jobs: true
```

Package manager overridden for this run: `pnpm` instead of `npm`, as `ai-digest-2-PLAN.md` assumes and as announced in the stack selection.

### Why this stack

Rejestr nie ma startera TypeScript dla CLI, więc autor świadomie wybrał Next.js jako bazę repo zamiast minimalnego CLI poza rejestrem. Ten wybór zachowuje działający łańcuch i szkielet gotowy na fazę 2 z tym samym silnikiem i bazą. Kosztem są React, Tailwind i szablon UI, które faza 1 pomija, bo jej Non-Goals wykluczają UI; silnik CLI żyje obok nich, uruchamiany z crona. Next.js przechodzi wszystkie cztery bramki jakości i ma sprawdzone tworzenie szkieletu. Karta startera przewiduje `npm`, a plan projektu zakłada `pnpm`, więc menedżer trzeba nadpisać przy bootstrapie. Wdrożenie to własny VPS, z automatycznym wdrożeniem po scaleniu przez GitHub Actions. Uwierzytelnianie modelu i pozostałe biblioteki są opisane w blokach Forward w `shape-notes.md`.

## Pre-scaffold verification

| Signal      | Value                                      | Severity | Notes                                             |
| ----------- | ------------------------------------------ | -------- | ------------------------------------------------- |
| npm package | create-next-app v16.4.5 modified 2026-11-05 | fresh    | resolved from cmd_template                        |
| GitHub repo | not run                                    | n/a      | card docs_url is nextjs.org, not a GitHub URL     |

## Scaffold log

**Resolved invocation**: `npx --yes create-next-app@latest ai-digest --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --disable-git`
**Strategy**: subdir-then-move
**Exit code**: 0
**Files moved**: 13 top-level entries (including generated `.next`, `next-env.d.ts`, `node_modules`)
**Conflicts (.scaffold siblings)**: none
**.gitignore handling**: append-merged, with the deviation below
**.bootstrap-scaffold cleanup**: temporary directory `ai-digest/` removed after the move

### Deviations from the documented procedure

- **Temporary directory name.** The first run with `.bootstrap-scaffold` exited 1 and created nothing: `name cannot start with a period`. The directory-name rule cannot work for this starter. The run used `ai-digest`, which also gives the correct package name.
- **Non-interactive flags.** The run used `CI=1` and `--disable-git`, to avoid prompts and because the repository already has git.
- **`.gitignore`.** The scaffold line `.env*` was not appended, because after `!.env.example` it would ignore `.env.example` again. Existing rules already ignore `.env` and `.env.*`. A `.pnpm-store/` line was added.
- **Local pnpm.** pnpm is not installed on this machine, so pnpm 12.18.0 ran from the session scratch directory. `package.json` pins `pnpm@12.18.0`.
- **Unexpected store.** The run created `.pnpm-store/` (930 MB) in the repository root. It was moved to the session scratch directory; `node_modules` holds independent copies.

### CLI message after success

After `Success!` the CLI printed `Aborting installation` and `RangeError: Maximum call stack size exceeded`, from a retrying file write. Exit code was 0 and the scaffold is complete. The likely cause, inferred and not confirmed, is the sandbox blocking the CLI's preference write in the home directory.

### Checks after the move

- `node_modules/.bin/tsc --noEmit`: exit 0
- `node_modules/.bin/eslint .`: exit 0

## Post-scaffold audit

**Tool**: `pnpm audit --json`, because `npm audit` requires an npm lockfile
**Summary**: 0 CRITICAL, 0 HIGH, 1 MODERATE, 0 LOW
**Direct vs transitive**: 0/0/0/0 direct of total 0/0/1/0

#### CRITICAL findings

None.

#### HIGH findings

None.

#### MODERATE findings

- `minimatch` `>=7.0.0 <11.0.1`: potential denial of service via globparts amplification. Fixed in `>=11.0.1`. Transitive through `eslint-config-next` (ESLint tooling).

#### LOW / INFO findings

None.

## Hints recorded but not acted on

| Hint                    | Value                |
| ----------------------- | -------------------- |
| bootstrapper_confidence | verified             |
| quality_override        | false                |
| path_taken              | custom               |
| self_check_answers      | all true             |
| team_size               | solo                 |
| deployment_target       | self-host            |
| ci_provider             | github-actions       |
| ci_default_flow         | auto-deploy-on-merge |
| has_auth                | false                |
| has_payments            | false                |
| has_realtime            | false                |
| has_ai                  | true                 |
| has_background_jobs     | true                 |

## Next steps

Next: `/10x-agents-md` sets up agent context.

Useful manual steps in the meantime:
- Install pnpm 12.18.0 on this machine and on the VPS, for example with `corepack enable pnpm`.
- Keep the block written by Next.js in `AGENTS.md` when generating the project guide; `next dev` re-adds it.
- Address the audit finding per the project's risk tolerance.
