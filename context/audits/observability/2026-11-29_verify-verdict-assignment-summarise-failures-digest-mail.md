---
type: observability-audit
date: 2026-11-29 11:06
mode: verify
commit: a6743ad
branch: docs/observability-audit-2026-11-28-m3
dirty_tree: false
areas: [verdict-assignment, summarise-item-vs-environment, verdict-to-digest-mail]
area_source: verify
runtime_proof: not-run
error_tracker: none (engine stdout/stderr → journald via ai-digest-run.sh step classifier, run: lines, OnFailure= → notify-failure mail, ad-ops runs, usage.db, summary_failures)
previous_report: context/audits/observability/2026-11-26_verdict-assignment-summarise-failures-digest-mail.md
findings: { critical: 0, high: 0, medium: 8, low: 8 }
---

# Weryfikacja audytu 2026-11-26 (werdykt, błędy pozycji i środowiska, droga do digestu i maila)

Ten raport sprawdza ustalenia OB-316–OB-344 z raportu `2026-11-26_verdict-assignment-summarise-failures-digest-mail.md` na commicie `a6743ad`. To koniec runu `2026-11-28-m3`. Większość poprawek przyszła wcześniej, ze zmiany `summarise-failure-visibility` (#131, `74b8780`). Zmiana `digest-always-one-pick` (#132) dotknęła `render.ts` i linii buildu. Slice'y M-3 tego runu nie pracowały nad tymi ustaleniami, ale S-06 (`two-weekly-editions`) zmienił `run-send.ts`, `run-build-digest.ts` i wrapper.

Frontmatter `findings` liczy ustalenia, które są nadal otwarte, w tym częściowo naprawione.

## 1. TL;DR

- **Naprawione: 13 z 29**, w tym wszystkie 5 ustaleń high (OB-316, OB-324, OB-325, OB-335, OB-336).
- **Częściowo naprawione: 3** (OB-326, OB-337, OB-340).
- **Otwarte: 13.** Wszystkie są medium albo low.
- Największa luka, która została: OB-337. Piątek ma już powód `digest-skipped`, ale wyniki `send` (`not built`, `uncertain`, porażka SMTP, porażka compose) nadal dają `alert=yes` bez `reasons=`.
- Druga luka: OB-338. Tydzień, w którym wszystko jest wstrzymane, nadal mówi „Brak nowych pozycji”.

## 2. Zmiany od ostatniego audytu

| Poprzednie id | Status | Dowód na `a6743ad` |
|---|---|---|
| OB-316 (high) | naprawione | `run-summarise.ts` linia podsumowania: ` watch= skim= skip= post_watch= post_skim= post_skip=` oraz `recentWords()` (`recent_watch=…`). Wrapper `summarise_alerts` daje doradczy `verdict-skew`. |
| OB-317 | naprawione | `agent.ts` `attempt`: `issue?.path.join(".") \|\| "<root>"` w powodzie. |
| OB-318 | otwarte | Linia sukcesu (`verdict=… model=… prompt=… chars=`) nie ma `attempts=`. W podsumowaniu nie ma `retried=`. |
| OB-319 | otwarte | Nie ma `summary_history` ani `previous_verdict`. `--force` nadal nadpisuje wiersz. |
| OB-320 | otwarte | `SQLITE_CONSTRAINT` nie jest rozpoznawany. Zapis dalej idzie do `databaseFailure` → `class=environment`. |
| OB-321 | otwarte | Nie ma `model_mismatch`. |
| OB-322 | otwarte | Wiersz nie ma `prompt_source` ani id wersji. |
| OB-323 | otwarte | Nie ma `skim_no_ts`. |
| OB-324 (high) | naprawione | `agent.ts` `AUTH_ERRORS` zawiera `verification_required` i `cloud_credential_error`. `KNOWN_WORDS` zna `invalid_request`, `model_not_found`, `server_error`, `overloaded`. Kolejność: auth, limit, pozytywny dowód pozycji, reszta to `environment`. Linia błędu dostaje ` error=<word>`. |
| OB-325 (high) | naprawione | `run-summarise.ts`: porażki `class=item` trafiają do `pendingItems` (`createPendingFailures`). Są liczone dopiero po sukcesie (`settle`), a przy `stopped:` są porzucane (`pending.drop() + pendingItems.drop()`). |
| OB-326 | częściowo | `rate_limit` i 429 dają `limit`. `rate_limit_event` zasila jednak tylko `onPlan`: `rejected` nie zatrzymuje partii i nie ma `until=`. `blocking_limit` i `allowed_warning` nadal nie mają słowa. |
| OB-327 | naprawione | Linia wyniku jest drukowana przed `commit()`. `databaseFailure` drukuje `record=failed \| <describeError>` i nie dodaje pozycji do `pending`. |
| OB-328 | naprawione | Doradczy `summarise-exhausted` z zamykającej linii `summarise:` (`exhausted=[1-9]`). |
| OB-329 | otwarte | `usage.db` `calls` nadal bez pól błędu. Nieliczone porażki środowiska żyją tylko w journald. |
| OB-330 | otwarte | Pętla prób: ostatnia próba nadal decyduje. Linia porażki `failed attempts=<n>` liczy próby SDK i nie ma `failures=`. |
| OB-331 | naprawione | `agent.ts`: `oneLine(describeError(err), 300)`. |
| OB-332 | naprawione | `stopped: authentication failure error=<word\|status_<n>\|api_key>`. |
| OB-333 | otwarte | `run-summarise.ts` `catch { usageFailed = true }` i `agent.ts` `record` `catch {}` nadal bez przyczyny. |
| OB-334 | naprawione | `tailSuffix()` jest doklejany także do wyników błędu. |
| OB-335 (high) | naprawione | `summaries.ts` `needsSummary`: `r.json == null \|\| !validateSummary(r.json).ok`. Nieważne streszczenie wraca do kolejki. |
| OB-336 (high) | naprawione | `render.ts` zwraca `unreadableIds`. `run-build-digest.ts` drukuje `item=<id> skipped reason=… claimed=yes`. |
| OB-337 | częściowo | `friday_alerts` daje `digest-skipped` dla buildu. Dla `send` są tylko powody odbiorców (`recipients-*`). `not built`, `uncertain`, porażka SMTP, compose i `older … skipped` nadal dają `alert=yes` bez nazwy. |
| OB-338 | otwarte | `render.ts`: `listed.length === 0` → „Brak nowych pozycji od poprzedniego digestu.”, także przy `held>0`. |
| OB-339 | naprawione | Nieczytelna pozycja trafia tylko do `counts.unreadable`. Linia buildu ma `unreadable=`. |
| OB-340 | częściowo | Linia `build-digest:` ma `post_watch= post_skim= post_skip=`. Wrapper nie robi z niej linii `run: mode=friday verdicts=…`, więc `ssh ad-ops runs` rozkładu nie pokazuje. |
| OB-341 | naprawione | `render.ts` `verdictOf`: słowo spoza `VERDICTS` daje `skip`. Pozycja jest liczona jako nieczytelna i nic nie rzuca. |
| OB-342 | otwarte | `status/verdict.ts` `readyEntryVerdict` i liczniki `render.ts` nadal liczą osobno. |
| OB-343 | otwarte | Sekcja „⚠️ Bez transkryptu” bez przyczyny. |
| OB-344 | otwarte | Linia zamkniętego tygodnia bez `deferred=`. |

## 3. Tabela przed i po (statycznie)

| Kształt awarii | 2026-11-26 | 2026-11-29 |
|---|---|---|
| Noc „wszystko `skip`” | nic | `recent_*` w linii, doradczy `verdict-skew` |
| Wycofany model, `model_not_found` 404 | `class=item`, 3 próby spalone na noc | `environment` + ` error=model_not_found`; zatrzymana seria nie wydaje prób |
| Pozycja wyczerpana | nigdy | doradczy `summarise-exhausted` |
| Zapisane streszczenie przestało przechodzić schemat | cotygodniowy mail bez końca | wraca do kolejki summarise |
| Odebrana pozycja nieczytelna | `skipped=1` bez id | `item=<id> skipped … claimed=yes`, powód `digest-skipped` |
| Wysyłka `uncertain`, `not built` albo porażka SMTP | `alert=yes` bez powodu | bez zmian (OB-337) |
| Cały tydzień wstrzymany | „Brak nowych pozycji” | bez zmian (OB-338) |

## 4. Kolejność dalszych poprawek

1. **OB-337 (reszta) + OB-338:** dodać powody `send-uncertain`, `send-not-built`, `send-failed` i `send-compose` (teraz per wydanie, po S-06). Dodać `digest-empty-held`. Ograniczenie: `ADVISORY_REASONS` i lista wrappera muszą się zgadzać (seam).
2. **OB-326:** obsłużyć `rate_limit_event` `rejected` tak jak adapter czatu (`limit … until=`).
3. **OB-330 + OB-318:** `try1=…; try2=…`, `failures=<n>`, `attempts=` w linii sukcesu.
4. **OB-340 (reszta):** linia `run: mode=friday|tuesday verdicts=…`.
5. Reszta: OB-329, OB-333, OB-319, potem drobne.

## 5. Metoda i ograniczenia

- Każde id sprawdzono ręcznie grepem i czytaniem cytowanych funkcji na `a6743ad`: `run-summarise.ts` (`summaryLine`, `databaseFailure`, pętla partii), `summarise/agent.ts` (`attempt`, `AUTH_ERRORS`, `KNOWN_WORDS`), `db/summaries.ts` `needsSummary`, `digest/render.ts` (`verdictOf`, `renderDigest`), `run-build-digest.ts`, `ai-digest-run.sh` (`summarise_alerts`, `friday_alerts`). Bez subagentów.
- Bez sond w runtime: tryb statyczny (profil § 11 `RUN_AUDIT=static`).
- **Czego nie udowodniono:**
  - jakie słowo daje SDK przy wycofanym modelu na produkcji;
  - czy `verdict-skew` zadziałał na produkcji (linie z journald nie były czytane);
  - kształt limitu subskrypcji w summarise.

## Autonomous decisions

- **Weryfikacja bez subagentów:** 29 ustaleń, każde z jednym miejscem do sprawdzenia grepem. Zmieniłoby się, gdyby raport miał sondy do ponownego uruchomienia.
- **Frontmatter `findings`:** liczy otwarte i częściowo naprawione ustalenia z ich pierwotną wagą (8 medium, 8 low). Naprawione nie są liczone. Zmieniłoby się, gdyby szablon weryfikacji wymagał innej konwencji.
- **OB-326 jako częściowo naprawione, nie otwarte:** słowo `rate_limit` i status 429 dają `limit` z widocznym zatrzymaniem. Brakuje tylko `rejected` z `rate_limit_event` i `until=`.
