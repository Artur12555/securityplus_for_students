# Security+ · Nauka we własnym tempie

Czytaj artykuły po polsku, rozwiązuj zadania i wracaj do pytań, które wymagają powtórki. Aplikacja działa na Twoim komputerze, bez konta i logowania. Po instalacji możesz uczyć się bez internetu.

- **Artykuły** — 10 tekstów ze schematami i plikami PDF. Oznaczaj przeczytane materiały, żeby śledzić postępy.
- **Ćwiczenia** — 1000 pytań z uzasadnieniami w językach polskim i angielskim, 16 modułów i 35 interaktywnych zadań praktycznych (PBQ). Możesz wybrać lekcję, powtórzyć błędy lub uruchomić symulację egzaminu.
- **Skróty** — 788 skrótów i pojęć z kursu z wyszukiwarką, tematami i wyjaśnieniami po polsku.
- **Fiszki** — nauka skrótów i pojęć w pięciu trybach: powtórki jak w Anki, szybkie fiszki, quiz ABCD, pisanie i dopasowywanie na czas. Domyślny zestaw **Podstawy** ma 143 karty, kolejne znajdziesz pod **Więcej zestawów**. Karty oznaczone gwiazdką trafiają do zestawu **Trudne**.

## Spis treści

- [Jak zacząć](#jak-zacząć)
  - [Docker Compose](#docker-compose)
  - [Node.js i npm](#nodejs-i-npm)
  - [macOS krok po kroku](#macos-krok-po-kroku)
  - [Windows krok po kroku](#windows-krok-po-kroku)
- [Pierwsza sesja](#pierwsza-sesja)
- [Postępy i kopia zapasowa](#postępy-i-kopia-zapasowa)
- [Rozwiązywanie problemów](#rozwiązywanie-problemów)
- [Kod i testy](#kod-i-testy)

## Jak zacząć

[Pobierz ZIP z kodem aplikacji](https://github.com/Artur12555/securityplus_for_students/archive/refs/heads/main.zip), rozpakuj go i otwórz terminal w katalogu zawierającym `compose.yaml` oraz `package.json`. W Windows możesz otworzyć ten katalog w Eksploratorze plików, kliknąć prawym przyciskiem myszy i wybrać **Otwórz w terminalu**.

Jeśli korzystasz z Git, możesz pobrać projekt tymi poleceniami.

```sh
git clone https://github.com/Artur12555/securityplus_for_students.git
cd securityplus_for_students
```

Wybierz **jeden** sposób uruchomienia. Każdy z nich ma własną bazę postępów.

### Docker Compose

Uruchom Docker Desktop lub Docker Engine z Compose. W katalogu projektu wpisz

```sh
docker compose up -d --build
```

Po zakończeniu budowania otwórz **[http://127.0.0.1:8787](http://127.0.0.1:8787)**. Przy pierwszym uruchomieniu Docker pobierze obraz i zależności.

- Aby zakończyć pracę, wpisz `docker compose stop`.
- Aby wrócić do nauki, wpisz `docker compose start` i ponownie otwórz stronę.
- Po pobraniu zmian przez `git pull` uruchom ponownie `docker compose up -d --build`.

### Node.js i npm

Zainstaluj Node.js 22.13 lub nowszą wersję LTS z npm. W katalogu projektu wykonaj kolejno

```sh
npm ci
npm run build
npm start
```

Otwórz **[http://127.0.0.1:8787](http://127.0.0.1:8787)**. Podczas nauki pozostaw terminal otwarty. Skrót `Ctrl+C` zatrzymuje serwer. Następnym razem wystarczy `npm start`. Po aktualizacji kodu powtórz wszystkie trzy polecenia.

### macOS krok po kroku

Najprostsza droga na Macu. Nie potrzebujesz Dockera ani Homebrew, wystarczy Terminal.

1. Otwórz **Terminal**: naciśnij `Cmd+Spacja`, wpisz `Terminal` i naciśnij Enter.
2. Zainstaluj Node.js (z npm) z oficjalnego instalatora. Skopiuj całość, wklej do Terminala i naciśnij Enter. Gdy pojawi się prośba o hasło, wpisz hasło do Maca (litery się nie wyświetlają) i naciśnij Enter.

   ```sh
   cd ~
   V=$(curl -s https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o 'node-v[0-9.]*\.pkg' | head -1)
   curl -L -o node.pkg "https://nodejs.org/dist/latest-v22.x/$V"
   sudo installer -pkg node.pkg -target /
   node -v
   ```

   Ostatnie polecenie powinno wypisać wersję zaczynającą się od `v22`. Zamiast tego możesz też pobrać **macOS Installer (.pkg)** ze strony [nodejs.org](https://nodejs.org/en/download) i zainstalować go dwuklikiem.

3. Pobierz aplikację, zainstaluj zależności, zbuduj ją i uruchom.

   ```sh
   cd ~
   curl -L -o securityplus.zip https://github.com/Artur12555/securityplus_for_students/archive/refs/heads/main.zip
   unzip -o -q securityplus.zip
   cd securityplus_for_students-main
   npm ci
   npm run build
   npm start
   ```

4. Otwórz **[http://127.0.0.1:8787](http://127.0.0.1:8787)** w przeglądarce. Zostaw okno Terminala otwarte podczas nauki. `Ctrl+C` zatrzymuje aplikację.

Następnym razem otwórz Terminal i wpisz tylko

```sh
cd ~/securityplus_for_students-main
npm start
```

Postępy zapisują się w `~/securityplus_for_students-main/data/progress.sqlite`. Aby zaktualizować aplikację, zatrzymaj ją i ponownie wykonaj polecenia z kroku 3. Opcja `-o` nadpisuje stare pliki, a katalog `data` z postępami zostaje.

### Windows krok po kroku

Najprostsza droga w Windows 10 i 11. Nie potrzebujesz Dockera, wystarczy Wiersz polecenia.

1. Otwórz **Wiersz polecenia**: naciśnij klawisz Windows, wpisz `cmd` i naciśnij Enter. Używaj Wiersza polecenia, a nie PowerShell, bo PowerShell może blokować polecenie `npm`.
2. Zainstaluj Node.js (z npm) przez wbudowany instalator programów winget. Jeśli Windows zapyta o zgodę na zmiany, kliknij **Tak**.

   ```bat
   winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
   ```

   **Zamknij Wiersz polecenia i otwórz go ponownie**, żeby system zobaczył nowo zainstalowany Node. Potem sprawdź wersję. Powinna być równa `v22.13.0` lub wyższa.

   ```bat
   node -v
   ```

   Jeśli polecenie `winget` nie działa, pobierz **Windows Installer (.msi)** ze strony [nodejs.org](https://nodejs.org/en/download), zainstaluj go, klikając **Next**, i otwórz Wiersz polecenia ponownie.

3. Pobierz aplikację, zainstaluj zależności, zbuduj ją i uruchom.

   ```bat
   cd %USERPROFILE%
   curl -L -o securityplus.zip https://github.com/Artur12555/securityplus_for_students/archive/refs/heads/main.zip
   tar -xf securityplus.zip
   cd securityplus_for_students-main
   npm ci
   npm run build
   npm start
   ```

4. Otwórz **[http://127.0.0.1:8787](http://127.0.0.1:8787)** w przeglądarce. Zostaw okno Wiersza polecenia otwarte podczas nauki. `Ctrl+C` zatrzymuje aplikację.

Następnym razem otwórz Wiersz polecenia i wpisz tylko

```bat
cd %USERPROFILE%\securityplus_for_students-main
npm start
```

Postępy zapisują się w `%USERPROFILE%\securityplus_for_students-main\data\progress.sqlite`. Aby zaktualizować aplikację, zatrzymaj ją i ponownie wykonaj polecenia z kroku 3. Rozpakowanie nadpisuje stare pliki, a katalog `data` z postępami zostaje.

## Pierwsza sesja

Wybierz **Ćwiczenia → Szybka dziesiątka → Start**. W trybie nauki po każdej odpowiedzi zobaczysz wyjaśnienie. Użyj flagi przy pytaniu, do którego chcesz wrócić. W sekcji **Moje błędy** znajdziesz pytania z ostatnią błędną odpowiedzią. **Powtórki** obejmują pytania oznaczone flagą oraz te, których termin powtórki już nadszedł.

W trybie egzaminu wyjaśnienia pojawią się po zakończeniu sesji. Pełna symulacja trwa 90 minut i obejmuje 86 pytań oraz 4 zadania praktyczne. Do zadań z diagramami i symulowanym terminalem najwygodniej użyć komputera. Sesje egzaminacyjne PBQ są po angielsku. Wynik symulacji jest orientacyjny.

## Postępy i kopia zapasowa

Jedna instalacja ma jeden profil. Wszystkie przeglądarki łączące się z tą instalacją widzą te same wyniki. SQLite przechowuje przeczytane artykuły, sesje, odpowiedzi, terminy powtórek, flagi, historię wyników, stan zadań PBQ i postępy w fiszkach. Dane pozostają na komputerze.

| Sposób uruchomienia | Gdzie są dane | Jak zrobić kopię |
| --- | --- | --- |
| Docker Compose | Wolumen `progress`, plik `/data/progress.sqlite` | Wykonaj polecenia poniżej. |
| Node.js | `data/progress.sqlite` w katalogu projektu | Zatrzymaj serwer i skopiuj plik w bezpieczne miejsce. |

Aby skopiować bazę z Dockera do bieżącego katalogu, wykonaj

```sh
docker compose stop
docker compose cp app:/data/progress.sqlite ./kopia.sqlite
docker compose start
```

Zachowaj ten sam katalog projektu przy aktualizacji. Docker Compose używa jego nazwy do rozpoznania wolumenu. Polecenie `docker compose down -v` usuwa także bazę postępów.

## Rozwiązywanie problemów

- **Port 8787 jest zajęty.** Ustaw inny port przed uruchomieniem, np. `set PORT=8788` w Wierszu polecenia, `$env:PORT=8788` w PowerShell lub `export PORT=8788` w macOS i Linuksie. Następnie wykonaj `docker compose up -d` albo `npm start` i otwórz [http://127.0.0.1:8788](http://127.0.0.1:8788).
- **Docker uruchomił się, ale strona się nie otwiera.** Sprawdź `docker compose ps` oraz `docker compose logs app`.
- **Node wypisał ostrzeżenie ExperimentalWarning dotyczące SQLite.** Jeśli pojawił się również adres aplikacji, serwer działa i możesz otworzyć stronę.

## Kod i testy

Interfejs React znajduje się w `src/`, serwer Node.js w `server/`, a materiały w `content/`. Po wykonaniu `npm ci` i `npm run build` polecenie `npm test` sprawdza materiały, działanie ćwiczeń i trwałość zapisów w tymczasowej bazie. Polecenie `npm run lint` sprawdza kod interfejsu.
