# Prompt startowy — nowa sesja Claude Code

Wklej poniższy blok jako pierwszą wiadomość w sesji uruchomionej w `/Users/kamilp/Dev/ai-digest`.
Zapisany 2026-11-06, po przeniesieniu flow 10xDevs (skille, hooki, uprawnienia) z CoiledSpring / Martynka-urządza.

```
Kontekst: AI Digest — osobisty tygodniowy digest filmów i blogów o AI tooling (transkrypty → Claude Agent SDK → Markdown + e-mail), faza 1 = silnik CLI z crona na VPS, faza 2 = Next.js nad tym samym silnikiem. Budujemy od zera łańcuchem 10xDevs opisanym w CLAUDE.md. Plan jest w ai-digest-2-PLAN.md. Projekt UI (designs/) dotyczy fazy 2 i może jeszcze nie istnieć.

Stan na 2026-11-06:
- Repo nie ma `git init`, commita ani remote'a. `.claude/` jest w .gitignore i zostaje lokalne — nigdy go nie commituj.
- context/foundation/ jest puste (tylko README). Bootstrapu nie ma.
- Skille 10x-* są wersją z CoiledSpring (10x-autonomous-run z 2026-10-23, stack-agnostic). Nie edytuj ich references/ ani scripts/ pod ten projekt — to, co projektowe, idzie do context/foundation/autonomous-run.md + .env przez `/10x-autonomous-run --setup`.
- Hooki (.claude/hooks/) są no-op do czasu, aż w node_modules/.bin pojawią się eslint/tsc/vitest.

Plan pracy, w tej kolejności, jeden krok naraz, z potwierdzeniem przed przejściem dalej:
1. `git init` (gałąź main), pierwszy commit (wszystko poza .claude/) i prywatne repo na GitHubie przez `gh repo create`.
2. /10x-shape na podstawie ai-digest-2-PLAN.md → shape-notes.md. Zakres fazy 1 = §1–7 planu; §8 (web) to osobny etap roadmapy.
3. /10x-prd → /10x-tech-stack-selector → /10x-bootstrapper → /10x-agents-md → /10x-roadmap.
4. Moduł 3, jednorazowo po bootstrapie: /10x-test-plan → /10x-configure-hook. /10x-e2e-setup dopiero przy fazie 2 (faza 1 to CLI bez UI).
5. /10x-autonomous-run --setup, potem dry run jednego slice'a z fazą tdd.

Zasady: pliki w designs/ są read-only. Commity Conventional Commits po polsku. Nie uruchamiaj kroków 4–5 przed zakończeniem 3. Jeśli jakiś skill pyta o coś, co da się wyczytać z repo — czytaj, nie pytaj.

Zacznij od kroku 1 i zatrzymaj się po nim.
```

## Po wykonaniu kroku

Odhaczaj tutaj, żeby kolejna sesja wiedziała, gdzie jesteśmy (albo podaj jej ten plik zamiast promptu):

- [x] 0. `.claude/settings.local.json` skopiowany z `docs/claude-settings.local.json` (uprawnienia; patrz niżej)
- [x] 1. `git init` + pierwszy commit + remote `origin`, gałąź `main`
- [x] 2. `/10x-shape` → `context/foundation/shape-notes.md`
- [ ] ~~3a. `/10x-prd`~~ (gotowe) · ~~3b. `/10x-tech-stack-selector`~~ (gotowe) · ~~3c. `/10x-bootstrapper`~~ (gotowe) · ~~3d. `/10x-agents-md`~~ (gotowe) · 3e. `/10x-roadmap`
- [ ] 4a. `/10x-test-plan` · 4b. `/10x-configure-hook` · (4c. `/10x-e2e-setup` — faza 2)
- [ ] 5a. `/10x-autonomous-run --setup` (profil `status: confirmed`) · 5b. dry run jednego slice'a

## Skąd co pochodzi

- `.claude/skills/10x-*`, `.claude/prompts/`, `.claude/settings.json`, `.10x-cli-manifest.json` — kopia z CoiledSpring (identyczna z kursem 10xDevs40 poza `10x-autonomous-run`, który ma poprawki z runów CS i Martynki). Pominięte: `legacy/`, skille Phasera z Martynki.
- `.claude/skills/playwright-cli` — wspólny w obu projektach, zostaje na fazę 2.
- `.claude/hooks/*.sh` — wariant z Martynki (guardy na brak narzędzi), z `node_modules/.bin/…` zamiast `npx` (plan zakłada pnpm).
- `docs/claude-settings.local.json` — uprawnienia: część wspólna CS i Martynki, bez ssh/deploy/vercel. Claude nie może sam zapisać `.claude/settings.local.json`; skopiuj ręcznie:
  `cp docs/claude-settings.local.json .claude/settings.local.json`
  Wpisy pod VPS (`Bash(ssh ai-digest-ops *)`, skrypty deploy) dojdą po `/10x-infra-research` / deployu.
- Aktualizacje skilli z kursu: `.10x-cli.json` + manifest są na miejscu, więc `npx @przeprogramowani/10x-cli` zadziała jak w tamtych projektach.
