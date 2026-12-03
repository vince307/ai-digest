---
type: observability-audit
date: 2026-12-03 01:50
mode: audit
commit: dba2468
branch: docs/observability-audit-2026-12-02-s08-newsletter-delivery
dirty_tree: false
areas: [newsletter-delivery-list-run, one-click-unsubscribe]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line with door_failed, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-03_verify-public-doors-origin-order-origin-mismatch-threshold-check-mail-edition-orphaned.md
findings: { critical: 0, high: 1, medium: 1, low: 5 }
---

# Audyt po runie 2026-12-02-s08-newsletter-delivery: wysyłka wydania do subskrybentów i wypis jednym kliknięciem (2026-12-03)

Obszary z argumentów kroku: (1) przebieg listy — po mailu właściciela (piątek/wtorek) wrapper startuje
`ai-digest-newsletter.service`, który uruchamia `newsletter send` (jeden mail na subskrybenta, 5 s przerwy, sufit 50,
zapis per wydanie w `data/newsletter-sends.db`, `uncertain` nigdy nie wysyłany ponownie, porażka mailuje właściciela);
(2) wyjście subskrybenta — jednoklikowy `POST` z `List-Unsubscribe` (RFC 8058) albo `GET` przekierowujący na stronę
wypisu. Zakres: kod S-08 (`eb7a678..dba2468`, PR #156) i ścieżki, które woła. Tryb statyczny. Nowe id OB-419–OB-425
(najwyższe użyte: OB-418).

## 1. TL;DR

- **Brak critical. Jeden high (OB-419):** gdy piątkowy/wtorkowy przebieg nie zdoła wystartować jednostki listy
  (`run: mode=<m> newsletter=start_failed`, np. jednostka niezainstalowana po wdrożeniu bez reinstalacji), subskrybenci
  nie dostają wydania, a nic nie alarmuje: linia z założenia nie zmienia kodu wyjścia, kontrola 09:15 nie pyta, czy lista
  wyszła.
- **Medium (OB-420):** jednoklikowy wypis odpowiada dostawcy poczty `200` także przy `busy`/`failed` sklepu. Dostawca
  uważa wypis za zrobiony i nie ponowi; właściciel dostaje rano `door_failed=` bez możliwości ustalenia, kogo to dotyczy,
  a następne wydanie idzie do osoby, która się wypisała.
- Pięć low: rekord `started` łączy „niepewny”, „nieudane `forget`” i „w locie”, a ponowny przebieg chowa je w `held`
  (OB-421, OB-422); powody pominięcia nie trafiają do linii `run:` (OB-423); trwale odrzucany adres nie daje sygnału
  (OB-424); jeden `catch` gubi kod błędu sklepu (OB-425).
- **Co działa dobrze:** każda porażka transportu i sklepu jest mapowana na stałe słowa (adres nigdy nie trafia do
  dziennika, bo nodemailer wkłada go w `message`); kod 1/2 przebiegu listy idzie przez `OnFailure=` do maila z
  własnym zdaniem `INTRO["ai-digest-newsletter.service"]`; wrapper kopiuje liczby do `run: mode=newsletter …`, które
  widzi `ssh ad-ops runs` (ogon `newsletter:12`).

## 2. Model przechwytywania

- **Start:** `deploy/systemd/ai-digest-run.sh` `mode_friday` (także `MODE=tuesday`): po kroku `send` (gdy się uruchomił,
  `send_ran=1`, niezależnie od wyniku) `systemctl start --no-block ai-digest-newsletter.service` → `run: mode=<m>
  newsletter=started|start_failed`; wynik nie dotyka `WORST`, `RUN_REASONS` ani linii `alert=`.
- **Przebieg listy:** `deploy/systemd/ai-digest-newsletter.service` (`OnFailure=ai-digest-alert@%n.service`,
  `TimeoutStartSec=40min`, bez `SuccessExitStatus`) → `mode_newsletter` (brak `portal.env` → `skipped
  reason=no_portal_env`, exit 0; `lock 600`; `step newsletter-send portal no 1200 newsletter send`; stary obraz →
  `skipped reason=image_predates`, exit 0; `NEWSLETTER_SEND_ERE` → `run: mode=newsletter edition= sent= rejected=
  uncertain= left=[ stopped=]`). Bez rekordu `record-run`, bez stempla.
- **Silnik:** `src/core/run-newsletter.ts` `runNewsletter` `send` → `src/core/newsletter/deliver.ts` `deliverEdition`:
  `latestSent()` z `editions.db`; pominięcia `no_edition|stale|no_store|no_subscribers` (exit 0, linia `newsletter: send
  skipped reason=…` na stdout); `refused reason=config|compose|no_file` (exit 2, stderr); `verify()`; pętla:
  `isConfirmed` → `begin` (`exists` → `held`) → pauza → `sendMail` → `markSent`; `rcpt` 550–554 → `markRejected` i dalej;
  inna porażka pewna → `forget` i stop (`auth|throttle|refused|conn`), niepewna → `uncertain++`, stop `conn`. Kod: 2 przy
  `stopped=store`, 1 przy każdym innym stopie albo `uncertain > 0`, inaczej 0 (`rejected` nie podnosi kodu).
- **Alarm:** exit ≠ 0 → `ai-digest-alert@` → `src/core/run-notify-failure.ts` z `INTRO["ai-digest-newsletter.service"]`
  i dziennikiem jednostki.
- **Wypis:** `src/app/api/newsletter/unsubscribe/route.ts` `POST` → `src/core/newsletter/door.ts` `handleDoor`
  (gałąź `oneClick`: token z query, pole `List-Unsubscribe=One-Click` w urlencoded lub multipart, odpowiedź `200`);
  `GET|HEAD` → `unsubscribeGet` (303 na stronę, bez mutacji, bez linii dziennika); `src/core/portal/gate.ts`
  `newsletterOpen` otwiera te pary. Dziennik `portal: newsletter_unsubscribe=<wynik>` → dzienne `door_failed=`
  (`failed|busy`, próg 1, doradczy `portal-errors`).

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany po `dba2468` (run-log:
deploy + reinstall exit 0, verify 0); `portal.env` zawiera `SMTP_*`, `MAIL_FROM`, `PORTAL_PUBLIC_URL`; dostawcy poczty
wysyłają jednoklikowy `POST` zgodnie z RFC 8058 (pole w body, bez `Origin` albo z `null`).

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Dziennik | Alarm |
|---|---|---|
| SMTP auth/połączenie przy `verify()` | `run: mode=newsletter … stopped=auth\|conn` | mail `OnFailure=` (exit 1) |
| Limit 4xx w środku listy | `… stopped=throttle smtp=4xx left=<n>` | mail; 07:30 wznawia |
| Zerwane połączenie po `DATA` | `… uncertain=1 stopped=conn` | mail; adres nie dostanie ponownie |
| Sklep `newsletter-sends.db` nieczytelny | `newsletter: send store=unavailable \| Name CODE` | mail (exit 2) |
| Jednostka listy nie wystartowała | `run: mode=<m> newsletter=start_failed` | **nigdy** (OB-419) |
| Brak `portal.env` | `run: mode=newsletter skipped reason=no_portal_env` | nigdy (portal i tak leży) |
| Wydanie starsze niż 36 h / brak subskrybentów | `newsletter: send skipped reason=…` (nie-`run:`) | nigdy, zamierzone; niewidoczne w `ssh ad-ops runs` (OB-423) |
| `forget` rzuca po pewnej porażce | nic | nigdy; adres trwale pominięty w tym wydaniu (OB-421) |
| Adres trwale odrzucany 550 | `rejected=1` | nigdy, co wydanie (OB-424) |
| Jednoklik przy zajętym/uszkodzonym sklepie | `portal: newsletter_unsubscribe=busy\|failed`, odpowiedź **200** | `door_failed=` rano, bez możliwości działania (OB-420) |

## 4. Systemowe przyczyny źródłowe

1. **Lista odpięta od przebiegu, który ją startuje, i nikt nie sprawdza jej wyniku.** `mode_friday` celowo nie wiąże
   wyniku `systemctl start` z alarmem, a kontrola (`check_*`) nie ma pytania „czy wydanie <label> poszło do listy”.
   Porażka, która nie dociera do `mode_newsletter`, nie ma żadnej ścieżki do człowieka. Wyjaśnia: OB-419, OB-423.
2. **Odpowiedź jednoklikowa dostrojona do kontraktu dostawcy, nie do awarii.** `handleDoor` zwraca `200` dla każdego
   wyniku po `doorLog`, więc jedyny podmiot, który mógłby ponowić (dostawca), dostaje sukces. Wyjaśnia: OB-420.
3. **Jeden stan `started` na trzy różne sytuacje.** `begin` → `exists` nie odróżnia wysłanego, niepewnego i
   nieudanego `forget`; ponowny przebieg sumuje je w `held`, a nic nie czyta `newsletter-sends.db` poza samym przebiegiem.
   Wyjaśnia: OB-421, OB-422.

## 5. Ustalenia

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-419 | `deploy/systemd/ai-digest-run.sh` `mode_friday` (blok `send_ran`, `newsletter=start_failed`); brak pytania o listę w kontroli (`check_*`) | coverage-gap | high | Wdrożenie bez reinstalacji `deploy/` (jednostka nieznana systemd), maska jednostki albo błąd D-Bus → `systemctl start` zwraca ≠ 0 → linia `run: mode=friday newsletter=start_failed`, kod i alarm piątku bez zmian. Subskrybenci nie dostają wydania; za 36 h wydanie staje się `stale` i nawet ręczny start nic już nie wyśle. Właściciel dowiaduje się tylko, jeśli sam przeczyta `ssh ad-ops runs`. To samo dotyczy przebiegu listy, który wystartował, ale nie wypisał linii liczb (brak `run: mode=newsletter edition=`). | Doradczy powód `newsletter-start` z `start_failed` w `mode_friday` (piątkowy mail i tak idzie przy innych powodach; tu kod 2 jak inne doradcze), albo pytanie kontroli: „dla wydania wysłanego dziś/wczoraj jest linia `run: mode=newsletter edition=<label>` lub `skipped reason=`”. |
| OB-420 | `src/core/newsletter/door.ts` `handleDoor` (`if (oneClick) return answer(200)` po `doorLog`); `src/core/run-notify-failure.ts` zdanie `door_failed=` | error-as-success | medium | Jednoklik przy `busy` (silnik pisze) albo `failed` sklepu → dostawca dostaje `200`, nie ponawia, interfejs poczty pokazuje „wypisano”. Dziennik ma `newsletter_unsubscribe=busy\|failed` bez słowa, że to jednoklik, rano przychodzi ostrzeżenie `door_failed=1` „sprawdź skrzynkę”, ale ani skrzynka, ani dziennik nie mówią, kto — następne wydanie trafia do osoby, która się wypisała. | Przy `busy\|failed` w gałęzi `oneClick` odpowiadać `503` (dostawca może ponowić; RFC 8058 nie zabrania), i dodać do linii słowo ` via=one_click\|page`, żeby `door_failed` mówiło, która droga zawiodła. |
| OB-421 | `src/core/newsletter/deliver.ts` `deliverEdition`, pusty `catch` wokół `store.forget` | swallowed-error | low | Pewna porażka SMTP (np. 4xx), a zaraz potem błąd zapisu `forget` → wiersz zostaje `started`, licznik nie liczy go ani jako `uncertain`, ani nigdzie (trafia do `left`). Ponowienie 07:30 widzi `exists` → `held`, więc ten subskrybent nigdy nie dostaje wydania, a żadna linia tego nie mówi (komentarz zakłada „uncertain, the safe side”, ale licznik `uncertain` go nie widzi). | W `catch` ustawić `uncertain++` (albo osobne `forget_failed=1`) i wypisać `store=unavailable \| Name CODE`, tak jak inne zapisy. |
| OB-422 | `src/core/db/newsletter-sends.ts` `begin` (`ON CONFLICT DO NOTHING` → `exists`); `deliverEdition` `held++`; `src/core/run-newsletter.ts` `counts` (nie czyta `newsletter-sends.db`) | missing-context | low | Po przebiegu z `uncertain=1` ponowienie drukuje `uncertain=0 held=<n>` i kod 0; liczba niepewnych dla wydania żyje tylko w pierwszym mailu `OnFailure=`. Agent ani właściciel nie mogą później zapytać „ile adresów wydania X jest niepewnych” — nie ma odczytu sklepu (ani w `newsletter counts`, ani w readiness, ani w `ssh ad-ops status`). | Rozbić `held` na `held_sent` i `held_uncertain` (stan wiersza jest w sklepie), albo `newsletter deliveries <label>` z samymi liczbami stanów. |
| OB-423 | `deliverEdition` (`newsletter: send skipped reason=…` na stdout); `ai-digest-run.sh` `mode_newsletter` (kopiuje tylko `NEWSLETTER_SEND_ERE`) | missing-context | low | Przebieg, który nic nie wysłał z powodu `stale`, `no_edition`, `no_store` albo `no_subscribers`, zostawia w `ssh ad-ops runs` samo `run: mode=newsletter app_tag=… start` bez linii końcowej — nie da się odróżnić „nic do wysłania” od „przebieg urwał się przed linią liczb”. Także `refused reason=config\|compose\|no_file` (exit 2) widać tylko w mailu `OnFailure=`. | Wrapper kopiuje także `skipped reason=<word>` i `refused reason=<word>` do `run: mode=newsletter …` (stałe słowa, jak `NEWSLETTER_SEND_ERE`). |
| OB-424 | `deliverEdition` gałąź `rcpt` 550–554 (`markRejected`, kod wyjścia bez zmian) | coverage-gap | low | Potwierdzony adres, którego skrzynka przestała istnieć, jest odrzucany przy każdym wydaniu: `rejected=1`, kod 0, żadnego maila. Lista po cichu rośnie o martwe adresy, a każde odrzucenie obciąża reputację nadawcy u relay'a. | Licznik kolejnych odrzuceń per `subscriber_key` w sklepie i doradczy sygnał (albo automatyczny wypis) po N wydaniach. |
| OB-425 | `deliverEdition`, `if (!still.ok) throw new Error("read")` | lost-cause | low | Odczyt `isConfirmed` przy `busy` lub uszkodzonym `newsletter.db` daje linię `newsletter: send store=unavailable \| Error` — bez stanu (`busy` vs `unavailable`) i bez kodu SQLite, więc z maila nie wiadomo, czy wystarczy ponowić. | Przekazać `still.state` do linii (`store=<busy\|unavailable>`), jak w `storeFault`. |

Obserwacje bez ustalenia: `unsubscribeGet` nie loguje (GET nie mutuje — poprawnie); wypis jednoklikowy z obcym `Origin`
liczy się w `origin_mismatch=` (zob. OB-418 `changed` w raporcie weryfikacji); `send_ran=1` także po nieudanym `send`
właściciela — lista wtedy bierze poprzednie wydanie, które jest już `stale` (72/96 h > 36 h), więc nie wysyła starego.

## 6. Zalecana kolejność poprawek

1. **OB-419** — jedna linia we wrapperze (doradczy powód przy `start_failed`) zamyka jedyną drogę, na której lista
   ginie bez śladu; pytanie kontroli to wersja mocniejsza.
2. **OB-420** — `503` w gałęzi jednoklikowej i słowo `via=`; mała zmiana w `door.ts` z testem.
3. **OB-421 + OB-422** razem (stan wiersza `started` czytany i liczony jawnie).
4. **OB-423, OB-425** — słowa w liniach; **OB-424** po decyzji właściciela, czy martwy adres wypisywać automatycznie.

## 7. Zmiany od ostatniego audytu

Szczegóły w raporcie weryfikacji z tego samego kroku
(`2026-12-03_verify-public-doors-origin-order-origin-mismatch-threshold-check-mail-edition-orphaned.md`): OB-416, OB-417
`still open`; OB-418 `changed` (jednoklikowy `POST` nadaje licznikowi `cause=mismatch` na wypisie realny sens); OB-392,
OB-401, OB-403, OB-409, OB-410, OB-414 `still open`, pliki bez zmian. Związek: OB-416 (błędny `PORTAL_PUBLIC_URL` przy
małym ruchu) teraz psuje też link `List-Unsubscribe` w każdym mailu listy (`src/core/mail/list-mail.ts`
`composeListMail`) — skutek tego samego, cichego rozjazdu.

## 8. Metoda i ograniczenia

- **Metoda:** diff `eb7a678..dba2468` w `src/`, `deploy/`, `scripts/`; pełny odczyt `deliver.ts`, `list-mail.ts`,
  `newsletter-sends.ts` z migracją, `run-newsletter.ts`, diff `door.ts`, `gate.ts`, `proxy.ts`, `smtp.ts`,
  `run-notify-failure.ts`, `ai-digest-run.sh` (`mode_friday`, `mode_newsletter`, `step`), `ai-digest-newsletter.service`,
  `ad-ops-root` `cmd_runs`.
- **Sprawdzone ręcznie:** `handleDoor` zwraca `200` po `doorLog` dla każdego wyniku jednokliku (OB-420);
  `code()` w `deliverEdition` ignoruje `rejected` (OB-424); `start_failed` nie trafia do `check_fail` ani `RUN_REASONS`
  (grep wrappera, OB-419); `NEWSLETTER_SEND_ERE` w fixtures i wrapperze równe.
- **Czego nie udowodniono:** brak sond runtime i prawdziwego SMTP; nie sprawdzono, jak konkretni dostawcy (Gmail,
  Outlook) traktują `200`/`503` na jednoklik ani czy wysyłają `Origin`; nie czytano dziennika produkcji (czy jakakolwiek
  lista już wyszła — pierwszy piątek po wdrożeniu jeszcze nie minął); nie zweryfikowano, czy `systemctl start --no-block`
  może zwrócić 0 przy jednostce, która potem się nie uruchomi.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się na życzenie
  właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static, bez `--runtime`). Zmieniłoby się przy `--runtime`.
- **Bez podagentów (Krok 3):** zmiana to ~1,4 tys. linii w kilku znanych plikach, z czego większość to testy; jeden
  czytelnik wystarczył. Zmieniłoby się przy szerszym zakresie.
- **OB-419 high, nie critical:** porażka jest w dzienniku (`newsletter=start_failed`), tylko nikt na nią nie alarmuje
  (rubryka: „visible only in logs nobody alerts on”), a lista ma najwyżej 50 osób. Zmieniłoby się na critical, gdyby
  `start --no-block` mógł zwracać 0 przy jednostce, która się nie uruchamia (wtedy nie ma nawet linii).
  `[human-review]`: czy właściciel chce alarmu, skoro decyzja planu była „wynik listy nie zmienia alarmu piątku”.
- **OB-420 medium:** alarm istnieje (`door_failed=`), ale nie da się na niego zareagować. Zmieniłoby się na high, gdyby
  okazało się, że `busy` na `newsletter.db` zdarza się często podczas nocnych kroków.
- **Numeracja:** OB-419–OB-425 bez luk.
