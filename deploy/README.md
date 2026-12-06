# Runbook serwera — dostęp agenta i obraz silnika

Ten runbook prowadzi maintainera przez pierwszą instalację wąskiego dostępu agenta (konto `ad-ops`) na tym samym VPS, na którym działa CoiledSpring, oraz przez pobranie obrazu silnika z GHCR. Kroki 2–9 wykonuje człowiek, po zmergowaniu PR-a `vps-agent-ops`; żaden krok nie wymaga wklejania sekretu do repozytorium ani do czatu. Komendy oznaczone „Mac” działają na Macu maintainera, „serwer” — jako `root` na VPS (przez tailnet).

Zakres: dostęp agenta tylko do odczytu (`status`, `runs`, `probe-transcripts`), obraz silnika, wdrożenie lokalnym skryptem `scripts/prod-deploy-local.sh` (workflow `Deploy` jest wyłączony od 2026-11-27, konto `ad-deploy`, § 13) harmonogram (timery systemd, § 15), portal webowy (jednostka systemd i Caddy, § 16) i kopię bazy poza serwerem (konto `ad-backup`, timer kopii, urządzenie domowe, § 17).

## 1. Co jest w katalogu

| Plik                                | Rola                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `deploy/ops/ad-ops`                 | wymuszona komenda konta `ad-ops` (`/usr/local/sbin/ad-ops`): filtruje znaki i słowa, woła skrypt roota        |
| `deploy/ops/ad-ops-root`            | jedyny kod, który `ad-ops` uruchamia jako root (`/usr/local/sbin/ad-ops-root`); allowlista: `help`, `status`, `runs`, `probe-transcripts` |
| `/opt/ai-digest/transcript-proxy`   | plik roota na serwerze (nie w repozytorium): adres pośrednika domowego dla sondy transkryptów, § 14; brak pliku = bez pośrednika |
| `deploy/ops/install-ops.sh`         | instalator (jako root): użytkownik, oba skrypty, jedna reguła sudo, blok `Match User ad-ops` w `sshd`, wrapper `ai-digest-run` i jednostki systemd (nigdy ich nie włącza); czyta `deploy/systemd/` obok `deploy/ops/` |
| `deploy/systemd/`                   | wrapper `ai-digest-run.sh` (`/usr/local/sbin/ai-digest-run`), jednostki `ai-digest-{daily,friday,tuesday,check,backup}.{service,timer}` i `ai-digest-alert@.service`, § 15, kopia § 17 |
| `deploy/ops/*.test.*`               | testy: Vitest (shim, skrypt roota) i test instalatora w kontenerze Ubuntu 24.04                              |
| `scripts/prod-common.sh`, `scripts/prod-current-sha.sh` | po stronie Maca: `ssh ad-ops status` -> pełny sha produkcji (`PROD_CURRENT_SHA_CMD`, krok 9)   |
| `Dockerfile`, `.dockerignore`, `docker/yt-dlp.conf` | obraz silnika (Node 22, yt-dlp, binarka Claude z SDK)                                       |
| `deploy/ops/ad-deploy`, `deploy/ops/ad-deploy-root` | konto `ad-deploy` (§ 13): wymuszona komenda i jedyny kod roota, który wykonuje wdrożenie (`help`, `status`, `deploy <sha>`) |
| `scripts/prod-verify.sh`            | po stronie Maca: `ssh ad-ops status` -> sprawdza, że produkcja działa na podanym sha (`PROD_VERIFY_CMD`, § 13)  |
| `.github/workflows/deploy.yml`      | workflow `Deploy` (wyłączony od 2026-11-27): build, push do GHCR i `ad-deploy`; bramka `DEPLOY_ENABLED` (§ 13) |
| `.github/workflows/image.yml`       | workflow `Image`, uruchamiany ręcznie (`gh workflow run Image --ref main`): zapasowa ścieżka do GHCR (§ 6), wypycha `ghcr.io/vince307/ai-digest:<sha>` |
| `scripts/ci-local.sh`, `scripts/ci-local/` | lokalne CI na Macu (status `ci-local`), patrz § 11 |
| `deploy/caddy/`                     | Caddyfile i `sites/ai-digest-portal.caddy` bez domeny i adresu (wartości z środowiska `caddy.service`), § 16 |
| `deploy/systemd/ai-digest-manual.{path,service}` | ręczny przebieg z portalu: jednostka ścieżki patrzy na `/opt/ai-digest/manual/requests`, usługa woła `ai-digest-run manual`; instalowane, nigdy włączane przez agenta, § 18 |
| `deploy/systemd/ai-digest-newsletter.service` | wysyłka wydania do potwierdzonych subskrybentów (`ai-digest-run newsletter`); bez timera, startuje ją piątkowy i wtorkowy przebieg; instalowana, nigdy włączana, § 15 |
| `deploy/systemd/ai-digest-portal.service` | jednostka portalu (bez timera): `ai-digest-run portal`, kontener na `127.0.0.1:3100`, § 16 |
| `deploy/ops/ad-backup`              | wymuszona komenda konta `ad-backup` (`/usr/local/sbin/ad-backup`, bez sudo): `list`, `get <nazwa>`, `ack <nazwa>`; czyta migawki bazy, zapisuje tylko stempel pobrania, § 17 |
| `deploy/systemd/ai-digest-backup.{service,timer}` | nocna kopia bazy: `ai-digest-run backup`, codziennie 03:30 (Warsaw); timer instalowany, nigdy włączany przez agenta, § 17 |
| `deploy/home/`                      | urządzenie domowe: `ai-digest-pull.sh`, `ai-digest-pull.{service,timer}` (jednostki użytkownika, codziennie 04:15) i testy; nic o serwerze, adres w `~/.ssh/config`, § 17 |
| `scripts/portal-local.sh`, `scripts/audit-prod.sh` | lokalny serwer i smoke portalu (port 3100/3101); audyt zależności produkcyjnych dla bramki CI |

Nazwy są celowo osobne: `ad-ops`, `/opt/ai-digest`, `/etc/sudoers.d/ai-digest-ops`, `/etc/ssh/sshd_config.d/61-ai-digest-ops.conf`. Ten sam VPS obsługuje konto `ops` CoiledSpring (alias `cs-ops` na Macu, wymuszona komenda `/usr/local/sbin/cs-ops`) i jego użytkownika `deploy`; nic tutaj ich nie dotyka, a instalator porównuje efektywną konfigurację `sshd` dla `ops` i `root` przed i po (przy różnicy cofa zmianę i przerywa).

## 2. Klucz agenta na Macu

Osobny klucz, tylko dla agenta, bez hasła (agent działa bez człowieka). Nigdy nie trafia do repozytorium ani do czatu.

```bash
# Mac
ssh-keygen -t ed25519 -N "" -f ~/.ssh/ai_digest_ops -C ai-digest-ops
```

## 3. Instalacja na serwerze

Po merge'u PR-a skopiuj `deploy/` z aktualnego `main` do katalogu należącego do roota i uruchom instalator jako root. Instalator nigdy nie biegnie ze ścieżki synchronizowanej przez CI.

```bash
# Mac, w świeżym checkoucie main
git checkout main && git pull
# -rlpt, nie -a: pliki dostają właściciela root na serwerze, a nie uid/gid z Maca
rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/
ssh root@<host>.<tailnet>.ts.net 'bash /root/ai-digest-deploy/ops/install-ops.sh'
```

Przeczytaj linie `install-ops: changed: …` i `install-ops: ok: …`. Przy pierwszym uruchomieniu zobaczysz m.in. `created user ad-ops`, dwa skrypty w `/usr/local/sbin`, plik sudoers i `reloaded ssh.service`, a na końcu uwagę, że `authorized_keys` jest pusty (to następny krok). Drugie uruchomienie kończy się `done: no changes`. Powtórz ten krok po każdej późniejszej zmianie w `deploy/ops/` albo `deploy/systemd/` (jednostki harmonogramu, § 15) — CI niczego tu nie wdraża, granica uprawnień zmienia się tylko ręką człowieka.

## 4. `authorized_keys`

Jedna linia w `~ad-ops/.ssh/authorized_keys` (nie w koncie `ops`). `restrict` wyłącza przekierowania i TTY, `command=` wymusza skrypt, a `from=` wpuszcza tylko adresy tailnetu.

Docelowa linia (`<pub>` to zawartość `~/.ssh/ai_digest_ops.pub`):

```
restrict,command="/usr/local/sbin/ad-ops",from="100.64.0.0/10,fd7a:115c:a1e0::/48" <pub>
```

```bash
# Mac
pub="$(cat ~/.ssh/ai_digest_ops.pub)"
ssh root@<host>.<tailnet>.ts.net "printf '%s\n' 'restrict,command=\"/usr/local/sbin/ad-ops\",from=\"100.64.0.0/10,fd7a:115c:a1e0::/48\" $pub' >> /home/ad-ops/.ssh/authorized_keys"
```

Przy ponownej instalacji nie dopisuj klucza drugi raz: `ssh root@<host>.<tailnet>.ts.net 'grep -c ai-digest-ops /home/ad-ops/.ssh/authorized_keys'` ma dać `1`.

## 5. `known_hosts` i `~/.ssh/config`

Przypnij klucz hosta (porównaj odcisk z tym na serwerze) i dodaj alias `ad-ops`.

```bash
# Mac
ssh-keyscan -t ed25519 <host>.<tailnet>.ts.net > ~/.ssh/known_hosts_ai_digest
ssh-keygen -lf ~/.ssh/known_hosts_ai_digest
# serwer, odcisk musi być taki sam:
ssh root@<host>.<tailnet>.ts.net 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'
```

Dopisz do `~/.ssh/config` na Macu:

```
Host ad-ops
  HostName <host>.<tailnet>.ts.net
  User ad-ops
  IdentityFile ~/.ssh/ai_digest_ops
  IdentitiesOnly yes
  StrictHostKeyChecking yes
  UserKnownHostsFile ~/.ssh/known_hosts_ai_digest
  RequestTTY no
  ServerAliveInterval 15
```

## 6. Obraz z GHCR (ręcznie, zapasowa ścieżka)

Normalnie obraz wdraża `scripts/prod-deploy-local.sh` (§ 13; workflow `Deploy` jest wyłączony od 2026-11-27); ten krok to ręczna ścieżka awaryjna.

Obraz pojawia się w GHCR po ręcznym przebiegu workflow `Image` na `main` (`gh workflow run Image --ref main`), nie po merge'u: wypycha `ghcr.io/vince307/ai-digest:<sha>` commita, na którym go uruchomiono. Sprawdź to przed pobraniem: `gh run list --workflow Image --branch main --limit 3` oraz `gh api /user/packages/container/ai-digest/versions`.

Pakiet jest prywatny. Wybierz jedno (decyzja maintainera, także ze względu na koszt przechowywania w GHCR, który dziś nie jest rozliczany, ale to polityka dostawcy):

- **Pakiet publiczny** (GitHub -> Packages -> `ai-digest` -> Package settings -> Change visibility): pobranie bez logowania. Nie ma wtedy żadnego poświadczenia.
- **Klasyczny PAT** tylko z `read:packages` i krótką ważnością (fine-grained PAT nie działają z GHCR). Ten token czyta wszystkie prywatne pakiety konta, także CoiledSpring, dlatego nie zapisujemy go na serwerze: pobranie używa jednorazowego katalogu konfiguracji Dockera. Nigdy nie rób `docker login` do domyślnego `~/.docker/config.json` roota — CoiledSpring nie trzyma na serwerze stałego poświadczenia do rejestru, a wspólny wpis `ghcr.io` splótłby oba produkty.

```bash
# serwer, jako root (dla pakietu publicznego pomiń login i logout)
SHA=<pełny sha merge'a, 40 znaków>
export DOCKER_CONFIG="$(mktemp -d)"
read -rs -p 'GHCR token: ' T; echo   # bez echa na ekranie; nie w argv, nie w historii
printf '%s' "$T" | docker login ghcr.io -u vince307 --password-stdin; unset T
docker pull "ghcr.io/vince307/ai-digest:$SHA"
docker logout ghcr.io
rm -rf "$DOCKER_CONFIG"; unset DOCKER_CONFIG
```

Zapisz pobrany tag (plik czyta wyłącznie `ad-ops-root`, nigdy go nie sourcuje; po § 13 zapisuje go `ad-deploy-root`):

```bash
# serwer
install -d -m 755 /opt/ai-digest
printf 'APP_TAG=%s\n' "$SHA" > /opt/ai-digest/deploy.env
chown root:root /opt/ai-digest/deploy.env && chmod 644 /opt/ai-digest/deploy.env
```

Obraz waży ok. 1,03 GB po rozpakowaniu (Node, binarka Claude z SDK, yt-dlp) — policz to przy planowaniu dysku.

## 7. Sekrety i katalog danych

`/opt/ai-digest/secrets.env` (`root:root`, 600) trzyma sekrety silnika: `YOUTUBE_API_KEY` oraz `CLAUDE_CODE_OAUTH_TOKEN` (z `claude setup-token`), a dla wysyłki e-mail dodatkowo sześć zmiennych poczty: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO`. Poczta jest opcjonalna: bez tych zmiennych `send` kończy się kodem 2, nazywa brakującą zmienną (nigdy jej wartość) i nic nie wysyła, a `build-digest` działa dalej. Nigdy `ANTHROPIC_API_KEY` i nigdy `--bare` — to złamałoby logowanie z subskrypcji. Plik tworzysz ręcznie na serwerze (edytorem lub przez `read -rs`), wartości nie przechodzą przez argv ani przez czat:

```bash
# serwer
install -m 600 -o root -g root /dev/null /opt/ai-digest/secrets.env
${EDITOR:-nano} /opt/ai-digest/secrets.env     # YOUTUBE_API_KEY=…, CLAUDE_CODE_OAUTH_TOKEN=…, a dla poczty sześć zmiennych poniżej
```

Format pliku dla `docker run --env-file` (dokumentacja Docker CLI): linie `ZMIENNA=wartość`, komentarz `#` tylko na początku linii (`#` w środku linii jest częścią wartości). Cudzysłowy nie są zdejmowane, więc wartości piszesz bez cudzysłowów, bez spacji wokół `=` i bez `export`. Lokalny `.env` czyta Node, który cudzysłowy zdejmuje; serwer nie.

```
SMTP_HOST=<host SMTP skrzynki nadawczej>
SMTP_PORT=587
SMTP_USER=<login>
SMTP_PASS=<hasło lub hasło aplikacji, w Gmailu bez spacji>
MAIL_FROM=<adres nadawcy>
MAIL_TO=<twój adres, dokładnie jeden>
```

`MAIL_TO` jest awaryjnym adresem digestu (używanym tylko, gdy w portalu nie zapisano listy „Adresy digestu”, albo gdy sklep ustawień jest nieczytelny) i nadal adresem alarmów (`notify-failure`). Digest idzie na listę zapisaną na `/settings`; poprzedni obraz (po rollbacku) wysyła wyłącznie na `MAIL_TO`.

Port 465 to TLS od razu; każdy inny (587) wymaga STARTTLS i serwer bez niego jest odrzucany. Port 25 nie jest używany. Portal (§ 16) ma własny plik `/opt/ai-digest/portal.env` z siedmioma nazwami (bez tokenu Claude i klucza YouTube); `secrets.env` nigdy nie trafia do jego kontenera. Sprawdź `stat -c '%U:%G %a' /opt/ai-digest/secrets.env` (ma być `root:root 600`).

Aktywacja wysyłki (do tego czasu produkcja nie wysyła nic). Ręczny pierwszy tydzień na serwerze: wziąć tag wdrożonego obrazu (musi zawierać `send` i równać się `app_tag` z `ssh ad-ops status`), zbudować digest, wysłać go podanym tygodniem:

```bash
# serwer
SHA="$(sed -n 's/^APP_TAG=//p' /opt/ai-digest/deploy.env)"
docker run --rm --env-file /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest \
  "ghcr.io/vince307/ai-digest:$SHA" build-digest      # drukuje etykietę tygodnia, np. 2026-W46
docker run --rm --env-file /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest \
  "ghcr.io/vince307/ai-digest:$SHA" send 2026-W46     # oczekiwane: send: week=2026-W46 sent, kod 0
```

Gdy `send` kończy się kodem 2, komunikat wskazuje brakującą zmienną. Gdy kodem 1 z `code=ETIMEDOUT` albo `ESOCKET` i nic nie dotarło, dostawca VPS może blokować wychodzący SMTP na tym porcie: spróbuj drugiego z 587/465 albo zapytaj dostawcę. Linia błędu kończy się `marker=cleared|kept|none`: `kept` znaczy, że list mógł dojść, więc najpierw sprawdź skrzynkę, dopiero potem `send <tydzień>`. Po pierwszej wysyłce sprawdź w skrzynce `MAIL_TO`, czy list jest w odebranych, a nie w spamie; jeśli w spamie, oznacz „nie spam” i sprawdź SPF/DKIM domeny nadawcy u dostawcy poczty. Ponowna wysyłka tygodnia tylko jawnie: `send <tydzień>`; `send` bez argumentu wysyła tylko bieżące, jeszcze niewysłane wydanie.

Wydania (two-weekly-editions): digest ma dwa wydania na tydzień, wtorkowe (slot 2) i piątkowe (slot 5), z etykietą `YYYY-Www-d` (np. `2026-W49-2`). `build-digest` bez flagi buduje wydanie piątkowe (też ręczne uruchomienie w dowolny dzień), `build-digest --tuesday` wtorkowe; `send --tuesday`, `send <YYYY-Www-d>` i `check-sent --tuesday` wskazują jedno wydanie, a samo `send <YYYY-Www>` dla tygodnia z wydaniami jest odrzucane (`has editions; name one: …`). Wtorkowy slot to 06:00 z ponowieniem 07:30 (czas Warsaw; PRD v4 FR-020 mówi „05:00”, ale pobieranie biegnie o 05:00, więc slot jest po nim: decyzja `[human-review]`). Temat maila to `AI Digest W49 · wtorek — <n> warto obejrzeć` albo `· piątek`, gdy tydzień ma wydanie wtorkowe. Wydania mieszkają w `root/data/editions.db` (osobny plik, powstaje przy pierwszej budowie; poprzedni obraz go nie otwiera) i w plikach `digest/<etykieta>.md`; `ai-digest.db` się nie zmienia. Linie: `build-digest: week=<w> edition=<etykieta> …`, `send: week=<w> sent edition=<etykieta> …`, `check: week=<w> edition=<etykieta> …`. Utracony `editions.db` po wydaniu wtorkowym (audit-m3-fixes): tydzień bez wierszy wydań, w którym przetrwał plik `digest/<tydzień>-2.md`, jest „osieroconym” (sam `-5.md` to dawny odczyt, nie liczy się); `build-digest`, `send` i `check-sent` drukują wtedy dla wysłanego tygodnia ` by=week orphaned=<n>` na końcu linii (`… already sent; nothing added by=week orphaned=1`, `… nothing sent by=week orphaned=1`, `check: week=<w> sent at <ts> by=week orphaned=1`) i kończą kodem 1, a piątkowy przebieg zapisuje powód `edition-orphaned`; to samo robi tydzień bez wierszy wydań, którego wiersz w `ai-digest.db` ma `sent_at` z poniedziałku–czwartku tego samego tygodnia (czas Warsaw; `ORPHAN_WEEKDAYS` w `src/core/digest/edition.ts`), bo tylko wysyłka wtorkowa to tłumaczy; plik `-2.md` nie jest potrzebny, a migawka tego nie zmienia (§ 17: `editions.db` i pliki `digest/<etykieta>.md` nie wchodzą do migawki z założenia, więc nie odtwarzają się z niej). Po odtworzeniu tydzień czyta się jako wysłany, wydanie piątkowe nie zostaje zbudowane (`build-digest` i `send` odmawiają wysłanego tygodnia, więc „zbuduj i wyślij ręcznie” nie jest drogą), a dzienne sprawdzenie zapisuje `edition-orphaned` zamiast `check-sent[-previous]-exit1` (`run: mode=check previous=orphaned`; wrapper czyta linię `check:` w `check_alerts`, wzorzec `CHECK_ORPHANED_ERE` z `deploy/engine-line-fixtures.ts`). Co zrobić: sprawdź skrzynkę, czy przyszedł mail „· piątek” tego tygodnia; jeśli nie wyszedł, nic nie przepadło: pozycje zebrane po budowie wtorkowej zostają nieprzydzielone w `digest_items`, a następne wydanie je przydzieli przy budowie (test w `run-build-digest.test.ts`). Znany fałszywy negatyw: jawne ponowne `send --tuesday` przesuwa `sent_at` wiersza tygodnia, więc późniejsze odtworzenie milczy. Znane fałszywe alarmy: (a) odtworzony tydzień, którego oba wydania wyszły (wiersz tygodnia trzyma `sent_at` wtorku, nic w `ai-digest.db` nie zapisuje wysyłki piątkowej), alarmuje w sprawdzeniu (do 6 razy, sobota–czwartek), dopóki tydzień nie wyjdzie z okna bieżący/poprzedni; zdanie maila („wydanie piątkowe nie zostanie zbudowane”, także w mailu kontroli) jest wtedy nieprawdziwe, a skrzynka to rozstrzyga; (b) ręczna wysyłka poprzedniego obrazu własnego tygodnia w poniedziałek–czwartek. Automatyczne `send` nie wypisuje już starszego wydania, które wiersz tygodnia oznacza jako wysłane przez inny obraz, a zakres „od poprzedniego wydania” w nagłówku liczy od późniejszej z dat: poprzedniego wydania i poprzedniego tygodnia.
Niepotwierdzona wysyłka (audit-batch-2026-12, OB-392, OB-403): po utraconej odpowiedzi serwera (`marker=kept`) wydanie jest `uncertain` i kolejne `send` odmawia (`uncertain: …; check the inbox, then run send --confirm <nazwa> (delivered) or send <nazwa> (not delivered)`). Sprawdź skrzynkę: jeśli mail doszedł, `send --confirm <YYYY-Www-d>` (dla tygodnia bez wydań `send --confirm <YYYY-Www>`) zamyka wydanie bez ponownego wysyłania: nie czyta konfiguracji SMTP, wpisuje `sent_at` równe chwili potwierdzenia, a `send_started_at` zostaje bez zmian (najpierw odbicie w wierszu tygodnia, potem wydanie, wewnątrz transakcji bazy silnika: nieudany zapis wydania cofa odbicie, a nieudane odbicie nie zostawia wydania oznaczonego jako wysłane; wydanie uznaje za niepotwierdzone także po znaczniku wiersza tygodnia, czyli po wysyłce poprzedniego obrazu, a `sent_at` i tak dostaje chwilę potwierdzenia) i drukuje `send: week=<w> edition=<l> confirmed sent_at=<ts> (no mail)` i wiersz `list: systemctl start ai-digest-newsletter.service (within 36 h)`; wydanie, które nie jest `uncertain`, daje `not uncertain (state=<słowo>); nothing confirmed` i kod 1, nic nie jest zapisywane. Jeśli mail nie doszedł, `send <nazwa>` wysyła ponownie. Wydanie potwierdzone liczy się od chwili potwierdzenia, więc w ciągu 36 h od niej lista subskrybentów może jeszcze zostać uruchomiona ręcznie (`systemctl start ai-digest-newsletter.service`), a kontrola 09:15 nazwie zapomnianą listę (`newsletter-missing`). Strażnik: `--confirm` odmawia (`not confirmed: run active (mode=<m>); try again after it ends`, kod 1, nic nie zapisane), gdy wrapper ma żywy znacznik `data/run-active`.

Dane silnika (`sources.yaml`, `data/`) leżą w `/opt/ai-digest/root/`, własność użytkownika `node` z obrazu (uid 1000), montowane jako `/srv/ai-digest`. Na tym VPS uid 1000 to najpewniej użytkownik `deploy` CoiledSpring (pierwszy utworzony; sprawdź `getent passwd 1000`): będzie właścicielem tych danych. To nie daje mu nic nowego, bo `deploy` jest w grupie `docker` (równoważne rootowi), ale `secrets.env` zostaje `root:root` 600 poza tym katalogiem. Osobny uid dla silnika zostaje follow-upem (trigger: S-07). Skopiuj tam `sources.yaml` z repozytorium (to ziarno: od S-06 listę źródeł prowadzi portal, `add-source` i `remove-source` w `root/data/sources.yaml`; gdy ten plik istnieje, wygrywa, a ręczna edycja `root/sources.yaml` jest ignorowana):

```bash
# Mac
scp sources.yaml root@<host>.<tailnet>.ts.net:/tmp/sources.yaml
# serwer
install -d -o 1000 -g 1000 -m 755 /opt/ai-digest/root
install -o 1000 -g 1000 -m 644 /tmp/sources.yaml /opt/ai-digest/root/sources.yaml && rm /tmp/sources.yaml
```

Przykładowy jednorazowy przebieg (ręczny; harmonogram to § 15):

```bash
# serwer
docker run --rm --env-file /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest \
  "ghcr.io/vince307/ai-digest:$SHA" fetch
```

Stemple wrappera obok `secrets.env` (root, 600, bez sekretów, jedna linia z epoką): `last-daily-ok`, `last-backup-ok`, `recipients-configured`, `settings-configured`, `settings-store-since`, `portal-errors-unknown-since`, `last-record-failed` (§ 15). Po świadomym zresetowaniu magazynu ustawień usuń `settings-configured` i `settings-store-since`.

## 8. Dowód

Z Maca (nowy terminal, alias z kroku 5):

```bash
ssh ad-ops help                 # lista komend: help, status, runs, probe-transcripts
ssh ad-ops runs                 # timer=<jednostka> enabled= active= next= last= oraz ostatnie linie `run:` z dziennika, każda z czasem ISO na początku (ogon na tryb: daily 40, check 60, friday 12, backup 8, alert 6, manual 10, newsletter 18, czyli około trzech przebiegów na tryb; do tego ostatnie 20 linii portalu bez `client_error` i ostatnie 10 linii `client_error`)
ssh ad-ops status               # app_tag=<sha>, image=ghcr.io/vince307/ai-digest, image_present=yes; po pull_ok_age= także daily_ok_age=, settings_store_since_age=, record_failed_age=, portal_errors_unknown_since_age= (<N>h|missing|invalid, bez werdyktu) i daily_timer=, check_timer=, friday_timer= (słowo is-enabled)
ssh ad-ops probe-transcripts    # sonda transkryptów, zob. § 12 (bez APP_TAG: kod 1)
echo "exit=$?"
ssh ad-ops bash                 # odmowa: unknown command
ssh -tt ad-ops                  # odmowa: „PTY allocation request failed”, kod 255
touch /tmp/ad-ops-x && scp /tmp/ad-ops-x ad-ops:/tmp/   # odmowa: „Connection closed”, nic nie zapisane
ssh -o ExitOnForwardFailure=yes -R 0:localhost:22 ad-ops help   # odmowa: „remote port forwarding failed”, kod 255
ssh cs-ops help                 # konto CoiledSpring nadal działa
```

`-R` jest dowodem, bo serwer odpowiada na żądanie przekierowania od razu; `-L` zostałby odrzucony dopiero przy pierwszym połączeniu przez tunel, więc `ssh -L … ad-ops help` kończy się sukcesem i niczego nie dowodzi.

Na serwerze: `journalctl -t ad-ops --since -10min` pokazuje wszystkie wywołania, także odrzucone. Odrzucone przez filtr znaków (np. `;`, brak komendy) dają jedną linię `rejected user=ad-ops reason=…`; pozostałe dwie: komendę i `result exit=<kod>` (`0` wykonane, `2` odrzucone, `1` błąd).

## 9. Claude Code i `PROD_CURRENT_SHA_CMD`

W lokalnych ustawieniach Claude Code maintainera (`.claude/`, poza repozytorium) zezwól na `Bash(ssh ad-ops *)` oraz `Bash(scripts/prod-current-sha.sh)` (`permissions.allow`) i dodaj dla nich wykluczenie z sandboxa, bo MagicDNS nie rozwiązuje się w sandboxie: `/sandbox exclude "ssh ad-ops *"` i `/sandbox exclude "scripts/prod-current-sha.sh"`. Wykluczenia (`sandbox.excludedCommands`) przyjmują goły wzorzec — wpis `Bash(ssh ad-ops *)` nie działa. Wykluczenie obejmuje tylko wywołanie złożone wyłącznie z tej komendy: `ssh ad-ops status; echo $?`, `cd … &&`, `$(…)` albo przekierowanie zostają w sandboxie i kończą się kodem 255 („Could not resolve hostname”). Sprawdź samym `ssh ad-ops status`.

Dopiero po udanym dowodzie z kroku 8:

```bash
scripts/prod-current-sha.sh     # wypisuje pełny sha z APP_TAG; kod 4, gdy ad-ops jest nieosiągalny
```

Weryfikację po wdrożeniu daje `scripts/prod-verify.sh <sha>` (kod 0 = `app_tag` równy sha i `image_present=yes`; 1 niezgodność albo błąd gotowości portalu, który może naprawić obraz; 2 zły argument; 3 błąd zewnętrzny portalu (`portal.env`, katalog stanu, dysk), bez cofania; 4 `ad-ops` nieosiągalny; 5 nie da się sklasyfikować: lokalne repo nie zna `<sha>`, więc nie wie, czy obraz ma trasę gotowości; `git fetch` i verify jeszcze raz, bez cofania; przy trasie gotowości `yes`/`no` czyta też pięć kluczy czatu, patrz § 16), proponowane `PROD_VERIFY_CMD` (§ 13).

Następnie ustaw `PROD_CURRENT_SHA_CMD="scripts/prod-current-sha.sh"` w `context/foundation/autonomous-run.env` oraz w wierszu `PROD_CURRENT_SHA_CMD` w § 5 profilu `context/foundation/autonomous-run.md` (obie połowy razem, z podbitym `updated:`), przez PR jak każda zmiana profilu, i sprawdź `bash .claude/skills/10x-autonomous-run/scripts/preflight.sh` na `main`.

## 10. Utrzymanie i odwołanie

- **Odwołanie dostępu**: usuń linię klucza z `/home/ad-ops/.ssh/authorized_keys` (działa natychmiast). Pełne usunięcie: `rm /etc/sudoers.d/ai-digest-ops /etc/ssh/sshd_config.d/61-ai-digest-ops.conf /usr/local/sbin/ad-ops /usr/local/sbin/ad-ops-root`, `systemctl reload ssh`, `userdel -r ad-ops`. Konto wdrożeniowe tak samo: linia klucza w `/home/ad-deploy/.ssh/authorized_keys` (plus usunięcie zmiennej `DEPLOY_ENABLED`, § 13), a pełne usunięcie to `/etc/sudoers.d/ai-digest-deploy`, `/etc/ssh/sshd_config.d/62-ai-digest-deploy.conf`, `/usr/local/sbin/ad-deploy`, `/usr/local/sbin/ad-deploy-root` i `userdel -r ad-deploy`.
- **Zmiana wrappera** (`deploy/ops/*`, `deploy/systemd/*`): CI jej nie wdraża — po merge'u powtórz krok 3 (kopiuj cały `deploy/`, instalator potrzebuje `deploy/systemd/` obok `deploy/ops/`).
- **Aktualizacja yt-dlp lub binarki Claude**: PR podnoszący `YTDLP_VERSION` (razem z sumą kontrolną w `Dockerfile`); binarka Claude przychodzi z `@anthropic-ai/claude-agent-sdk` z `package.json`, więc jej aktualizacja to podbicie SDK (wersja binarki w `scripts/image-smoke.sh`). `scripts/image-smoke.sh` trzyma obie wersje jako literały.
- **Koszty**: minuty Actions są wspólne z CoiledSpring i limitowane; `CI` i `Image` startują tylko z ręcznego dispatchu, a `Deploy` robi pracę dopiero po włączeniu `DEPLOY_ENABLED` (każdy status `ci-local` tworzy przebieg `Deploy`, którego zadania `build` i `deploy` są pominięte i nie zużywają minut runnera; krótkie zadanie `decide` startuje tylko na dispatchu i na statusie `ci-local` `success` i zużywa kilka sekund, żeby wyjaśnić wynik, patrz § 13). Na serwerze `ad-deploy-root` trzyma łącznie 3 obrazy `ghcr.io/vince307/ai-digest:<sha>` (zawsze bieżący `APP_TAG` i poprzedni `PREV_TAG`, resztę do limitu wybiera od najnowszych); wersje w GHCR przybywają z każdym wdrożeniem i nic ich tam nie usuwa — czyść je ręcznie (GitHub -> Packages -> `ai-digest` -> Versions).

## 11. Lokalne CI

CI tego repo działa na Macu, w Dockerze, a wynik trafia do GitHuba jako status commita `ci-local`. Workflow `CI` i `Image` są tylko do ręcznego uruchomienia, więc zwykły push ani PR nie zużywa minut Actions (pula jest wspólna z CoiledSpring). Autonomiczny przebieg czyta ten status (`CI_STATUS_CONTEXT`, `CI_RUN_CMD`, `CI_LOG_CMD` w profilu), nie workflow.

```bash
# Mac, poza sandboxem Claude Code (gh potrzebuje keychaina, Docker swojego gniazda)
scripts/ci-local.sh <40-znakowy sha>              # pełny przebieg + status ci-local
scripts/ci-local.sh --no-status [--jobs "gate ops-check image e2e"] <sha>   # bez statusu, opcjonalnie wybrane zadania
scripts/ci-local.sh --full <sha>                  # bez reuse
scripts/ci-local.sh --log <sha> [zadanie]         # podsumowanie albo log jednego zadania
```

- **Zadania** (szeregowo, każde do końca): `gate` (lint, `next typegen`, `tsc`, Vitest, `pnpm build` w `node:<.nvmrc>-bookworm`), `ops-check` (`shellcheck` v0.11.0 na plikach wyprowadzonych z commita przez `git ls-tree`, potem test instalatora w natywnym `ubuntu:24.04`), `image` (`docker buildx build --platform linux/amd64` do `ad-ci-app:<run>`, potem `scripts/image-smoke.sh`; bez pushu, bez `docker login`), `e2e` (cały zestaw Playwrighta, wszystkie projekty w kolejności zależności, w `node:<.nvmrc>-bookworm`: `pnpm install`, `playwright install --with-deps chromium` przy każdym przebiegu, potem `webServer` konfiguracji buduje portal i stawia go z SMTP sinkiem na pętli zwrotnej kontenera, porty 3102 i 3103 nie wychodzą na hosta; bez odpowiednika w `ci.yml`; zmierzone ok. 4-5 min (113 testów ok. 2,2 min po buildzie); `--log <sha> e2e` pokazuje wersję Playwrighta i liczbę testów). Pierwszy build obrazu jest długi, kolejne korzystają z cache. Treść zadań: `scripts/ci-local/<zadanie>.sh` (dla `gate` ta sama co w `ci.yml`, `typegen` i `tsc` to osobne kroki: nieudany `typegen` kończy zadanie od razu, a nie ukrywa się za pominiętym `tsc` — zmieniaj oba razem). Limity czasu (`timeout` w kontenerze; kod 124 = zadanie nie przeszło): `gate` 1350 s, `e2e` 900 s, test instalatora 900 s; `shellcheck` i kroki `image` na hoście nie mają limitu.
- **Drzewo**: skrypt pracuje na `git archive` podanego sha, nigdy na katalogu roboczym.
- **Nazwy i izolacja od CoiledSpring**: kontenery `ad-ci-<run>-*` z etykietami `ad-ci-local` i `ad-ci-local.run=<run>`, obraz `ad-ci-app:<run>`, blokada `~/.cache/ad-ci-local.lock`. Lokalne CI CoiledSpring usuwa każdy kontener z etykietą `ci-local` i obrazy `ci-local-app:*` — nazwy tutaj są inne, więc czyszczenie jednego nie dotknie drugiego. Skrypt sprząta tylko własne obiekty: na końcu kontenery z `ad-ci-local.run=<run>`, potem kontenery z przodkiem `ad-ci-app:<run>` (smoke), potem `docker rmi ad-ci-app:<run>`; zabity przebieg zostawia je do sprzątania na starcie następnego (kontenery `label=ad-ci-local`, obrazy `reference=ad-ci-app:*`, usuwane po nazwie, nigdy po id).
- **Jeden przebieg naraz**: blokada trzyma wpis `<pid> <sha> <start UTC> <tryb: status|no-status>` (zapisywany przez rename); blokada martwego procesu jest przejmowana (tylko katalog blokady z plikiem `pid`, nigdy inny katalog), katalog bez wpisu jest przejmowany dopiero po minucie (wcześniej: kod 3, "no record yet"), a zwalniana tylko przez przebieg, którego pid w niej jest. Przebieg w trybie status, który przejmie blokadę zabitego przebiegu (SIGKILL, zasilanie), ustawia `error: interrupted (run …)` na jego sha, o ile najnowszy status `ci-local` tego sha to nadal `pending` tego przebiegu; przebieg `--no-status` tylko wypisuje sha i jak je naprawić, a rekord martwego przebiegu zostawia w `<blokada>.orphan` (obok katalogu blokady, nigdy w nim), skąd następny przebieg w trybie status go zamyka tak samo. Nadpisania: `CI_LOCAL_LOCK`, `CI_LOCAL_DIR` (katalog logów), `DOCKER`, `GH` (całe polecenia, dla testów).
- **Reuse**: gdy dla któregoś rodzica różnica jest pusta albo dotyka tylko plików `.md` i `.env` pod `context/` (każdy inny plik tam, z dowolnym rozszerzeniem albo bez, uruchamia joby), a najnowszy status w kontekście (`ci-local` albo `CI_LOCAL_CONTEXT`) tego rodzica to `success`, commit dostaje `green on <12 znaków>, reused (…)` bez wywołania Dockera. Nie działa z `--full` ani `--no-status`.
- **Status**: kontekst `ci-local` (nadpisanie: `CI_LOCAL_CONTEXT`): `pending` na starcie (`running: gate ops-check image e2e (run <sha12>-<pid>, start <UTC>)`), potem `success` (`gate ops-check image e2e passed (N min)`) albo `failure` (`failed: <zadania> (ok: <zadania>)`); `die` w trybie status po potwierdzeniu sha, a przed `pending`, też ustawia `error: <powód>` (odmowa nie wygląda jak brak statusu; wyjątki: blokada trzymana przez żywy przebieg tego samego sha oraz commit, którego najnowszy status to już `success` — odmowa ponownego przebiegu nie zamienia zielonego commita w czerwony), a przebieg przerwany po `pending` ustawia `error: <powód>` (też ponawiane raz; gdy GitHub odrzuci i to, terminal pokazuje `LEFT PENDING` z komunikatem gh), a zabity przebieg naprawia następny przebieg w trybie status (patrz wyżej). Commit musi być znany GitHubowi (najpierw push), inaczej kod 2. Odrzucony status końcowy jest ponawiany raz (`CI_LOCAL_RETRY_SLEEP`, domyślnie 2 s), potem kod 3.
- **Logi**: `.ci-local/<sha>/<zadanie>.log` i `.ci-local/<sha>/summary` (wiersze `<zadanie> success|failure|error <sekundy>`, `reused <rodzic> <powód>` albo `left-pending <kontekst> <komunikat>`; katalog w `.gitignore`).
- **Kody wyjścia**: 0 wszystkie zadania zielone; 1 zadanie nie przeszło; 2 użycie, nieznany commit, brak logu dla `--log` albo `CI_LOCAL_CONTEXT` spoza `[A-Za-z0-9._/-]`; 3 infrastruktura (Docker, za mało miejsca na dysku Dockera po sprzątaniu, obraz runnera, blokada, status albo GitHub nie odpowiedział na pytanie o commit).
- **Miejsce na dysku Dockera**: po blokadzie i sprzątaniu starych obiektów, przed pierwszym zadaniem, skrypt uruchamia `scripts/docker-space.sh` (z katalogu roboczego, nie z commita). Mierzy wolne miejsce dysku Dockera (na Docker Desktop to dysk maszyny wirtualnej, więc `df -Pk /` w kontenerze z lokalnego `ubuntu:24.04`, a gdy go nie ma, raz pobranego `busybox:1.36.1`) i gdy jest go mniej niż próg (`AI_DIGEST_DOCKER_MIN_FREE_GB` albo `--min-gb`, domyślnie 10 GiB; obraz aplikacji potrzebuje kilku GiB), sam robi `docker builder prune -f`, mierzy ponownie i w razie potrzeby `docker image prune -f` (tylko obrazy bez tagu). **Woluminów nie dotyka nigdy** (ani `docker volume prune`, ani `docker system prune`, ani `-a`), nie usuwa obrazów z tagiem ani kontenerów; pozostałe obrazy `ad-ci-app:*` sprząta samo `ci-local.sh` na starcie. Wiersz `docker-space: free_gb=<n> min_gb=<n> action=none|pruned freed_gb=<n>`. Gdy po obu krokach nadal brakuje miejsca: kod 3 (infrastruktura) z komunikatem, że woluminy i obrazy z tagiem zostały nietknięte — zwolnij miejsce ręcznie (`docker system df -v`). Gdy miejsca nie da się zmierzyć (Docker nie odpowiada, nieczytelny `df`): ostrzeżenie i przebieg idzie dalej.
- **Sandbox**: cały przebieg wymaga Bash poza sandboxem; maintainer może dodać `scripts/ci-local.sh *` do `sandbox.excludedCommands` (agent tego nie edytuje).
- **Pułapka `--platform`**: nigdy `--platform` przy `pull` ani `run` współdzielonego obrazu bazowego (`node`, `ubuntu`, linter) — przepina lokalny tag, z którego korzysta też CoiledSpring. Platforma jest ustawiona tylko przy budowie obrazu aplikacji.

## 12. Sonda transkryptów (F-01)

`ssh ad-ops probe-transcripts` uruchamia w obrazie silnika stałą sondę: 4 filmy (`eifcDbiHfFw`, `Vce4cD_5XW0` po polsku, `TFCDWrEBaFM`, `jNQXAC9IVRw` po angielsku, lista w `src/core/transcripts/probe-videos.ts`), każdy oboma mechanizmami: podstawowym `youtube-transcript` i zapasowym `yt-dlp`. Bez argumentów, bez montowań i sekretów; kontener `--read-only`, `--cap-drop ALL`, `no-new-privileges`, 1 GB pamięci, 256 procesów, limit 900 s (`ad-ops-root`, `cmd_probe_transcripts`). Obraz bierze z `APP_TAG` (§ 6), `--pull never`.

Przed sondą `ad-ops-root` drukuje `app_tag=<sha>` i `proxy_file=none|set` (plik pośrednika, § 14; wartość nigdy nie jest drukowana). Wynik to nagłówek `probe-transcripts: 4 videos x 2 mechanisms proxy=none|set`, osiem wierszy `video=<id> lang=<pl|en> mechanism=<youtube-transcript|yt-dlp> result=<klasa> ms=<n>[ chars=<n>][ bytes=<n>][ detail="…"]` i dwa podsumowania `summary mechanism=<m> ok=<n> blocked=<n> no_captions=<n> unavailable=<n> error=<n> of=4`. Klasy: `ok` (niepusty transkrypt), `blocked` (429/403, captcha, „Sign in to confirm you're not a bot”), `no_captions` (brak napisów w danym języku; dla tych filmów podejrzane), `unavailable` (film niedostępny lub prywatny), `error` (reszta: sieć, timeout, brak programu). Kody wyjścia `ssh ad-ops probe-transcripts`: 0 wszystkie pary `ok`; 1 sonda się odbyła (dwa wiersze `summary`), a któraś para nie jest `ok`; 2 odrzucone (argumenty); 3 sonda się nie odbyła (brak `APP_TAG`, brak obrazu, błąd Dockera, nieprawidłowy plik pośrednika, inna sonda w toku, timeout, inny kod kontenera). `proxy=set` oznacza, że kontener dostał pośrednika; klasa `error` ze szczegółem `Unable to connect to proxy` albo `fetch failed: …` ze szczegółem `proxy: Proxy response (<status>) !== 200 when HTTP Tunneling` (status z pośrednika, np. 403) na każdym wierszu to awaria drogi do pośrednika, nie blokada YouTube; dawny podciąg `fetch failed: Request was cancelled.` zostaje, gdy pośrednik tylko zerwał połączenie.

Kroki (maintainer):

1. Na scalonym `main`: `gh workflow run Image --ref main`; zanotuj sha obrazu.
2. Serwer: pobierz obraz i ustaw `APP_TAG` w `/opt/ai-digest/deploy.env` (§ 6).
3. Serwer: zainstaluj ponownie ops ze scalonego `main` (§ 3), żeby `ad-ops-root` miał ciało sondy.
4. Mac: `ssh ad-ops probe-transcripts`, potem `echo "exit=$?"`.
5. Wpisz wynik do tabeli poniżej, następnie zamknij Open Question 2 w PRD przez `/10x-prd` i F-01 w roadmapie przez `/10x-roadmap`.

Po zablokowaniu adresu serwera (wiersz 2026-11-09) sondę powtarza się przez pośrednika domowego: kroki w § 14.

Wynik z Maca (domowy adres IP) nie jest wynikiem serwera: adres z centrum danych może dostać `blocked`. Wszystkie cztery filmy mają napisy, więc `no_captions` z dopiskiem `suspect` albo `error` z `empty transcript` oznacza raczej cichą blokadę niż brak napisów; porównaj z przebiegiem z Maca (2026-11-09, kontener z gałęzi `feat/server-transcript-probe`: 8× `ok`, kod 0 — wynik z Maca, nie z serwera).

### Wyniki

| Data | `app_tag` | Pośrednik | Kod wyjścia | Podstawowy (`youtube-transcript`) | Zapasowy (`yt-dlp`) | Wniosek |
|---|---|---|---|---|---|---|
| 2026-11-09 | `2853e38af90ff007062d0984b379723a6a19000c` | brak | 1 | 0/4 `ok`, 4× `blocked` (`LOGIN_REQUIRED: Sign in to confirm you’re not a bot`) | 0/4 `ok`, 4× `blocked` (`blocked by YouTube`) | Adres serwera zablokowany przez YouTube dla obu mechanizmów; transkryptów nie da się pobierać z tego serwera bez obejścia |
| 2026-11-10 | `02040b1130f543a80f0861db998c604f263d0cad` | dom (tinyproxy) | 0 | 4/4 `ok` | 4/4 `ok` (`--js-runtimes node` rozwiązał wyzwania) | Przez pośrednika domowego (Raspberry Pi w tailnecie, § 14) oba mechanizmy pobierają transkrypty z serwera; blokada dotyczy adresu serwera, nie ruchu przez dom |

Pełne wyjście wklej w bloku kodu pod tabelą.

Przebieg 2026-11-09 (`ssh ad-ops probe-transcripts`, serwer produkcyjny):

```text
app_tag=2853e38af90ff007062d0984b379723a6a19000c
probe-transcripts: 4 videos x 2 mechanisms
video=eifcDbiHfFw lang=pl mechanism=youtube-transcript result=blocked ms=929 detail="player LOGIN_REQUIRED: Sign in to confirm you’re not a bot"
video=eifcDbiHfFw lang=pl mechanism=yt-dlp result=blocked ms=4378 detail="blocked by YouTube"
video=Vce4cD_5XW0 lang=pl mechanism=youtube-transcript result=blocked ms=755 detail="player LOGIN_REQUIRED: Sign in to confirm you’re not a bot"
video=Vce4cD_5XW0 lang=pl mechanism=yt-dlp result=blocked ms=2167 detail="blocked by YouTube"
video=TFCDWrEBaFM lang=en mechanism=youtube-transcript result=blocked ms=797 detail="player LOGIN_REQUIRED: Sign in to confirm you’re not a bot"
video=TFCDWrEBaFM lang=en mechanism=yt-dlp result=blocked ms=2088 detail="blocked by YouTube"
video=jNQXAC9IVRw lang=en mechanism=youtube-transcript result=blocked ms=1367 detail="player LOGIN_REQUIRED: Sign in to confirm you’re not a bot"
video=jNQXAC9IVRw lang=en mechanism=yt-dlp result=blocked ms=2103 detail="blocked by YouTube"
summary mechanism=youtube-transcript ok=0 blocked=4 no_captions=0 unavailable=0 error=0 of=4
summary mechanism=yt-dlp ok=0 blocked=4 no_captions=0 unavailable=0 error=0 of=4
exit=1
```

Przebieg 2026-11-10 (`ssh ad-ops probe-transcripts`, serwer produkcyjny, plik pośrednika ustawiony na tinyproxy na Raspberry Pi; ACL Tailscale: `tag:server` tylko do Pi na porcie pośrednika; wcześniej `docker run … node -e "require('net').connect(…)"` z obrazu `APP_TAG` dał `ok`):

```text
app_tag=02040b1130f543a80f0861db998c604f263d0cad
proxy_file=set
probe-transcripts: 4 videos x 2 mechanisms proxy=set
video=eifcDbiHfFw lang=pl mechanism=youtube-transcript result=ok ms=887 chars=104668
video=eifcDbiHfFw lang=pl mechanism=yt-dlp result=ok ms=9352 chars=322464 bytes=963805
video=Vce4cD_5XW0 lang=pl mechanism=youtube-transcript result=ok ms=856 chars=12920
video=Vce4cD_5XW0 lang=pl mechanism=yt-dlp result=ok ms=7310 chars=39506 bytes=116569
video=TFCDWrEBaFM lang=en mechanism=youtube-transcript result=ok ms=868 chars=48420
video=TFCDWrEBaFM lang=en mechanism=yt-dlp result=ok ms=7500 chars=149157 bytes=463596
video=jNQXAC9IVRw lang=en mechanism=youtube-transcript result=ok ms=720 chars=212
video=jNQXAC9IVRw lang=en mechanism=yt-dlp result=ok ms=5491 chars=217 bytes=440
summary mechanism=youtube-transcript ok=4 blocked=0 no_captions=0 unavailable=0 error=0 of=4
summary mechanism=yt-dlp ok=4 blocked=0 no_captions=0 unavailable=0 error=0 of=4
exit=0
```

## 13. Wdrożenie: `scripts/prod-deploy-local.sh` i workflow `Deploy` (F-02)

Jak to działa: lokalne CI (`scripts/ci-local.sh`, § 11) ustawia status commita `ci-local`. Workflow `Deploy` (`.github/workflows/deploy.yml`) startuje na takim statusie `success` dla głowy `main` albo z ręcznego dispatchu z pełnym 40-znakowym sha (wdrożenie lub cofnięcie). Zadanie `build` buduje i wypycha `ghcr.io/vince307/ai-digest:<sha>` własnym `GITHUB_TOKEN`; zadanie `deploy` wchodzi do tailnetu (`tailscale/github-action`, tag `tag:ci`), łączy się jako `ad-deploy` i przekazuje ten sam krótkotrwały token przez stdin do wymuszonej komendy, która pobiera dokładnie ten sha, ustawia `APP_TAG` w `/opt/ai-digest/deploy.env` (poprzedni trafia do `PREV_TAG`) i sprawdza obraz. Na końcu `ssh ad-deploy status` musi pokazać `app_tag=<sha>` i `image_present=yes`. Nigdzie nie ma PAT-a ani stałego poświadczenia do rejestru na serwerze.

Bramka: zadania `build` i `deploy` mają warunek `vars.DEPLOY_ENABLED == 'true'`. Dopóki zmienna nie istnieje, każdy status `ci-local` daje na liście Actions przebieg `Deploy` ze **pominiętymi** zadaniami (nie czerwony, bez minut runnera). Wyłączenie wdrożeń = usunięcie zmiennej.

Zadanie `portal` (`needs: deploy`, tylko po sukcesie `deploy`) czerwieni przebieg, gdy `ad-deploy` wypisał `portal=restarted health=<x>` z `x` innym niż `healthy` (`portal=not-active` i `healthy` przechodzą, brak linii to ostrzeżenie: starszy skrypt serwera). Wdrożenie zostaje wykonane, więc `scripts/prod-deploy.sh wait` czyta wynik zadania `deploy`, a nie całego przebiegu: przebieg `failure` z zadaniem `deploy` w stanie `success` wypisuje `prod-deploy: run <id> deployed <sha>; a later job failed` i też przechodzi przez `prod-verify.sh` (kod wyjścia bez zmian: 0/1/2/3/4/5). Zadanie `decide` (`needs: [build, deploy]`, `always()`) startuje tylko na dispatchu i na statusie `ci-local` `success` i zawsze kończy się kodem 0, więc nie zmienia wyniku przebiegu (`scripts/prod-deploy.sh wait` czyta zadanie `deploy`). Wypisuje `::notice::` albo `::warning::` i wiersz w podsumowaniu kroku: ostrzeżenie, gdy `DEPLOY_ENABLED` nie jest `true` („deploy disabled”) albo `build`/`deploy` nie skończyły się (failure/cancelled); informacja, gdy status dotyczy sha, który nie jest głową `main` („not the head of main”, normalne dla każdego PR), gdy główka się przesunęła albo gdy wdrożono. Krok `Resolve commit SHA` kończy się `::error::GitHub API <wywołanie> failed: <pierwsza linia gh>` przy błędzie API (404 = sha spoza repo, 5xx = awaria GitHuba), a krok `Deploy` — `::error::ad-deploy deploy exited <kod>`.

Dryf: `scripts/prod-drift.sh` (bez argumentów, tylko do odczytu) porównuje `app_tag` z `ssh ad-ops status` z głową `main` z GitHuba i drukuje stan `ci-local` głowy. Kod 0 zgodne (`prod-drift: in sync <sha>`), 1 dryf (produkcja za `main`; wypisuje oba sha), 2 argument, 4 nieosiągalne `ad-ops` albo GitHub. Uruchamia je maintainer na Macu; nie jest w profilu autonomicznego przebiegu.

Diagnostyka serwera: `journalctl -t ad-deploy` kończy każde wywołanie linią `result exit=<kod> reason=<powód> <komenda>`; `reason` to `none`, `token`, `lock`, `login`, `pull`, `missing`, `label`, `smoke-node`, `smoke-docker` albo `usage`, a komunikaty logowania i pobrania niosą pierwszą linię błędu Dockera (bez tokenu). Tekst działa dopiero po ponownej instalacji `deploy/ops/` (§ 3). Nie uruchamiaj `Deploy` ręcznie przed zakończeniem kroków 1–5.

Workflow `Deploy` jest wyłączony przez właściciela od 2026-11-27 (rozliczenia), więc wdrożenia idą wyłącznie ścieżką lokalną (`scripts/prod-deploy-local.sh`, akapit „Ścieżka lokalna” poniżej).

Historia wdrożeń: `ad-deploy-root` dopisuje do `/opt/ai-digest/deploy-history` (root, 0644, tmp + `mv -f`, pod blokadą wdrożenia) linię `<epoka> <sha40>` dla każdego sha widzianego pierwszy raz, najstarsze pierwsze; sha już wpisany (cofnięcie do `PREV_TAG`, ponowne wdrożenie) niczego nie dopisuje, więc cofnięcie nigdy nie zostaje „najnowszym” sha. Piątkowa kontrola (§ 15) czyta ostatnią poprawną linię (`^[0-9]{1,12} [0-9a-f]{40}$`, reszta jest ignorowana) i alarmuje, gdy produkcja biegnie na czymkolwiek innym. Instalator zakłada plik tylko wtedy, gdy go nie ma, z `deploy.env`: najpierw `PREV_TAG`, potem `APP_TAG` (każdy tylko jako pełne 40-hex sha, `PREV_TAG` pomijany, gdy równy `APP_TAG`), więc pierwsze cofnięcie po reinstalacji nie dopisze `PREV_TAG` jako najnowszego.

Cofnięcie a źródła (S-06): poprzedni obraz czyta tylko `root/sources.yaml` (listę sprzed pierwszego dodania lub usunięcia w portalu) i jego nocna migawka niesie tę przedwdrożeniową listę, nie `root/data/sources.yaml`; jego `fetch` zbiera starą listę i przycina wiersze `source_health` źródeł dodanych w portalu (po ponownym wdrożeniu wracają jako „Jeszcze nie sprawdzono” do następnego `fetch`). Dlatego w czasie cofnięcia nie dodawaj ani nie usuwaj źródeł (`add-source` poprzedniego obrazu pisze plik w korzeniu, przysłonięty po ponownym wdrożeniu), a do odtworzenia z § 17 wybierz migawkę starszą niż cofnięcie albo nowszą niż ponowne wdrożenie. Samo cofnięcie niczego nie gubi.

Cofnięcie a ustawienia (S-07, `filters-prompts-model`): poprzedni obraz nie zna `root/data/settings.db` i nigdy go nie otwiera, więc nocne `summarise` wraca do promptów i modelu z obrazu, a strona `/settings` w nim nie istnieje; plik zostaje nietknięty i po powrocie na nowszy obraz zapisane wersje, aktywne wskaźniki i model działają dalej. Filtry leżą w `root/data/sources.yaml`, który poprzedni obraz (już z S-06) czyta tym samym schematem, więc zostają takie, jak ostatnio zapisano; reguła z poprzedniego akapitu dotyczy tylko cofnięcia na obraz sprzed S-06.

Cofnięcie a zużycie (usage-metering): poprzedni obraz nie zna `root/data/usage.db`, kluczy puli w `settings.db` ani zmiennej `AI_DIGEST_BACKUP_USAGE`, więc ich nie otwiera i nie czyta; plik zostaje nietknięty, nocne `summarise` nie zapisuje w nim nic, a czat wraca do starych strażników (bez puli tokenów). Po powrocie na nowszy obraz liczniki i ustawione wielkości puli działają dalej. Migawka kopii zrobiona przez wcześniejszy `ai-digest-run` (bez flagi) nie zawiera `usage.db`, więc poprzedni obraz i stary skrypt pobierania jej nie odrzucą.

Model zaufania: wdrożenie może wywołać każdy, kto ma prawo zapisu do repozytorium (dispatch) albo może ustawiać statusy commitów (`ci-local`); workflow wdraża tylko commity z `main` ze statusem `success`. Konto `ad-deploy` ogranicza skutki: jedna komenda, obraz o stałej nazwie, tylko 40-znakowy sha, token ze stdin, brak shella. Pełna lista ryzyk: sekcja „Known risks” w `context/changes/gated-server-deploy/plan.md`.

Kroki maintainera, w tej kolejności (włączenie jest dopiero w kroku 5):

1. **GitHub, pakiet**: Packages -> `ai-digest` -> Package settings -> „Manage Actions access” -> dodaj `vince307/ai-digest` z rolą Write (bez tego `GITHUB_TOKEN` nie wypchnie do prywatnego pakietu).
2. **Tailscale**: Settings -> OAuth clients -> „ai-digest deploy”, zakres `auth_keys` (write), tag `tag:ci` (tag musi istnieć w ACL i mieć właściciela). W repozytorium (GitHub -> Settings -> Secrets and variables -> Actions) dodaj sekrety `TS_OAUTH_CLIENT_ID` i `TS_OAUTH_SECRET`.
3. **Klucz wdrożeniowy** (Mac, potem serwer): na Macu `ssh-keygen -t ed25519 -N "" -f ~/.ssh/ai_digest_deploy -C ai-digest-deploy`. Na serwerze, jako root, dopisz do `/home/ad-deploy/.ssh/authorized_keys` (plik tworzy krok 4) linię `restrict,command="/usr/local/sbin/ad-deploy",from="100.64.0.0/10,fd7a:115c:a1e0::/48" <pub>` (jak dla `ad-ops` w § 4). Efemeryczny węzeł runnera też dostaje adres z tych zakresów tailnetu, więc `from=` go wpuszcza, a wyciekły klucz nie zadziała spoza tailnetu; ACL Tailscale dla `tag:ci` dodatkowo zawęża dostęp do hosta. Klucz hosta: `ssh-keyscan -t ed25519 <host>.<tailnet>.ts.net`. Sekrety repozytorium: `DEPLOY_SSH_KEY` (klucz prywatny), `DEPLOY_KNOWN_HOSTS` (wynik `ssh-keyscan`), `DEPLOY_HOST` (pełna nazwa MagicDNS hosta).
4. **Serwer, jako root**: powtórz § 3 z `main` zawierającego `ad-deploy` (instalator tworzy konto `ad-deploy`, oba skrypty w `/usr/local/sbin`, regułę sudo, blok `Match User ad-deploy` i pusty `authorized_keys`). Potem dopisz linię z kroku 3.
5. **Włączenie**: GitHub -> Settings -> Secrets and variables -> Actions -> Variables: `DEPLOY_ENABLED` = `true`. Dopiero po krokach 1–4.
6. **Pierwsze wdrożenie**: Actions -> `Deploy` -> Run workflow z pełnym sha głowy `main` (albo następny merge z zielonym `ci-local`). Potem na Macu `scripts/prod-verify.sh <sha>` ma wyjść kodem 0. Odmowa GHCR przy logowaniu tokenem zadania to znane ryzyko planu (token użyty poza runnerem).
7. **Próba cofnięcia**: `prev_tag=` z końca logu joba `deploy` (albo `ssh -i ~/.ssh/ai_digest_deploy ad-deploy@<host> status`; `ssh ad-ops status` go nie pokazuje), dispatch `Deploy` z tym sha, `scripts/prod-verify.sh <prev sha>` kodem 0, potem ponowne wdrożenie głowy `main` i weryfikacja.
8. **Sprzątanie**: odwołaj klasyczny PAT `ai_digest_pull` (GitHub -> Settings -> Developer settings), jeśli powstał przy § 6. Po udanym kroku 7 zastosuj zmianę profilu autonomicznego przebiegu (`/10x-autonomous-run --setup`): `DEPLOY_CMD=scripts/prod-deploy.sh wait {sha}` (czeka na run `Deploy` wyzwolony statusem `ci-local` na tym sha, potem `prod-verify`), `PROD_VERIFY_CMD=scripts/prod-verify.sh {sha}`, `PROD_ROLLBACK_CMD=scripts/prod-deploy.sh rollback {prev_sha}` (dispatch `Deploy` z tym sha, czekanie na nowy run, `prod-verify`). Sam `gh workflow run` wraca od razu, a przy lokalnym CI z pustym `DEPLOY_CMD` skill nie weryfikuje ani nie cofa; wiersz F-02 w mapie drogowej zmienia na `done` dopiero `/10x-roadmap`.

Ścieżka lokalna (bez minut GitHub Actions; zgoda maintainera z 2026-11-16): `scripts/prod-deploy-local.sh deploy <sha>` buduje na Macu obraz dokładnie z drzewa `<sha>` (`git archive`, `linux/amd64`, etykieta `org.opencontainers.image.revision`), puszcza `scripts/image-smoke.sh`, przesyła obraz `docker save | gzip | ssh … docker load` i wywołuje na serwerze to samo `ad-deploy-root deploy <sha>` co workflow (smoke serwera, `APP_TAG`/`PREV_TAG`, historia wdrożeń, restart portalu, sprzątanie), bez tokenu rejestru, bo obraz już jest. Na końcu `prod-verify.sh`. `rollback <sha>` niczego nie buduje: wdraża obraz, który serwer jeszcze trzyma (`PREV_TAG` i nowsze). Odmawia w piątek i we wtorek 05:00–09:15 (okno wtorkowe: `PROD_DEPLOY_LOCAL_NOW` to szew testowy zegara) i gdy biegnie któraś jednostka harmonogramu (zajęta = `active`, `activating`, `deactivating` lub `reloading`; `inactive` i `failed` to bezczynność, bo po nieudanym przebiegu nic nie działa; brak odpowiedzi albo inna liczba linii niż cztery też odmawia). Cel ssh jako root nie jest w repo: `PROD_ROOT_SSH` (`user@host`) i `PROD_ROOT_SSH_KEY` z otoczenia albo z `.env`. Przed lokalnym `docker build` (tylko gdy obrazu jeszcze nie ma) uruchamia `scripts/docker-space.sh` jak lokalne CI (§ 11): przy braku miejsca czyści cache buildera, potem obrazy bez tagu, nigdy woluminów ani obrazów z tagiem; gdy nadal brakuje miejsca, odmawia przed budową kodem 1, a gdy miejsca nie da się zmierzyć, ostrzega i buduje dalej. Kody wyjścia: 0 produkcja na sha, 1 za mało miejsca w Dockerze, build/smoke/przesył/wdrożenie nieudane albo okno/jednostka, 2 użycie lub brak konfiguracji, 3/4/5 i 1 z `prod-verify.sh` bez zmian.

Identyfikator wydania (portal-error-alarms): wszystkie cztery budowniczowie obrazu przekazują `--build-arg AI_DIGEST_BUILD_SHA=<pełne sha>` (`scripts/ci-local.sh`, `scripts/prod-deploy-local.sh`, workflowy `Deploy` i `Image`); obraz zbudowany bez niego startuje z `build=none`. `scripts/image-smoke.sh` sprawdza słowo w obrazie (`PASS: build id <12 hex> in env and start line`, `PASS: client bundle carries the build id`).

## 14. Pośrednik domowy dla transkryptów (F-03)

Dlaczego: adres serwera jest zablokowany przez YouTube (§ 12, wiersz 2026-11-09: 8/8 `blocked`). Rozwiązanie: ruch sondy (a docelowo silnika) wychodzi przez Raspberry Pi w domu, w tym samym tailnecie, z `tinyproxy`.

Jak to działa: `ad-ops-root` czyta jedną linię z pliku `/opt/ai-digest/transcript-proxy` (właściciel `root:root`, tryb `0600`, zwykły plik, nie symlink), sprawdza ją ściśle i zapisuje do tymczasowego pliku `--env-file` (tylko root, usuwany przy każdym wyjściu), który dostaje wyłącznie kontener sondy: `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY=localhost,127.0.0.1`, `NODE_USE_ENV_PROXY=1` i `NODE_OPTIONS=--disable-warning=UNDICI-EHPA`. Demon Dockera, inne kontenery i CoiledSpring nie dostają pośrednika; obraz nie zawiera żadnego adresu; wartość pliku nie trafia do argumentów, wyjścia ani logów (`status` i sonda mówią tylko `proxy_file=none|set|invalid`). Brak pliku = brak pośrednika (zachowanie sprzed F-03). Wyłączenie = usunięcie pliku, bez reinstalacji ops.

Format linii (jedna, z końcowym znakiem nowej linii lub bez): `http://<host>:<port>` lub `http://<user>:<pass>@<host>:<port>`, opcjonalnie z końcowym `/`. Host: IPv4 z zakresu tailnetu `100.64.0.0/10` albo pełna nazwa DNS; port 1-65535 bez zer wiodących; użytkownik i hasło tylko ze znaków `A-Za-z0-9._~-` (bez `%`). Plik nieprawidłowy (symlink, inny właściciel, dostęp grupy/innych, więcej niż jedna linia, zły format) = `proxy_file=invalid`, a sonda kończy się kodem 3 z powodem, bez wartości. W poniższych krokach `<IP Pi w tailnecie>`, `<IP serwera w tailnecie>` i `<port>` to miejsca na Twoje wartości; nie wpisuj ich do repozytorium.

Kolejność: najpierw kroki z § 13 (F-02, wdrożenie przez `Deploy`), potem poniższe.

1. **Raspberry Pi** (z Tailscale, zalogowane do tego samego tailnetu): `sudo apt install tinyproxy`. W `/etc/tinyproxy/tinyproxy.conf`: `Port 8888`, `Listen <IP Pi w tailnecie>` (nigdy `0.0.0.0` ani adres LAN), `Allow <IP serwera w tailnecie>` (jedyny wpis `Allow`), `ConnectPort 443`, niewielkie `MaxClients` (np. 10). Start dopiero po Tailscale: `sudo systemctl edit tinyproxy` i w drop-inie `[Unit]` `After=tailscaled.service` oraz `Wants=tailscaled.service`, `[Service]` `Restart=on-failure`; potem `sudo systemctl restart tinyproxy`. Konsola admina Tailscale (ACL): reguła pozwalająca hostowi serwera tylko na `<IP Pi w tailnecie>:8888`. Sprawdzenie: z innego hosta tailnetu spoza `Allow` `curl -x http://<IP Pi w tailnecie>:8888 https://example.com -I` ma dać odmowę (403) albo brak połączenia, nigdy 200.
2. **Serwer, jako root**: `install -m 600 -o root -g root /dev/null /opt/ai-digest/transcript-proxy`, potem edytorem (`nano`/`vi`, nie `echo`, żeby wartość nie trafiła do historii powłoki) wpisz jedną linię `http://<IP Pi w tailnecie>:8888` i zapisz. Sprawdź `ls -l /opt/ai-digest/transcript-proxy` (`-rw-------`, `root root`). Jeśli istnieje `/root/.docker/config.json`, nie może mieć klucza `proxies` (nadałby pośrednika każdemu kontenerowi): `grep -c '"proxies"' /root/.docker/config.json` ma dać `0` albo brak pliku. Po reinstalacji z kroku 4 `ssh ad-ops status` (Mac) ma pokazać `proxy_file=set`.
3. **Serwer, jako root: droga kontener -> tailnet** (przed sondą; użyj sha z `APP_TAG`): `docker run --rm --pull never --entrypoint node ghcr.io/vince307/ai-digest:<APP_TAG> -e "require('net').connect(8888,'<IP Pi w tailnecie>').on('connect',()=>{console.log('ok');process.exit(0)}).on('error',e=>{console.log(e.code);process.exit(1)})"` ma wypisać `ok`. Inny wynik (`ETIMEDOUT`, `ECONNREFUSED`) oznacza problem z ACL, `Allow`, `Listen` albo z przekazywaniem ruchu mostu Dockera do `tailscale0` (tryb firewalla Tailscale, łańcuch `ts-forward`); nie obchodź tego przez `--network host`, zapisz objaw i napraw trasę. `ok` dowodzi tylko połączenia TCP, nie reguły `Allow`: tinyproxy widzi ruch mostu jako adres serwera w tailnecie (NAT); jeśli w kroku 6 wiersze mają `Tunnel connection failed: 403` albo `Request was cancelled.`, porównaj `Allow` z adresem źródłowym w logu tinyproxy (`/var/log/tinyproxy/tinyproxy.log`).
4. **Serwer, jako root: reinstalacja ops** ze scalonego `main` (§ 3), żeby `ad-ops-root` znał plik pośrednika i kod wyjścia 3.
5. **Nowy obraz na serwerze**: workflow `Deploy` (§ 13, po jego krokach 1-7) albo ręcznie (§ 6); `ssh ad-ops status` ma pokazać `app_tag=<sha>` i `image_present=yes`.
6. **Mac: ponowna sonda** `ssh ad-ops probe-transcripts`, potem `echo "exit=$?"`. Oczekiwane: `proxy_file=set`, nagłówek `proxy=set`. Wpisz wiersz do tabeli „Wyniki” w § 12 (kolumna `Pośrednik`: `dom (tinyproxy)`) wraz z pełnym wyjściem; zapisz też, czy `yt-dlp` z `--js-runtimes node` rozwiązał wyzwania (wiersze `ok` w mechanizmie `yt-dlp`). Wiersze `error` z `Unable to connect to proxy` to awaria drogi (wróć do kroku 3), a `blocked` przy `proxy=set` oznacza, że także adres domowy jest blokowany. Przed wklejeniem wyjścia do repozytorium sprawdź każdy wiersz: gdy pośrednik odrzuca połączenie TCP, szczegół wiersza `yt-dlp` zawiera `host='<adres>', port=<port>` pośrednika (poświadczeń nigdy) — zastąp je `<IP Pi w tailnecie>` i `<port>`.
7. **Zamknięcie**: po zielonej sondzie (kod 0) zamknij Open Question 2 w PRD przez `/10x-prd`, a F-03 w mapie drogowej przez `/10x-roadmap`.

Zapasowo, płatny pośrednik: ten sam plik z linią `http://<user>:<pass>@<host>:<port>` (host jako nazwa DNS dostawcy; znaki dozwolone jak wyżej, hasło z `%` trzeba wygenerować od nowa). Poświadczenia żyją tylko w tym pliku (root, `0600`), nie w `secrets.env`; potem krok 6. Kroki 1 i 3 dla Pi pomijasz, a po zmianie pliku nie trzeba reinstalacji ani nowego obrazu.

## 15. Harmonogram (S-07)

Co biegnie i kiedy (czas `Europe/Warsaw`, `Persistent=true`: po wyłączonym serwerze zaległy start nadrabia się po włączeniu):

| Timer                   | Kiedy                | Co robi (`ai-digest-run <tryb>`)                                                        |
| ----------------------- | -------------------- | --------------------------------------------------------------------------------------- |
| `ai-digest-daily.timer`  | codziennie 05:00     | `check-mail` (połączenie i logowanie SMTP, bez maila), `fetch`, `transcripts`, `summarise`, `newsletter-prune` (czyszczenie bazy zapisów na newsletter, 120 s; każdy krok biegnie, nawet gdy poprzedni się nie udał) |
| `ai-digest-friday.timer` | piątek 06:00 i 07:30 | `build-digest`, potem automatyczny `send` (07:30 to ponowienie: gdy tydzień wysłany, nic nie robi) |
| `ai-digest-tuesday.timer` | wtorek 06:00 i 07:30 | wydanie wtorkowe: `build-digest --tuesday`, potem `send --tuesday` (tryb `tuesday`, tylko wtorek–czwartek, inaczej `missed` i kod 1; zapis przebiegu to wiersz trybu `friday` rozróżniony dniem tygodnia); zainstalowany, ale **nigdy włączany przez instalator** |
| `ai-digest-backup.timer` | codziennie 03:30     | `backup`: migawka bazy silnikiem (`VACUUM INTO`), publikacja do `/opt/ai-digest/backups/<nazwa>` (7 ostatnich), stempel `last-backup-ok`; timer nieskonfigurowany do czasu kroku 8 z § 17 |
| `ai-digest-check.timer`  | codziennie 09:15     | żywotność (oba timery `enabled`+`active`, stempel dziennego przebiegu młodszy niż 48 h, portal z gotowością i stroną `/`, historia wdrożeń, kopie), potem od piątku do niedzieli `check-sent` (czy bieżące wydanie piątkowe zostało wysłane; jeśli nie, kod 1 i mail z alarmem), od poniedziałku do czwartku `check-sent --previous` (poprzedni tydzień), a od wtorku do czwartku, **tylko gdy `ai-digest-tuesday.timer` jest `enabled`**, zamiast niego `check-sent --tuesday` (krok `check-sent-tuesday`, powody `tuesday-timer` i `check-sent-tuesday-exit<rc>`) |

Piętnasta jednostka, `ai-digest-newsletter.service` (S-08, `newsletter-delivery`), nie ma timera i nie ma sekcji `[Install]`: wydanie do potwierdzonych subskrybentów wysyła `ai-digest-run newsletter` (krok `newsletter send` silnika), a startuje ją piątkowy i wtorkowy przebieg poleceniem `systemctl start --no-block ai-digest-newsletter.service` zaraz po swojej linii `alert=` i po mailu właściciela, gdy krok `send` się wykonał (wynik: `run: mode=<friday|tuesday> newsletter=started|start_failed`; start, który się nie powiódł, to powód `newsletter-start` piątku lub wtorku: kod wyjścia 1 i mail, linia alarmu go wymienia; udany start niczego nie zmienia). Lista ma własną blokadę (czekanie 600 s), limit kroku 1200 s i limit jednostki 40 min, czyta `portal.env` (nigdy `secrets.env`) i nie zapisuje przebiegu w `runs.db`. Bez `portal.env` drukuje `skipped reason=no_portal_env` (kod 0); obraz sprzed `newsletter send` odpowiada starym tekstem użycia i kończy się `skipped reason=image_predates` (kod 0): po odwołaniu obrazu lista po prostu nie biegnie. Linia `run: mode=newsletter edition=<etykieta> sent=<n> rejected=<n> uncertain=<n> left=<n>[ stopped=<słowo>]` (same liczby i stałe słowa) trafia do dziennika, bo `ssh ad-ops runs` pokazuje wyłącznie linie `run:` (ogon `newsletter:18`). Błąd jednostki (OnFailure) wysyła mail z własnym wstępem: wydanie właściciela wyszło wcześniej, a ponowienie (07:30 albo `systemctl start ai-digest-newsletter.service`) wznowi wysyłkę od miejsca, w którym stanęła. Przebieg listy zapisuje w `run-active` tryb `newsletter` (czat stoi do 45 minut), a ręczny przebieg i `scripts/prod-*` odmawiają, gdy jednostka działa. Instalator ją kopiuje, nie włącza; piętnaście jednostek razem.

Poza timerami jest jeszcze para ręcznego przebiegu z portalu (`ai-digest-manual.path` i `ai-digest-manual.service`, § 18): jednostka ścieżki budzi usługę, gdy portal położy prośbę w `/opt/ai-digest/manual/requests`; instalator ją kopiuje, nie włącza.

Reguły:

- Kod wyjścia jednostki to najgorszy kod kroku (0/1/2), 3 = wrapper nie mógł uruchomić kroku (brak `APP_TAG`, obrazu, `secrets.env`, zajęta blokada, nieprawidłowy plik pośrednika — wtedy pominięty jest tylko krok `transcripts`, pozostałe idą dalej). Piątek uruchomiony od poniedziałku do czwartku (`missed`) kończy się kodem 1. Sam alert kończy się kodem 3 bez maila, gdy nie ma `secrets.env` ani żadnego lokalnego obrazu silnika; przy zepsutym `APP_TAG` bierze najnowszy lokalny obraz (`fallback image=`). Kod różny od 0 (dla jednostki dziennej: kod co najmniej 2, patrz niżej) uruchamia `ai-digest-alert@<jednostka>.service` (`OnFailure=`), który wysyła mail z końcówką dziennika jednostki przez `notify-failure` (te same zmienne SMTP co `send`, żaden sekret w treści).
- Zapis przebiegu (`record-run`): błąd zapisu drukuje `run: mode=<m> record=failed record_exit=<n> cause=<SŁOWO|other>` i zostawia stempel `/opt/ai-digest/last-record-failed` (kasowany po następnym `record=ok`); kontrola alarmuje `record-failed`, dopóki stempel ma mniej niż 7 dni. Przebieg zatrzymany na blokadzie (`lock-busy`) albo przez błąd wrappera (`wrapper`) też zostaje zapisany.
- Lista po wydaniu (`newsletter-delivery`): nie jest krokiem dziennego przebiegu, tylko osobną jednostką `ai-digest-newsletter.service` startowaną po piątkowym i wtorkowym mailu właściciela (§ 15); ręczny restart w ciągu 36 h od wydania wznawia wysyłkę, a po 36 h wydanie jest `stale` i nic nie wychodzi. Nieudany start jednostki listy to powód piątkowego/wtorkowego przebiegu `newsletter-start` (linia `newsletter=start_failed` stoi przed linią alertu, kod 1, mail; zdanie `FRIDAY_SENTENCE["newsletter-start"]` to propozycja DESIGN-GAP); linia przebiegu listy to linia zliczeń, `run: mode=newsletter skipped|refused reason=<słowo>` (bez adresu i `missing=`) albo `run: mode=newsletter result=none` (kod 0 bez żadnej linii wyniku, kod 1). Wiersz zatrzymany z wcześniejszego przebiegu dodaje linię `newsletter: send held edition=<etykieta> sent= rejected= started=` przed linią zliczeń; błąd magazynu w trakcie to `stopped=store` i `newsletter: send store=<busy|unavailable> db=<editions|newsletter|sends>[ | KOD]`; po pętli `newsletter: send dead=<n> editions=3` liczy potwierdzonych subskrybentów, których trzy ostatnie wydania zostały odrzucone (sygnał, bez automatycznego usuwania, kod wyjścia bez zmian). Wrapper dodaje jedną linię `run: mode=newsletter detail[ started=<n>][ dead=<n>][ store=<w> db=<d>]` po linii zliczeń (tylko przy `started` > 0, `dead` > 0 albo błędzie magazynu). One-click `POST /api/newsletter/unsubscribe` odpowiada 503 przy `busy|failed`, a linia `newsletter_unsubscribe=` kończy się ` via=one_click|page` przy każdym wyniku, także odmowie; token w zapytaniu bez pola `List-Unsubscribe=One-Click` nadal wypisuje i dodaje `reason=no_one_click_field` (do powodu magazynu dołączony przez `+`). Mail listy nie zawiera sekcji „⚠️ Bez transkryptu” i „⚠️ Źródła z błędami” (mail właściciela je ma). Część wrappera (`newsletter-start`, słowa linii przebiegu) działa dopiero po reinstalacji `deploy/` po wdrożeniu (`scripts/prod-reinstall-local.sh <sha>`, § 15).
- Krok `newsletter-prune` (`newsletter-signup`): dzienne czyszczenie `data/newsletter.db` (wygasłe i oczekujące wpisy; polecenie `pnpm run newsletter prune`, w obrazie `newsletter prune`), bez sekretu i bez pośrednika, po `summarise`. Gdy pliku nie ma (nikt się jeszcze nie zapisał), krok drukuje `newsletter: prune store=absent`, kończy się kodem 0 i nic nie tworzy, więc dzisiejsze wyjście i alarmy dziennego przebiegu są bez zmian. Każdy kod inny niż 0 to doradczy powód `newsletter-prune` (nie `newsletter-prune-exit<kod>`): mail „ostrzeżenie”, stempel `last-daily-ok` zapisany, kod wyjścia 2; digest od tego kroku nie zależy. Powód siedzi razem w `only_advisory_reasons` wrappera i `ADVISORY_REASONS`/`ADVISORY_SENTENCE` w `src/core/run-notify-failure.ts` (test pilnuje równości). Ręcznie: `docker run --rm -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" newsletter counts` (liczby, nigdy adres). Wysyłka listy po wydaniu (`newsletter-delivery`): jednostka `ai-digest-newsletter.service` z § 15 startuje po piątkowym i wtorkowym `send` (do 36 h od wysłania wydania; starsze wydanie to `skipped reason=stale`); wznowienie w tym oknie to `systemctl start ai-digest-newsletter.service` (idempotentne: adres, który już dostał to wydanie, jest pomijany).
- Polityka alarmu dziennego przebiegu: wrapper sam decyduje, czy dzienny przebieg alarmuje (linia `run: mode=daily alert=yes reasons=<lista>` albo `alert=no`). Alarm (kod co najmniej 2, więc `OnFailure=` wysyła mail) wywołują: `check-mail` z kodem 1 lub 2, krok z kodem 2 lub 124, `fetch` z `0/N channels ok`, linia `stopped: ` z `transcripts` lub `summarise`, linia `record=failed`/`count=failed` (błąd zapisu do bazy), pominięty krok `transcripts`, linia `summarise: … settings=too_new|unreadable` (powód `settings-store`: `summarise` użył promptu i modelu z obrazu zamiast zapisanych), a przy włączonym `ai-digest-backup.timer` brak udanego pobrania przez ponad 30 h (powód `pull-stamp`, linia `run: mode=daily pull_ok=<N>h[ stale]|missing|invalid`, mail każdego ranka do udanego pobrania), kopia starsza niż 30 h (`backup-stamp`, linia `backup_ok=<N>h[ stale]`), `settings=absent` po wcześniejszym `ok` (`settings-lost`) pusta odpowiedź `systemctl` (`systemctl-unknown`; czytnik drukuje wtedy `unknown` i nie wydaje werdyktu o jednostce), nieudany zapis stempla (`stamp-failed`, linia `run: mode=<tryb> stamp=failed name=<plik>`) i martwy timer kontroli lub piątkowy (`guardian-timer`, linie `run: mode=daily timer=ai-digest-check.timer …` i `timer=ai-digest-friday.timer …`: dzienny przebieg pilnuje strażnika). Powody `settings-store`, `verdict-skew`, `summarise-exhausted`, `pull-stamp`, `settings-lost`, `systemctl-unknown`, `backup-stamp`, `portal-errors` (błędy portalu ponad próg, linia `run: mode=daily portal_errors=`, § 16), `stamp-failed` i `guardian-timer` są doradcze: alarmują i dają kod 2, ale nie wstrzymują stempla `last-daily-ok`. Powód `verdict-skew`: zamykająca linia `summarise: ok=… recent_watch=<n> recent_skim=<n> recent_skip=<n>` niesie werdykty zapisanych streszczeń filmów z ostatnich 168 h (okno liczy silnik; `-` znaczy nieczytelne okno, stary obraz nie drukuje słów), a wrapper alarmuje, gdy suma jest co najmniej `VERDICT_SKEW_MIN` (8) i jeden werdykt ma ją całą; wpisy blogów nie wchodzą do okna, a powód powtarza się co noc, dopóki okno jest skrzywione (doradczy; jeden wybór w digeście gwarantuje osobno automatyczny wybór przy budowie digestu, gdy cały tydzień trafiłby do „Pomiń”: tylko prezentacja, słowo `auto_pick=` na linii `build-digest:`, bez alarmu). Powód `summarise-exhausted`: linia podsumowania (nie nagłówek, którego `exhausted=` liczy kolejkę) ma `exhausted=` powyżej 0, czyli pozycja wyczerpała limit prób tej nocy; przyczyna w liniach `failed … reason=`. W piątek powód `digest-skipped` (linia `build-digest: … skipped=<n>` z `n` powyżej 0; linie `item=<id> skipped reason=… [claimed=yes]` nazywają pozycję) podnosi kod piątkowego przebiegu, a wysyłka i tak idzie. Kod 1 z samych pojedynczych elementów jest sukcesem: `ai-digest-daily.service` ma `SuccessExitStatus=1`, więc nie ma maila. Piątek i kontrola alarmują przy każdym kodzie różnym od 0.
- Stempel `/opt/ai-digest/last-daily-ok`: jedna linia z epoką, tryb 600, własność roota; zapisuje go wyłącznie dzienny przebieg z `alert=no` albo z samymi powodami doradczymi `settings-store`, `verdict-skew`, `summarise-exhausted`, `pull-stamp`, `settings-lost`, `systemctl-unknown`, `backup-stamp`, `portal-errors`, `stamp-failed` i `guardian-timer` (każdy inny powód go wstrzymuje). Stemple zapisuje tmp + `mv -f`; dowiązanie w miejscu stempla jest usuwane (nigdy śledzone), katalog w tym miejscu to nieudany zapis (`stamp-failed`; w trybach innych niż dzienny to alarm). Kontrola czyta go (zwykły plik, nie symlink, własność roota, format `^[0-9]{1,12}$`) i liczy za nieświeży, gdy starszy niż 172800 s (48 h): linia `run: mode=check daily_ok=<N>h[ stale]|missing|invalid`, kod co najmniej 1. Tak samo kod co najmniej 1 daje timer dzienny lub piątkowy, który nie jest `enabled` i `active` (linie `run: mode=check timer=<jednostka> enabled=<słowo> active=<słowo>`; pusta odpowiedź `systemctl` to `enabled=unknown` i powód `systemctl-unknown`, nie `daily-timer`). Kontrola czeka na blokadę do 300 s i w kolejności startu idzie po jednostkach dziennej i piątkowej (`After=`).
- Temat maila z alarmem kontroli: `AI Digest — alarm kontroli (exit <status>)` (dawny temat „alarm: digest tygodnia nie wyszedł” zniknął; status to tekst jednostki). Od poniedziałku do czwartku kontrola woła `check-sent --previous`: poprzedni tydzień wysłany daje linię `run: mode=check previous=sent` i brak alarmu, niewysłany `missed` i kod 1. Każda kontrola, która nie skończyła się na blokadzie (`lock busy`, kod 3, bez tej linii), kończy się linią `run: mode=check alert=yes reasons=<lista>` albo `run: mode=check alert=no` (tylko przy kodzie 0); nieudany `check-sent` dodaje powód `check-sent-exit<kod>` albo `check-sent-previous-exit<kod>`. Mail alarmu kontroli dopisuje do wstępu „Powody: <lista>.” z ostatniej takiej linii dziennika (także spoza ostatnich 500 linii); obraz bez tej zmiany ignoruje linię.
- Powody kontroli z daily-guardian: `portal-landing` (linia `run: mode=check portal_landing=<słowo>`, czytana tylko przy portalu na bieżącym obrazie i gotowości `yes` albo `no`; alarm dla `status_<n>`, `shared_cache`, `no_marker`, a dla `unknown` tylko przy `ready=yes`; `predates` = obraz bez prerenderowanego landingu, nigdy alarm, § 16), `deploy-unknown` (linia `run: mode=check deploy=unknown`: `deploy-history` bez żadnej poprawnej linii albo brak pliku; wcześniej bez alarmu) i `portal-errors-unknown` (dzienny przebieg nie przeczytał dziennika portalu: zapisuje stempel `/opt/ai-digest/portal-errors-unknown-since` przy pierwszej takiej nocy, kasuje go przy pierwszej policzonej; kontrola drukuje `run: mode=check portal_errors_unknown_since=<N>h[ stale]` tylko przy istniejącym stemplu i alarmuje powyżej 48 h, czyli w trzeciej kontroli po pierwszej nieczytelnej nocy).
- Zaległy start w poniedziałek-czwartek nic nie wysyła (tryb `tuesday` analogicznie poza wtorkiem–czwartkiem): tryb `friday` w tych dniach drukuje `missed` i kończy się kodem 1 (mail z alarmem), a `check` stosuje regułę poprzedniego tygodnia z następnego punktu. Tydzień wysyłasz wtedy ręcznie: `build-digest`, potem `send <tydzień>` (§ 7).
- Niezależna kontrola (`check`) działa na tym samym VPS, więc nie zaalarmuje, gdy cały serwer albo jego wychodzący SMTP nie działa. Jej własny timer pilnuje dzienny przebieg (powód `guardian-timer`), a dzienny timer pilnuje kontrola; gdy oba padną naraz, nikt na serwerze tego nie zgłosi (luka OB-248, kontrola poza serwerem). To świadomie słabsze niż literalny FR-012; kontrola poza serwerem to follow-up w `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md`.
- Wdrożenie nowego obrazu nie wymaga reinstalacji: wrapper czyta `APP_TAG` z `/opt/ai-digest/deploy.env` przy każdym uruchomieniu. Zmiana w `deploy/systemd/` wymaga ponownego uruchomienia instalatora (jak w § 3). Pośrednik transkryptów jest czytany z `/opt/ai-digest/transcript-proxy` (§ 14), nigdy z repozytorium.

Instalacja (maintainer, root; agent tego nie robi). Skopiuj cały `deploy/` z `main` po merge'u (nie tylko `deploy/ops/`):

```bash
# Mac, w świeżym checkoucie main
git checkout main && git pull
rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/
# serwer, jako root
bash /root/ai-digest-deploy/ops/install-ops.sh     # linie `install-ops: changed: …`, na końcu `done`
systemctl --version | head -n 1                    # wersja >= 251; niżej alarm bierze ostatnie 6 h dziennika jednostki
systemctl enable --now ai-digest-daily.timer ai-digest-friday.timer ai-digest-check.timer
# wtorek (osobny krok właściciela, po reinstalacji obrazu z wydaniami; w piątek–poniedziałek, nigdy wtorek–czwartek po 07:30):
systemctl enable --now ai-digest-tuesday.timer
systemctl list-timers 'ai-digest-*'                # następne starty: 05:00, pt 06:00/07:30, codziennie 09:15 (Warsaw)
```

Instalator kopiuje wrapper i jednostki (piętnaście, z jednostką portalu, § 16, jednostkami kopii, § 17, parą ręcznego przebiegu `ai-digest-manual.{path,service}`, § 18, i jednostką listy `ai-digest-newsletter.service`, § 15), robi `daemon-reload` tylko przy zmianie jednostki i niczego nie włącza; `enable` to osobny, jawny krok powyżej. Drugie uruchomienie kończy się `done: no changes`.

Próba alarmu (przed pierwszym piątkiem): jeden mail „AI Digest — alarm” bez żadnej wartości sekretu:

```bash
# serwer, jako root
systemctl start ai-digest-alert@ai-digest-check.service.service
# instancja to pełna nazwa jednostki (OnFailure= podaje %n), stąd podwójne .service
journalctl -u ai-digest-alert@ai-digest-check.service.service -n 20 --no-pager
```

Reinstalacja po zmianie w `deploy/` (wrapper, jednostki, `ad-ops-root`). Obraz silnika wdraża się sam po merge'u, ale zmiana w `deploy/systemd/` lub `deploy/ops/` dociera na serwer dopiero tym krokiem. Kolejność: najpierw wdrożenie (`scripts/prod-verify.sh <sha merge'a>` kończy się kodem 0), potem reinstalacja, bo nowy wrapper woła `check-mail` i `check-sent --previous`, których stary obraz nie zna (wtedy kod 2, głośny alarm). Okno: od soboty do środy, po 09:00, nigdy w piątek 05:00–09:15, gdy żadna jednostka nie biegnie. Kopiuj cały `deploy/`, nie tylko `deploy/ops/`:

```bash
# serwer, jako root: żadna jednostka nie biegnie (trzy razy `inactive`)
systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service
# Mac, w świeżym checkoucie main
git checkout main && git pull
rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/
# serwer, jako root
bash /root/ai-digest-deploy/ops/install-ops.sh     # `changed:` dla ai-digest-run, ai-digest-daily.service, ai-digest-check.service, daemon-reload, na końcu `done`
systemctl show ai-digest-daily.service -p SuccessExitStatus   # zawiera 1
systemctl list-timers 'ai-digest-*'                # timery nadal włączone, bez kroku enable; kontrola codziennie 09:15 (po daily-guardian)
# Mac
ssh ad-ops status                                  # app_tag=<sha merge'a>
```

Reinstalacja ścieżką lokalną (zgoda maintainera z 2026-11-25: agent robi ją sam, teraz i w następnych runach): `scripts/prod-reinstall-local.sh <sha>` po `scripts/prod-deploy-local.sh deploy <sha>`. Przesyła strumieniem `git archive` dokładnie drzewo `deploy/` z `<sha>` do `/root/ai-digest-deploy` (poprzednia kopia zostaje jako `/root/ai-digest-deploy.prev`), uruchamia `ops/install-ops.sh`, zapisuje identyfikator drzewa w `/root/ai-digest-deploy/.tree`, sprawdza, że słowa `systemctl is-enabled` pięciu timerów (każdy pytany osobno) i `ai-digest-manual.path` są takie same przed i po, a na końcu uruchamia `prod-verify.sh <sha>`. Ten sam stempel → nic nie instaluje (`already at`). Odmawia (kod 1), gdy `<sha>` nie jest głową `origin/main`, gdy produkcja nie działa jeszcze na `<sha>` (najpierw wdrożenie), w piątek i we wtorek 05:00–09:15, w 15 minutach przed 03:30, 05:00 i 09:15 oraz gdy biegnie którakolwiek z sześciu jednostek (z `ai-digest-tuesday.service` i `ai-digest-manual.service`). Nieudane kopiowanie zostawia zainstalowaną kopię bez zmian; nieudany instalator albo zmieniony timer to kod 1 bez stempla. Zmieniona jednostka portalu działa od następnego restartu portalu (komunikat `portal unit changed`). Skrypt niczego nie włącza ani nie restartuje i nie dotyka sekretów, Caddy (§ 16) ani urządzenia domowego (§ 17): te kroki i pierwsza instalacja zostają przy maintainerze. Kody wyjścia: 0 produkcja na sha z zainstalowanym `deploy/`, 1 odmowa lub nieudany krok, 2 użycie, brak konfiguracji albo nieznany sha, 3/4/5 i 1 z `prod-verify.sh` bez zmian. Ręczne polecenia powyżej zostają ścieżką zapasową.

Po reinstalacji: pierwszy dzienny przebieg (`journalctl -u ai-digest-daily.service --since today --no-pager`) zaczyna od `step=check-mail exit=0`, ma linię `run: mode=daily alert=`, a po `alert=no` stempel `ls -l /opt/ai-digest/last-daily-ok` (root, 600, dzisiaj); mail z awarią przychodzi tylko przy `alert=yes`. Pierwsza kontrola (codziennie 09:15): obie linie `run: mode=check timer=` z `enabled=enabled active=active`, `daily_ok=<h>h` poniżej 48, `deploy=current`, `portal_landing=ok` (przy włączonym portalu), w piątek `check: week=<etykieta> sent at …`, a od poniedziałku do czwartku `previous=sent`, na końcu `alert=no`, brak maila z alarmem. Dzienny przebieg ma linie `run: mode=daily timer=ai-digest-check.timer enabled=enabled active=active` i `timer=ai-digest-friday.timer …`.

Linie kontroli po zmianie portal-backup-watch (OB-15/16/28/29): `run: mode=check portal=not-enabled` (portal nieskonfigurowany, bez alarmu) albo `portal=enabled active=<…> health=<…> image=<current|other|none>` (alarm, gdy nie `active`+`healthy`+`current`; przy `activating`/`starting` kontrola czeka do 60 s), oraz `backup=not-enabled` (bez stempli, bez alarmu) albo `backup=not-enabled after-setup` (kod co najmniej 1: stempel `last-backup-ok` lub `last-pull` już istnieje, a timer kopii jest wyłączony). Najgorszy czas kontroli to 670 s (655 s plus odczyt adresu z `timeout 15`) przy `TimeoutStartSec=13min` (780 s; w 670 s: 580 s, odczyt strony `/` z `timeout 15`, krok `newsletter check` z `timeout 30` i 30 s kill-after, odczyt adresu z `timeout 15`) (300 s czekania na blokadę, kontrole timerów i portalu, a na końcu zapis przebiegu ograniczony do 20 s). `ssh ad-ops runs` pokazuje po liniach `run:` ostatnie 10 linii `pull: list|get|ack|store …` konta `ad-backup` (dziennik, tag `ad-backup`; linie `rejected …` z tekstem klienta nie są pokazywane). `deploy/home/` się nie zmienił. Run-and-source-status (S-02): każdy przebieg `daily`, `friday`, `check` i `backup` kończy się jednym dodatkowym kontenerem silnika `record-run` (bez sekretów i proxy, nie może podnieść kodu wyjścia ani alarmu), który zapisuje przebieg do `data/runs.db`; wrapper drukuje `run: mode=<tryb> record=ok|failed record_exit=<kod>` (porażka zapisu jest tylko linią, nigdy alarmem). Kontrola 09:15 zadaje też pytanie o listę (audit-batch-2026-12, OB-426): krok `newsletter check` (bez `portal.env`, tylko odczyt `editions.db`, `newsletter.db` i `newsletter-sends.db`) drukuje `run: mode=check newsletter_check=<ok|missing|partial|skipped|predates|busy|unavailable|unknown>`; powód `newsletter-missing` (alarm, kod co najmniej 1) znaczy, że wydanie sprzed najwyżej 36 h ma subskrybentów potwierdzonych przed jego wysyłką, a lista nie dostała żadnego maila — po ręcznym `send` uruchom ją poleceniem `systemctl start ai-digest-newsletter.service`. Powód `newsletter-partial` (alarm, audit-165, OB-434) znaczy, że wiersze są, ale lista nie jest kompletna: `reason=left` — któryś potwierdzony przed wysłaniem wydania subskrybent nie ma wiersza (uruchom `systemctl start ai-digest-newsletter.service`, wznowi od brakujących), `reason=started` — jego wiersz został w stanie `started`, czyli doręczenie niepotwierdzone (sprawdź `run: mode=newsletter detail started=` w `ssh ad-ops runs`); porównanie idzie po skrócie tokenu wypisu, więc wypisany subskrybent nie zasłania brakującego, a odrzucony (`rejected`) liczy się jako zakończony. Obraz sprzed `check` (`predates`), zajęta lub nieczytelna baza i przekroczenie czasu kroku są tylko linią, nigdy alarmem ani kodem wyjścia kontroli. Adres z listy (OB-416): przy włączonym i aktywnym portalu kontrola czyta host `PORTAL_PUBLIC_URL` z kontenera (`docker exec`, `timeout 15`, razem 670 s z 780 s) i porównuje go z adresami z pierwszej linii `/etc/caddy/sites/ai-digest-portal.caddy` (przy `{$AI_DIGEST_PORTAL_DOMAIN}` z linii `Environment=AI_DIGEST_PORTAL_DOMAIN=` w `/etc/systemd/system/caddy.service.d/ai-digest-portal.conf`); linia `run: mode=check portal_url=<ok|mismatch|unknown|not-enabled>[ cause=<site_file|dropin|exec|parse>]` nie drukuje hosta, a tylko `mismatch` daje powód `portal-url` (§ 16); `unknown` jest notatką z przyczyną, nigdy alarmem. Zmiana wymaga reinstalacji po zweryfikowanym wdrożeniu (kolejność jak wyżej); do tego czasu serwer biegnie ze starym wrapperem i nic z powyższego nie działa.

Znacznik aktywnego przebiegu: po zdobyciu blokady każdy tryb z blokadą (`daily`, `friday`, `tuesday`, `check`, `backup`) zapisuje `/opt/ai-digest/root/data/run-active` (`mode=<tryb> started=<epoch>`, 644) i usuwa go przy każdym wyjściu, ale tylko ten, który sam go zapisał (przebieg zakończony `lock busy` nie rusza znacznika trwającego przebiegu). Brak `root/data` pomija znacznik bez błędu. Czyta go czat portalu (S-04: czat nie biegnie, gdy silnik pracuje); po reinstalacji wrappera wśród linii `changed:` ma być `ai-digest-run`. Starszy obraz portalu ignoruje plik.

Dzienny `fetch` czyta teraz także blogi, a `summarise` streszcza wpisy (do 15 na przebieg). Linia `blogs: 0/N feeds ok` (N co najmniej 1) daje po reinstalacji wrappera alarm z powodem `fetch-blogs-failed`; jeden zepsuty feed alarmu nie daje. Reinstalacja dotyczy więc także tej zmiany: wśród linii `changed:` ma być `ai-digest-run`. Do czasu reinstalacji dzień, w którym zawiodą wszystkie feedy, jest cichy (bezpieczne w obu kolejnościach).

Obserwacja pierwszego dziennego przebiegu (05:00 następnego dnia albo ręcznie `systemctl start ai-digest-daily.service`):

```bash
# serwer, jako root
journalctl -u ai-digest-daily.service --since today --no-pager      # linie `run: mode=daily app_tag=… start`, `step=… exit=…`
journalctl -t ai-digest-run --since today --no-pager                # to samo po identyfikatorze
# Mac
ssh ad-ops runs                                                     # stan timerów i ostatnie linie `run:`
```

W pierwszym przebiegu sprawdź: `summarise` bez błędu logowania (tylko `CLAUDE_CODE_OAUTH_TOKEN`), wiersze `transcripts` `ok` albo `blocked` z pośrednikiem, liczby `exhausted=`; mail z awarią, jeśli był, przyszedł raz. W pierwszy piątek: digest w skrzynce do 09:00, `journalctl -u ai-digest-friday.service` z `send: week=<etykieta> sent`, przebieg 07:30 bez skutku (`already sent`), `journalctl -u ai-digest-check.service` z `check: week=<etykieta> sent at …` i bez maila z alarmem.

Nowe słowa kontroli (od daily-guardian codziennej; powody w linii `run: mode=check` i w rekordzie przebiegu, zestaw stały): `deploy=current|older|unknown` (linia `deploy=older app_tag=<12> newest=<12>` to powód `older-image`: produkcja biegnie na obrazie starszym niż ostatnio wdrożony, np. po cofnięciu, które nie wysyła maila; `unknown` = brak albo nieczytelna historia z § 13, od daily-guardian alarm `deploy-unknown`); `portal=not-enabled after-setup` (powód `portal-after-setup`: jednostka wyłączona, ale `portal.env` został, usuń go po wyłączeniu, § 16); `portal=enabled … ready=unsupported` jest teraz alarmem (powód `portal`); linia `run: mode=check engine_db=<słowo> runs_db=<słowo> chat_db=<słowo> share_db=<słowo> chat_reason=<słowo> chat_bin=<słowo>` z gotowości portalu (powody `engine-db` i `runs-db` dla czegokolwiek poza `ok` i `unknown`; `unknown` = obraz bez tych linii; `chat-db` i `share-db` dla słowa spoza `ok`, `absent`, `unknown`, `DB_TOO_OLD`: `absent` to normalny stan przed pierwszym użyciem czatu, `DB_TOO_OLD` to magazyn, który nowszy obraz zmigruje; `chat-config` dla `chat_reason=api_key` albo `chat_bin=missing`; `chat_reason=no_token` nigdy nie alarmuje, to cichy stan przed tokenem). Stary obraz bez nowych linii i nowy obraz przy starej kontroli milczą w obu kierunkach (wspólne fikstury `deploy/readiness-fixtures.ts`), więc cofnięcie jest bezpieczne w obie strony. Reinstalacja (§ 15) dopiero po zweryfikowanym wdrożeniu do przodu, nigdy zaraz po cofnięciu: instalator zakłada `deploy-history` z `PREV_TAG` i `APP_TAG` z `deploy.env`, więc po cofnięciu `APP_TAG` byłby cofniętym obrazem, a alarm by zamilkł. Jednostka ścieżki ręcznego przebiegu (§ 18): linia `run: mode=check manual_path=<słowo> active=<słowo> result=<słowo> orphan=<yes|no>` (słowa z `systemctl`, tylko `^[a-z-]{1,32}$`, inaczej `other`, brak odpowiedzi to `unknown`; `orphan=yes` = nazwa prośby w `manual/requests/` starsza niż 60 s) daje powód `manual-path`, gdy `ai-digest-manual.path` jest włączona, a nie `active`, albo gdy nie jest włączona, a osierocona prośba czeka; przed konfiguracją z § 18 (jednostka wyłączona, pusta skrzynka) milczy. Stary obraz przy nowej kontroli i odwrotnie milczą: kontrola czyta tylko `systemd` i nazwy plików. Treść maila alarmu kontroli wymienia wszystkie te powody.

Wtorkowy timer włączasz w piątek–poniedziałek: włączenie we wtorek–czwartek po 07:30 sprawi, że 09:15 tego dnia kontrola zapyta `check-sent --tuesday` o wydanie, którego nikt nie zbudował, i zaalarmuje. Po włączeniu `ssh ad-ops status` pokazuje `tuesday_timer=enabled` (po reinstalacji, przed włączeniem `disabled`; przy starej wersji `ad-ops-root` linii brak). Przy wyłączonym timerze każdy dotychczasowy tryb drukuje i alarmuje dokładnie jak wcześniej (kontrola i strażnik pytają o wtorek tylko, gdy timer jest `enabled`). Ponowienie 07:30 działa dla obu slotów (gdy wydanie wysłane, nic nie robi); spóźniony start 06:00 jest nadrabiany przez `Persistent=true`. Ręczne `build-digest` w poniedziałek lub we wtorek przed 06:00 przy włączonym wtorkowym timerze zbuduje piątkowe wydanie z gotowymi pozycjami, więc pójdą w piątek, nie we wtorek (nic nie ginie ani się nie powtarza). Kafel „Następny digest” pokazuje wtorek dopiero po pierwszym wydaniu wtorkowym i dalej, gdy timer wyłączysz.

Przed wycofaniem poniżej tego slice'a: `systemctl disable --now ai-digest-tuesday.timer`. Po wycofaniu następującym po wysłanym wydaniu wtorkowym poprzedni obraz zobaczy tydzień jako wysłany (lustro znaczników w wierszu tygodnia), więc piątkowy mail pominie ten tydzień, a pozycje ze środy–piątku poczekają tydzień, bez alarmu (świadomy koszt, `[human-review]`).

Wyłączenie: `systemctl disable --now ai-digest-daily.timer ai-digest-friday.timer ai-digest-tuesday.timer ai-digest-check.timer`. Ręczny przebieg dowolnego trybu: `systemctl start ai-digest-daily.service` (albo `-friday`, `-tuesday`, `-check`); `ssh ad-ops runs` niczego nie uruchamia, tylko pokazuje stan.

Notatka dla zespołu (team-summary-share, S-05): filtr dziennika w `ad-ops-root` przepuszcza pięć nowych słów linii `portal:`: `chat_turn=`, `chat_db=`, `share_generate=<draft|failed|refused|busy> reason=<słowo>`, `share_send=<sent|failed|uncertain|refused|cap|busy> recipients=<liczba>` i `share_db=` (tylko stałe słowa i liczby, nigdy adres, temat ani treść). Docierają do `ssh ad-ops runs` dopiero po reinstalacji `deploy/` w tym samym kroku co reszta zmian (instalator pokaże `ad-ops-root` w `changed:`). Reinstalację zrób przed dodaniem `CLAUDE_CODE_OAUTH_TOKEN` do `portal.env` i skopiuj wtedy ręcznie `ai-digest-pull.sh` na urządzenie domowe (§ 17): pierwsza migawka z `data/share.db` jest odrzucana przez stary wydawca kopii i stary skrypt pobierania (alarm kopii, bez utraty danych; plik na żywo zostaje).

Ustawienia (filters-prompts-model, S-07): filtr dziennika w `ad-ops-root` przepuszcza trzy kolejne słowa linii `portal:`: `settings_save=<ok|refused|busy|failed> kind=<filters|model|prompt|restore|default>[ reason=<słowo>]`, `settings_preview=<status> reason=<słowo>[ limit_type=<słowo> until=<ISO UTC>][ cause=<słowo>]` (odmowa samej trasy: `reason=bad_request cause=bad_type|too_large|bad_body`) i `settings_db=<too_new|unreadable|error>` (od digest-recipients-test-mail także `recipients`; dawne `sources` i `default_prompt` to teraz osobne słowa `sources=<słowo>` i `prompt_image=missing`, § 15 niżej) (tylko stałe słowa, nigdy tekst promptu, wartość ani identyfikator materiału). Docierają do `ssh ad-ops runs` dopiero po reinstalacji `deploy/` (instalator pokaże `ad-ops-root` i `ai-digest-run` w `changed:`; skrypt `ai-digest-pull.sh` kopiuje się ręcznie na urządzenie domowe, § 17). Kolejność: reinstalacja przed pierwszym zapisem na stronie `/settings`. Gdy ją pominąć, pierwsza migawka z `data/settings.db` jest odrzucana przez stary wydawca kopii (`SNAP_FILE_RE` w `ai-digest-run`) i stary skrypt pobierania na urządzeniu domowym (alarm kopii, bez utraty danych; plik na żywo zostaje), a stary `ad-ops-root` obcina nowe linie `portal:`. Nagłówek `summarise:` kończy się ` model=<id> prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8> settings=<absent|ok|too_new|unreadable>`: `data` znaczy zapisaną wersję, `image` domyślną z obrazu.

Błędy klienta (portal-client-errors): filtr dziennika w `ad-ops-root` przepuszcza `portal: client_error kind=<boundary|global|window_error|unhandled_rejection|action_skew|action_reject|stream> route=<wzorzec> name=<NazwaBłędu> digest=<kod|none> caller=<owner|anon>[ reason=<słowo>]` oraz `client_error=refused|capped` (tylko stałe słowa: nazwa błędu, wzorzec trasy i kod; nigdy komunikat, adres, zapytanie ani tekst użytkownika). Raport wysyła przeglądarka na `POST /api/client-error`, jedyny zapis dozwolony bez sesji; limit 20 raportów (niezalogowany) lub 60 (właściciel) na 10 minut na proces, ten sam raport co 60 s. Kod z ekranu „Kod błędu” to ten sam `digest=` co w linii `portal: request_error` błędu serwera. Docierają do `ssh ad-ops runs` dopiero po reinstalacji `deploy/` (instalator pokaże `ad-ops-root` w `changed:`); do tego czasu są tylko w `journalctl -t ai-digest-portal`.

Po reinstalacji `deploy/` (portal-error-alarms) `ssh ad-ops runs` zaczyna każdą linię czasem ISO z dziennika (`<ISO> run: mode=…`, `<ISO> portal: …`, `<ISO> pull: …`; nazwa hosta nigdy nie jest drukowana, a linia bez znanego prefiksu systemd jest pomijana), a codzienny run drukuje przed linią `alert=` jedną linię `run: mode=daily portal_errors=<n> client_owner=<n> skew=<n> capped=<n> thumb=<n>` (liczby z § 16; `thumb=` do reinstalacji brak). Do reinstalacji nowy obraz działa pod poprzednim wrapperem: bez licznika i bez czasów.
Zużycie (usage-metering): filtr dziennika w `ad-ops-root` przepuszcza jeszcze `portal: usage_db=<słowo>` (tylko stałe słowo i nazwa błędu z kodem, jak `settings_db=`). Linie `chat_turn=`, `share_generate=` i `settings_preview=` niosą na końcu ` tokens=<liczba>` (suma tokenów wywołania, brak słowa gdy nic nie zmierzono), a nagłówek podsumowania `summarise:` kończy się ` tokens=<liczba|-> cost_usd=<x.xxxx|-> usage=<ok|record_failed>` (`-` to „nie zmierzono”, nigdy 0; `record_failed` to nieudany zapis do `usage.db`, który nigdy nie zmienia kodu wyjścia; warto go wypatrywać w pierwszym tygodniu pomiarów). Kwoty USD to szacunek wg cennika API, nie rachunek. Docierają do `ssh ad-ops runs` dopiero po reinstalacji `deploy/` (instalator pokaże `ad-ops-root` w `changed:`). Piątkowa kontrola i `ssh ad-ops status` nie dostały nowego słowa: linia gotowości `usage_db=absent|ok version=<v>/<t>|<słowo>` jest informacyjna i obie analizy ją ignorują (wspólne fikstury `deploy/readiness-fixtures.ts`).

Adresy digestu (digest-recipients-test-mail): filtr przepuszcza jeszcze `portal: test_mail=<sent|partial|failed|uncertain|refused|cap|busy> recipients=<n>[ reason=<słowo>][ accepted=<a> rejected=<r>][ smtp=<kod>][ missing=<NAZWY>][ | Nazwa KOD]` (tylko liczby, stałe słowa i nazwa z kodem błędu magazynu lub SMTP, nigdy adres ani treść komunikatu; `pnpm run test-mail` z CLI nie liczy się do dziennego limitu, limit dotyczy przycisku w portalu), `portal: prompt_image=missing` i `portal: sources=<słowo>` oraz nowe wartości `settings_save=… kind=recipients|recipients_default` i `settings_db=recipients`. Piątkowy przebieg (`ai-digest-run friday`) zapisuje w rekordzie powody `recipients-store` (`send` wrócił do `MAIL_TO`, bo zapisana lista jest nieczytelna: linia `send: recipients=env … store=<słowo>`) i `recipients-rejected` (serwer odrzucił adres tygodnia wysłanego: `rejected=<n>` na końcu linii `sent`); każdy powód podnosi kod piątkowego przebiegu do co najmniej 1, więc mail alarmu przychodzi, a dziennik dostaje linię `run: mode=friday alert=<yes|no>[ reasons=<lista>]` przed linią rekordu. Trzeci powód, `recipients-ignored`, to wysłany tydzień bez linii `send: recipients=` (obraz sprzed listy, np. po wycofaniu) przy liście, która istnieje (stempel `/opt/ai-digest/recipients-configured`, zapisywany po `recipients=data`, kasowany po czystym `recipients=env`, albo plik `root/data/settings.db`); wtedy mail poszedł tylko na `MAIL_TO`. Linia `run: mode=friday store_fault=<kod|nazwa|none>` niesie błąd magazynu. Linia `sent` może mieć `list_missed=yes` (lista z magazynu nie została użyta, mail poszedł na `MAIL_TO`) i `rejected_idx=<i>(,<i>)*` (pozycje odrzuconych adresów na liście, 1-based, najwyżej 10; nigdy adresy), a `rejected=<n>` zawsze kończy linię. Po naprawie magazynu przy `list_missed=yes` wyślij tydzień do listy ręcznie: `pnpm run send <tydzień>` (jawny tydzień jest jedynym sposobem ponownej wysyłki). Alarm dzienny z samymi powodami doradczymi (`settings-store`, `pull-stamp`, `settings-lost`, `systemctl-unknown`, `backup-stamp`, kod 2) przychodzi jako „ostrzeżenie” z wstępem, że przebieg się wykonał, a piątkowy mail dopisuje zdanie na znany powód. Linie `summarise:` (`settings=…`) i `send: recipients=env …` kończą się ` | Nazwa KOD` błędu magazynu; greps wrappera je tolerują. Stary obraz (bez linii `recipients=`) sam nie daje powodu, ale `recipients-ignored` go łapie, gdy lista istnieje. Dzienny przebieg: powód `settings-store` dla każdego słowa `settings=` poza `ok|absent` (linia `run: mode=daily settings_fault=<kod|nazwa|none>`; nagłówek `summarise:` może mieć ` settings_retry=<n>` tuż przed ` settings=`); `settings-lost`, gdy `settings=absent`, a stempel `/opt/ai-digest/settings-configured` (zapisywany przy `settings=ok`, nigdy kasowany przez wrapper) mówi, że magazyn istniał; stempel `settings-store-since` (pierwsza zła noc, kasowany nocą z `ok|absent`) po 72 h daje kontroli powód `settings-store-repeat`. Po świadomym zresetowaniu magazynu ustawień właściciel usuwa `/opt/ai-digest/settings-configured` (i `settings-store-since`), inaczej kontrola zaalarmuje po 72 h. Odpowiedź `systemctl` bez treści to powód `systemctl-unknown` (doradczy w dziennym, alarm w kontroli, raz na przebieg), nie wyłączony timer. Dzienna linia `run: mode=daily backup_ok=<N>h[ stale]` (przy włączonym timerze kopii) alarmuje powodem `backup-stamp` powyżej 30 h. Bez reinstalacji `deploy/` alarm i tak przychodzi, tylko bez powodu, a linie `test_mail=` są ucinane w `ssh ad-ops runs`.

Powody piątkowego i wtorkowego przebiegu nazywające wynik budowy lub wysyłki (audit-m3-fixes, OB-376, OB-377; wszystkie podnoszą kod do 1 i dają mail, a tag linii `send:` może mieć ` edition=<etykieta>` po `week=<w>` albo nie, bo grep przyjmuje oba obrazy): `build-failed` (budowa z kodem 2, linia `step=send skipped (build-digest exit 2)`), `send-not-built` (`not built` albo `has no edition row`), `send-error` (`cannot start the send` albo `error:`), `edition-uncertain` (`uncertain:`: wysyłka rozpoczęta i niepotwierdzona, sprawdź skrzynkę: doszedł, to `send --confirm <wydanie>`, nie doszedł, to `send <wydanie>`; § 7), `edition-orphaned` (` by=week orphaned=<n>` w linii `build-digest:` lub `send:`, § 7) i `newsletter-start` (start jednostki listy po wysyłce nie powiódł się, linia `newsletter=start_failed`; poza trybem `send`, § 7). Zdania w mailu to `FRIDAY_SENTENCE` w `src/core/run-notify-failure.ts` (propozycje DESIGN-GAP do zaakceptowania przez właściciela); test pilnuje, by słowa `check_fail` wrappera i klucze zdań były tym samym zbiorem. Powody `plan-db`, `guests-db`, `newsletter-db`, `editions-db` w kontroli: § 16 „Magazyny M-3”.

## 16. Portal (M-2 F-01)

Portal to ta sama aplikacja Next.js w tym samym obrazie (drugi punkt wejścia: `node server.js` w `/app/portal`). Biegnie jako jednostka `ai-digest-portal.service` (wrapper `ai-digest-run portal`), nasłuchuje tylko na `127.0.0.1:3100`, a publiczny ruch przyjmuje neutralny Caddy z `deploy/caddy/`. Od S-01 (`owner-login-link`) portal wymaga logowania linkiem wysyłanym mailem na jeden adres właściciela; bez sesji pokazuje tylko ekran logowania, a `/api/health` zostaje na loopbacku. Stan logowania (kody, sesje) leży w osobnej bazie `portal.db`, nie w bazie silnika. Adres publiczny to „domena portalu”: jej wartość ustawia maintainer na serwerze, nie ma jej w repozytorium. Wszystkie kroki jako root robi maintainer; agent niczego tu nie instaluje ani nie włącza.

### 1. Kontrole wstępne

```bash
# serwer, jako root
ss -tlnp | grep -E ':(80|443|2019) '       # puste albo tylko tailscaled na adresie tailnetu
free -h                                    # po CoiledSpring zostaje co najmniej 1 GB (limit portalu to 512 MB)
docker version --format '{{.Server.Version}}'   # co najmniej 25 (--health-start-interval)
```

W panelu hPanel sprawdź zaporę VPS: porty 80 i 443 muszą być przepuszczone.

### 2. DNS

W panelu rejestratora lub hostingu dodaj rekord A dla domeny portalu na publiczny adres IPv4 serwera. Sprawdź: `dig +short <domena portalu>` zwraca ten adres.

### 3. Zapora (UFW)

```bash
# serwer, jako root
ufw allow 80/tcp
ufw allow 443/tcp
ufw status                                 # żadnej innej nowej reguły
```

Zaporę otwierasz przed startem Caddy z prawdziwą domeną: wystawienie certyfikatu (ACME HTTP-01/TLS-ALPN) potrzebuje 80 i 443, a Let's Encrypt dopuszcza tylko 5 nieudanych walidacji na godzinę. Docker omija UFW: dlatego portal (i CoiledSpring) publikuje wyłącznie na `127.0.0.1`, nigdy na gołym porcie.

### 4. Caddy

Najpierw sprawdź, czy Caddy już działa dla innych stron (`systemctl is-active caddy`, `ls /etc/caddy/sites/`). Od tego zależy wariant.

**Wariant A, współdzielony Caddy (serwer produkcyjny od 2026-11-14).** Główny `/etc/caddy/Caddyfile` i pliki innych stron należą do innego projektu. Dokładamy tylko jeden plik strony z wpisaną domeną i `bind`; nic nie kopiujemy z `--delete`, nie dotykamy głównego pliku i nie restartujemy Caddy (restart przerywa wszystkie strony, przeładowanie nie).

```bash
# serwer, jako root; <publiczny IPv4 serwera> = adres, na którym Caddy już słucha na :443
# (ss -tlnp | grep caddy), ten sam co w `bind` pozostałych stron; DNS domeny musi wskazywać na niego
f=/etc/caddy/sites/ai-digest-portal.caddy
test ! -e "$f"                                  # nie nadpisuj istniejącej strony
# treść: deploy/caddy/sites/ai-digest-portal.caddy z repo, w której pierwsza linia
# `{$AI_DIGEST_PORTAL_DOMAIN} {` jest zastąpiona przez `<domena portalu> {` i linię `bind <publiczny IPv4 serwera>`
install -m 644 /dev/stdin "$f" < ai-digest-portal.caddy
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile || { rm -f "$f"; exit 1; }
systemctl reload caddy
```

Po przeładowaniu sprawdź z internetu nie tylko portal (§ 7), ale też, że pozostałe domeny z `/etc/caddy/sites/` odpowiadają jak przedtem. Drop-in `caddy.service.d/ai-digest-portal.conf` w tym wariancie nie istnieje: domena i adres są wpisane tylko w pliku strony na serwerze, nigdy w repozytorium. Pierwsze wystawienie: 2026-11-14, walidacja OK, `reload` bez restartu, certyfikat Let's Encrypt wydany przy pierwszym żądaniu, pozostałe strony bez zmian.

**Wariant B, serwer bez Caddy.** Tylko gdy Caddy nie był zainstalowany i nie obsługuje żadnej innej strony:

```bash
# serwer, jako root: Caddy z oficjalnego repozytorium apt (https://caddyserver.com/docs/install#debian-ubuntu-raspbian)
apt install caddy
systemctl stop caddy                       # domyślna konfiguracja (:80) nie startuje przed naszą
# Mac, w świeżym checkoucie main; --delete usuwa wszystko inne w /etc/caddy, dlatego tylko w tym wariancie
rsync -rlpt --delete --exclude '*.test.ts' deploy/caddy/ root@<host>.<tailnet>.ts.net:/etc/caddy/
# serwer, jako root
install -d -m 755 /etc/systemd/system/caddy.service.d
install -m 600 /dev/null /etc/systemd/system/caddy.service.d/ai-digest-portal.conf
cat > /etc/systemd/system/caddy.service.d/ai-digest-portal.conf <<'EOF2'
[Service]
Environment=AI_DIGEST_PORTAL_DOMAIN=<domena portalu>
Environment=AI_DIGEST_PORTAL_BIND=<publiczny IPv4 serwera>
EOF2
systemctl daemon-reload
set -a; . <(sed -n 's/^Environment=//p' /etc/systemd/system/caddy.service.d/ai-digest-portal.conf); set +a
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl restart caddy
```

`AI_DIGEST_PORTAL_BIND` (w wariancie A: `bind`) to publiczny IPv4: Caddy nie dotyka adresu tailnetu, na którym `tailscale serve` obsługuje CoiledSpring. Szablon `/api/health*` odpowiada 404 przed proxy: liveness służy tylko kontenerowi i wdrożeniu, na loopbacku. Walidacja szablonu w repozytorium (Mac, Docker; tag `caddy:2.10.2`):

```bash
docker run --rm -e AI_DIGEST_PORTAL_DOMAIN=portal.example.test -e AI_DIGEST_PORTAL_BIND=127.0.0.1 -v "$PWD/deploy/caddy:/etc/caddy:ro" caddy:2.10.2 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

### 5. Plik `portal.env` i katalog stanu (S-01)

Kontener portalu czyta wyłącznie `/opt/ai-digest/portal.env` i zapisuje wyłącznie w `/opt/ai-digest/portal-state` (montowany jako `/srv/ai-digest/data/portal`); nie widzi `secrets.env` ani `YOUTUBE_API_KEY`, a `CLAUDE_CODE_OAUTH_TOKEN` tylko wtedy, gdy właściciel świadomie wpisze go do `portal.env` (czat przy pozycji, niżej); katalog silnika `/opt/ai-digest/root` widzi tylko tak, jak opisuje „Silnik w portalu” poniżej (tylko do odczytu pod `/srv/engine`, `root/data` do zapisu). W `root/data` portal zapisuje `chat.db` (wątki czatu przy pozycji; powstaje przy pierwszej rozmowie, nie jest w migawce silnika, dopóki istnieje, kopia go bierze, § 17), `share.db`, `settings.db`, `usage.db` i `sources.yaml` (każdy opisany niżej); poza `root/data` zapisuje tylko `portal-state` i, od § 18, katalog próśb `/opt/ai-digest/manual/requests`. Silnik w `root/` (poza `data/`) jest dla niego tylko do odczytu. Bez `portal.env` wrapper kończy się kodem 3 (`missing …/portal.env`), a `portal-state` jako dowiązanie symboliczne jest odrzucane. Katalog stanu tworzy wrapper (uid 1000, 0700). Plik tworzysz ręcznie, w formacie `--env-file` jak w § 7 (bez cudzysłowów):

```bash
# serwer, jako root
install -m 600 -o root -g root /dev/null /opt/ai-digest/portal.env
${EDITOR:-nano} /opt/ai-digest/portal.env
```

```
SMTP_HOST=<host SMTP skrzynki nadawczej>
SMTP_PORT=587
SMTP_USER=<login>
SMTP_PASS=<hasło lub hasło aplikacji>
MAIL_FROM=<adres nadawcy>
PORTAL_LOGIN_EMAIL=<twój adres, dokładnie jeden: tu trafia link logowania>
PORTAL_PUBLIC_URL=https://<domena portalu>
```

`PORTAL_PUBLIC_URL` to publiczny adres https (z niego powstaje link w mailu). Sprawdź `stat -c '%U:%G %a' /opt/ai-digest/portal.env` (ma być `root:root 600`). Portal pobiera `SMTP_*` i `MAIL_FROM` z tego pliku, nie z `secrets.env`: to osobna kopia, żeby kontener nie dostał tokenu Claude ani klucza YouTube.

#### Źródła w portalu (portal-sources, S-06): opcjonalny klucz YouTube

Strona `/sources` dodaje i usuwa źródła w `root/data/sources.yaml` (jedyny zapis portalu poza `chat.db` i `portal.db`; wymaga zapisu `root/data`, jak czat). Blogi działają bez zmian. Dodanie kanału YouTube wymaga w `portal.env` opcjonalnej nazwy `YOUTUBE_API_KEY` (ten sam klucz co w `secrets.env`): to decyzja właściciela i poszerzenie powierzchni, więc bez niej formularz mówi, że kanały są niedostępne, a linia gotowości kończy się `sources_channels=disabled` (informacyjna: nigdy nazwa problemu, nigdy nie zmienia `ready`; z kluczem `sources_channels=enabled`). Po dodaniu klucza zrestartuj jednostkę (krok 6). Sprawdzenie adresu kanału RSS/Atom idzie przez zabezpieczone pobieranie (adresy nie-publiczne są odrzucane na etapie połączenia, także po przekierowaniach), ale wciąż jest to wychodzące zapytanie z serwera na adres wpisany przez właściciela. Zdarzenia w dzienniku: `portal: source_add|source_remove result=… kind=…` (stałe słowa, nigdy adres ani klucz); `ssh ad-ops runs` je pokazuje po ponownej instalacji `deploy/` (krok 6).

#### Czat przy pozycji (item-chat, S-04): opcjonalny token i pamięć

Czat działa tylko wtedy, gdy w `portal.env` jest opcjonalna nazwa `CLAUDE_CODE_OAUTH_TOKEN` (ten sam token abonamentu co w `secrets.env`, nigdy `ANTHROPIC_API_KEY`). To decyzja właściciela i poszerzenie powierzchni: włamanie do portalu mogłoby wydać abonament, więc token jest poza `portal.env`, dopóki właściciel go nie doda. Bez niego czat jest wyłączony, a portal jest tak samo zdrowy jak dziś (linia gotowości `chat=disabled`, informacyjna: nigdy nazwa problemu i nigdy nie zmienia `ready`). Linia niesie powód i obecność binarium: `chat=enabled bin=<found|missing>`, `chat=disabled reason=<api_key|no_token|no_binary> bin=<found|missing>`, `chat=fake bin=…` (tylko E2E); obok niej `chat_db=` i `share_db=` (`absent`, `ok version=<v>/<t>` albo słowo bazy; informacyjne, nigdy w `ready=` ani `problems=`). Kolejność: najpierw reinstalacja `deploy/` z tego scalenia (kontrola uczy się nowych słów), dopiero potem token w `portal.env`, żeby `chat_reason=no_token` było cichym, znanym stanem. Z tokenem i znalezionym binarium Claude linia to `chat=enabled bin=found`; po dodaniu tokenu zrestartuj jednostkę (krok 6) i sprawdź `portal_ready=yes`, `portal_chat=enabled` i `portal_chat_bin=found` w `ssh ad-ops status` (pięć kluczy `portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`, `portal_share_db` po reinstalacji `ad-ops-root`).

Kontener portalu dostaje do tego dodatkowe flagi (te same w `PORTAL_FLAGS` wrappera i `portal_flags` smoke'a obrazu): `--tmpfs /home/node` (zapisywalny dom dla dołączonego CLI, korzeń jest tylko do odczytu), `-e CLAUDE_CONFIG_DIR=/home/node/.claude`, `-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` i `--memory 1g` (było 512m). Wartość 1g to zgadywana wartość startowa: zmierz szczyt pamięci kontenera podczas jednej rozmowy (`docker stats ai-digest-portal`) i ustaw najmniejszą, która przechodzi, w obu zestawach. `/tmp` pozostaje bez `exec`; smoke obrazu (`PASS: portal starts the bundled Claude CLI under the server flags`) dowodzi, że CLI startuje przy tych flagach. Wątki czatu trafiają do `root/data/chat.db` (§ 17 opisuje kopię). Atrapa zapytania do testów E2E (`AI_DIGEST_CHAT_FAKE=1` razem z `AI_DIGEST_E2E_DIR`, korzeń silnika wewnątrz tego katalogu) nigdy nie trafia do `portal.env`, `PORTAL_FLAGS` ani obrazu; poza tymi trzema warunkami portal loguje `portal: chat_fake=refused` i używa prawdziwych reguł.

#### Notatka dla zespołu (team-summary-share, S-05): zapis i drugi nadawca

Strona `/items/<id>/share` zapisuje szkice i rekordy wysyłek w `root/data/share.db` (kolejny zapis portalu w `root/data`, obok `chat.db` i `sources.yaml`; osobny plik, żeby poprzedni obraz go nie otwierał; powstaje dopiero przy pierwszej generacji, która wymaga tokenu czatu). Wiadomość z notatką jest drugim mailem wysyłanym przez portal, tym samym transportem i tymi samymi `SMTP_*`/`MAIL_FROM` z `portal.env` co link logowania (nowych nazw nie ma): jedna wiadomość do adresów wpisanych przez właściciela, najwyżej 10 adresów i 10 wysyłek na dobę (czas warszawski). Odpowiedź serwera SMTP znaczy „przyjęto”, nie „dostarczono”; wysyłka bez odpowiedzi jest zapisana jako `uncertain` i ponowna wymaga potwierdzenia. Linie dziennika: § 15 (`share_generate=`, `share_send=`, `share_db=`). Bez konfiguracji SMTP przycisk „Wyślij” jest wyłączony, a kopiowanie działa.

Strona `/settings` (S-07) zapisuje wersje promptów streszczania, aktywny wskaźnik i model w `root/data/settings.db` (kolejny zapis portalu w `root/data`; osobny plik, powstaje przy pierwszym zapisie, nieobecny to „domyślne z obrazu”), a filtry w `root/data/sources.yaml` przez tę samą operację co `pnpm run settings`. Podgląd streszczenia na wybranym materiale używa strażników czatu (budżet `CHAT_DAILY_TURNS`, okna ciszy, znacznik `run-active`) i tokenu czatu z `portal.env`, niczego nie zapisuje w `summaries`. Uszkodzony albo nowszy `root/data/settings.db` wyłącza też czat i notatkę dla zespołu (wspólnego licznika budżetu nie da się policzyć, więc strażnik odmawia; ich dziennik pokazuje `chat_db=error`, przyczynę widać na `/settings` jako „niedostępne” i w nagłówku `summarise:` jako `settings=too_new|unreadable`); nocne `summarise` działa wtedy dalej na promptach i modelu z obrazu. Awaryjnie: polecenie CLI silnika `settings default <summarise|summarise-post>` (nie ma dla niego trybu w `ai-digest-run`). Linie dziennika: § 15 (`settings_save=`, `settings_preview=`, `settings_db=`).

Karta „Adresy digestu” na `/settings` zapisuje listę odbiorców digestu w `root/data/settings.db` (klucz `digest_recipients`; portal nigdy nie czyta `MAIL_TO`) i wysyła mail testowy tym samym transportem SMTP co logowanie (`portal.env`). Ścieżkę silnika można sprawdzić poza portalem: `docker run --rm --env-file /opt/ai-digest/secrets.env <obraz> test-mail`. Poprzedni obraz zna tylko `MAIL_TO`.

Zużycie Claude (usage-metering): każde wywołanie Claude (nocne `summarise`, czat, notatka dla zespołu, podgląd) zapisuje jeden wiersz w `root/data/usage.db` (kolejny zapis portalu w `root/data`, obok `chat.db`, `share.db` i `settings.db`; osobny plik, powstaje przy pierwszym zapisie, bez tekstu pytań, odpowiedzi, promptów i transkryptów). Na `/settings` karta „Pula czatu” ustawia dwie wielkości w tokenach (wątek 200 000 i doba 1 000 000 na starcie; zmiana działa od razu, bez wdrożenia); wyczerpana pula zatrzymuje czat, notatkę i podgląd widoczną odmową, a uszkodzony albo nowszy `usage.db` zatrzymuje je tak samo (strażnik odmawia przy braku pewności). Linie dziennika: § 15 (`usage_db=`, ` tokens=`).

### 6. Reinstalacja `deploy/` i włączenie portalu

Po wdrożeniu sha merge'a (`scripts/prod-verify.sh <sha merge'a>` kończy się kodem 0), w oknie z § 15 (od soboty do środy, po 09:00, nigdy w piątek 05:00–09:15, gdy żadna jednostka nie biegnie), skopiuj `deploy/` i uruchom instalator dokładnie jak w § 15. Wśród linii `changed:` mają być `ai-digest-portal.service`, `ad-ops-root`, `ad-deploy-root` i `ai-digest-run` (nowy wrapper wymaga `portal.env` z kroku 5; bez niego portal nie wstanie). Instalator niczego nie włącza; portal włączasz jawnie:

```bash
# serwer, jako root
systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service   # trzy razy inactive
bash /root/ai-digest-deploy/ops/install-ops.sh
systemctl list-timers 'ai-digest-*'        # timery nadal włączone
systemctl enable --now ai-digest-portal.service
```

### Silnik w portalu (run-and-source-status, S-02)

- Wrapper montuje w kontenerze portalu katalog silnika `/opt/ai-digest/root` tylko do odczytu pod `/srv/engine`, a jego podkatalog `data/` jeszcze raz, do zapisu, na wierzchu (`-v …/root:/srv/engine:ro -v …/root/data:/srv/engine/data`; zmienna `AI_DIGEST_ENGINE_ROOT=/srv/engine`). Zapis jest potrzebny tylko dlatego, że SQLite musi móc założyć `-shm`/`-wal` obok pliku, gdy silnik nie biegnie; portal otwiera `ai-digest.db` i `runs.db` uchwytem tylko do odczytu (zapis kończy się `SQLITE_READONLY`), co jest dowodem na poziomie kodu, nie granicą uprawnień: proces portalu ma ten sam uid 1000 co silnik i `data/` zapisywalne. Brak lub dowiązanie symboliczne `root/data` to kod 3 wrappera (portal nie startuje).
- Przed reinstalacją (stary wrapper, nowy obraz) nic nie jest zamontowane: pulpit pokazuje „Stan jest niedostępny”, nic nie powstaje na dysku. Po reinstalacji, a przed pierwszym zapisanym przebiegiem, pulpit pokazuje „Brak zapisanych przebiegów”. Portal pokazuje stan „niedostępny” także dla bazy silnika o innym `user_version` niż jego kod zna (po przyszłej migracji silnika do najbliższego polecenia silnika).
- Dowód na żywo po reinstalacji: najbliższy `daily` drukuje `run: mode=daily record=ok` (`ssh ad-ops runs`); pulpit pokazuje ten przebieg, źródła i kolejkę; `ai-digest.db` nadal ma `user_version` 8; montowanie działa na natywnym Linuksie serwera (dotąd sprawdzone tylko w Dockerze na Macu i w smoke obrazu).
- Odwołanie: poprzedni obraz ignoruje `/srv/engine` i `runs.db`; wystarczy `systemctl restart ai-digest-portal.service` po wdrożeniu starszego sha, silnik biegnie bez zmian. Odtworzenie bazy z § 17 przesuwa `data/` (bind mount przypina katalog), dlatego krok 1 odtworzenia zatrzymuje portal.

### 7. Dowody

- `https://<domena portalu>/` pokazuje ekran logowania, certyfikat jest ważny; `http://` przekierowuje na `https://`.
- Dowód logowania na żywo: „Wyślij link logowania” dostarcza jeden list na `PORTAL_LOGIN_EMAIL`; link otwiera ekran potwierdzenia, „Zaloguj” prowadzi do powłoki (sprawdzenie Origin w Server Actions przechodzi za Caddy; gdy nie przejdzie, ustaw `serverActions.allowedOrigins` w konfiguracji Next z adresu portalu); ten sam link drugi raz pokazuje stan „nieważny”; „Wyloguj” wraca na ekran logowania; `journalctl -u ai-digest-portal` pokazuje `portal: login_link result=sent` i żadnego tokenu ani linku.
- `https://<domena portalu>/api/health` odpowiada 404 (liveness nie jest publiczny).
- Adres `.ts.net` CoiledSpring nadal odpowiada w tailnecie.
- `ssh ad-ops status` pokazuje `portal=enabled`, `portal_active=active`, `portal_tag=<sha merge'a>`, `portal_health=healthy`.
- `scripts/prod-verify.sh <sha merge'a>` kończy się kodem 0 bez noty „portal not enabled”.
- Pierwsze wystawienie 2026-11-14 (obraz `f78356f`, wariant A § 4): `/login` 200, `/` 307 na `/login`, `/api/health` i `/api/health/ready` 404, `http://` 308 na `https://`, certyfikat Let's Encrypt; logowanie na żywo w przeglądarce właściciela przeszło (link, „Zaloguj”, „Wyloguj”, ponowny link odrzucony); dziennik: `portal: login_link result=sent`, `login_confirm result=ok`, `login_confirm result=invalid`, bez tokenu i linku; `ssh ad-ops status`: `portal=enabled`, `active`, `healthy`, `portal_ready=yes`, `portal_problems=none`; `scripts/prod-verify.sh f78356f` kod 0; pozostałe strony współdzielonego Caddy odpowiadają.
- Następny deploy po włączeniu: `scripts/prod-deploy.sh wait <sha>` kończy się kodem 0, a `ssh ad-ops status` pokazuje `portal_tag=<ten sha>` (deploy restartuje portal).

### Nadzór portalu (portal-backup-watch)

- Zatrzymanie z zewnątrz (`docker stop`, zabicie kontenera) kończy się kodem 143, który jednostka restartuje (`RestartForceExitStatus=143`), ale nie mailuje: restart po kodzie 143 jest poprawnym stanem jednostki (`OnFailure=` nie zadziała), a ślad zostaje w dzienniku jako `portal: stopped exit=143` (`ssh ad-ops runs`). Zatrzymanie przez `systemctl stop` lub `systemctl disable --now` nie restartuje: portal zatrzymujesz zawsze tak, nigdy samym `docker stop`. Restart po kodzie 143 nie jest liczony jako `restarts=` (tylko jako `starts=` w dziennej linii); błąd kodu innego niż 0, 130, 143 oraz OOM liczą się do `restarts=` i `oom=`. Każdy nieudany bieg jednostki wysyła osobny mail przez `OnFailure=`; scalanie wyzwolonych naraz maili w jednym działającym `ai-digest-alert@` nie jest sprawdzone (dwie awarie portalu w jednym biegu alertu).
- Restart `docker.service` jest planowanym restartem jednostki (`PartOf=docker.service`), bez maila.
- Zawieszony serwer zabija własne sprawdzenie zdrowia (kontener startuje z `--init`; po pierwszej udanej odpowiedzi trzy porażki z rzędu, co 30 s, zabijają proces serwera, czyli jedyne dziecko `docker-init` (PID 1); nie szuka go po wierszu poleceń, bo Next.js natywnie go przepisuje): kontener wychodzi z kodem 137, jednostka się restartuje i wysyła jeden mail; w dzienniku zostają `portal: health-kill pid= failures=` i `portal: stopped exit=137`, a pierwszą linią maila jest `run: mode=alert unit=ai-digest-portal.service … nrestarts=`.
- Limit startów: `StartLimitBurst=5` w `StartLimitIntervalSec=3600`. Każdy start liczy się do niego (ręczny, `PartOf=`, `try-restart` po wdrożeniu), więc nawracające zawieszenie mailuje najwyżej 5 razy na godzinę i zostaje `failed` (kontrola to zgłosi). Między próbami i po osiągnięciu limitu: `systemctl reset-failed ai-digest-portal.service`.
- Próba (po włączeniu portalu, poza oknem piątek 05:00–09:15; wiersz 4.11 planu): `docker stop ai-digest-portal` (restart, bez maila, `portal: stopped exit=143` w `ssh ad-ops runs`), `systemctl restart docker.service` (restart bez maila), zawieszenie serwera (`docker exec ai-digest-portal node -e "$stop_js"` z `stop_js` ze `scripts/image-smoke.sh`: SIGSTOP jedynego dziecka PID 1, po ok. 90 s kontener wychodzi z 137 i wstaje, jeden mail); `systemctl reset-failed ai-digest-portal.service` między próbami.
- Docker na serwerze (2026-11-14, wiersz 4.10): `docker-ce 29.8.2` z repozytorium Dockera, `live-restore` wyłączone (`daemon.json` ustawia tylko logi i pule adresów). `unattended-upgrades` nie obejmuje Dockera, więc docker-ce aktualizuje się tylko ręcznym `apt`; skrypt pakietu restartuje wtedy `docker.service`, co przy `live-restore=false` zatrzymuje na chwilę wszystkie kontenery na serwerze (także cudze, wracają przez `unless-stopped`), a portal wraca przez `PartOf=` bez maila. Aktualizację Dockera robisz więc w oknie serwera (sobota–środa po 09:00) i po niej sprawdzasz `ssh ad-ops status`.
- Wynik próby 2026-11-14 (obraz `f78356f`, wiersz 4.11): `docker stop` dał `portal: stopped exit=143 … result=success`, restart w ciągu 120 s (`NRestarts=1`), jednostka alarmowa pusta (bez maila); zawieszenie serwera dało `portal: health-kill pid=7 failures=3`, `portal: stopped exit=137 … health_streak=3 result=exit-code`, restart i dokładnie jedno `notify-failure: sent unit=ai-digest-portal.service`; po obu próbach `healthy`, `portal: start config=ok`. Restart `docker.service` nie był ćwiczony: host jest współdzielony, a przy `live-restore=false` zatrzymałby cudze kontenery (decyzja właściciela 2026-11-14); zachowanie `PartOf=` sprawdzi pierwsza ręczna aktualizacja Dockera.

### Gotowość logowania

- Trasa `/api/health/ready` (tylko loopback, w Caddy pod zamkniętym `/api/health*`) odpowiada `ready=yes|no` i linią `config=…`, `db=…` (z `?smtp=1` także `smtp=…`); nazwy zmiennych i stałe słowa, nigdy wartości. Jest zgłaszana, nie wpięta w sprawdzenie zdrowia: brak gotowości nie zabija kontenera.
- Próba 2026-11-14 (wiersz 4.10 planu portal-login-readiness): `portal.env` bez `PORTAL_PUBLIC_URL` dał na loopbacku `ready=no`, `config=invalid problems=PORTAL_PUBLIC_URL`, `db=ok version=1/1`; `ssh ad-ops status` `portal_ready=no`, `portal_problems=PORTAL_PUBLIC_URL`; `ssh ad-ops runs` `portal: config missing or invalid: PORTAL_PUBLIC_URL`; kontener pozostał `healthy` (gotowość nie zabija). Po przywróceniu pliku `ready=yes`, `config=ok`, `portal_problems=none`. Linię kontroli z `ready=yes` potwierdzi pierwszy piątek po włączeniu (20.11; od daily-guardian kontrola biegnie codziennie).
- Kto ją czyta: codzienna kontrola (z SMTP, od daily-guardian każdego ranka; linia `portal=enabled … ready=<yes|no|unknown|unsupported> problems=<…>`, `ready` inne niż `yes` to alarm, także `unsupported` = trasa odpowiada `http=401|404` bez linii `ready=`, czyli obraz sprzed trasy gotowości przy włączonym portalu; kolejna linia `engine_db=… runs_db=… chat_db=… share_db=… chat_reason=… chat_bin=…` daje powody `engine-db`/`runs-db`/`chat-db`/`share-db`/`chat-config`, patrz § 15), `ssh ad-ops status` (`portal_ready=`, `portal_problems=`, bez SMTP) i `scripts/prod-verify.sh`.
- Sonda niczego nie tworzy ani nie migruje: nieobecny `portal.db` to `db=ok version=0/<n>` (cały tor migracji leci w `:memory:`, a nadrzędny katalog przechodzi `access(W_OK|X_OK)`), istniejący plik przechodzi oczekujące migracje i zapis `PRAGMA user_version` w transakcji cofniętej `ROLLBACK`; plik powstaje dopiero przy pierwszym logowaniu. Błąd dostarczonej migracji to `db=MIGRATION_FAILED`, błąd systemu plików `db=<E*>` (`EACCES`, `EROFS`, …), natywny moduł, który się nie ładuje, `db=ERR_DLOPEN_FAILED`, plik tylko do odczytu `db=SQLITE_READONLY`.
- Nowe linie `portal:` (`start`, `stopped`, `health-kill`, `config`, `login_link`, `login_confirm`, `db=`, `session_check`, `logout`, a po poprawkach audytu także `engine_db=`, `runs_db=`, `sources=`, `request_error`, `client_error`, a z czatem i notatką `chat_turn=`, `chat_db=`, `share_generate=`, `share_send=`, `share_db=`, z ustawieniami `settings_save=`, `settings_preview=`, `settings_db=`) trafiają do dziennika z tagiem `ai-digest-portal`; `ssh ad-ops runs` pokazuje ostatnie 20 z 14 dni razem z `run: mode=portal`, linią `docker:` ucięta do pierwszego dwukropka i linią ` ⨯ <NazwaBłędu>`; tekst po ` |` zostaje tylko jako nazwa błędu z opcjonalnym kodem wielkimi literami (`TypeError SQLITE_BUSY`), reszta jest ucinana. Kontener startuje bez `--rm`, a `ExecStopPost=… portal-stopped` zapisuje przyczynę zatrzymania (`portal: stopped exit= oom= health_streak=`), więc mail alarmowy ma ją w dzienniku.
- Alarm błędów portalu (portal-error-alarms, OB-232; portal-error-counting): codzienny run (`ai-digest-run daily`, tylko gdy jednostka portalu jest włączona) czyta jednym `journalctl -t ai-digest-portal --since -24h` (limit 20 s; błąd albo przekroczenie czasu drukuje `portal_errors=unknown` i nie dodaje powodu, kod wyjścia i stempel zostają) i drukuje czternaście pól: `run: mode=daily portal_errors=<n> client_owner=<n> skew=<n> capped=<n> thumb=<n> faults=<n> anon_errors=<n> refused=<n> restarts=<n> oom=<n> starts=<n> dropped=<n> door_failed=<n> origin_mismatch=<n>`. `door_failed`: utracone żądanie odwiedzającego: `newsletter_unsubscribe=failed|busy` (prawo odwołania zgody niedotrzymane) i `tester_request=failed|uncertain` (odwiedzający widział „Prośba wysłana”, a mail mógł nie dotrzeć; adresu nie zapisujemy) oraz `demo_request=failed` (odwiedzający widział potwierdzenie, a link mógł nie dotrzeć; `rejected`, `capped` i `unavailable` nie liczą się); do `faults` wchodzi też `demo_sample=refused reason=config|file|compose` (odmowa po stronie właściciela; `reason=session` i limity to stany odwiedzającego); próg 1, `PORTAL_DOOR_FAILED_MAX`, doradczy powód `portal-errors`; `failed` liczy się też do `faults`. `origin_mismatch`: `newsletter_signup|tester_request=refused reason=origin cause=mismatch` (dwa formularze JSON; strony potwierdzenia i wypisu nie liczą się, bo `Origin` z klienta poczty nie jest błędem konfiguracji, a cztery drzwi nadal logują `reason=origin cause=<absent|null|mismatch>`; obecny nagłówek `Origin` inny niż `PORTAL_PUBLIC_URL`: błąd konfiguracji, np. zła domena w `portal.env`; sprawdzany po pułapce `website`, więc bot z wypełnionym polem nie liczy się; próg 3, `PORTAL_ORIGIN_MISMATCH_MAX`; `cause=absent|null` to zwykły szum i nie liczy się). Mail ostrzeżenia dopisuje do powodu `portal-errors` zdanie O (`origin_mismatch` od 3) i zdanie D (`door_failed` powyżej 0), każde czytane z linii dziennej, nie z ogona dziennika; zdanie O mówi o formularzu newslettera lub testera i „w ciągu doby” (czytane z linii dziennej, nie z ogona dziennika). `portal_errors`: `request_error` bez `caller=anon` (linia bez `caller=` ze starszego obrazu liczy się tutaj); `anon_errors`: `request_error ... caller=anon` (skaner trafiający w publiczne ścieżki; osobny licznik, żeby szum nie zagłuszał błędów właściciela); `client_owner`: `client_error` właściciela bez `action_skew` i `thumb`; `skew`: `action_skew` właściciela; `capped`: `client_error=capped caller=owner`; `refused`: `client_error=refused caller=owner`; `thumb`: `kind=thumb` właściciela (masowa awaria miniatur, `reason=all_failed`), tylko widoczne, bez progu i poza `client_owner`; `faults`: złapane błędy, które nigdy nie były `request_error` (`chat_turn=error`, `chat_db|share_db|settings_db|usage_db|engine_db=error`, `db=unavailable`, `db error` z logowania i sesji, `share_send=failed`, `test_mail=failed`, `settings_save=failed`, `share_generate|settings_preview=failed reason=error`, `manual_request … result=io`, a od audit-m3-fixes także `plan_db|guests_db|editions_db=error`, `newsletter_db=error|unavailable`, `newsletter_confirm|unsubscribe=failed`, `newsletter_signup=failed`, `newsletter_admin=remove result=failed`, `guest_admin=<op> result=failed`, `source_add|source_remove result=failed` i `login_link send failed`; stany jak `newsletter_signup=rejected`, `plan_db=busy|unavailable|unparsed`, `test_mail|share_send=uncertain` zostają poza licznikiem, a test `journal-emitters-scan.test.ts` pilnuje, żeby nowe słowo porażki było w ERE albo na liście stanów z powodem); `restarts`: linie `portal: stopped exit=<n>` z kodem innym niż 0, 130 i 143; `oom`: `stopped … oom=true`; `starts`: linie `portal: start tag=` (tylko informacja: restart bez zatrzymania z zewnątrz, np. 143, jest widoczny tylko tu); `dropped`: suma `client_error=dropped caller=owner dropped=<n>` (tylko informacja). Każdy licznik wlicza powtórzenia, które dedup połknął (` suppressed=<n>` na następnej linii, a zrzut przy zamknięciu procesu `repeats=<n>`, które liczy się jako n bez nowego zdarzenia), więc to liczba zdarzeń, a nie różnych linii. Progi (stałe wrappera, `>=`): `portal_errors` 3, `client_owner` 5, `skew` 3, `capped` 1 (zaakceptowane przez właściciela) oraz propozycje: `faults` 3, `anon_errors` 5, `refused` 3, `restarts` 1, `oom` 1. Anonimowe linie `client_error` nie liczą się nigdy (publiczny endpoint). Przekroczenie dodaje doradczy powód `portal-errors` (mail „ostrzeżenie”, stempel `last-daily-ok` zapisany, kod 2); szczegóły w `ssh ad-ops runs`. Zapis `kind=stream|poll reason=network` właściciela liczy się do progu 5 (telefon na słabej sieci może go przekroczyć bez winy portalu). Nowe liczniki i sprawdzenie `edition-orphaned` działają dopiero po reinstalacji `deploy/` po wdrożeniu (`scripts/prod-reinstall-local.sh <sha>`, § 15).
- Pola linii: `tag=<12 hex|none>` na `request_error` i `client_error` to wydanie serwera (z `AI_DIGEST_BUILD_SHA`, § 13), `build=<12 hex|same|none|other>` na `client_error` to wydanie przeglądarki (`same` = jak serwer: różne wydania przy `action_skew` wskazują nieświeżą kartę); `client_error=dropped caller=<c> dropped=<n>` (leniwie, po zamknięciu okna limitu) liczy odrzucone raporty, `suppressed=<n>` powtórzenia z okna 60 s, `client_error=refused reason=bad_request cause=too_large|bad_type` odmowy 413/415. Klient wysyła najwyżej 10 raportów na załadowanie strony (limit samego reportera, bez własnej linii). `settings_db=dangling_active kind=<k>` to wskaźnik aktywnego promptu bez wersji (stan odczytu, nie wynik zapisu). `portal: chat_fake=refused` (atrapa czatu zażądana poza testami E2E) jest widoczne w `ssh ad-ops runs`. Linia `request_error` niesie `caller=owner|anon` (z ciasteczka sesji, bez otwierania bazy; brak ciasteczka to `anon`), a błąd poza żądaniem (`uncaughtException`, `unhandledRejection`; portal tylko je loguje, niczego nie kończy ani nie rzuca ponownie) to `request_error route=process path=uncaught|rejection digest=none tag=<w> | <Name CODE>`. Powtórzona ta sama linia najwyżej raz na 60 s na proces: reszta to ` suppressed=<n>` na następnej linii, a przy zamknięciu procesu zostaje `repeats=<n>` (ostatnie 256 różnych linii). Stan dedup i okien limitu żyje w `globalThis`, więc zrzut przy wyjściu obejmuje wszystkie moduły Next. Nie ma w liniach wiadomości, ciasteczka, URL-a ani adresu.
- Reinstalacja po tej zmianie obejmuje `ai-digest-run`, `ai-digest-portal.service` i `ad-ops-root` (instalator pokazuje je w `changed:`; czytniki `http=`/`unsupported` to `ad-ops-root` i `ai-digest-run`); do tego czasu `portal_ready=` w `status` nie istnieje, a verify drukuje notę „portal_ready missing” i kończy kodem bez zmian.
- `scripts/prod-verify.sh` przy włączonym, zdrowym portalu na właściwym tagu: `portal_ready=yes` kod 0. Zewnętrzne (kod 3 z linią `EXTERNAL: …` na stdout, bez cofania; popraw ręcznie `portal.env`, katalog stanu albo dysk; `prod-deploy.sh` przekazuje 3 dalej) jest tylko to, co jest na jawnej liście: nazwa zmiennej konfiguracji, `db=not_configured`, `db=busy`, `db=SQLITE_{CANTOPEN*,READONLY*,FULL,IOERR*,CORRUPT*,NOTADB,PERM}`, `db=E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,NOTDIR}`. Wszystko inne jest po stronie obrazu i daje kod 1 (ship wycofuje): `db=SQLITE_ERROR` i `db=MIGRATION_FAILED` (zła migracja), `db=ERR_*` (natywny moduł), `db=DB_TOO_NEW`, `db=other`, nieznany token. `portal_ready=unknown|unsupported` (trasa milczy albo jej nie ma) skrypt rozstrzyga przez git: `src/app/api/health/ready/route.ts` w `<sha>` jest, to kod 1; nie ma (stary obraz), to nota „readiness not available” i kod bez zmian; lokalne repo nie zna `<sha>` albo git zawodzi, to kod 5 „cannot tell” (`git fetch`, verify jeszcze raz; ship raportuje BLOCKED, nic nie cofa).
- Reguła czatu w `scripts/prod-verify.sh` (OB-149, tylko gdy trasa gotowości odpowiedziała `yes` albo `no`; wynik łączy się z tokenami gotowości: obraz przed zewnętrznym przed notą): klucze `portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`, `portal_share_db` z `ssh ad-ops status`. Brak któregokolwiek klucza (serwer przed reinstalacją `ad-ops-root`) to jedna nota `portal_chat keys missing (ad-ops-root not reinstalled yet); chat not checked` i kod bez zmian; `unknown` w kluczu (stary obraz) to nota. Kod 1 (cofnięcie): `portal_chat_bin=missing`, `portal_chat_reason=no_binary`, słowo bazy czatu lub podsumowań spoza listy cichej i zewnętrznej (`SQLITE_ERROR`, `MIGRATION_FAILED`, `ERR_*`, `other`). Kod 3 z linią `EXTERNAL:` (bez cofania): `portal_chat_reason=api_key` (`ANTHROPIC_API_KEY` w `portal.env`), `portal_chat=fake`, słowo bazy z tej samej jawnej listy zewnętrznej co `db=`. Cicho, kod 0: `disabled` z `no_token` (czat bez tokenu nigdy nie wycofuje wydania), `ok`, `absent`, `DB_TOO_OLD`. Nota i kod bez zmian: `portal_chat_reason=error`, `DB_TOO_NEW` (powstaje po cofnięciu poniżej toru magazynu; drugie cofnięcie nic by nie dało), każde inne słowo w trzech kluczach czatu.
- Magazyny w gotowości (portal-error-counting): ostatnie linie `/api/health/ready` to `chat_db=`, `share_db=`, `usage_db=`, `settings_db=`, potem `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` (audit-m3-fixes) i dalej `chat=`, `sources_channels=` (słowo `absent|ok version=<plik>/<tor>|<słowo błędu>`; `version=` pokazuje wersję pliku i długość toru obrazu, więc różnica to magazyn nowszy albo starszy od obrazu), a `usage_db=write_fault` oznacza, że zapis do `usage.db` zawiódł co najmniej trzy razy z rzędu: bramka puli czatu (czat, podsumowanie, podgląd) odmawia jak przy nieczytelnym magazynie (`unavailable`, linia `usage_db=error | UsageWriteClosed`, liczona w `faults=`) do 15 minut po ostatniej awarii, potem wywołania przechodzą (półotwarte) do pierwszego wyniku zapisu: sukces zeruje licznik, awaria zamyka pulę na nowo. Słowo `write_fault` zostaje, dopóki zapis nie uda się raz. `ssh ad-ops status` drukuje `portal_settings_db=` i `portal_usage_db=` (po `portal_share_db=`, przed `portal_landing=`; `unknown` bez kontenera lub gotowości). `scripts/prod-verify.sh` czyta oba klucze poza listą czatu: brak klucza (serwer przed reinstalacją) to nota, `write_fault` w `portal_usage_db` to kod 3 z `EXTERNAL:` (bez cofania), słowo błędu obrazu kod 1. Linia kontroli `run: mode=check` kończy się ` settings_db=<słowo> usage_db=<słowo>`, a powody `settings-db` i `usage-db` (alarm, nie doradczy; od tej zmiany także `usage_db=DB_TOO_NEW`) dodaje każde słowo poza `ok`, `absent`, `DB_TOO_OLD` i `unknown` (stary obraz bez linii); `write_fault` jest powodem `usage-db`.
- Magazyny M-3 w gotowości (audit-m3-fixes, OB-347, OB-359): `/api/health/ready` drukuje jeszcze `plan_db=`, `guests_db=`, `newsletter_db=` i `editions_db=` (to samo słowo co `chat_db=`; wersja pliku inna niż tor obrazu to `DB_TOO_NEW` albo `DB_TOO_OLD`), `ssh ad-ops status` `portal_plan_db=`, `portal_guests_db=`, `portal_newsletter_db=`, `portal_editions_db=` (`unknown` bez gotowości; po reinstalacji `ad-ops-root`), a `scripts/prod-verify.sh` czyta je jako jedną grupę (brak kluczy: jedna nota, `DB_TOO_NEW` nota, słowo błędu obrazu kod 1, słowa systemu plików kod 3). Kontrola drukuje osobną linię `run: mode=check plan_db=<słowo> guests_db=<słowo> newsletter_db=<słowo> editions_db=<słowo>` (obok niezmienionej linii z `engine_db=`/`usage_db=`) i alarmuje powodami `plan-db`, `guests-db`, `newsletter-db`, `editions-db` dla każdego słowa poza `ok`, `absent`, `unknown`, `DB_TOO_OLD`. Stemple `/opt/ai-digest/guests-configured` i `newsletter-configured` zapisuje kontrola przy słowie `ok`; `absent` po stemplu to powód `guests-lost` / `newsletter-lost` (magazyn zniknął; `unknown` nie zmienia stempla). Po świadomym skasowaniu `guests.db` lub `newsletter.db` właściciel usuwa odpowiedni stempel, inaczej kontrola alarmuje. Plan i wydania nie mają powodu „lost”: plik powstaje przy pierwszym zapisie, więc samo `absent` jest normalne.
- Magazyn kontaktów demo w kontroli (audit-165-newsletter-demo-fixes, OB-436): `/api/health/ready` drukuje `demo_db=` (to samo słowo co `chat_db=`), `ssh ad-ops status` `portal_demo_db=` tuż przed `portal_landing=` (`unknown` bez gotowości; po reinstalacji `ad-ops-root`), a `scripts/prod-verify.sh` czyta go jako osobną grupę po magazynach M-3 (brak klucza: osobna nota `portal_demo_db missing … demo store not checked`, `DB_TOO_NEW` nota, słowo błędu obrazu kod 1, słowa systemu plików kod 3 z `EXTERNAL:`). Kontrola drukuje osobną linię `run: mode=check demo_db=<słowo>` zaraz po czteropolowej linii M-3 (która zostaje bez zmian; bez gotowości linii nie ma) i alarmuje powodem `demo-db` dla każdego słowa poza `ok`, `absent`, `unknown`, `DB_TOO_OLD` (mail kontroli dopisuje zdanie z `CHECK_SENTENCE["demo-db"]`). Stempel `/opt/ai-digest/demo-configured` zapisuje kontrola przy słowie `ok` (pierwsza po pierwszej prośbie o link demo); `absent` po stemplu to powód `demo-lost` (magazyn zniknął; `unknown` nie zmienia stempla). Po świadomym skasowaniu `demo.db` właściciel usuwa stempel `/opt/ai-digest/demo-configured`, inaczej kontrola alarmuje. Właściciel widzi stan „Silnik pracuje” / „Niedostępne” kafla „Demo: nowych w 7 dni” i sekcji „Kontakty demo” także w dzienniku: `portal: demo_db=busy|unavailable` (bez adresu; `unavailable` liczy się w `faults=`, `busy` jest stanem).
- Słowa dziennika drzwi i logowania (audit-m3-fixes): `newsletter_db=busy` (zajęty magazyn to stan, nie błąd), `newsletter_confirm|unsubscribe=busy|unknown reason=no_store|failed reason=no_root`, `newsletter_signup=failed[ smtp=<kod>] stage=<mail|rcpt|data|auth|conn|other> | Nazwa KOD` (tylko odmowa `RCPT TO` 550–554 to `rejected`; błąd nadawcy, DATA, uwierzytelnienia lub połączenia to `failed`), `guests_db=error op=<session|confirm|link|logout> | Nazwa KOD` (błąd magazynu gości; słowa `login_*` właściciela zostają dla jego magazynu), `plan_db=unparsed source=<s>` (zdarzenie limitu bez użytecznego okna; raz na wiązanie), `plan_db=<busy|unavailable> | KOD` (odczyt kafla planu) oraz koniec tury czatu `cause=stop_<max_tokens|model_context_window_exceeded|refusal>|empty|max_output_tokens`. Nocna linia `summarise:` kończy się ` plan=<n|record_failed> plan_events=<n> plan_unparsed=<n>` (informacyjnie).
- Adres serwowany (audit-batch-2026-12, OB-416): `portal_url=mismatch` w kontroli 09:15 znaczy, że host `PORTAL_PUBLIC_URL` z `portal.env` nie jest żadną domeną z pierwszej linii `/etc/caddy/sites/ai-digest-portal.caddy` (przy `{$AI_DIGEST_PORTAL_DOMAIN}` z drop-inu `/etc/systemd/system/caddy.service.d/ai-digest-portal.conf`), więc formularze, potwierdzenia i link wypisu z maila listy nie działają: popraw `PORTAL_PUBLIC_URL` i zrestartuj portal. Cztery słowa: `ok`, `mismatch` (jedyny alarm, powód `portal-url`), `unknown` (z `cause=site_file|dropin|exec|parse`: nota, nigdy alarm; ścieżek serwera ten przebieg nie obserwował, więc zła ścieżka widać w `ssh ad-ops runs` jako `cause=`), `not-enabled`.
- Reguła strony `/` w `scripts/prod-verify.sh` (OB-215, po regule gotowości): `ssh ad-ops status` drukuje `portal_landing=ok|predates|status_<n>|no_marker|shared_cache|unknown` jako ostatni klucz portalu (`ad-ops-root` liczy je tylko przy gotowości `yes` albo `no`, inaczej `unknown`; `predates` = słowo błędu przy obrazie, którego `.next/server/app/landing.html` nie niesie igły, czyli obraz sprzed prerenderowanego landingu: nota, nigdy cofnięcie; ten sam tekst JS, bajt w bajt, czyta codzienna kontrola, linia `run: mode=check portal_landing=`, § 15). Słowo liczy się wewnątrz kontenera stałym tekstem JS (`docker exec … node -e`, `timeout 15`, `AbortSignal.timeout(10000)`, loopback, bez ciasteczka, `redirect: manual`): `ok` to 200, nagłówek `Cache-Control` z `private` i `no-store`, bez `public` i `s-maxage`, a każde `max-age` równe 0 (Next podaje własną wartość `private, no-cache, no-store, max-age=0, must-revalidate`, więc reguła jest na tokenach), oraz igła landingu `<a class="login" href="/login"><span>Zaloguj</span>` w treści; `shared_cache` to zły nagłówek, `no_marker` brak igły, `status_<n>` inny status. Na zewnątrz wychodzi tylko słowo (skrypt sprawdza je regexem, inaczej `unknown`: brak kontenera, timeout, błąd, śmieci). Brak linii (serwer przed reinstalacją `ad-ops-root`) to nota `portal_landing missing …`, `unknown` to nota `portal_landing=unknown (landing not checked)`; w obu przypadkach kod bez zmian. Słowo błędu daje kod 1 (cofnięcie) tylko wtedy, gdy `<sha>` niesie sprawdzenie landingu: `git show <sha>:src/app/landing/landing-header.tsx` ma `className="login" href="/login"` i `<sha>:src/proxy.ts` ma `private, no-store` (`PROD_VERIFY_GIT`); starszy obraz (np. cel cofnięcia sprzed landingu Signal, którego `/` to 307 na `/login`) daje notę `predates the landing check` i kod bez zmian; lokalne repo nie zna `<sha>` to kod 5. Reinstalacja `deploy/` (`ad-ops-root`) po wdrożeniu włącza słowo; do tego czasu verify drukuje notę.

### Goście (guest-access)

- Gość to osoba zaproszona przez właściciela na `/guests` (strona tylko dla właściciela, link „Goście” w menu): czyta materiały, nie widzi czatu, źródeł, ustawień ani przeglądu. Stan trzyma osobny plik `data/guests.db` (własny tor `guests-migrations`, tworzony przez pierwszy zapis, poprzedni obraz go nie otwiera; limit 10 gości, zaproszenie ważne 7 dni).
- Dwa ciasteczka: `ai_digest_session` (właściciel; `__Host-` za HTTPS) i `ai_digest_guest` (gość). Przy obu właściciel wygrywa. Gość na stronie właściciela jest przekierowany na `/items` (strona i akcja) albo dostaje 403 (trasa API); ta sama logika siedzi w `src/proxy.ts` i w każdej stronie, akcji i trasie (`src/app/role-guard-scan.test.ts` pilnuje, że nowe wejście ma strażnika).
- Linie `portal:` (stałe słowa, nigdy adres ani id): `login_link result=<słowo> role=<owner|guest|none>`, `login_confirm result=<słowo> role=<…>` (` role=` tylko na ścieżce z adresem i gościa; pusty adres to dotychczasowa linia właściciela), `guest_admin=<invite|reinvite|disable|enable|remove> result=<ok|sent|failed|refused|cap|busy>[ reason=<słowo>][ smtp=<kod>]`, `caller=guest` na `request_error` i `client_error` (zlicza się do `portal_errors` tylko po stronie serwera). `ssh ad-ops runs` pokazuje `guest_admin=` po reinstalacji `deploy/` (`ad-ops-root`).
- Awaryjnie bez portalu: polecenie `guests list | invite | reinvite | disable | enable | remove` z obrazu silnika (jak `build-digest` w § 8: `docker run --rm --env-file /opt/ai-digest/portal.env -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" guests invite <adres>`; `SHA` jak w tamtym przykładzie). `disable`, `enable`, `remove` i `list` nie potrzebują poczty; `invite` i `reinvite` potrzebują `PORTAL_PUBLIC_URL` i zmiennych SMTP, które daje `portal.env` (nie `secrets.env`). Jedyne polecenie, które drukuje adres, to `list`, na stdout operatora.

### Zapis na newsletter (newsletter-signup)

- Publiczne drzwi: formularz na stronie `/` (wizytówka) wysyła `POST /api/newsletter/subscribe` (JSON, limit rozmiaru ciała, nagłówek `Origin` musi równać się `PORTAL_PUBLIC_URL`, ukryte pole `website` to pułapka sprawdzana przed `Origin`: wypełnione daje 202 i nic nie zapisuje, także przy obcym `Origin`; zgoda wymagana). Poprawny adres zawsze dostaje `202 {}`, jakikolwiek jest jego stan. Mail z potwierdzeniem idzie po odpowiedzi (`after()`) tym samym transportem SMTP co logowanie (zmienne `SMTP_*`/`MAIL_FROM` z `portal.env`), więc brak `PORTAL_PUBLIC_URL` to 503 na zapisie. Przycisk w mailu otwiera stronę `GET /newsletter/confirm` albo `/newsletter/unsubscribe`, która dopiero przyciskiem wysyła `POST /api/newsletter/confirm|unsubscribe` (skaner poczty otwierający link niczego nie zmienia); odpowiedź to 303 na stronę z `?state=`.
- Otwarte ścieżki to dokładnie sześć par (`newsletterOpen` w `src/core/portal/gate.ts`): trzy `POST` i trzy `GET|HEAD` (strony `/newsletter/confirm|unsubscribe` oraz `GET|HEAD /api/newsletter/unsubscribe`, który tylko przekierowuje 303 na stronę potwierdzenia, bez magazynu i bez dziennika; jednoklikowy `POST /api/newsletter/unsubscribe?token=` z `List-Unsubscribe=One-Click` (RFC 8058) odpowiada 200 (503 przy `busy|failed` magazynu, żeby dostawca mógł ponowić) i jest celem nagłówka `List-Unsubscribe` maila listy); każda inna metoda i każdy sąsiad zostają za sesją. Obie strony dostają od `src/proxy.ts` nagłówki `Cache-Control: private, no-store` i `Referrer-Policy: no-referrer`, dla każdego wołającego (token w adresie nie trafia do pośrednich pamięci ani w `Referer`). Caddy ma przekazywać `Origin` bez zmian (sprawdzenie przy pierwszym zapisie, wiersz 6.12 planu).
- Limity: 50 potwierdzonych (`SUBSCRIBER_CAP`), 50 oczekujących, 1 mail z potwierdzeniem na adres na 24 h i 20 na dobę łącznie, 10 zapisów na 10 minut na proces (60 nieznanych albo wygasłych tokenów potwierdzenia i wypisu; ważny token nigdy nie dostaje odmowy, wypis zawsze działa); potwierdzenie ważne 7 dni. Stan trzyma osobny plik `data/newsletter.db` (własny tor `newsletter-migrations`, tworzony przez pierwszy zapis, poprzedni obraz go nie otwiera; token potwierdzenia tylko jako skrót, token wypisu jawny w wierszu).
- Linie `portal:` (stałe słowa i liczby, nigdy adres): `newsletter_signup=<accepted|refused|capped|failed|rejected|unavailable>[ reason=<bad_type|too_large|bad_body|origin|consent|invalid|bot|window|global|quiet|store|config>][ smtp=<kod>][ stage=<mail|rcpt|data|auth|conn|other> | Nazwa KOD]` (`stage=` tylko przy `failed`; `rejected` = serwer pocztowy odrzucił adres odbiorcy, nie awaria, bo odbiorcę wybiera odwiedzający; `failed` = transport, logowanie, połączenie), `newsletter_confirm=<ok|expired|unknown|full|busy|failed|refused…>`, `newsletter_unsubscribe=<ok|expired|unknown|full|busy|failed|refused…>`, `newsletter_admin=remove result=<ok|not_found|invalid|busy|failed>` (usunięcie z `/settings`, sekcja 07), `newsletter_db=<error | Nazwa KOD|busy|unavailable>`. Do dziennego licznika `faults=` wchodzą `newsletter_db=error`, `newsletter_db=unavailable`, `newsletter_signup=failed`, `newsletter_confirm|unsubscribe=failed` i `newsletter_admin=remove result=failed` (nigdy `rejected` ani `busy`; jeden błąd magazynu na drzwiach to dwie linie, `newsletter_db=error` i `=failed`; `newsletter_unsubscribe=failed` liczy się też do `door_failed=`; wiersze szwu w `src/core/portal/journal-seam.test.ts`). `ssh ad-ops runs` pokazuje te pięć słów po reinstalacji `deploy/` (`ad-ops-root`).
- Wysyłkę listy czyta ten sam `portal.env` (nazwy `SMTP_*`, `MAIL_FROM`, `PORTAL_PUBLIC_URL`; § 15). Awaryjnie bez portalu: `docker run --rm --env-file /opt/ai-digest/portal.env -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" newsletter counts | remove <adres> | prune | send` (jak `guests` wyżej). Drukuje liczby i stałe słowa, nigdy adres; brak pliku to `store=absent`.
- Odwołanie obrazu: poprzedni obraz nie zna `newsletter.db` i go nie otwiera; strony i trasy zapisu znikają razem z obrazem, plik zostaje.

### Prośba o dostęp do testów (tester-request-form)

- Publiczne drzwi: drugi formularz na wizytówce `/` (blok beta, `tester-form.tsx`) wysyła JSON na `POST /api/tester-request` (jedna dokładna para w `testerRequestOpen` w `src/core/portal/gate.ts`; każdy sąsiad i inna metoda zostają za bramką). Drzwi `src/core/tester/door.ts` wysyłają synchronicznie jeden mail do stałej skrzynki właściciela (`TESTER_INBOX` w `src/core/mail/tester-mail.ts`, nie konfiguracja) z `Reply-To` nadawcy przez ten sam transport SMTP co `send`; adres i notatka nie trafiają do żadnej linii dziennika.
- Limit: 5 przyjętych próśb na 60 minut na proces (`windowAllows("tester", …)` w `src/core/portal/public-form.ts`; odmowa nie liczy się do okna), notatka do `NOTE_MAX` znaków.
- Linie `portal:` (stałe słowa): `tester_request=<accepted|refused|capped|failed|uncertain|unavailable>[ reason=<bad_type|too_large|bad_body|config|origin|bot|consent|invalid|note|window>][ smtp=<kod>][ stage=<mail|rcpt|data|auth|conn|other> | Nazwa KOD]` (`failed` = pewna porażka, odpowiedź 502; `uncertain` = zgubiona odpowiedź serwera, odpowiedź 202). Do dziennego licznika `faults=` wchodzą `tester_request=failed` i `tester_request=uncertain` (nie `refused`, `capped`, `unavailable`; wiersze szwu w `src/core/portal/journal-seam.test.ts`). `ssh ad-ops runs` pokazuje to słowo po reinstalacji `deploy/` (`ad-ops-root`).

### Konto demo (demo-account)

- Demo to wejście dla potencjalnego klienta: blok „Wypróbuj demo” na wizytówce `/` wysyła `POST /api/demo/request` (JSON z adresem i zgodą; jedna dokładna para `demoRequestOpen` w `src/core/portal/gate.ts`, `GET|HEAD` mówi tylko, czy drzwi są otwarte). Link z maila (15 minut) otwiera sesję na 7 dni z własnym ciasteczkiem `ai_digest_demo` (`__Host-` za HTTPS). Demo widzi panel, materiały, źródła, ustawienia i gości z redakcją po stronie serwera (bez adresów, kwot USD i treści promptów), nic nie zmienia i ma jeden przycisk w pasku: próbkę ostatniego wysłanego wydania na swój potwierdzony adres. Właściciel widzi kontakty w „Kontakty demo” pod `/guests` i kafel „Demo: N nowych w 7 dni” na „Przeglądzie”.
- **Drzwi są domyślnie zamknięte.** Otwiera je właściciel, w tej kolejności: (1) przyjmij albo popraw tekst zgody i opisu przetwarzania w `src/lib/demo-request.ts` (zgoda na kontakt, 12 miesięcy od ostatniego wejścia, usunięcie na prośbę; to sformułowanie prawne należy do właściciela), (2) po wdrożeniu i reinstalacji `deploy/` dopisz `PORTAL_DEMO=1` do `/opt/ai-digest/portal.env` (nigdy do `secrets.env`) i zrestartuj portal (`systemctl restart ai-digest-portal`), (3) dowód: `/api/health/ready` kończy się linią `demo=enabled`, a pierwsze prawdziwe wejście pojawia się w „Kontakty demo”. Zamknięcie: usuń zmienną i zrestartuj; istniejące sesje demo działają dalej do wygaśnięcia (7 dni), nowe prośby dostają 404, blok znika z wizytówki.
- Limity: 3 linki na adres i 10 łącznie na dobę (`DEMO_LINK_LIMITS`), 1 próbka na adres i 5 łącznie na dobę (`DEMO_SAMPLE_LIMITS`), 10 próśb na 10 minut na proces; odmowa mówi tylko „Demo chwilowo pełne, spróbuj jutro” i nie zapisuje kontaktu. Pewna porażka wysyłki próbki nie zużywa limitu, zgubiona odpowiedź serwera zużywa. Stan trzyma osobny plik `data/demo.db` (własny tor `demo-migrations`, tworzony przez pierwszą prośbę o link, poprzedni obraz go nie otwiera).
- Retencja: krok `demo-prune` dziennego przebiegu (`demo prune`; kontakty bez wejścia po 7 dniach, kontakty po 12 miesiącach od ostatniego wejścia, zużyte tokeny, wygasłe sesje, stare wiersze limitów). Dowód po reinstalacji `deploy/`: następny dzienny przebieg drukuje `demo: prune deleted=… contacts=…` albo `demo: prune store=absent`; kod inny niż 0 to ostrzeżenie `demo-prune` (advisory, znak życia dziennego i tak zapisany).
- Linie `portal:` (stałe słowa, nigdy adres): `demo_request=<accepted|refused|capped|failed|rejected|unavailable>…`, `demo_sample=<sent|refused|capped|failed|uncertain|busy|none>[ reason=<słowo>][ smtp=<kod>][ stage=<…> | Nazwa KOD]`, `demo_admin=remove result=<ok|not_found|invalid|busy|failed>`, `demo_db=<error[ op=<session|confirm|logout>] | Nazwa KOD|busy>`; gotowość drukuje `demo_db=` (jak `guests_db=`) i jako ostatnią `demo=enabled|disabled` (informacyjne, nigdy część `ready=`). Do dziennego `faults=` wchodzą `demo_request=failed`, `demo_sample=failed|uncertain`, `demo_admin=remove result=failed` i `demo_db=error|unavailable` (nie `rejected`, `capped`, `none`); `origin_mismatch=` liczy `demo_request=refused reason=origin cause=mismatch`. `ssh ad-ops runs` pokazuje cztery słowa po reinstalacji `deploy/` (`ad-ops-root`).
- Awaryjnie bez portalu: `docker run --rm --env-file /opt/ai-digest/portal.env -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" demo counts | list | remove <adres> | prune` (jak `guests` wyżej). Drukuje liczby i stałe słowa; jedyne polecenie z adresem to `list`, na stdout operatora.
- Kopia: `demo.db` **nie wchodzi** do migawki ani do `SHA256SUMS` (zestaw plików zamrożony w `run-backup.test.ts`; decyzja właściciela D16). Utrata pliku kasuje kontakty i sesje demo; nikt nie traci danych, które istnieją gdzie indziej. Gdy właściciel zechce kopii: osobna flaga, poszerzenie wyrażeń `SNAP_FILE_RE`/`SUMS_LINE_RE` i nowa kopia skryptu pobierania na urządzeniu domowym w jednym posiedzeniu (`context/changes/demo-account/follow-ups/review-fixes.md`).
- Odwołanie obrazu: poprzedni obraz nie zna `demo.db` ani ciasteczka demo (sesja demo to dla niego brak sesji), trasa `/api/demo/request` znika razem z obrazem, plik zostaje.

### Uwagi i odwołanie

- Wyłączony portal przechodzi `scripts/prod-verify.sh` z notą na stderr; włączony, ale niezdrowy po deployu, kończy verify kodem 1 i ship wycofuje także silnik do `prev_sha` (silnik biegnie z harmonogramu niezależnie; `systemctl disable --now ai-digest-portal.service` rozdziela te dwie rzeczy).
- Deploy restartuje portal tylko w stanie `active`. Portal włączony, ale `failed` (np. po wyczerpaniu `StartLimitBurst`), deploy pomija, a verify go odrzuca: przed kolejnym deployem `systemctl reset-failed ai-digest-portal.service && systemctl restart ai-digest-portal.service` albo `systemctl disable --now ai-digest-portal.service`.
- Od S-01 każda trasa poza `/login` i `/api/health` wymaga sesji; `/api/health` na loopbacku nie wymaga logowania, a publicznie jest zamknięty w Caddy.
- Odwołanie obrazu: `portal.db` jest jednorazowa i poza nocną kopią (§ 17); starszy obraz (`bd96735`) startuje z nowymi flagami (nieznany plik env i katalog stanu ignoruje), a po powrocie na nowszy obraz kody i sesje z `portal.db` nadal działają.
- Odwołanie, wariant A (współdzielony Caddy): `systemctl disable --now ai-digest-portal.service`, `rm /opt/ai-digest/portal.env` (cicha ścieżka wycofania: kontrola alarmuje `portal=not-enabled after-setup`, dopóki plik leży przy wyłączonej jednostce), `rm /etc/caddy/sites/ai-digest-portal.caddy`, `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`, `systemctl reload caddy`; zapory i Caddy nie ruszasz, bo obsługują inne strony.
- Odwołanie, wariant B (Caddy tylko dla portalu): `systemctl disable --now ai-digest-portal.service`, `rm /opt/ai-digest/portal.env` (cicha ścieżka wycofania: kontrola alarmuje `portal=not-enabled after-setup`, dopóki plik leży przy wyłączonej jednostce), `ufw delete allow 80/tcp`, `ufw delete allow 443/tcp`, `systemctl disable --now caddy`.

## 17. Kopia bazy poza serwerem (M-2 F-02)

Cel: baza (`data/ai-digest.db`), `sources.yaml` i `digest/` mają regularną kopię poza serwerem z udowodnionym odtworzeniem. `data/runs.db` (historia przebiegów dla pulpitu portalu, S-02) nie wchodzi do migawki: jest jednorazowa jak `portal.db` i po odtworzeniu zaczyna od zera. Kopię robi nocny timer na serwerze (03:30 Warsaw, 7 ostatnich migawek w `/opt/ai-digest/backups`), a pobiera ją całodobowe urządzenie domowe (to samo, które jest pośrednikiem z § 14) przez tailnet o 04:15, trzyma 30 ostatnich i potwierdza odbiór. Odwrócenie decyzji: gdy urządzenie domowe przestanie być dostępne lub baza przekroczy 50 MB, cel kopii zmienia się w osobnej zmianie.

Migawka `ai-digest-<YYYYMMDDTHHMMSSZ>/` ma układ `AI_DIGEST_ROOT`: `data/ai-digest.db` (jeden plik, bez `-wal`/`-shm`), opcjonalnie `data/chat.db`, `data/share.db` i `data/settings.db` i `data/usage.db` (tylko gdy plik istnieje; `usage.db` dodatkowo tylko gdy proces kopii ma `AI_DIGEST_BACKUP_USAGE=1`, patrz niżej; w `meta` `usage_user_version=<n>` i `usage_calls=<liczba wywołań>`, albo `usage_db=not_requested` gdy plik jest, a flagi brak, albo `usage_db=absent`; w `meta` `settings_user_version=<n>` i `settings_versions=<liczba wersji promptów>` albo `settings_db=absent`), `sources.yaml`, `digest/<tydzień>.md`, `meta` (nazwa, czas, `user_version`, liczniki tabel) i `SHA256SUMS`. Silnik (`pnpm run backup`, na serwerze `ai-digest-run backup`) czyta bazę tylko do odczytu, nie potrzebuje sekretu ani sieci; wrapper publikuje migawkę jako root (`root:ad-backup`, 0750/0640), sprawdza sumy i przycina do 7.

`data/newsletter-sends.db` (księga wysłanych maili listy, `newsletter-delivery`) nie wchodzi do migawki z założenia: to stan jednej wysyłki, a po odtworzeniu z kopii wydanie starsze niż 36 h i tak jest pomijane (`stale`); świeże wydanie po odtworzeniu mogłoby dostać listę drugi raz, dlatego odtworzenie z kopii w oknie 36 h po wydaniu trzeba odnotować i nie startować jednostki ręcznie. `data/editions.db` i pliki `digest/<etykieta>.md` wydań nie wchodzą do migawki z założenia (`two-weekly-editions`): plik tygodnia `digest/<tydzień>.md` zbiera wszystkie pozycje tygodnia (bez wydania wtorkowego jest identyczny z piątkowym) i go kopiujemy, a po odtworzeniu bez `editions.db` tygodnie są tygodniami dawnego typu (reguła 4). `data/guests.db` (goście, `guest-access`) i `data/newsletter.db` (zapisy na newsletter) wchodzą do migawki wyłącznie na prośbę właściciela (opt-in `AI_DIGEST_BACKUP_PEOPLE=1`, niżej). Bez pliku zgody nazwy plików migawki i `SHA256SUMS` są dokładnie takie jak dotąd (stare wyrażenia wydawcy i skryptu pobierania je przyjmują); `meta` dostaje tylko linie `guests_db=not_requested`/`newsletter_db=not_requested` gdy plik jest, albo `_db=absent` (nic ich nie parsuje). Z flagą `meta` ma `guests_user_version=<n>` i `guests_guests=<liczba>` oraz `newsletter_user_version=<n>` i `newsletter_subscribers=<liczba>` (tylko liczby, nigdy adres). Dowolny opcjonalny magazyn (chat, share, settings, usage, guests, newsletter) nowszy niż tor obrazu jest pomijany ze słowem `<nazwa>_db=too_new` w `meta` zamiast zepsucia całej migawki (obraz starszy po odwołaniu nadal robi kopię reszty); polecenie drukuje wtedy `backup: skipped=<nazwy> reason=too_new`, a wrapper po publikacji i stemplu kończy linią `run: mode=backup skipped=<nazwy> reason=too_new alert=yes` z kodem 2 (mail alarmu, powód `backup-too-new` w zapisie przebiegu), więc pominięty magazyn nigdy nie znika z kopii po cichu. `runs.db`, `portal.db`, `plan.db` i `editions.db` zostają poza kopią z założenia. Odtworzenie zostawia istniejący `data/` w `data.broken-*`; jeśli nie ma w migawce `guests.db`/`newsletter.db`, a w `data.broken-*` są, skopiuj je z powrotem ręcznie.

Kopia ludzi (`newsletter-signup`, opt-in): wrapper przekazuje `-e AI_DIGEST_BACKUP_PEOPLE=1` wyłącznie krokowi `backup` i tylko gdy istnieje plik zgody właściciela `/opt/ai-digest/backup-people` (zwykły plik, własność roota, bez bitów grupy i innych, nie dowiązanie; treść pusta jest bez znaczenia). Wrapper drukuje `run: mode=backup people=<enabled|disabled|invalid>`, a `ssh ad-ops status` pokazuje `backup_people=` (to samo słowo, z `ad-ops-root`). `SNAP_FILE_RE` i `SUMS_LINE_RE` wrappera oraz skryptu `ai-digest-pull.sh` przepuszczają `guests|newsletter`. Kolejność jest obowiązkowa, bo stary skrypt na urządzeniu domowym odrzuca migawkę z nowymi nazwami (alarm kopii, bez utraty danych): najpierw reinstalacja `deploy/` (`scripts/prod-reinstall-local.sh <sha>`) i skopiowanie skryptu na urządzenie domowe, dopiero potem plik zgody (kroki właściciela niżej).

Zasady: kopie na serwerze i na urządzeniu domowym są tylko do odczytu dla konta pobierającego; konto `ad-backup` nie ma sudo, dockera ani sekretu, a jego klucz działa tylko z urządzenia domowego (`from=`). Żaden adres, nazwa hosta ani domena nie trafia do repozytorium: poniżej są symbole `<IP urządzenia domowego w tailnecie>`, `<host>.<tailnet>.ts.net`, `<użytkownik>`. Kroki z rootem wykonuje maintainer; agent ich nie uruchamia.

Do kroku 8 kopia jest nieaktywna: zmergowana zmiana niczego nie włącza, a kontrola drukuje `run: mode=check backup=not-enabled` bez alarmu. Dlatego kolejne etapy portalu zapisujące do bazy (S-04, S-06) nie startują przed zakończeniem kroków 1–10.

### 1. Wdrożenie

`scripts/prod-verify.sh <sha merge'a>` kończy się kodem 0 (obraz musi znać polecenie `backup`).

### 2. Reinstalacja `deploy/`

W oknie z § 15 (od soboty do środy, po 09:00, nigdy w piątek 05:00–09:15) skopiuj `deploy/` i uruchom instalator jak w § 15:

```bash
# serwer, jako root: żadna jednostka nie biegnie
systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service ai-digest-backup.service
# Mac, w świeżym checkoucie main
git checkout main && git pull
rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/
# serwer, jako root
bash /root/ai-digest-deploy/ops/install-ops.sh   # `changed:` dla ai-digest-run, obu jednostek kopii, ad-backup, 63-ai-digest-backup.conf; na końcu `done`
systemctl list-timers 'ai-digest-*'              # stare timery nadal włączone, ai-digest-backup.timer nie
```

Instalator tworzy konto `ad-backup` (bez sudo, bez grupy `docker`), `/opt/ai-digest/backups` (`root:ad-backup`, 0750), `/var/lib/ad-backup` i pusty `authorized_keys`; niczego nie włącza.

Kopia `usage.db` (usage-metering, opt-in): nowy `ai-digest-run` przekazuje `-e AI_DIGEST_BACKUP_USAGE=1` wyłącznie krokowi `backup`, a silnik dołącza `data/usage.db` do migawki tylko z tą flagą. Dopóki zainstalowany jest stary wrapper, flagi nie ma: migawka nie zawiera `usage.db` (`meta`: `usage_db=not_requested`) i przechodzi przez stare `SNAP_FILE_RE`/`SUMS_LINE_RE` oraz stary skrypt na urządzeniu domowym, więc obraz z tą zmianą można wdrożyć przed reinstalacją, bez terminu. Reinstalację `deploy/` i skopiowanie `ai-digest-pull.sh` na urządzenie domowe zrób w jednym posiedzeniu: nowy wydawca przepuszcza `usage` w obu wyrażeniach, a stary skrypt pobierania odrzuca migawkę z `data/usage.db` (alarm kopii, bez utraty danych; plik na żywo zostaje). Przypadek stempla pobrania: gdy urządzenie domowe odrzuci migawkę, nie wysyła `ack` i nie odnawia `last-pull`, a dzienny przebieg alarmuje powodem `pull-stamp` po 30 godzinach (kontrola po 72); po skopiowaniu nowego skryptu następne pobranie przyjmuje migawkę i stempel się odnawia. Odtworzenie: `usage.db` kopiuje się jak `chat.db` (usuń najpierw `usage.db-wal` i `usage.db-shm`); migawka bez niego znaczy `usage_db=not_requested` albo `absent`, a licznik zużycia zaczyna od zera.

### 3. Tailscale ACL

W panelu Tailscale: urządzenie domowe może łączyć się z serwerem tylko na jego adres w tailnecie, port 22. Dowód: z innego urządzenia w tailnecie `ssh ad-backup@<host>.<tailnet>.ts.net` jest odrzucone (brak klucza w `authorized_keys`, a ACL nie przepuszcza).

### 4. Urządzenie domowe

```bash
# urządzenie domowe, jako zwykły użytkownik <użytkownik> (nie root)
df -h ~                                          # miejsce na 30 migawek (baza x 30)
ssh-keygen -t ed25519 -f ~/.ssh/ai-digest-backup -C ai-digest-backup   # klucz tylko do tej usługi
cat >> ~/.ssh/config <<'EOT'
Host ai-digest-backup
    HostName <host>.<tailnet>.ts.net
    User ad-backup
    IdentityFile ~/.ssh/ai-digest-backup
    IdentitiesOnly yes
    StrictHostKeyChecking yes
EOT
# klucz hosta serwera: odcisk porównaj z serwerem (`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`), potem wpisz
ssh-keyscan -t ed25519 <host>.<tailnet>.ts.net >> ~/.ssh/known_hosts
# skrypt i jednostki z deploy/home/ (rsync z Maca albo scp)
install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh
mkdir -p ~/.config/systemd/user
cp ai-digest-pull.service ai-digest-pull.timer ~/.config/systemd/user/
systemctl --user daemon-reload
loginctl enable-linger <użytkownik>              # jednostki użytkownika biegną bez zalogowanej sesji (jednorazowo, sudo)
```

Jednostki to jednostki użytkownika (`%h` w `ExecStart` to katalog domowy tego użytkownika). Wiersze `After=`/`Wants=` na `network-online.target` i `tailscaled.service` w trybie użytkownika nie porządkują startu; przy braku sieci skrypt kończy się kodem 3, a `Persistent=true` i następna noc ponawiają próbę. Kopie lądują w `~/ai-digest-backups` (inny katalog: `AI_DIGEST_PULL_DIR` w drop-inie jednostki).

### 5. Klucz urządzenia na serwerze

Klucz publiczny z kroku 4 (`cat ~/.ssh/ai-digest-backup.pub` na urządzeniu domowym) wklej na serwerze, jako root, jedną linią z ograniczeniami:

```bash
# serwer, jako root; wartości w <> uzupełnij
printf '%s\n' 'restrict,command="/usr/local/sbin/ad-backup",from="<IP urządzenia domowego w tailnecie>" <klucz publiczny>' \
  >> ~ad-backup/.ssh/authorized_keys
```

### 6. Pierwsza kopia ręcznie

```bash
# serwer, jako root
systemctl start ai-digest-backup.service
journalctl -u ai-digest-backup.service --since today --no-pager   # `backup: name=… integrity=ok`, `run: mode=backup published=<nazwa> kept=1`
ls -l /opt/ai-digest/last-backup-ok                               # root, 600, dzisiaj
```

### 7. Pierwsze pobranie ręcznie

```bash
# urządzenie domowe
~/ai-digest-pull.sh        # `pull: name=<nazwa> verified`, `pull: held=1 new=1 pruned=0 acked=<nazwa>`
# serwer
ls -l /var/lib/ad-backup/last-pull                                # świeży stempel
```

### 8. Włączenie timerów

Kroki 6–8 wykonaj za jednym razem, nigdy przez piątek 05:00–09:15: kroki 6 i 7 zapisują stemple, które uzbrajają alarm `backup=not-enabled after-setup`, zanim krok 8 włączy timer.

```bash
# serwer, jako root
systemctl enable --now ai-digest-backup.timer
# urządzenie domowe
systemctl --user enable --now ai-digest-pull.timer
```

Dopóki timer kopii nie jest włączony, kontrola drukuje `backup=not-enabled` (bez alarmu), a gdy stempel już istnieje, `backup=not-enabled after-setup` z kodem co najmniej 1.

Od tej chwili codzienna kontrola (`ai-digest-check.service`) liczy kopię: linie `run: mode=check timer=ai-digest-backup.timer enabled=enabled active=active`, `backup_ok=<h>h` (alarm powyżej 48 h) i `pull_ok=<h>h` (alarm powyżej 72 h); dzienny przebieg sprawdza ten sam stempel pobrania już przy 30 h (powód `pull-stamp`), a stempel kopii `last-backup-ok` także przy 30 h (linia `run: mode=daily backup_ok=<N>h`, powód `backup-stamp`, doradczy). Przy świeżej konfiguracji z urządzeniem domowym, którego pobranie biegnie po 05:00 czasu warszawskiego (np. urządzenie w UTC: 05:15 zimą), pierwszy dzienny przebieg po konfiguracji może raz wypisać `pull_ok=missing` i wysłać mail; produkcja jest już po konfiguracji, więc dotyczy to tylko ponownej od zera. Przestarzały znacznik pobrania (`pull-stamp`) w dziennym przebiegu przychodzi jako mail „ostrzeżenie” (wpis doradczy: przebieg się wykonał, stempel `last-daily-ok` jest zapisany), nie jako błąd.

### 9. Dowód kontroli

```bash
# serwer, jako root, poza oknem piątek 05:00–09:15
systemctl start ai-digest-check.service
journalctl -u ai-digest-check.service --since '5 min ago' --no-pager   # backup_ok=, pull_ok=, bez maila z alarmem
```

Po następnej nocy: druga migawka w `/opt/ai-digest/backups` i w katalogu kopii na urządzeniu domowym.

### 10. Próba odtworzenia (na Macu, na żywych danych z urządzenia domowego)

```bash
# Mac: skopiuj najnowszą migawkę z urządzenia domowego do bezwzględnej, tymczasowej ścieżki
D="$(mktemp -d)"; scp -r <użytkownik>@<urządzenie domowe>:ai-digest-backups/<najnowsza nazwa> "$D/snap"
cd "$D/snap" && shasum -a 256 -c SHA256SUMS                         # wszystkie `OK`
cd <repozytorium> && AI_DIGEST_ROOT="$D/snap" pnpm run check-sent   # `check: week=<etykieta> sent at …` albo `built, not sent` (zależnie od dnia)
AI_DIGEST_ROOT="$D/snap" pnpm run build-digest                      # `already sent; nothing added` albo buduje bieżący tydzień tylko z kopii
```

Pierwsza próba: 2026-11-14, migawka `ai-digest-20261114T085946Z` pobrana z urządzenia domowego (`user_version=8`, `items=437`, `summaries=33`, `digests=1`). Wyjście:

```
data/ai-digest.db: OK
sources.yaml: OK
digest/2026-W46.md: OK
meta: OK
check: week=2026-W46 sent at 2026-11-11T16:53:38.273Z
build-digest: week=2026-W46 already sent; nothing added
```

### Kopia ludzi: guests.db i newsletter.db (kroki właściciela, `newsletter-signup`)

Dopóki nie zrobisz obu kroków, nocna kopia i pobranie działają dokładnie jak dziś. Obraz i `deploy/` z tej zmiany można wdrożyć bez terminu. Rób je po kolei, w jednym posiedzeniu, nigdy przez piątek 05:00–09:15:

1. Reinstalacja `deploy/` po wdrożeniu (z Maca, według § 15): `scripts/prod-reinstall-local.sh <sha>`. Nowy wrapper zna `people_word` i nowe wyrażenia nazw.
2. Skrypt pobierania na urządzenie domowe. Na Macu: `scp deploy/home/ai-digest-pull.sh <użytkownik>@<urządzenie domowe>:`, potem na urządzeniu domowym `install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh`. Dowód: następne `~/ai-digest-pull.sh` drukuje `pull: name=<nazwa> verified`.
3. Plik zgody, na serwerze jako root: `install -m 600 -o root -g root /dev/null /opt/ai-digest/backup-people`.
4. Dowód: `ssh ad-ops status` pokazuje `backup_people=enabled`; kolejne 03:30 drukuje `run: mode=backup people=enabled`; `meta` migawki ma `guests_user_version=` i `newsletter_user_version=` (albo `guests_db=absent`/`newsletter_db=absent`, gdy nikogo jeszcze nie zaproszono ani nie zapisano); pobranie 04:15 kończy się `verified`. `backup_people=invalid` znaczy zły plik zgody (dowiązanie, bity grupy lub innych, nie root): popraw i nic nie zostanie dołączone, dopóki jest `invalid`.
5. Odwołanie: `rm /opt/ai-digest/backup-people` (następna migawka wraca do dotychczasowego zestawu plików; starsze migawki z nowymi nazwami zostają i dalej przechodzą skrypt na urządzeniu domowym).

Odtworzenie obu plików: jak `chat.db` w kroku 3 odtworzenia na serwerze (portal zatrzymany, usuń najpierw `-wal` i `-shm`, `chown 1000:1000`); `meta` z `<nazwa>_db=absent` albo `not_requested` znaczy, że migawka pliku nie ma.

Plik `data/demo.db` (konto demo) celowo nie wchodzi do migawki (patrz § 16, „Konto demo”): ani nazwa, ani suma kontrolna nie zmieniają dotychczasowego zestawu plików, więc zgoda `backup-people` go nie obejmuje. Po odtworzeniu `root/data` bez tego pliku najbliższa kontrola alarmuje `demo-lost`, jeśli istnieje stempel `/opt/ai-digest/demo-configured` (§ 16): tak ma być, kontakty przepadły; właściciel usuwa stempel, gdy zaakceptuje stratę.

### Linie pobrania

Każde użycie konta `ad-backup` zostawia w dzienniku (tag `ad-backup`) jedną linię wyniku, a `ssh ad-ops runs` pokazuje ostatnie 10: `pull: list n=<n>`, `pull: get name=<nazwa> rc=<kod>` (`rc` to kod `tar`; niezerowy = pobranie nie wyszło), `pull: ack name=<nazwa>`, `pull: ack failed step=<mktemp|chmod|write|mv>` (kod 3), `pull: store missing verb=<czasownik>`. Zawierają tylko stałe słowa, zweryfikowane nazwy i liczby. Po kroku 8 sprawdź, że po pierwszym nocnym pobraniu widać `list`, `get` i `ack`. Wiersz 4.12 planu: wyłącz timer kopii na próbę (kontrola ma dać alarm `after-setup`), włącz go z powrotem.

### Odtworzenie na serwerze

1. Zatrzymaj timery (`systemctl disable --now ai-digest-{daily,friday,tuesday,check,backup}.timer`) i portal (`systemctl stop ai-digest-portal.service`); sprawdź, że żadna jednostka nie biegnie.
2. Zachowaj uszkodzone pliki obok (`mv /opt/ai-digest/root/data /opt/ai-digest/root/data.broken-<data>`, tak samo `sources.yaml` i `digest/` w `/opt/ai-digest/root/`; `root/data` zawiera też `sources.yaml`, więc przenosi się razem z nim); usuń `ai-digest.db-wal` i `ai-digest.db-shm` zanim położysz odtworzoną bazę.
3. Skopiuj z migawki `data/ai-digest.db` i `digest/` do katalogu danych silnika `/opt/ai-digest/root/`, a `sources.yaml` z migawki połóż jako `/opt/ai-digest/root/data/sources.yaml` (S-06: przy odtwarzaniu pliku w korzeniu zostałby przysłonięty przez starszy `root/data/sources.yaml`), potem `chown -R 1000:1000` na skopiowanych plikach. Gdy migawka ma też `data/chat.db` (wątki czatu), połóż go obok bazy silnika (portal jest już zatrzymany z kroku 1; usuń najpierw `chat.db-wal` i `chat.db-shm`); migawka bez `chat.db` znaczy, że czatu jeszcze nie użyto (w `meta`: `chat_db=absent`). Tak samo `data/settings.db` (wersje promptów, model; usuń najpierw `settings.db-wal` i `settings.db-shm`; `settings_db=absent` w `meta` znaczy, że strony `/settings` nigdy nie zapisano, a `settings_versions=<n>` podaje liczbę wersji). Tak samo `data/share.db` (notatki dla zespołu; usuń najpierw `share.db-wal` i `share.db-shm`); `share_db=absent` w `meta` znaczy, że funkcji nigdy nie użyto, a `share_shares=<n>` podaje liczbę zapisanych notatek. Skrypt `ai-digest-pull.sh` na urządzeniu domowym trzeba skopiować ręcznie przed dodaniem tokenu czatu: stary skrypt odrzuca migawkę z `data/chat.db`, `data/share.db` i `data/settings.db`.
4. Obraz (`APP_TAG`) musi mieć co najmniej tyle migracji, ile wynosi `user_version` z pliku `meta` migawki; nowszy obraz migruje bazę przy pierwszym otwarciu.
5. Sprawdź: `ai-digest-run check` (lub `check-sent`) drukuje ostatni wysłany tydzień.
6. Włącz z powrotem timery (i portal, jeśli był włączony).

### Odwołanie

`systemctl disable --now ai-digest-backup.timer` (serwer), `systemctl --user disable --now ai-digest-pull.timer` (urządzenie domowe); usunięcie linii klucza z `~ad-backup/.ssh/authorized_keys` odcina pobieranie natychmiast. Przy celowym odwołaniu usuń też stemple `/opt/ai-digest/last-backup-ok` i `/var/lib/ad-backup/last-pull`, inaczej kontrola alarmuje co piątek `backup=not-enabled after-setup`.

## 18. Ręczny przebieg z portalu (manual-run-with-log, S-08)

Przycisk na przeglądzie portalu prosi serwer o jeden ręczny przebieg: `fetch` (nowe filmy i wpisy) albo `build-digest` (zbudowanie digestu z tego, co już jest streszczone). Portal sam niczego nie uruchamia: zapisuje pusty plik prośby w katalogu skrzynki, a jednostka `ai-digest-manual.path` budzi `ai-digest-run manual`, który jako root podejmuje decyzję i uruchamia kontener silnika tak samo jak przebieg z timera. Stan i dziennik przebiegu leżą obok, tylko do odczytu dla portalu. Przycisk nie zastępuje timerów: to ratunek na dzień, w którym nocny przebieg nie wystarczył. Nie ma ręcznego `send`, `transcripts` ani `summarise`.

Układ (tworzy go instalator, § 3; drugi przebieg niczego nie zmienia):

| Ścieżka | Właściciel | Tryb | Po co |
| --- | --- | --- | --- |
| `/opt/ai-digest/manual` | `root:root` | 755 | korzeń skrzynki; portal montuje go tylko do odczytu pod `/srv/manual` |
| `/opt/ai-digest/manual/requests` | uid 1000 (`node` z obrazu) | 700 | jedyne miejsce zapisu portalu: pusty plik `<rodzaj>.<epoka>-<hex32>`, nigdy nieczytany |
| `/opt/ai-digest/manual/state` | `root:root` | 755 | `<id>.state` (jedna linia) i `<id>.log` (do 400 linii i 64 KiB, po zamaskowaniu sekretów) zapisuje tylko wrapper |

Wrapper z `requests/` czyta wyłącznie nazwy. Dowiązanie, FIFO, nazwa spoza wzorca i duplikaty są usuwane bez otwierania (linia `run: mode=manual removed=<n> invalid=<i> duplicate=<d>`); katalog w `requests/` kończy przebieg kodem 3 (patrz „Po zatrzymaniu”). Z poprawnych próśb wybiera najnowszą (największy id), starsze, także osierocone, kasuje jako `duplicate`. Widoczność jednostki ścieżki: `ssh ad-ops status` wypisuje `manual_path=`, `manual_path_active=`, `manual_path_result=`, `manual_path_orphan=<yes|no>`, a kontrola linię `run: mode=check manual_path=… orphan=…` i powód `manual-path` (§ 15; prośba starsza niż 60 s przy aktywnej jednostce alarmuje dopiero po 1800 s, bo aktywna ścieżka ją właśnie podejmuje). Martwą, a włączoną jednostkę (`manual_path_active` inne niż `active`) naprawia maintainer: `systemctl reset-failed ai-digest-manual.path`; przebieg tego nie robi.

Powody odmowy (stan `refused`, wrapper kończy się kodem 0, portal pokazuje powód): `scheduled-run-active` (zajęta blokada albo jednostka dzienna, piątkowa, kontrolna lub kopii aktywna), `schedule-soon` (timer za mniej niż 20 minut dla `fetch`, 10 dla `build-digest`), `schedule-unknown` (`systemctl` nie podał stanu albo czasu następnego uruchomienia), `cooldown` (poprzedni ręczny przebieg skończył się niedawno; stempel `/opt/ai-digest/last-manual-end`), `stale` (prośba starsza niż limit albo z przyszłości). Pozostałe stany: `running`, `done` (kod 0), `partial` (kod 1: część źródeł się nie udała), `failed` (inny kod, `reason=timeout` po 124/137, `reason=wrapper` przy błędzie wrappera).

Kody wyjścia jednostki i maile: 0 dla `done`, `partial`, `failed` i każdej odmowy (jednostka nie ma `SuccessExitStatus=`, więc kod różny od 0 to sam błąd wrappera: 3 = brak `APP_TAG`, obrazu, `secrets.env` dla `fetch`, zły właściciel katalogu skrzynki, dowiązanie symboliczne, katalog w `requests/`). Kod różny od 0 uruchamia `ai-digest-alert@ai-digest-manual.service` i wysyła mail z końcówką dziennika; odmowa ani nieudany krok silnika maila nie wysyłają, bo wynik widać w portalu. Ręczny przebieg nie pisze `data/run-active` ani rekordu do `runs.db`; liczy się w `ssh ad-ops runs` (linie `run: mode=manual …`, ostatnie 10).

Instalacja i włączenie (maintainer, root; agent tego nie robi). Warunek: kopie z § 17 są włączone; sprawdź `backup=` w `ssh ad-ops status` albo w ostatniej linii kontroli. Skopiuj cały `deploy/` z `main` po merge'u i uruchom instalator jak w § 15, potem:

```bash
# serwer, jako root
stat -c '%a %U:%G %n' /opt/ai-digest/manual /opt/ai-digest/manual/requests /opt/ai-digest/manual/state   # 755 root:root, 700 1000:1000, 755 root:root
systemd-analyze verify /etc/systemd/system/ai-digest-manual.service /etc/systemd/system/ai-digest-manual.path
systemctl list-timers --all --output=json ai-digest-daily.timer   # ma zawierać "next":<mikrosekundy>, inaczej każda prośba dostaje schedule-unknown (systemd 255 ignoruje --timestamp=unix w show -P, stąd JSON)
systemctl restart ai-digest-portal.service     # portal montuje skrzynkę dopiero po starcie
journalctl -t ai-digest-portal --since '2 min ago' --no-pager | grep 'portal: start'   # ... manual=mounted
systemctl enable --now ai-digest-manual.path
```

Dopóki jednostka ścieżki nie jest włączona, portal pokazuje, że serwer nie podjął prośby; bez katalogu `manual/` (stara instalacja) pokazuje „niezainstalowane”, a linia startu portalu ma `manual=absent`.

Lista kontrolna na żywo, po włączeniu: (1) przycisk `build-digest` poza oknem timerów kończy się `done` w kilkanaście sekund i `state/<id>.state` ma `state=done`; (2) drugi przycisk zaraz po nim to `cooldown`; (3) w oknie 20 minut przed 05:00 `fetch` to `schedule-soon`; (4) `ssh ad-ops runs` pokazuje linie `run: mode=manual …`; (5) `journalctl -t ai-digest-run` nie zawiera żadnej wartości z `secrets.env`.

Po zatrzymaniu: katalog zostawiony w `requests/` daje kod 3 przy każdym wywołaniu, a po `TriggerLimitBurst` (5 w 60 s) jednostka ścieżki staje w `trigger-limit-hit` (do pięciu maili z alarmem). To samo dotyczy każdego innego zatrzymania przez limit. Usuń wpis ręcznie, potem:

```bash
# serwer, jako root
rm -rf /opt/ai-digest/manual/requests/<zostawiony katalog>
systemctl reset-failed ai-digest-manual.path ai-digest-manual.service
systemctl restart ai-digest-manual.path
```

Do tego czasu portal pokazuje „Serwer nie podjął żądania.”, a prośba, która doczekała się restartu, jest odrzucana jako `stale`.

Wyłączenie: `systemctl disable --now ai-digest-manual.path` (serwer); portal zostaje bez zmian i pokazuje brak podjęcia prośby. **Przed reinstalacją starszego `deploy/` wyłącz jednostkę ścieżki**: starszy wrapper w `mode_alert` odrzuca `ai-digest-manual.service`, więc jego kod 2 (usage) zepsułby jednostkę bez żadnego maila.
