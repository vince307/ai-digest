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

## After (new prompts, version 1)

Phase 2, 2026-11-26 about 01:25 Europe/Warsaw. Same corpus, fresh root `root-after` (copied from `corpus-2026-11-26`, no `data/settings.db`),
same model, same method (one single-id call per id, no retries, no item failure, `summary_failures` 0). New prompts: videos sha8 `0c572835`
(`summarise.md`), posts sha8 `0b0cb4bd` (`summarise-post.md`); every stored `prompt_sha256` shows them (before: `e3fad1a8` / `e3536bfd`).
Only the `verdict` bullets changed (`skim` needs a bounded, applicable, not-already-in-`tldr` part named in `verdict_reason`; `skip` lists typical
members; tie-break „W razie wątpliwości między `skim` a `skip` wybierz `skip`.”).

Calls: 30. `pnpm run usage` on `root-after`: `summarise calls=20 tokens=439934 cost_usd=1.594345`; `summarise_post calls=10 tokens=80600 cost_usd=0.295493`
(API-price estimate, about 1.89 USD). Total over the change at this point: 60 calls (cap 90); the implement step ran no re-tune round, the impl-review step ran one (§ Re-tune round, 90 calls in all). `data/ai-digest.db` mtime `1794351681`
before and after.

### Videos

| id | title | before | after | reason after (abridged) |
|---|---|---|---|---|
| 0q0UbO4oqgQ | Hackers Are Coming for Your AI Coding Agent (Lock It Down Now) | skim | watch | Film daje workflow do zastosowania jeszcze w tym tygodniu: audyt /hooks i /mcp, limity na kluczach API, hook blokujący .env i skill do skanowania repo (link w opisie).… |
| 1v7ldJiyH-Y | Tiny Software Factories: Agentic Engineering DONE WRONG | skip | skip | Film to wprowadzenie i demo koncepcji „tiny software factory" bez podania repo, komend ani konfiguracji, więc nie da się z niego nic wdrożyć w tym tygodniu. |
| 9KvI-zg4mfo | Astra 6.2 Is Unusable | skim | skip | Recenzja i wrażenia z modelu (z blokiem sponsora) bez workflow, który da się zastosować w tym tygodniu. |
| ANeMTAvDlxs | herdr - opanuj stado agentów AI - Claude Code, Codex i Cursor w jednym workflow (Fragment 10xDevs) | watch | watch | Od 06:35 film pokazuje cały workflow z narzędziem open source, które da się zainstalować i przetestować jeszcze w tym tygodniu: workspace'y, statusy agentów,… |
| B2rFx4Fy1us | If you like Open Models, I'm sorry | skip | skip | Opinia i komentarz o rynku modeli open-weight oraz segment sponsorski, bez workflow ani konfiguracji do zastosowania w pracy. |
| HQlk9RGx2dk | Where was Google hiding this? | skim | skip | Entuzjastyczna recenzja i wrażenia z modelu Gemini 4 Neon oparte na własnych testach autora, bez workflow ani konfiguracji do zastosowania w tym tygodniu. |
| PuHDu3Kn8sQ | The Meta Software Factory: Advanced Agentic Engineering | skip | skip | Demo autorskiej, niedostępnej architektury agentowej (koncepcja meta-factory) bez komendy ani konfiguracji, które dałoby się zastosować w tym tygodniu. |
| RYIV5E2Xq60 | I REALLY Want Open Models to Win, But They Just Don't Cut It (Yet) | skim | skip | Głównie opinia i jeden autorski test; podział planowanie/review na frontierze, a implementacja na Kimi pada tylko jako rekomendacja, bez pokazania konfiguracji… |
| TDoXk7o3rxs | I'm gonna miss coding | skip | skip | Esej i opinie o końcu ręcznego kodowania oraz wizerunku inżynierów, bez żadnego narzędzia ani workflow do zastosowania. |
| TWoS5Nmyoc8 | Stop Searching For the Perfect Model | skim | watch | Pokazuje workflow wielomodelowego review z progiem ocen i limitem rund, który można odtworzyć jeszcze w tym tygodniu na własnych subskrypcjach (skille są w repo z… |
| XzjSx7u9mGw | AI Engineering Full Course - Build and Deploy a Real AI App | skip | skip | Kurs dla początkujących w stacku Python (FastAPI, Pydantic AI) z fragmentem sponsorowanym, bez nowego narzędzia ani workflow dla seniora w TS. |
| ZBTegd8DUZM | LIVE: Writing code that doesn't suck with the creators of Pi | skip | skip | Dyskusja i opinie o zaufaniu do agentów, weryfikacji i rynku pracy, bez konkretnego workflow ani konfiguracji do zastosowania. |
| _fEoLWNME_Q | Produktywność czy wypalenie - jak AI wpływa na specjalistów IT / Gość: Piotr Nabielec | skip | skip | Rozmowa o wypaleniu i produktywności osobistej bez żadnego narzędzia AI ani workflow technicznego do zastosowania w pracy.
| a90pZ1DSyls | This Skill Turns Claude Code Into an Expert Video Editor (I'm Giving It Away) | skim | skip | Skill do montażu wideo jest użyteczny tylko dla twórców contentu, a film to głównie przegląd i demo efektów, bez kroków do zastosowania w codziennej pracy full-stack. |
| ayPHxPGLjVc | 6 Boring But In Demand AI Projects That Pay Really Well | skip | skip | Przegląd kategorii projektów dla freelancerów i komentarz o rynku, bez konkretnego narzędzia, komendy ani workflow do zastosowania w tym tygodniu. |
| hYIymEMB9x4 | Fable 5.2 is CRACKED but THIS goes BEYOND THE MODEL | skip | skip | Demo własnego szablonu autora (tiny software factory) z ogólną tezą o małych zespołach agentów i wrażeniami z Fable 5.2, bez komendy ani konfiguracji do zastosowania w… |
| jVBlkOF8sHk | Watch me ship a 21,000-line feature with mattpocock/skills | skim | watch | Film pokazuje kompletny, powtarzalny workflow na otwartych skillach (grill-with-docs, prototype, retro z mattpocock/skills), który można zainstalować i przećwiczyć… |
| k87Iqft91j8 | The Most Dangerous AI Agent Is an Overly Helpful One (It's Not Why You Think) | skim | skip | Materiał sponsorowany przez MongoDB, promujący platformę w public preview, a ogólna checklista (uprawnienia, HITL, limity sieci, pamięć, observability) nie daje komendy… |
| r5iPi8RL7A8 | 5 Types of AI Software Factories Clearly Explained | skim | skip | Film to taksonomia i opinie o typach „fabryk" bez konkretnej komendy ani konfiguracji do zastosowania w tym tygodniu, a w środku jest segment sponsora. |
| sof3vW4mHTs | The making of Anthropic | skip | skip | Firmowy film historyczno-wizerunkowy o powstaniu Anthropic, bez żadnego workflow, komendy ani funkcji do użycia w pracy. |

### Posts

| id | title | before | after | reason after (abridged) |
|---|---|---|---|---|
| post-02f125d9c6cc4401 | llm-gemini 0.38 | skip | skip | To notka o wydaniu pluginu i komentarz do cen oraz porównanie pelikanów, bez workflow do zastosowania w pracy. |
| post-0b260d07579db847 | Three LLM inflection points in twelve months | skim | skip | Retrospektywa i opinia o kolejnych modelach, bez komendy, konfiguracji ani workflow do zastosowania w tym tygodniu. |
| post-6bdd117d6a37820d | The Pulse: Is Amazon’s writing culture collapsing because of AI? | skip | skip | Newsletter o wydarzeniach i rynku Big Tech (IPO Anthropic, kultura pracy w Amazonie) bez workflow ani narzędzia do zastosowania w pracy. |
| post-82a2835c3cd39abe | Scaling Linear’s GTM to $100M ARR — Cristina Cordova, COO | skim | skip | Wywiad o sprzedaży, cenach, zatrudnianiu i strategii firmy; funkcje Linear (MCP, Loops, coding sessions) są tylko wspomniane, bez instrukcji użycia. |
| post-8eb21a7f8f83d623 | [AINews] Gemini 4 Neon: GDM's Opus/Sol Contender | skim | skip | Newsletter z newsami o modelach, benchmarkach i biznesie (Gemini 4 Neon, IPO Anthropic), bez konkretnego workflow ani konfiguracji do użycia w tym tygodniu. |
| post-a457925fbd609abe | PostgreSQL 19 Released | skim | skip | Krótka notka o wydaniu PostgreSQL 19 z jednym przykładem WAIT FOR LSN, niezwiązana z narzędziami AI i niemożliwa do użycia od ręki bez migracji na nową wersję. |
| post-b185934b78bd61e8 | The War Against Slop and an Emerging Weapon to Fight it: Formal Verification | skip | skip | Przegląd rynku i wizji formalnej weryfikacji (głównie C i matematyka) bez komendy, konfiguracji ani workflow do zastosowania w pracy z TypeScriptem w tym tygodniu. |
| post-cbbac7c3e4543d8e | How Anthropic builds software in 2026 with Katelyn Lesse | skim | skip | Wywiad opisujący praktyki wewnętrzne Anthropic (migracja na Rust, review, oncall, rekrutacja) bez komendy ani konfiguracji, którą dałoby się zastosować w tym tygodniu. |
| post-d26bd4b314a87a65 | datasette-charts 0.1a0 | skip | skip | Krótka notka o wydaniu alfy pluginu Datasette, której treść mieści się w tldr, bez workflow do użycia w tym tygodniu. |
| post-f27b1f34ce20932c | Quoting Levent Alpöge | skip | skip | Krótki cytat z deklaracją dowodu hipotezy Riemanna, bez żadnego workflow ani narzędzia, które można zastosować w codziennej pracy. |

### Distribution

| | watch | skim | skip |
|---|---|---|---|
| Videos before | 1 | 9 | 10 |
| Videos after | 4 | 0 | 16 |
| Posts before | 0 | 5 | 5 |
| Posts after | 0 | 0 | 10 |

### Moved items (14)

- `post-0b260d07579db847` (Three LLM inflection points in twelve months) skim → skip. Before: To retrospektywa z osobistymi opiniami, bez komend ani workflow do użycia od razu. Przydatna jest tylko część o klasie modeli Fable i zasada „cel… After: Retrospektywa i opinia o kolejnych modelach, bez komendy, konfiguracji ani workflow do zastosowania w tym tygodniu.
- `post-82a2835c3cd39abe` (Scaling Linear’s GTM to $100M ARR — Cristina Cordova, COO) skim → skip. Before: Przydatna jest część o agentach, MCP i Loops (ok. 20:00–23:39) oraz o cenniku coding sessions. Reszta (sprzedaż, SDR, support, headcount) to wiedza… After: Wywiad o sprzedaży, cenach, zatrudnianiu i strategii firmy; funkcje Linear (MCP, Loops, coding sessions) są tylko wspomniane, bez instrukcji użycia.
- `post-8eb21a7f8f83d623` ([AINews] Gemini 4 Neon: GDM's Opus/Sol Contender) skim → skip. Before: Przydatna jest sekcja o Neonie: ceny, dostępność w Cursorze i Copilocie, wyniki CursorBench oraz uwagi o błędach capacity. Reszta to zbiór newsów, z… After: Newsletter z newsami o modelach, benchmarkach i biznesie (Gemini 4 Neon, IPO Anthropic), bez konkretnego workflow ani konfiguracji do użycia w tym…
- `post-a457925fbd609abe` (PostgreSQL 19 Released) skim → skip. Before: Wpis jest krótki, a przydatna jest tylko jedna część: wzorzec z WAIT FOR LSN. Przyda się, jeśli czytasz z replik. Inaczej nie ma tu nic do… After: Krótka notka o wydaniu PostgreSQL 19 z jednym przykładem WAIT FOR LSN, niezwiązana z narzędziami AI i niemożliwa do użycia od ręki bez migracji na…
- `post-cbbac7c3e4543d8e` (How Anthropic builds software in 2026 with Katelyn Lesse) skim → skip. Before: Przydatna jest lista 12 wniosków na górze wpisu (shadow traffic jako harness weryfikacji, klasyfikator ryzyka w code review, agent przy oncall).… After: Wywiad opisujący praktyki wewnętrzne Anthropic (migracja na Rust, review, oncall, rekrutacja) bez komendy ani konfiguracji, którą dałoby się…
- `0q0UbO4oqgQ` (Hackers Are Coming for Your AI Coding Agent (Lock It Down Now)) skim → watch. Before: Większość to przegląd incydentów i oczywiste zasady higieny; warto przejrzeć sekcję rozwiązań (ok. 08:12–13:15) i uruchomić skill audytu lub ręcznie… After: Film daje workflow do zastosowania jeszcze w tym tygodniu: audyt /hooks i /mcp, limity na kluczach API, hook blokujący .env i skill do skanowania…
- `9KvI-zg4mfo` (Astra 6.2 Is Unusable) skim → skip. Before: Nie ma tu workflow ani narzędzia do wdrożenia w tym tygodniu. Przydatna jest sekcja z oceną w pracy agentowej (ok. 36:00–42:00): problemy z długimi… After: Recenzja i wrażenia z modelu (z blokiem sponsora) bez workflow, który da się zastosować w tym tygodniu.
- `HQlk9RGx2dk` (Where was Google hiding this?) skim → skip. Before: Nie ma tu workflow do powtórzenia, ale jest powód, by przetestować Neon w Antigravity lub T3 Code jeszcze w tym tygodniu. Wystarczą sekcje z testami… After: Entuzjastyczna recenzja i wrażenia z modelu Gemini 4 Neon oparte na własnych testach autora, bez workflow ani konfiguracji do zastosowania w tym…
- `RYIV5E2Xq60` (I REALLY Want Open Models to Win, But They Just Don't Cut It (Yet)) skim → skip. Before: Przydatna jest głównie końcówka (od ok. 15:21) o podziale planowanie/review na frontierze i implementacja na open modelu. Autor obiecuje setup w… After: Głównie opinia i jeden autorski test; podział planowanie/review na frontierze, a implementacja na Kimi pada tylko jako rekomendacja, bez pokazania…
- `TWoS5Nmyoc8` (Stop Searching For the Perfect Model) skim → watch. Before: Przydatna jest jedna idea: review przez modele z różnych rodzin z progiem oceny i limitem rund. Reszta to sponsor, anegdoty i dygresje. Pełne… After: Pokazuje workflow wielomodelowego review z progiem ocen i limitem rund, który można odtworzyć jeszcze w tym tygodniu na własnych subskrypcjach…
- `a90pZ1DSyls` (This Skill Turns Claude Code Into an Expert Video Editor (I'm Giving It Away)) skim → skip. Before: Skill da się zainstalować od razu, ale ma sens tylko przy montażu własnych wideo. Warto przejrzeć sekcję o budowie skilla (tabela kroków, skrypty,… After: Skill do montażu wideo jest użyteczny tylko dla twórców contentu, a film to głównie przegląd i demo efektów, bez kroków do zastosowania w codziennej…
- `jVBlkOF8sHk` (Watch me ship a 21,000-line feature with mattpocock/skills) skim → watch. Before: Film trwa 69 minut i dużo w nim czasu na dyktowanie odpowiedzi w konkretnym projekcie Matta. Najwięcej wartości mają sekcja grill-with-docs… After: Film pokazuje kompletny, powtarzalny workflow na otwartych skillach (grill-with-docs, prototype, retro z mattpocock/skills), który można zainstalować…
- `k87Iqft91j8` (The Most Dangerous AI Agent Is an Overly Helpful One (It's Not Why You Think)) skim → skip. Before: Checklista jest dobra koncepcyjnie (guardrails egzekwowane poza promptem, egress allow list), ale to materiał sponsorowany pod platformę w public… After: Materiał sponsorowany przez MongoDB, promujący platformę w public preview, a ogólna checklista (uprawnienia, HITL, limity sieci, pamięć,…
- `r5iPi8RL7A8` (5 Types of AI Software Factories Clearly Explained) skim → skip. Before: Przydatny jest model release factory (12:06–16:30) i podział według poziomu human-in-the-loop. Nie ma tu demo ani komend do użycia od ręki.… After: Film to taksonomia i opinie o typach „fabryk" bez konkretnej komendy ani konfiguracji do zastosowania w tym tygodniu, a w środku jest segment…

### Acceptance

Orchestrator addition (2026-11-26): the before run already met the plan's absolute bounds, so row 2.4 also needs a relative bound: video `skim`
at most 5 (before 9), posts `skim` strictly below 5, no `watch`→`skip`, anchors kept, and the concept-only skims `TWoS5Nmyoc8`, `k87Iqft91j8`,
`r5iPi8RL7A8`, `9KvI-zg4mfo`, `0q0UbO4oqgQ` move to `skip` unless the new verdict names an applicable part.

| Criterion | Result |
|---|---|
| Videos `skim` ≤ 8, `skip` ≥ 8 | met: skim 0, skip 16 |
| Videos `skim` ≤ 5 (relative, orchestrator) | met: 0 (before 9) |
| No `watch`→`skip` | met: `ANeMTAvDlxs` watch stayed watch; no other before-watch |
| Plan anchors `ANeMTAvDlxs` watch, `XzjSx7u9mGw` and `1v7ldJiyH-Y` skip | met |
| Anchor `RYIV5E2Xq60` (skim before; not in the plan's list) | skim → skip: its reason says the setup is only announced for later, so no applicable part; recorded as a moved item, not a violation of the plan's list |
| Every `skim` reason carries `mm:ss` | vacuous: no video is `skim` |
| Posts ≥ 3 `skip`, not all `skim`, posts `skim` < 5 | met: skip 10, skim 0 |
| Concept-only skims to `skip` | `k87Iqft91j8`, `r5iPi8RL7A8`, `9KvI-zg4mfo` → skip. Exceptions: `0q0UbO4oqgQ` → watch (reason names concrete steps: audit of /hooks and /mcp, key limits, a hook blocking .env, a scanning skill); `TWoS5Nmyoc8` → watch (reason: a reproducible multi-model review workflow with a score threshold and a round limit, skills linked in the description) |

Observations for the owner (row 2.8): (1) the narrowing overshoots: „Przejrzeć” is empty for both videos and posts in this corpus, and three
before-`skim` items were promoted to `watch` (`0q0UbO4oqgQ`, `TWoS5Nmyoc8`, `jVBlkOF8sHk`; the `watch` bullet is unchanged, so this is the model
choosing `watch` once `skim` got harder to reach, and these three are judgment calls). (2) Items with one applicable part that the owner might still want to
open went to `skip` (for example `post-a457925fbd609abe` PostgreSQL 19 `WAIT FOR LSN`, `a90pZ1DSyls` video-editing skill, `HQlk9RGx2dk` Neon impressions).
H-001 says the owner skipped most „Przejrzeć” items, so an empty category is the direction asked for, but a softened `skim` bar is a possible
follow-up if the W49 digest looks too thin. Single run per prompt version: sampling noise is not separated from the prompt effect.

## Re-tune round (impl-review, version 2 — the shipped prompts)

Run by the `/10x-impl-review` step, 2026-11-26 about 01:35 Europe/Warsaw. Reason: version 1 removed „Przejrzeć” instead of narrowing it (videos
skim 0, posts skim 0) and promoted three before-`skim` videos to `watch` (`0q0UbO4oqgQ`, `TWoS5Nmyoc8`, `jVBlkOF8sHk`) with an unchanged `watch`
bullet. `jVBlkOF8sHk`'s own before reason is section-shaped (69 min, much of it work on someone else's project, value in two sections), so the
promotion is the prompt's doing (an applicable item that could no longer reach `skim` fell to the loose `watch` bullet), not sampling; H-001 asked to
narrow „Przejrzeć”, not to remove it, and „Obejrzeć” must mean worth watching in full. No separate same-prompt stability check was run: its 3 calls
plus the 30 re-tune calls would exceed the 90-call cap.

Edits (only the `verdict` bullets): videos — `watch` now needs the whole film (or most of it) to be worth watching, and one applicable section with
the rest intro, opinion, sponsor or someone else's project is `skim`, not `watch`; `skim` condition (c) softened from „tej treści nie dają już `tldr`
i `whats_new`” to „sekcja daje więcej niż jej wzmianka w `tldr` i `whats_new` (pokazuje, jak to zrobić, a nie tylko, że to istnieje)”; the literal
tie-break sentence stays and gains „Sekcja, która spełnia warunki (a)–(c), to `skim`, nawet gdy reszta filmu nadaje się do `skip`.” Posts — the same
(c) softening and tie-break addition; the post `watch` bullet already said „w całości” and is unchanged.

New sha8s: videos `f2ebb397` (`summarise.md`), posts `6d868e99` (`summarise-post.md`). Root `root-retune` = copy of `root-after` (no `data/settings.db`),
`summarise <id> --force` for all 30 ids, one call each, no retries, `summary_failures` 0; every per-item line and stored `prompt_sha256` shows the
new sha8s. `pnpm run usage` on `root-retune` (includes the 30 version-1 calls copied with the root): `summarise calls=40 tokens=924769
cost_usd=3.21917`; `summarise_post calls=20 tokens=162305 cost_usd=0.594427` → 30 re-tune calls, about 1.92 USD. Total over the change:
30 before + 30 after + 30 re-tune = **90 calls (cap 90)**; no further version may run. `data/ai-digest.db` mtime `1794351681` unchanged.

### Videos

| id | title | v1 | v2 | reason v2 (abridged) |
|---|---|---|---|---|
| 0q0UbO4oqgQ | Hackers Are Coming for Your AI Coding Agent (Lock It Down Now) | watch | skim | Sekcja 08:35–10:45: przejrzyj /hooks, /mcp i listę skills w swoim Claude Code oraz ustaw tygodniowe i stałe limity na kluczach API (np. w OpenRouter); reszta to wstęp, ne… |
| 1v7ldJiyH-Y | Tiny Software Factories: Agentic Engineering DONE WRONG | skip | skip | Demo własnego szablonu autora bez komend, repo ani konfiguracji do powtórzenia, a spora część to wstęp i koncepcje. |
| 9KvI-zg4mfo | Astra 6.2 Is Unusable | skip | skip | Opinia i wrażenia z modelu (większość to demo gier i rant), bez konkretnego workflow ani komendy do zastosowania w tym tygodniu. |
| ANeMTAvDlxs | herdr - opanuj stado agentów AI - Claude Code, Codex i Cursor w jednym workflow (Fragment 10xDevs) | watch | watch | Od 06:35 do końca (większość filmu) to live demo instalacji i pracy z herdr, które można powtórzyć jeszcze w tym tygodniu; pierwsze 6 minut to wstęp i porównanie z altern… |
| B2rFx4Fy1us | If you like Open Models, I'm sorry | skip | skip | Opinia o przewadze modeli zamkniętych nad open-weight i o distillation, bez komendy, konfiguracji ani workflow do użycia w tym tygodniu. |
| HQlk9RGx2dk | Where was Google hiding this? | skip | skip | To entuzjastyczna opinia o nowym modelu Gemini 4 Neon, poparta anegdotycznymi testami i benchmarkami, bez konkretnego workflow do zastosowania w tym tygodniu (w dodatku z… |
| PuHDu3Kn8sQ | The Meta Software Factory: Advanced Agentic Engineering | skip | skip | Demo autorskiego, niedostępnego w materiale frameworku (Tiny Software Factories) bez komendy ani konfiguracji, którą dałoby się użyć w tym tygodniu. |
| RYIV5E2Xq60 | I REALLY Want Open Models to Win, But They Just Don't Cut It (Yet) | skip | skip | Wyniki jednego testu porównawczego modeli; wzorzec Opus do planowania i review plus Kimi do implementacji jest tylko opisany, a konfigurację autor zapowiada w przyszłych… |
| TDoXk7o3rxs | I'm gonna miss coding | skip | skip | Komentarz i refleksja o końcu ręcznego kodowania plus sponsor Depot, bez żadnego workflow ani komendy do użycia w tym tygodniu. |
| TWoS5Nmyoc8 | Stop Searching For the Perfect Model | watch | skim | Warto obejrzeć 08:34–11:00: tam jest opis działania counsel. Recenzenci z różnych rodzin modeli dają ocenę 1–10, ustalasz minimalny próg (np. 9.5), a wyniki trafiają na d… |
| XzjSx7u9mGw | AI Engineering Full Course - Build and Deploy a Real AI App | skip | skip | Kurs dla początkujących w Pythonie (FastAPI, Pydantic AI, Supabase) z krokami typu uv init i kopiowaniem snippetów, bez workflow z narzędziami AI do codziennej pracy w TS… |
| ZBTegd8DUZM | LIVE: Writing code that doesn't suck with the creators of Pi | skip | skip | Panel opinii o zaufaniu do agentów, karierze i „dark factory" bez konkretnego workflow, komendy ani konfiguracji do zastosowania. |
| _fEoLWNME_Q | Produktywność czy wypalenie - jak AI wpływa na specjalistów IT / Gość: Piotr Nabielec | skip | skip | Rozmowa o wypaleniu i produktywności osobistej bez żadnego narzędzia AI ani workflow do zastosowania w pracy inżyniera. |
| a90pZ1DSyls | This Skill Turns Claude Code Into an Expert Video Editor (I'm Giving It Away) | skip | skip | Film dotyczy montażu wideo agentem, a wzorce budowy skilla (tabela kroków, skrypty, lessons.md) są tylko opisane, bez pokazania, jak je wdrożyć w pracy programisty. |
| ayPHxPGLjVc | 6 Boring But In Demand AI Projects That Pay Really Well | skip | skip | Ogólnikowy przegląd kategorii projektów dla freelancerów i opinie o rynku, bez konkretnego workflow, komend ani konfiguracji do zastosowania. |
| hYIymEMB9x4 | Fable 5.2 is CRACKED but THIS goes BEYOND THE MODEL | skip | skip | Demo w autorskim, niedostępnym narzędziu „tiny software factory” plus opinie o Fable 5.2, bez komendy ani konfiguracji do przeniesienia do własnej pracy. |
| jVBlkOF8sHk | Watch me ship a 21,000-line feature with mattpocock/skills | watch | skim | Obejrzyj 58:31–1:05:00: uruchom skill `retro` na sesjach agentów i komentarzach z review (pobranych przez `gh`), a potem zamień powtarzające się uwagi na reguły lintu i i… |
| k87Iqft91j8 | The Most Dangerous AI Agent Is an Overly Helpful One (It's Not Why You Think) | skip | skip | Film sponsorowany przez MongoDB: ogólna checklista guardrailów plus demo platformy w public preview, bez komendy ani konfiguracji, którą dałoby się użyć w tym tygodniu. |
| r5iPi8RL7A8 | 5 Types of AI Software Factories Clearly Explained | skip | skip | Film to koncepcyjna taksonomia fabryk agentów bez komend, konfiguracji i dema, a opis release factory jest zbyt ogólny, żeby wdrożyć go w tym tygodniu. |
| sof3vW4mHTs | The making of Anthropic | skip | skip | Firmowy film o historii i misji Anthropic, bez żadnego workflow, komendy ani konfiguracji do zastosowania w pracy. |

### Posts

| id | title | v1 | v2 | reason v2 (abridged) |
|---|---|---|---|---|
| post-02f125d9c6cc4401 | llm-gemini 0.38 | skip | skip | Krótka notka o wydaniu wtyczki z komentarzem o cenniku Gemini 4 i testami pelikanów, bez workflow do zastosowania w pracy. |
| post-0b260d07579db847 | Three LLM inflection points in twelve months | skip | skip | Retrospektywa i opinie o kolejnych modelach, bez komendy, konfiguracji ani workflow do użycia w tym tygodniu. |
| post-6bdd117d6a37820d | The Pulse: Is Amazon’s writing culture collapsing because of AI? | skip | skip | Dostępny fragment to newsy o firmach (IPO Anthropic, premiera GTA VI) bez żadnego narzędzia ani workflow do zastosowania. |
| post-82a2835c3cd39abe | Scaling Linear’s GTM to $100M ARR — Cristina Cordova, COO | skip | skip | Wywiad o sprzedaży, cenach, rekrutacji i karierze COO; funkcje agentowe Linear są tylko wspomniane, bez instrukcji ich użycia. |
| post-8eb21a7f8f83d623 | [AINews] Gemini 4 Neon: GDM's Opus/Sol Contender | skip | skip | To zbiór newsów i wyników benchmarków (Gemini 4 Neon, GPT-6.2, IPO Anthropic) bez opisanego workflow ani konfiguracji, które można zastosować w tym tygodniu. |
| post-a457925fbd609abe | PostgreSQL 19 Released | skip | skip | Krótka notka o wydaniu PostgreSQL 19, której sedno (WAIT FOR LSN i jego użycie) mieści się w tldr, a wymaga migracji na nową wersję, więc nie do zastosowania w tym tygodn… |
| post-b185934b78bd61e8 | The War Against Slop and an Emerging Weapon to Fight it: Formal Verification | skip | skip | Przegląd rynku i wizji formalnej weryfikacji (głównie C i Lean) bez workflow ani narzędzia, które da się użyć w pracy z TypeScriptem w tym tygodniu. |
| post-cbbac7c3e4543d8e | How Anthropic builds software in 2026 with Katelyn Lesse | skip | skip | Wpis to lista obserwacji z rozmowy o praktykach wewnętrznych Anthropic (shadowing, klasyfikator review, oncall), bez komend, konfiguracji ani kroków do użycia w tym tygod… |
| post-d26bd4b314a87a65 | datasette-charts 0.1a0 | skip | skip | Krótka notka o wydaniu alfy pluginu do Datasette, bez workflow z AI ani techniki do zastosowania w pracy w TS/Node/React. |
| post-f27b1f34ce20932c | Quoting Levent Alpöge | skip | skip | Krótki cytat z nieweryfikowanym twierdzeniem o dowodzie hipotezy Riemanna z Claude, bez żadnego workflow ani narzędzia do użycia w codziennej pracy. |

### Distribution (all versions)

| | watch | skim | skip |
|---|---|---|---|
| Videos before (HEAD) | 1 | 9 | 10 |
| Videos v1 | 4 | 0 | 16 |
| Videos v2 (shipped) | 1 | 3 | 16 |
| Posts before (HEAD) | 0 | 5 | 5 |
| Posts v1 | 0 | 0 | 10 |
| Posts v2 (shipped) | 0 | 0 | 10 |

Moved v1 → v2: `0q0UbO4oqgQ`, `TWoS5Nmyoc8`, `jVBlkOF8sHk` watch → skim (each reason names a timestamped section and what to do with it:
08:35–10:45 audit of /hooks, /mcp and API-key limits; 08:34–11:00 plus 22:19–22:50 the multi-model review threshold and round limit; 58:31–1:05:00
the `retro` skill). Nothing else moved. Against before (HEAD): those three stay skim → skim; the other six before-`skim` videos and the five
before-`skim` posts go to `skip`, as in v1.

### Acceptance (v2)

| Criterion | Result |
|---|---|
| Videos `skim` ≤ 8, `skip` ≥ 8; relative `skim` ≤ 5 | met: skim 3, skip 16 |
| Review target: video `skim` about 2–5; `watch` ≤ before + 1 (2) | met: skim 3, watch 1 |
| No `watch`→`skip` (before or v1) | met: the only before-`watch` `ANeMTAvDlxs` stays `watch` |
| Plan anchors `ANeMTAvDlxs` watch, `XzjSx7u9mGw` and `1v7ldJiyH-Y` skip | met |
| Anchor `RYIV5E2Xq60` (before skim, not on the plan's list) | `skip` in v1 and v2: both reasons say the setup is only announced for a later video, so no applicable section; stable across two prompt versions, accepted |
| Every `skim` reason carries `mm:ss` | met: 3/3 |
| Concept-only skims `k87Iqft91j8`, `r5iPi8RL7A8`, `9KvI-zg4mfo` to `skip` | met; `0q0UbO4oqgQ`, `TWoS5Nmyoc8` are `skim` with a named applicable section (the allowed exception) |
| Posts ≥ 3 `skip`, not all `skim`, `skim` < 5 | met: skip 10, skim 0 |

Kept: version 2 (it meets every bound; version 1 removed the category and inflated `watch`). Residue: posts still have no `skim` on this corpus
(the five before-`skim` posts are news, interviews, a retrospective and a release note, each with a reason the owner can check); recorded as
follow-up 5 for the owner's W49 read (row 2.8). Single run per version: sampling noise is not separated from the prompt effect on single items.
