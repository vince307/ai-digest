# AI Digest

A self-hosted digest of new videos and blog posts from AI and developer-tooling creators. It fetches transcripts,
summarises each item with a watch / skim / skip verdict through the Claude Agent SDK, and mails two editions a week
(Tuesday and Friday). A Next.js portal on top of the same engine and database lets the owner browse items, chat
about a single video, tune prompts and sources, invite guests, and run the newsletter and a read-only demo.

The product is in Polish (digest, e-mails, UI copy); code, comments and engineering docs are in English.

It runs in production on a small VPS and has delivered the digest on its own every week since November 2026.

## Why this repository is public

The code is only half of it. This repo is also a record of **how** the application was built: a plan-driven,
agent-assisted workflow where every change goes through the same written chain and the same automated gates,
and where each decision, review and production finding is kept next to the code.

| | |
|---|---|
| Built | 2026-11-06 → today, three milestones closed or in progress |
| Changes | 74 archived changes, each with research, plan, reviews and hand-off |
| Tests | 270 Vitest files, 42 Playwright specs, container tests for the server installer |
| Audits | 42 observability audits feeding batched fix slices |
| Ops | Docker + systemd timers, forced-command SSH accounts, alarms by e-mail, nightly verified backups |

## The workflow

```mermaid
flowchart LR
    A[Shape notes] --> B[PRD]
    B --> C[Tech stack]
    C --> D[Roadmap<br/>milestones → vertical slices]
    D --> E

    subgraph E[Per slice]
        direction LR
        E1[research] --> E2[plan] --> E3[plan review] --> E4[implement / TDD / E2E] --> E5[implementation review] --> E6[archive]
    end

    E --> F[PR]
    F --> G{{ci-local gate<br/>lint · types · unit · build<br/>ops checks · image smoke · E2E}}
    G --> H[deploy + verify<br/>rollback on defect]
    H --> I[observability audit]
    I -->|findings batched| D
```

- **Foundation documents** set direction before any code: [`context/foundation/`](context/foundation/) holds the
  PRD (and its versions), tech-stack decision, roadmap, test plan, lessons and the human decision ledger.
- **Every change is a folder** in [`context/archive/`](context/archive/): `change.md` (identity and scope),
  `research.md`, `plan.md` with a progress table, `reviews/` (plan review, implementation review, visual review),
  `handoff.md` and follow-ups. A good example to start with:
  [`2026-11-29-newsletter-signup`](context/archive/2026-11-29-newsletter-signup/).
- **Gates, not good intentions.** Agent edits are linted and tested on every write by local hooks; the merge
  gate is the `ci-local` commit status produced by [`scripts/ci-local.sh`](scripts/ci-local.sh), which runs lint,
  type-check, Vitest, the Next.js build, shell/workflow linters, the installer's container test, the image smoke
  test and the whole Playwright suite in Docker on the exact commit.
- **Production feeds back into the plan.** [`scripts/prod-verify.sh`](scripts/prod-verify.sh) decides between
  "ok", "roll back" and "external problem"; the daily guardian and check runs mail alarms with fixed, parseable
  log words; observability audits in [`context/audits/observability/`](context/audits/observability/) are
  batched into fix slices on the roadmap.
- **Humans decide the human things.** Rows that need the owner (copy acceptance, go-live, consent text) are
  tagged and resolved in dedicated decision sessions, recorded in
  [`context/foundation/human-ledger.md`](context/foundation/human-ledger.md).
- **Agent rules live in the repo**: [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md) (the contract every
  agent session reads), [`context/foundation/autonomous-run.md`](context/foundation/autonomous-run.md) with its
  machine half [`autonomous-run.env`](context/foundation/autonomous-run.env) (gate commands, deploy, verify and
  rollback for unattended runs), and [`docs/claude-settings.local.json`](docs/claude-settings.local.json)
  (the permission allow/deny list the agent works under).

The workflow follows the [10xDevs](https://10xdevs.pl) course chain; the course's own skills are not part of this
repository.

## Architecture

```
            cron / systemd timers                         browser
                    │                                        │
         ┌──────────▼──────────┐                  ┌──────────▼──────────┐
         │  Engine CLI (Node)  │                  │  Portal (Next.js 16) │
         │ fetch → transcripts │                  │  owner · guest · demo│
         │ → summarise → build │                  │  chat · settings ·   │
         │ → send → newsletter │                  │  newsletter · status │
         └──────────┬──────────┘                  └──────────┬──────────┘
                    │        same src/core/ operations        │
                    └──────────────┬──────────────────────────┘
                                   ▼
                     SQLite stores (one file per concern,
                     forward-only migrations, rollback-safe)
```

- **Engine** (`src/core/`): YouTube Data API and RSS/Atom collection, transcript fetchers with fallback,
  summaries through one Claude Agent SDK adapter per use, Markdown digest and SMTP delivery. Every command has
  fixed exit codes and log words that the wrapper and alarms parse.
- **Portal** (`src/app/`): server components by default, one proxy gate for every route, role guards checked by
  a test that scans every page, route and Server Action. Every portal action calls the same engine operation as
  the CLI.
- **Ops** (`deploy/`, `scripts/`): one image with two entrypoints, systemd units and a wrapper that decides its
  own alarms, restricted SSH accounts for the agent and the deploy, Caddy in front of the portal, and verified
  nightly snapshots pulled to a home device. The runbook is [`deploy/README.md`](deploy/README.md).

## Stack

TypeScript, Node 22, pnpm, Next.js 16 (App Router), Tailwind CSS 4, SQLite (`better-sqlite3`), Claude Agent SDK
(subscription auth, no API key), nodemailer, Vitest, Playwright, Docker, systemd, Caddy.

## Running it locally

```bash
pnpm install
cp .env.example .env          # YouTube API key, SMTP settings
pnpm run fetch                # collect new videos and posts
pnpm run transcripts
pnpm run summarise            # needs a logged-in Claude subscription
pnpm run build-digest
pnpm dev                      # the portal
node_modules/.bin/vitest run  # unit tests
pnpm exec playwright test     # browser tests
```

Every command, its output lines and exit codes are documented in [`AGENTS.md`](AGENTS.md#commands).

## License

[MIT](LICENSE).
