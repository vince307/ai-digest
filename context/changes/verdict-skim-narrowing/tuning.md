# Live tuning — verdict-skim-narrowing

## Method

Run 2026-11-26-verdict-skim, Phase 1 (baseline), 2026-11-26 starting 01:10 Europe/Warsaw (outside the nightly 05:00 run). Frozen corpus
`corpus-2026-11-26` (20 videos + 10 posts, 0 summaries) copied to the scratchpad root `root-before`; no `data/settings.db` in it,
so `effectiveSummariseConfig` ran the image prompts. Model `SUMMARY_MODEL` (`claude-sonnet-5-5`), local subscription login,
`ANTHROPIC_API_KEY` unset (`env -u`). Prompts unchanged (HEAD): videos sha8 `e3fad1a8`, posts sha8 `e3536bfd`; every per-item line and stored
`prompt_sha256` shows them. One call per id, no retries, no item failure (`summary_failures` 0).

Calls: 30 (cap 33). `pnpm run usage` on `root-before`:

- `usage: source=summarise calls=20 tokens=455149 cost_usd=1.635766 unmeasured=0`
- `usage: source=summarise_post calls=10 tokens=77738 cost_usd=0.307005 unmeasured=0`

(API-price estimate, not a bill: about 1.94 USD.) `data/ai-digest.db` of the repo: mtime `1794351681` before and after the run. No transcript or post text is
recorded below; reasons are abridged Polish model output.

## Before (HEAD prompts)

Videos (20): watch 1, skim 9, skip 10. Posts (10): watch 0, skim 5, skip 5. The video `skim` count (9) is above 8, so the plan's default Phase 2 criteria apply (not the "at most half of before" fallback).

### Videos

| id | title | before | reason (abridged) |
|---|---|---|---|
| 0q0UbO4oqgQ | Hackers Are Coming for Your AI Coding Agent (Lock It Down Now) | skim | Większość to przegląd incydentów i oczywiste zasady higieny; warto przejrzeć sekcję rozwiązań (ok. 08:12–13:15) i uruchomić skill audytu lub ręcznie sprawdzić /hooks,… |
| 1v7ldJiyH-Y (anchor) | Tiny Software Factories: Agentic Engineering DONE WRONG | skip | Prawie 19 minut marketingowego wstępu i demo UI bez instalacji, kodu czy komend, które można uruchomić jeszcze w tym tygodniu. Jedyna wartość to pomysł (parytet… |
| 9KvI-zg4mfo | Astra 6.2 Is Unusable | skim | Nie ma tu workflow ani narzędzia do wdrożenia w tym tygodniu. Przydatna jest sekcja z oceną w pracy agentowej (ok. 36:00–42:00): problemy z długimi zadaniami,… |
| ANeMTAvDlxs (anchor) | herdr - opanuj stado agentów AI - Claude Code, Codex i Cursor w jednym workflow (Fragment 10xDevs) | watch | Da się to zainstalować i uruchomić jeszcze w tym tygodniu: skrypt instalacyjny, dwa agenty w jednym workspace i skill do komunikacji między sesjami. Film trwa 18… |
| B2rFx4Fy1us | If you like Open Models, I'm sorry | skip | Opinia o rynku modeli, bez workflow ani narzędzia do użycia w tym tygodniu. Jedyna praktyczna rada to ostrożność wobec publicznych benchmarków, a ta nie wymaga 40… |
| HQlk9RGx2dk | Where was Google hiding this? | skim | Nie ma tu workflow do powtórzenia, ale jest powód, by przetestować Neon w Antigravity lub T3 Code jeszcze w tym tygodniu. Wystarczą sekcje z testami kodu (ok.… |
| PuHDu3Kn8sQ | The Meta Software Factory: Advanced Agentic Engineering | skip | Demo autorskiego frameworku (Tiny Software Factories), którego nie da się użyć w tym tygodniu bez kursu autora. Wzorce (szablon + backport, bramki zatwierdzeń, owner… |
| RYIV5E2Xq60 (anchor) | I REALLY Want Open Models to Win, But They Just Don't Cut It (Yet) | skim | Przydatna jest głównie końcówka (od ok. 15:21) o podziale planowanie/review na frontierze i implementacja na open modelu. Autor obiecuje setup w osobnym materiale,… |
| TDoXk7o3rxs | I'm gonna miss coding | skip | Brak workflow, komend i narzędzi do użycia w tym tygodniu. Jedyna konkretna treść to sponsorowana reklama Depot, a reszta to opinie i anegdoty. |
| TWoS5Nmyoc8 | Stop Searching For the Perfect Model | skim | Przydatna jest jedna idea: review przez modele z różnych rodzin z progiem oceny i limitem rund. Reszta to sponsor, anegdoty i dygresje. Pełne wdrożenie zależy od T3… |
| XzjSx7u9mGw (anchor) | AI Engineering Full Course - Build and Deploy a Real AI App | skip | Kurs wprowadzający w Pythonie (FastAPI, Pydantic AI) z długim setupem Google Cloud i Dockera; nie pokazuje workflow ani narzędzia, które senior TS/Node mógłby… |
| ZBTegd8DUZM | LIVE: Writing code that doesn't suck with the creators of Pi | skip | Dyskusja opiniotwórcza bez demo i konkretnych kroków do wdrożenia w tym tygodniu. Dwa pomysły (triage bot z failującym testem, adversarial review wieloma modelami) da… |
| _fEoLWNME_Q | Produktywność czy wypalenie - jak AI wpływa na specjalistów IT / Gość: Piotr Nabielec | skip | Film nie pokazuje żadnego narzędzia ani workflow AI do użycia w pracy. To luźna rozmowa o wypaleniu i produktywności. Jedyny wartościowy fragment (5 poziomów,… |
| a90pZ1DSyls | This Skill Turns Claude Code Into an Expert Video Editor (I'm Giving It Away) | skim | Skill da się zainstalować od razu, ale ma sens tylko przy montażu własnych wideo. Warto przejrzeć sekcję o budowie skilla (tabela kroków, skrypty, lessons.md); reszta… |
| ayPHxPGLjVc | 6 Boring But In Demand AI Projects That Pay Really Well | skip | Przegląd rynku i rady biznesowe bez konkretnego narzędzia ani workflow do zastosowania w tym tygodniu; większość to rzeczy, które senior full-stack już zna. |
| hYIymEMB9x4 | Fable 5.2 is CRACKED but THIS goes BEYOND THE MODEL | skip | Demo własnego, niepublicznego narzędzia i promocja serii kursu. Nie ma narzędzia ani workflow do użycia jeszcze w tym tygodniu. Wzorzec lead + wyspecjalizowani agenci… |
| jVBlkOF8sHk | Watch me ship a 21,000-line feature with mattpocock/skills | skim | Film trwa 69 minut i dużo w nim czasu na dyktowanie odpowiedzi w konkretnym projekcie Matta. Najwięcej wartości mają sekcja grill-with-docs (początek) i retro (od ok.… |
| k87Iqft91j8 | The Most Dangerous AI Agent Is an Overly Helpful One (It's Not Why You Think) | skim | Checklista jest dobra koncepcyjnie (guardrails egzekwowane poza promptem, egress allow list), ale to materiał sponsorowany pod platformę w public preview i bez… |
| r5iPi8RL7A8 | 5 Types of AI Software Factories Clearly Explained | skim | Przydatny jest model release factory (12:06–16:30) i podział według poziomu human-in-the-loop. Nie ma tu demo ani komend do użycia od ręki. Open-source'owa factory… |
| sof3vW4mHTs | The making of Anthropic | skip | To film wizerunkowy i historyczny bez demonstracji narzędzi, komend czy workflow. Jedyna użyteczna informacja to krótka wzmianka o Mythos i Glasswing, bez szczegółów… |

### Posts

| id | title | before | reason (abridged) |
|---|---|---|---|
| post-02f125d9c6cc4401 | llm-gemini 0.38 | skip | To krótka notka o wydaniu wtyczki z komentarzem o cenniku i pelikanami, bez workflow do zastosowania od razu. Jedyna użyteczna informacja to ceny Gemini 4 i… |
| post-0b260d07579db847 | Three LLM inflection points in twelve months | skim | To retrospektywa z osobistymi opiniami, bez komend ani workflow do użycia od razu. Przydatna jest tylko część o klasie modeli Fable i zasada „cel plus właściwe… |
| post-6bdd117d6a37820d | The Pulse: Is Amazon’s writing culture collapsing because of AI? | skip | Fragment nie zawiera żadnego narzędzia, funkcji ani workflow do użycia w pracy. To newsowy przegląd branży, więc nie ma tu nic do wdrożenia w tym tygodniu. |
| post-82a2835c3cd39abe | Scaling Linear’s GTM to $100M ARR — Cristina Cordova, COO | skim | Przydatna jest część o agentach, MCP i Loops (ok. 20:00–23:39) oraz o cenniku coding sessions. Reszta (sprzedaż, SDR, support, headcount) to wiedza biznesowa bez… |
| post-8eb21a7f8f83d623 | [AINews] Gemini 4 Neon: GDM's Opus/Sol Contender | skim | Przydatna jest sekcja o Neonie: ceny, dostępność w Cursorze i Copilocie, wyniki CursorBench oraz uwagi o błędach capacity. Reszta to zbiór newsów, z których tylko… |
| post-a457925fbd609abe | PostgreSQL 19 Released | skim | Wpis jest krótki, a przydatna jest tylko jedna część: wzorzec z WAIT FOR LSN. Przyda się, jeśli czytasz z replik. Inaczej nie ma tu nic do zastosowania od razu, a to… |
| post-b185934b78bd61e8 | The War Against Slop and an Emerging Weapon to Fight it: Formal Verification | skip | Wpis opisuje firmy i wizję, bez workflow ani narzędzia, którego da się użyć od razu w pracy z TypeScriptem i Reactem. Skupia się na C, Lean i dowodach matematycznych.… |
| post-cbbac7c3e4543d8e | How Anthropic builds software in 2026 with Katelyn Lesse | skim | Przydatna jest lista 12 wniosków na górze wpisu (shadow traffic jako harness weryfikacji, klasyfikator ryzyka w code review, agent przy oncall). Reszta to ogólny… |
| post-d26bd4b314a87a65 | datasette-charts 0.1a0 | skip | To krótka notka o wydaniu alfy wtyczki do Datasette. Nie opisuje workflow z AI, który dałoby się zastosować od razu, a wątek Claude Fable 5.2 ogranicza się do jednego… |
| post-f27b1f34ce20932c | Quoting Levent Alpöge | skip | To dwuakapitowy cytat bez narzędzi, komend ani workflow do użycia w TypeScript/Node/React; twierdzenie matematyczne jest niezweryfikowane i niezwiązane z codzienną pracą. |

### Anchors vs the archived tuning

`ANeMTAvDlxs` watch, `XzjSx7u9mGw` skip, `RYIV5E2Xq60` skim, `1v7ldJiyH-Y` skip — all four equal the verdicts in
`context/archive/2026-11-10-video-verdict-summary/tuning.md`: no sampling drift measured on the anchors in this run.

## After

(Phase 2.)
